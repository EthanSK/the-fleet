// Exercise the canonical temporary-path primitive and exact supervisor cleanup,
// including interrupted jobs and retained finalizer recovery. — GPT-6.1 Sol
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadProject, registerProject } from '../src/registry.ts';
import { runControl } from '../src/run/remoteChecks.ts';
import { Interrupts, runProfile } from '../src/run/runJob.ts';
import { testEnvironment, testMachine, waitUntil, writeFiles } from './helpers/fixtures.ts';

test('short temporary ownership refuses collisions, symlinks and changed markers; cleanup is retryable', () => {
  const source = readFileSync(new URL('../remote/job_tmp.py', import.meta.url), 'utf8');
  const result = spawnSync('python3', ['-B', '-c', source + PYTHON_CASES], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Ran 8 tests/);
});

for (const end of ['completed', 'cancelled', 'timeout', 'disconnected', 'finalizer-failed'] as const) {
  test(`isolated temporary files share finalizer identity and clean after ${end}`, { timeout: 30000 }, async () => {
    const f = testEnvironment();
    const machine = testMachine();
    const source = join(f.root, 'source');
    writeFiles(source, { 'run.sh': `set -e\nprintf '%s' "$TMPDIR" > tmp.txt\necho "TMP=$TMPDIR"\necho sentinel > "$TMPDIR/sentinel"\necho started > "$FLEET_RUNNER_JOB_DIR/started"\necho tests 1\n${end === 'completed' || end === 'finalizer-failed' ? '' : end === 'disconnected' ? 'sleep 1' : 'while :; do sleep 0.1; done'}\n` });
    const manifest = join(f.root, 'project.json');
    writeFileSync(manifest, JSON.stringify({ schemaVersion: 1, id: 'tmp-fixture', sourceRoot: source, sync: { include: ['run.sh'] }, profiles: { test: {
      description: 'Isolated temporary lifecycle', kind: 'test', argv: ['bash', 'run.sh'], isolatedTmp: true,
      timeoutMinutes: end === 'timeout' ? 0.05 : 0.3, artifacts: ['tmp.txt', 'finalized.txt'],
      finalizer: { argv: ['bash', '-c', `set -e; test "$(cat tmp.txt)" = "$TMPDIR"; test -f "$TMPDIR/sentinel"; ${end === 'finalizer-failed' ? 'test -f "$FLEET_RUNNER_JOB_DIR/allow-finalizer"; ' : ''}echo finalized > finalized.txt`], timeoutSeconds: 3 },
      success: { minTestCount: { pattern: 'tests (\\d+)', min: 1 } },
    } } }));
    registerProject(f.paths, manifest, undefined, false);
    const interrupts = new Interrupts();
    const pending = runProfile({ paths: f.paths, project: loadProject(f.paths, 'tmp-fixture'), profileName: 'test', machine,
      transport: f.transport, sourceRoot: source, extraArgs: [], ignoreHeavyProcesses: false, interrupts,
      io: { stdout: f.stdout, stderr: f.stderr, status() {} } });
    try {
      if (end === 'cancelled' || end === 'disconnected') {
        assert.equal(await waitUntil(() => /tests 1/.test(f.stdout.text), 10000), true, f.stderr.text);
        if (end === 'cancelled') interrupts.trigger();
        else f.transport.started.find((process) => process.stdin.writable)?.stdin.end();
      }
      const run = await pending;
      const record = join(f.remoteRoot, 'jobs', run.receipt.jobId);
      assert.notEqual(run.receipt.timing.remoteStartedAt, null, JSON.stringify(run.receipt) + f.stderr.text + (existsSync(join(record, 'supervisor.log')) ? readFileSync(join(record, 'supervisor.log'), 'utf8') : ''));
      const temporary = /^TMP=(.+)$/m.exec(readFileSync(join(record, 'stdout.log'), 'utf8'))?.[1];
      if (!temporary) assert.fail('job must record its actual temporary path');
      if (end === 'finalizer-failed') {
        assert.equal(run.receipt.remote.lockReleased, false);
        assert.equal(existsSync(join(temporary, 'sentinel')), true);
        writeFileSync(join(record, 'allow-finalizer'), '');
        assert.equal((await runControl(f.transport, machine, 'clear-stale', run.receipt.jobId)).result, 'cleared');
      } else {
        assert.equal(run.receipt.remote.reason, end === 'disconnected' ? 'completed' : end);
        assert.equal(run.receipt.remote.lockReleased, true);
      }
      assert.equal(existsSync(temporary), false);
      if (process.platform === 'linux') assert.equal(existsSync(temporary.replace(/\/$/, '') + '.owner'), false);
      assert.equal(existsSync(join(record, 'src')), false);
      assert.match(readFileSync(join(record, 'finalizer.result'), 'utf8'), /exit_code=0\ntimeout=0\nstuck=0/);
    } finally {
      interrupts.trigger();
      await pending.catch(() => {});
      f.cleanup();
    }
  });
}

const PYTHON_CASES = String.raw`
import shutil
import tempfile
import unittest
from unittest.mock import patch

class JobTmpTests(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp()).resolve()
        self.job = self.root / ('long-' * 25) / 'jobs' / 'tmp-fixture'
        self.job.mkdir(parents=True)
        (self.job / '.fleet-job').write_text('unique-nonce')
        self.open = os.open
        self.platform = patch.object(sys, 'platform', 'linux')
        self.platform.start()
        # macOS /tmp is a native symlink; simulate Linux's real directory only
        # for this primitive test, never for production path validation.
        self.root_open = patch.object(os, 'open', side_effect=lambda path, *a, **kw: self.open(os.path.realpath('/tmp') if path == '/tmp' else path, *a, **kw))
        self.root_open.start()

    def tearDown(self):
        clean_job_tmp(self.job)
        self.root_open.stop()
        self.platform.stop()
        shutil.rmtree(self.root)

    def test_roundtrip_and_neighbour(self):
        (self.job / '.fleet-job').write_text('')
        path = prepare_job_tmp(self.job)
        other = self.job.parent / 'neighbour'; other.mkdir(); (other / '.fleet-job').write_text('neighbour')
        peer = prepare_job_tmp(other)
        try:
            self.assertNotEqual(path, peer)
            self.assertLess(len((path + 'org.chromium.Chromium.ABC123/SingletonSocket').encode()), 108)
            self.assertEqual(path, resolve_job_tmp(self.job))
            self.assertEqual(path, prepare_job_tmp(self.job))
            sentinel = self.root / 'sentinel'; sentinel.write_text('safe')
            (Path(path) / 'symlink').symlink_to(sentinel)
            readonly = Path(path) / 'readonly'; readonly.mkdir(); (readonly / 'file').write_text('temporary'); readonly.chmod(0o500)
            clean_job_tmp(self.job); clean_job_tmp(self.job)
            self.assertTrue(Path(peer).is_dir())
            self.assertEqual(sentinel.read_text(), 'safe')
        finally: clean_job_tmp(other)

    def test_owner_without_directory_recovers(self):
        path = Path(prepare_job_tmp(self.job)); path.rmdir()
        self.assertEqual(str(path) + '/', resolve_job_tmp(self.job))
        path.rmdir(); clean_job_tmp(self.job)
        self.assertFalse(path.with_suffix('.owner').exists())

    def test_unmarked_collision_refused(self):
        path = Path(prepare_job_tmp(self.job)); owner = Path(str(path) + '.owner'); saved = owner.read_bytes(); owner.unlink()
        try:
            for fn in [prepare_job_tmp, resolve_job_tmp, clean_job_tmp]:
                with self.assertRaises(ValueError): fn(self.job)
            self.assertTrue(path.is_dir())
        finally: owner.write_bytes(saved); owner.chmod(0o600)

    def test_foreign_owner_refused(self):
        path = Path(prepare_job_tmp(self.job)); owner = Path(str(path) + '.owner'); saved = owner.read_text(); value=json.loads(saved); value['inode']+=1; owner.write_text(json.dumps(value))
        try:
            for fn in [prepare_job_tmp, resolve_job_tmp, clean_job_tmp]:
                with self.assertRaises(ValueError): fn(self.job)
        finally: owner.write_text(saved)

    def test_replaced_directory_symlink_refused(self):
        path = Path(prepare_job_tmp(self.job)); path.rmdir(); path.symlink_to(self.root, target_is_directory=True)
        try:
            for fn in [prepare_job_tmp, resolve_job_tmp, clean_job_tmp]:
                with self.assertRaises(OSError): fn(self.job)
            self.assertTrue(self.root.is_dir())
        finally: path.unlink()

    def test_replaced_job_marker_refused(self):
        prepare_job_tmp(self.job)
        marker=self.job / '.fleet-job'; saved=self.job / 'original-marker'; marker.rename(saved); marker.write_text('replacement')
        try:
            for fn in [prepare_job_tmp, resolve_job_tmp, clean_job_tmp]:
                with self.assertRaises(ValueError): fn(self.job)
        finally: marker.unlink(); saved.rename(marker)

    def test_job_marker_symlink_refused(self):
        marker=self.job / '.fleet-job'; marker.unlink(); saved=self.root / 'marker'; saved.write_text('foreign'); marker.symlink_to(saved)
        try:
            with self.assertRaises(OSError): prepare_job_tmp(self.job)
        finally: marker.unlink(); marker.write_text('unique-nonce')

    def test_legacy_and_macos_unchanged(self):
        self.assertEqual(resolve_job_tmp(self.job), str(self.job / 'tmp') + '/')
        clean_job_tmp(self.job)
        with patch.object(sys, 'platform', 'darwin'):
            self.assertEqual(prepare_job_tmp(self.job), str(self.job / 'tmp') + '/')
            clean_job_tmp(self.job)
            self.assertTrue((self.job / 'tmp').is_dir())

unittest.main()
`;
