"""Reclaim an idle Fleet work image after its coordinator grants exclusivity.

Ethan's self-pruning request includes the outer image's physical allocation.
Normal per-job cleanup owns files; hdiutil owns unused image bands. The caller
must retain its reservation until this helper verifies the original mount.
"""
from __future__ import annotations

import json
import os
from pathlib import Path
import plistlib
import re
import signal
import shutil
import stat
import subprocess
import sys


def run(*arguments: str, timeout: int = 30) -> bytes:
    return subprocess.run(arguments, check=True, capture_output=True, timeout=timeout).stdout


def volume(path: str, expected_uuid: str) -> dict:
    info = plistlib.loads(run('/usr/sbin/diskutil', 'info', '-plist', path))
    if info.get('VolumeUUID') != expected_uuid or info.get('MountPoint') != path or not info.get('Writable'):
        raise ValueError('The configured writable volume identity does not match.')
    if str(Path(path).resolve()) != path:
        raise ValueError('The volume path must not contain symlinks.')
    return info


def inspect(settings: dict) -> dict:
    mount = settings['mountPoint']
    mounted = volume(mount, settings['volumeUuid'])
    if type(mounted.get('GlobalPermissionsEnabled')) is not bool:
        raise ValueError('The work volume ownership setting cannot be verified.')
    backing = settings['backingVolume']
    volume(backing['mountPoint'], backing['volumeUuid'])
    images = plistlib.loads(run('/usr/bin/hdiutil', 'info', '-plist'))['images']
    matches = [item for item in images if any(
        entry.get('mount-point') == mount for entry in item.get('system-entities', [])
    )]
    if len(matches) != 1 or matches[0].get('image-type') != 'sparse bundle disk image':
        raise ValueError('The work volume must belong to one attached sparse bundle.')
    image = Path(matches[0]['image-path'])
    image.relative_to(Path(backing['mountPoint']))
    image_stat = image.lstat()
    if image.resolve() != image or not stat.S_ISDIR(image_stat.st_mode):
        raise ValueError('The image must be an ordinary directory on the configured backing volume.')
    metadata = image / 'Info.plist'
    metadata_stat = metadata.lstat()
    if not stat.S_ISREG(metadata_stat.st_mode) or metadata_stat.st_size > 1024 * 1024:
        raise ValueError('The original image capacity cannot be safely read.')
    capacity = plistlib.loads(metadata.read_bytes()).get('size')
    if type(capacity) is not int or capacity <= 0:
        raise ValueError('The original image capacity is invalid.')
    if [entry['mount-point'] for entry in matches[0]['system-entities'] if 'mount-point' in entry] != [mount]:
        raise ValueError('The image also contains another mounted filesystem.')
    device = matches[0]['system-entities'][0]['dev-entry']
    if not re.fullmatch(r'/dev/disk[0-9]+', device):
        raise ValueError('The attached image device is not identifiable.')
    allocated = 0
    bands = image / 'bands'
    if not stat.S_ISDIR(bands.lstat().st_mode):
        raise ValueError('The image bands must be an ordinary directory.')
    for band in bands.iterdir():
        info = band.lstat()
        if not stat.S_ISREG(info.st_mode):
            raise ValueError('The image contains an unexpected band entry.')
        allocated += info.st_blocks * 512
    space = os.statvfs(mount)
    return {'image': str(image), 'device': device, 'allocatedBytes': allocated,
            'imageIdentity': [image_stat.st_dev, image_stat.st_ino],
            'capacityBytes': capacity, 'filesystem': mounted.get('FilesystemType'),
            'container': mounted.get('APFSContainerReference'),
            'ownersEnabled': mounted['GlobalPermissionsEnabled'],
            'volumeUsedBytes': (space.f_blocks - space.f_bfree) * space.f_frsize,
            'mountPoint': mount}


def idle_runtime(settings: dict) -> tuple[str, str, str] | None:
    """Only the worker's configured Colima profile may need a brief restart.

    Its virtiofs share pins an otherwise idle image. Never pause running
    containers, Kubernetes, a remote Docker endpoint or an unrelated profile.
    """
    context = settings.get('dockerContext', '')
    match = re.fullmatch(r'colima-([a-zA-Z0-9][a-zA-Z0-9_-]*)', context)
    if not match:
        return None
    search = os.pathsep.join([*settings.get('pathPrepend', []), os.environ.get('PATH', '')])
    colima, docker = shutil.which('colima', path=search), shutil.which('docker', path=search)
    if not colima or not docker:
        raise ValueError('The configured Colima runtime tools are unavailable.')
    profile = match[1]
    profiles = [json.loads(line) for line in run(colima, 'list', '--json').splitlines() if line.strip()]
    matches = [item for item in profiles if item.get('name') == profile]
    if len(matches) != 1:
        raise ValueError('The configured Colima profile cannot be verified.')
    if matches[0].get('status') == 'Stopped':
        return None
    if matches[0].get('status') != 'Running':
        raise ValueError('The configured Colima profile is not ready.')
    status = json.loads(run(colima, 'status', '--profile', profile, '--json'))
    endpoint = run(docker, 'context', 'inspect', '--format', '{{.Endpoints.docker.Host}}', context).decode().strip()
    if status.get('runtime') != 'docker' or status.get('kubernetes') or endpoint != status.get('docker_socket'):
        raise ValueError('The configured runtime is not an isolated Docker profile.')
    if run(docker, '--context', context, 'ps', '-aq').strip():
        raise ValueError('The configured runtime has retained or active containers; defer maintenance.')
    return colima, docker, profile


def compact(settings: dict) -> dict:
    before = inspect(settings)
    detached = False
    restore_capacity = False
    resume_runtime = False
    runtime = None
    failure = None
    try:
        if before.get('filesystem') == 'apfs':
            container = before['container']
            if not isinstance(container, str) or not re.fullmatch(r'disk[0-9]+', container):
                raise ValueError('The work image APFS container cannot be verified.')
            containers = plistlib.loads(run('/usr/sbin/diskutil', 'apfs', 'list', '-plist', container)).get('Containers', [])
            volumes = containers[0].get('Volumes', []) if len(containers) == 1 else []
            if len(volumes) != 1 or volumes[0].get('APFSVolumeUUID') != settings['volumeUuid']:
                raise ValueError('Packing requires a dedicated single-volume work image.')
            # Check platform support before pausing anything or detaching.
            run('/usr/sbin/diskutil', 'image', 'resize')
        runtime = idle_runtime(settings)
        if runtime:
            resume_runtime = True
            run(runtime[0], 'stop', '--profile', runtime[2], timeout=120)
        # Normal detach refuses active readers. Never force a worker off its disk.
        run('/usr/bin/hdiutil', 'detach', before['device'], timeout=60)
        detached = True
        volume(settings['backingVolume']['mountPoint'], settings['backingVolume']['volumeUuid'])
        current = Path(before['image']).lstat()
        if [current.st_dev, current.st_ino] != before['imageIdentity']:
            raise ValueError('The backing image changed identity.')
        if before.get('filesystem') == 'apfs':
            # Compact alone cannot remove partially used bands. Native APFS
            # resize packs live blocks into the minimum supported space. The
            # original logical capacity is restored before any client returns.
            restore_capacity = True
            run('/usr/sbin/diskutil', 'image', 'resize', '--size', 'min', before['image'], timeout=3600)
        run('/usr/bin/hdiutil', 'compact', before['image'], timeout=900)
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        detail = getattr(error, 'stderr', b'') or b''
        if isinstance(detail, bytes):
            detail = detail.decode('utf-8', errors='replace')
        failure = {'type': type(error).__name__, 'message': str(error), 'detail': detail[-2000:]}
    finally:
        if detached:
            # A failed compact still needs the original disk restored before
            # the coordinator may return the worker to its clients.
            volume(settings['backingVolume']['mountPoint'], settings['backingVolume']['volumeUuid'])
            original = Path(before['image']).lstat()
            if [original.st_dev, original.st_ino] != before['imageIdentity']:
                raise ValueError('The original image cannot be safely reattached.')
            if restore_capacity:
                run('/usr/sbin/diskutil', 'image', 'resize', '--size',
                    str(before['capacityBytes']), before['image'], timeout=3600)
                if plistlib.loads((Path(before['image']) / 'Info.plist').read_bytes()).get('size') != before['capacityBytes']:
                    raise ValueError('The original image capacity cannot be verified before remounting.')
            run('/usr/bin/hdiutil', 'attach', '-nobrowse', '-mountpoint',
                settings['mountPoint'], '-owners', 'on' if before['ownersEnabled'] else 'off',
                before['image'], timeout=120)
        if resume_runtime:
            run(runtime[0], 'start', '--profile', runtime[2], timeout=180)
            run(runtime[1], '--context', settings['dockerContext'], 'info', '--format', '{{.ServerVersion}}')
    after = inspect(settings)
    if after['image'] != before['image'] or after['imageIdentity'] != before['imageIdentity']:
        raise ValueError('The reattached image changed identity.')
    if after['ownersEnabled'] != before['ownersEnabled']:
        raise ValueError('The reattached volume ownership setting changed.')
    if after.get('capacityBytes') != before.get('capacityBytes'):
        raise ValueError('The original work image capacity was not restored.')
    return {'status': 'failed' if failure else 'compacted', 'error': failure,
            'mounted': True, 'packed': restore_capacity, 'before': before, 'after': after,
            'reclaimedBytes': max(0, before['allocatedBytes'] - after['allocatedBytes'])}


def main() -> None:
    mode, settings_json = sys.argv[1:]
    settings = json.loads(settings_json)
    os.environ['PATH'] = os.pathsep.join([*settings.get('pathPrepend', []), os.environ.get('PATH', '')])
    if mode not in ('inspect', 'compact'):
        raise ValueError('Expected inspect or compact.')
    # An SSH disconnect must not strand a deliberately detached image. The
    # coordinator retains the claim if it cannot receive a verified result.
    signal.signal(signal.SIGHUP, signal.SIG_IGN)
    result = inspect(settings) if mode == 'inspect' else compact(settings)
    print(json.dumps(result), flush=True)


if __name__ == '__main__':
    main()
