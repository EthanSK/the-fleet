"""Failure paths for idle image reclamation. No live disks are modified."""
import importlib.util
from pathlib import Path
import subprocess
import tempfile
import os
import plistlib
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('compact_image', Path(__file__).parents[1] / 'remote/compact_image.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class CompactImageTests(unittest.TestCase):
    settings = {'mountPoint': '/Volumes/TestFleet', 'volumeUuid': 'original',
                'backingVolume': {'mountPoint': '/Volumes/Backing', 'volumeUuid': 'backing'}}
    before = {'image': '/Volumes/Backing/fleet.sparsebundle', 'device': '/dev/disk42',
              'allocatedBytes': 900, 'imageIdentity': [1, 2], 'ownersEnabled': True}
    after = {**before, 'allocatedBytes': 300}

    def setUp(self):
        self.native_volume_holders = module.volume_holders
        holders = patch.object(module, 'volume_holders', return_value=[])
        self.holders = holders.start()
        self.addCleanup(holders.stop)

    def test_success_remounts_and_measures_actual_reclamation(self):
        identity = type('Identity', (), {'st_dev': 1, 'st_ino': 2})()
        with patch.object(module, 'inspect', side_effect=[self.before, self.after]), patch.object(module, 'run') as run, patch.object(
            module, 'volume'
        ), patch.object(module.Path, 'lstat', return_value=identity):
            result = module.compact(self.settings)
        self.assertEqual(result['reclaimedBytes'], 600)
        self.assertTrue(result['mounted'])
        self.assertEqual([c.args[1] for c in run.call_args_list], ['detach', 'compact', 'attach'])
        self.assertNotIn('-force', str(run.call_args_list))
        self.assertIn('-owners', run.call_args_list[-1].args)
        self.assertEqual(run.call_args_list[-1].args[-2], 'on')

    def test_busy_detach_never_compacts_or_attaches_another_image(self):
        with patch.object(module, 'inspect', side_effect=[self.before, self.before]), patch.object(
            module, 'run', side_effect=subprocess.CalledProcessError(1, 'detach')
        ) as run:
            result = module.compact(self.settings)
        self.assertEqual(result['status'], 'failed')
        self.assertEqual(run.call_count, 1)

    def test_failed_compaction_still_restores_the_original_mount(self):
        identity = type('Identity', (), {'st_dev': 1, 'st_ino': 2})()
        with patch.object(module, 'inspect', side_effect=[self.before, self.before]), patch.object(
            module, 'run', side_effect=[b'', subprocess.TimeoutExpired('compact', 900), b'']
        ) as run, patch.object(module, 'volume'), patch.object(module.Path, 'lstat', return_value=identity):
            result = module.compact(self.settings)
        self.assertEqual(result['status'], 'failed')
        self.assertEqual(run.call_args_list[-1].args[-1], self.before['image'])

    def test_failed_reattach_cannot_claim_a_safe_release(self):
        identity = type('Identity', (), {'st_dev': 1, 'st_ino': 2})()
        with patch.object(module, 'inspect', return_value=self.before), patch.object(
            module, 'run', side_effect=[b'', b'', subprocess.CalledProcessError(1, 'attach')]
        ), patch.object(module, 'volume'), patch.object(module.Path, 'lstat', return_value=identity):
            with self.assertRaises(subprocess.CalledProcessError):
                module.compact(self.settings)

    def test_wrong_volume_identity_prevents_any_disk_mutation(self):
        with patch.object(module, 'inspect', side_effect=ValueError('Wrong UUID')), patch.object(module, 'run') as run:
            with self.assertRaises(ValueError):
                module.compact(self.settings)
        run.assert_not_called()

    def test_idle_runtime_is_resumed_even_when_detach_refuses(self):
        settings = {**self.settings, 'dockerContext': 'colima-worker'}
        def execute(*args, **kwargs):
            if args[1] == 'detach':
                raise subprocess.CalledProcessError(16, args, stderr=b'Resource busy')
            return b''
        with patch.object(module, 'inspect', side_effect=[self.before, self.before]), patch.object(
            module, 'idle_runtime', return_value=('colima', 'docker', 'worker')
        ), patch.object(module, 'run', side_effect=execute) as run:
            result = module.compact(settings)
        self.assertEqual(result['status'], 'failed')
        self.assertEqual([c.args[1] for c in run.call_args_list], ['stop', 'detach', 'detach', 'detach', 'start', '--context'])
        self.assertEqual(len(result['detachAttempts']), 3)

    def test_existing_reader_must_release_before_detach(self):
        self.holders.side_effect = [[{'pid': 123, 'command': 'du'}], []]
        identity = type('Identity', (), {'st_dev': 1, 'st_ino': 2})()
        with patch.object(module, 'inspect', side_effect=[self.before, self.after]), patch.object(module, 'run') as run, patch.object(
            module, 'volume'
        ), patch.object(module.Path, 'lstat', return_value=identity), patch.object(module.time, 'sleep') as wait:
            result = module.compact(self.settings)
        self.assertEqual(result['status'], 'compacted')
        self.assertEqual([c['holders'] for c in result['releaseChecks']], [[{'pid': 123, 'command': 'du'}], []])
        self.assertEqual(wait.call_count, 1)
        self.assertEqual(run.call_args_list[0].args[1], 'detach')

    def test_retained_reader_prevents_detach_and_runtime_is_restored(self):
        self.holders.return_value = [{'pid': 123, 'command': 'python3'}]
        with patch.object(module, 'inspect', return_value=self.before), patch.object(
            module, 'idle_runtime', return_value=('colima', 'docker', 'worker')
        ), patch.object(module, 'run') as run, patch.object(module.time, 'monotonic', side_effect=[0, 60, 60]):
            result = module.compact({**self.settings, 'dockerContext': 'colima-worker'})
        self.assertEqual(result['status'], 'failed')
        self.assertEqual([c.args[1] for c in run.call_args_list], ['stop', 'start', '--context'])
        self.assertEqual(result['releaseChecks'][0]['holders'][0]['pid'], 123)

    def test_busy_detach_is_retried_and_holders_are_saved_before_restart(self):
        identity = type('Identity', (), {'st_dev': 1, 'st_ino': 2})()
        events = []
        def execute(*args, **kwargs):
            events.append(args[1])
            if args[1] == 'detach' and events.count('detach') < 3:
                raise subprocess.CalledProcessError(16, args, stderr=b'Resource busy')
            return b''
        def holders(mount):
            events.append('holders')
            return []
        self.holders.side_effect = holders
        with patch.object(module, 'inspect', side_effect=[self.before, self.after]), patch.object(
            module, 'idle_runtime', return_value=('colima', 'docker', 'worker')
        ), patch.object(module, 'run', side_effect=execute), patch.object(module, 'volume'), patch.object(
            module.Path, 'lstat', return_value=identity
        ):
            result = module.compact({**self.settings, 'dockerContext': 'colima-worker'})
        self.assertEqual(result['status'], 'compacted')
        self.assertEqual([a['status'] for a in result['detachAttempts']], ['failed', 'failed', 'detached'])
        self.assertEqual(events[events.index('detach') + 1], 'holders')
        self.assertEqual(events.count('detach'), 3)
        self.assertNotIn('-force', str(events))

    def test_holder_inventory_failure_does_not_mutate_disk(self):
        self.holders.side_effect = ValueError('Cannot verify readers')
        with patch.object(module, 'inspect', return_value=self.before), patch.object(module, 'run') as run:
            result = module.compact(self.settings)
        self.assertEqual(result['status'], 'failed')
        run.assert_not_called()

    def test_native_holder_fields_preserve_process_identity_without_arguments(self):
        result = subprocess.CompletedProcess([], 0, b'p123\nccom.apple.Virtualization.VirtualMachine\np456\ncdu\n', b'')
        with patch.object(module.subprocess, 'run', return_value=result):
            holders = self.native_volume_holders(self.settings['mountPoint'])
        self.assertEqual(holders, [{'pid': 123, 'command': 'com.apple.Virtualization.VirtualMachine'}, {'pid': 456, 'command': 'du'}])

    def test_native_no_match_means_released_but_warnings_are_unverified(self):
        with patch.object(module.subprocess, 'run', return_value=subprocess.CompletedProcess([], 1, b'', b'')):
            self.assertEqual(self.native_volume_holders(self.settings['mountPoint']), [])
        with patch.object(module.subprocess, 'run', return_value=subprocess.CompletedProcess([], 1, b'', b'Cannot stat target')):
            with self.assertRaisesRegex(ValueError, 'could not be verified'):
                self.native_volume_holders(self.settings['mountPoint'])

    def test_failed_runtime_restart_cannot_claim_safe_release(self):
        identity = type('Identity', (), {'st_dev': 1, 'st_ino': 2})()
        with patch.object(module, 'inspect', return_value=self.before), patch.object(
            module, 'idle_runtime', return_value=('colima', 'docker', 'worker')
        ), patch.object(module, 'run', side_effect=[b'', b'', b'', b'', subprocess.CalledProcessError(1, 'start')]), patch.object(
            module, 'volume'
        ), patch.object(module.Path, 'lstat', return_value=identity):
            with self.assertRaises(subprocess.CalledProcessError):
                module.compact({**self.settings, 'dockerContext': 'colima-worker'})

    def test_changed_mount_ownership_cannot_claim_safe_release(self):
        identity = type('Identity', (), {'st_dev': 1, 'st_ino': 2})()
        with patch.object(module, 'inspect', side_effect=[self.before, {**self.after, 'ownersEnabled': False}]), patch.object(
            module, 'run'
        ), patch.object(module, 'volume'), patch.object(module.Path, 'lstat', return_value=identity):
            with self.assertRaisesRegex(ValueError, 'ownership setting changed'):
                module.compact(self.settings)

    def test_active_containers_prevent_runtime_stop(self):
        import json
        settings = {**self.settings, 'dockerContext': 'colima-worker'}
        status = json.dumps({'runtime': 'docker', 'kubernetes': False, 'docker_socket': 'unix:///worker.sock'}).encode()
        with patch.object(module.shutil, 'which', side_effect=['colima', 'docker']), patch.object(
            module, 'run', side_effect=[b'{"name":"worker","status":"Running"}', status, b'unix:///worker.sock\n', b'active-container\n']
        ) as run:
            with self.assertRaisesRegex(ValueError, 'active containers'):
                module.idle_runtime(settings)
        self.assertEqual(run.call_count, 4)
        self.assertNotIn('stop', str(run.call_args_list))
        self.assertIn('-aq', run.call_args_list[-1].args)

    def test_mismatched_docker_endpoint_prevents_runtime_stop(self):
        import json
        status = json.dumps({'runtime': 'docker', 'docker_socket': 'unix:///local.sock'}).encode()
        with patch.object(module.shutil, 'which', side_effect=['colima', 'docker']), patch.object(
            module, 'run', side_effect=[b'{"name":"worker","status":"Running"}', status, b'tcp://other-host\n']
        ) as run:
            with self.assertRaisesRegex(ValueError, 'isolated Docker'):
                module.idle_runtime({**self.settings, 'dockerContext': 'colima-worker'})
        self.assertEqual(run.call_count, 3)

    def test_apfs_packs_and_restores_capacity_before_remounting(self):
        before = {**self.before, 'filesystem': 'apfs', 'container': 'disk43', 'capacityBytes': 128 * 1024**3}
        identity = type('Identity', (), {'st_dev': 1, 'st_ino': 2})()
        volumes = plistlib.dumps({'Containers': [{'Volumes': [{'APFSVolumeUUID': 'original'}]}]})
        with patch.object(module, 'inspect', side_effect=[before, {**before, 'allocatedBytes': 300}]), patch.object(
            module, 'run', return_value=volumes
        ) as run, patch.object(module, 'volume'), patch.object(module.Path, 'lstat', return_value=identity), patch.object(
            module.Path, 'read_bytes', return_value=plistlib.dumps({'size': before['capacityBytes']})
        ):
            result = module.compact(self.settings)
        self.assertTrue(result['packed'])
        commands = [c.args for c in run.call_args_list]
        shrink = next(i for i,c in enumerate(commands) if '--size' in c and 'min' in c)
        compact = next(i for i,c in enumerate(commands) if 'compact' in c)
        grow = next(i for i,c in enumerate(commands) if str(before['capacityBytes']) in c)
        attach = next(i for i,c in enumerate(commands) if 'attach' in c)
        self.assertLess(shrink, compact)
        self.assertLess(compact, grow)
        self.assertLess(grow, attach)

    def test_failed_apfs_pack_still_restores_original_capacity(self):
        before = {**self.before, 'filesystem': 'apfs', 'container': 'disk43', 'capacityBytes': 128 * 1024**3}
        identity = type('Identity', (), {'st_dev': 1, 'st_ino': 2})()
        volumes = plistlib.dumps({'Containers': [{'Volumes': [{'APFSVolumeUUID': 'original'}]}]})
        with patch.object(module, 'inspect', return_value=before), patch.object(
            module, 'run', side_effect=[volumes, b'', b'', subprocess.CalledProcessError(1, 'shrink'), b'', b'']
        ) as run, patch.object(module, 'volume'), patch.object(module.Path, 'lstat', return_value=identity), patch.object(
            module.Path, 'read_bytes', return_value=plistlib.dumps({'size': before['capacityBytes']})
        ):
            result = module.compact(self.settings)
        self.assertEqual(result['status'], 'failed')
        self.assertIn(str(before['capacityBytes']), run.call_args_list[-2].args)
        self.assertIn('attach', run.call_args_list[-1].args)

    def test_multiple_apfs_volumes_prevent_packing_and_detach(self):
        before = {**self.before, 'filesystem': 'apfs', 'container': 'disk43', 'capacityBytes': 128 * 1024**3}
        volumes = plistlib.dumps({'Containers': [{'Volumes': [{'APFSVolumeUUID': 'original'}, {'APFSVolumeUUID': 'other'}]}]})
        with patch.object(module, 'inspect', return_value=before), patch.object(module, 'run', return_value=volumes) as run:
            result = module.compact(self.settings)
        self.assertEqual(result['status'], 'failed')
        self.assertEqual(run.call_count, 1)

    def test_failed_capacity_restoration_cannot_reattach_or_claim_release(self):
        before = {**self.before, 'filesystem': 'apfs', 'container': 'disk43', 'capacityBytes': 128 * 1024**3}
        identity = type('Identity', (), {'st_dev': 1, 'st_ino': 2})()
        volumes = plistlib.dumps({'Containers': [{'Volumes': [{'APFSVolumeUUID': 'original'}]}]})
        with patch.object(module, 'inspect', return_value=before), patch.object(
            module, 'run', side_effect=[volumes, b'', b'', b'', b'', subprocess.CalledProcessError(1, 'grow')]
        ) as run, patch.object(module, 'volume'), patch.object(module.Path, 'lstat', return_value=identity):
            with self.assertRaises(subprocess.CalledProcessError):
                module.compact(self.settings)
        self.assertNotIn('attach', str(run.call_args_list))

    def test_original_capacity_must_be_restored_before_safe_release(self):
        before = {**self.before, 'capacityBytes': 128 * 1024**3}
        identity = type('Identity', (), {'st_dev': 1, 'st_ino': 2})()
        with patch.object(module, 'inspect', side_effect=[before, {**before, 'capacityBytes': 16 * 1024**3}]), patch.object(
            module, 'run'
        ), patch.object(module, 'volume'), patch.object(module.Path, 'lstat', return_value=identity):
            with self.assertRaisesRegex(ValueError, 'capacity was not restored'):
                module.compact(self.settings)

    def test_inspection_measures_bands_and_native_volume_without_legacy_keys(self):
        import plistlib
        with tempfile.TemporaryDirectory() as temp:
            backing = Path(temp).resolve()
            image = backing / 'fleet.sparsebundle'
            (image / 'bands').mkdir(parents=True)
            (image / 'bands/0').write_bytes(b'x' * 1024)
            (image / 'Info.plist').write_bytes(plistlib.dumps({'size': 512 * 1024**2}))
            settings = {**self.settings, 'backingVolume': {'mountPoint': str(backing), 'volumeUuid': 'backing'}}
            native = {'DeviceIdentifier': 'disk42s1', 'GlobalPermissionsEnabled': True}
            image_list = plistlib.dumps({'images': [{'image-type': 'sparse bundle disk image',
                'image-path': str(image), 'system-entities': [
                    {'dev-entry': '/dev/disk42'}, {'mount-point': settings['mountPoint']}]}]})
            with patch.object(module, 'volume', return_value=native), patch.object(module, 'run', return_value=image_list), patch.object(
                module.os, 'statvfs', return_value=os.statvfs(backing)
            ):
                result = module.inspect(settings)
            self.assertGreater(result['allocatedBytes'], 0)
            self.assertEqual(result['imageIdentity'], [image.stat().st_dev, image.stat().st_ino])


if __name__ == '__main__':
    unittest.main()
