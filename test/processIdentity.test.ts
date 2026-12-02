// Qualify the shared kernel-identity primitive and the exact supervisor's
// cancellation/finalizer path, including Linux ps clock drift and legacy owners.
// — GPT-6.1 Sol
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadProject, registerProject } from '../src/registry.ts';
import { runControl, fetchStatus } from '../src/run/remoteChecks.ts';
import { Interrupts, runProfile, type RunRequest } from '../src/run/runJob.ts';
import { shellQuote } from '../src/transport/shellQuote.ts';
import { testEnvironment, testMachine, waitUntil, writeFiles } from './helpers/fixtures.ts';

test('shared Python identity handles kernel ticks, boot changes, malformed records and legacy formats', () => {
  const source = readFileSync(new URL('../remote/process_identity.py', import.meta.url), 'utf8');
  const result = spawnSync('python3', ['-B', '-c', source + PYTHON_CASES], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stderr, /Ran 7 tests/);
});

test('native process identity agrees with its platform and rejects an exited PID', () => {
  const source = readFileSync(new URL('../remote/process_identity.py', import.meta.url), 'utf8');
  execFileSync('python3', ['-B', '-c', source + '\nimport os\nidentity = process_start_identity(os.getpid())\nassert identity\nassert process_identity_matches(os.getpid(), identity)\nassert identity.startswith("linux:") == (sys.platform == "linux")\nassert not process_identity_matches(999999999, identity)\n']);
});

test('exact supervisor cancellation and finalization preserve a live neighbour', { timeout: 45000 }, async () => {
  const f = testEnvironment();
  const machine = testMachine({ limits: { ...testMachine().limits, maxConcurrentJobs: 2 } });
  const bin = join(f.root, 'identity-tools');
  mkdirSync(bin);
  if (process.platform === 'linux') {
    // Synthetic clock drift, not a real clock change. Other ps operations
    // still inspect the actual fixture processes. — GPT-6.1 Sol
    const counter = join(f.root, 'ps-start-count');
    writeFileSync(join(bin, 'ps'), `#!/bin/sh\nif [ "$1 $2" = '-o lstart=' ]; then\n n=0; [ ! -f ${shellQuote(counter)} ] || n=$(cat ${shellQuote(counter)}); n=$((n + 1)); echo "$n" > ${shellQuote(counter)}\n printf 'Wed Dec  2 22:08:%s 2026\\n' "$n"; exit 0\nfi\nexec /bin/ps "$@"\n`, { mode: 0o755 });
    const start = f.transport.start.bind(f.transport);
    f.transport.start = (command) => start(`PATH=${shellQuote(bin + ':/usr/bin:/bin:/usr/sbin:/sbin')} ${command}`);
  }
  function request(id: string): RunRequest {
    const source = join(f.root, id);
    writeFiles(source, { 'run.sh': 'echo tests 1; echo started > "$GATE/started-$LABEL"; while [ ! -f "$GATE/release-$LABEL" ]; do sleep 0.1; done; echo done > report.txt\n' });
    const manifest = join(f.root, id + '.json');
    writeFileSync(manifest, JSON.stringify({ schemaVersion: 1, id, sourceRoot: source, sync: { include: ['run.sh'] }, profiles: { test: {
      description: id, kind: 'test', argv: ['bash', 'run.sh'], timeoutMinutes: 0.5,
      env: { GATE: f.root, LABEL: id }, artifacts: ['report.txt'],
      finalizer: { argv: ['bash', '-c', 'echo finalized > report.txt'], timeoutSeconds: 5 },
      success: { minTestCount: { pattern: 'tests (\\d+)', min: 1 } },
    } } }));
    registerProject(f.paths, manifest, undefined, false);
    return { paths: f.paths, project: loadProject(f.paths, id), profileName: 'test', machine,
      transport: f.transport, sourceRoot: source, extraArgs: [], ignoreHeavyProcesses: false,
      interrupts: new Interrupts(), io: { stdout: f.stdout, stderr: f.stderr, status() {} } };
  }
  const cancelledRequest = request('identity-cancel');
  const neighbourRequest = request('identity-neighbour');
  let cancelled: ReturnType<typeof runProfile> | undefined;
  let neighbour: ReturnType<typeof runProfile> | undefined;
  try {
    cancelled = runProfile(cancelledRequest);
    assert.equal(await waitUntil(() => existsSync(join(f.root, 'started-identity-cancel')), 12000), true);
    neighbour = runProfile(neighbourRequest);
    assert.equal(await waitUntil(() => existsSync(join(f.root, 'started-identity-neighbour')), 12000), true);
    const before = await fetchStatus(f.transport, machine);
    assert.equal(before.sharedLocks?.length, 2);
    const selected = before.sharedLocks?.find((lock) => lock.state === 'busy' && lock.label === 'identity-cancel/test');
    if (selected?.state !== 'busy') assert.fail('fixture supervisor must be verified busy');
    assert.equal(selected.orphaned, false);
    assert.equal((await runControl(f.transport, machine, 'cancel', selected.jobId)).result, 'cancel-requested');
    const stopped = await cancelled;
    assert.equal(stopped.receipt.remote.reason, 'cancelled');
    assert.equal(stopped.receipt.outcome, 'cancelled');
    assert.equal(stopped.receipt.remote.lockReleased, true);
    assert.equal(stopped.receipt.remote.processesRemaining, false);
    assert.equal(readFileSync(join(stopped.receiptPath, '..', 'artifacts/report.txt'), 'utf8'), 'finalized\n');
    const record = join(f.remoteRoot, 'jobs', stopped.receipt.jobId);
    const owner = readFileSync(join(record, 'finalizer.owner'), 'utf8');
    assert.equal(owner.includes('job_start=linux:'), process.platform === 'linux');
    assert.match(readFileSync(join(record, 'finalizer.result'), 'utf8'), /exit_code=0\ntimeout=0\nstuck=0/);
    assert.equal(existsSync(join(record, 'src')), false);
    const after = await fetchStatus(f.transport, machine);
    assert.equal(after.sharedLocks?.length, 1);
    writeFileSync(join(f.root, 'release-identity-neighbour'), '');
    const completed = await neighbour;
    assert.equal(completed.receipt.outcome, 'passed');
    assert.equal(completed.receipt.remote.lockReleased, true);
  } finally {
    writeFileSync(join(f.root, 'release-identity-neighbour'), '');
    cancelledRequest.interrupts?.trigger(); neighbourRequest.interrupts?.trigger();
    await Promise.allSettled([cancelled, neighbour]);
    f.cleanup();
  }
});

const PYTHON_CASES = String.raw`
import unittest
from unittest.mock import patch
from types import SimpleNamespace

class IdentityTests(unittest.TestCase):
    def setUp(self):
        self.boot = '11111111-2222-3333-4444-555555555555'
        self.stat = '123 (odd ) name (x)' + chr(10) + ') S ' + ' '.join(str(n) for n in range(4, 22)) + ' 251788 0 0'
        def read(path, *args, **kwargs):
            if str(path) == '/proc/123/stat': return self.stat
            if str(path) == '/proc/sys/kernel/random/boot_id': return self.boot
            raise FileNotFoundError()
        self.addCleanup(patch.stopall)
        patch.object(sys, 'platform', 'linux').start()
        patch.object(Path, 'read_text', read).start()
        self.ps = patch.object(subprocess, 'run', return_value=SimpleNamespace(returncode=0, stdout='Wed Dec  2 22:08:08 2026')).start()

    def test_kernel_identity_ignores_ps_drift(self):
        identity = process_start_identity(123)
        self.ps.return_value.stdout = 'Wed Dec  2 22:08:21 2026'
        self.assertEqual(identity, 'linux:' + self.boot + ':251788')
        self.assertTrue(process_identity_matches(123, identity))
        self.ps.assert_not_called()

    def test_reused_pid_changes_identity(self):
        identity = process_start_identity(123)
        self.stat = self.stat.replace('251788', '251789')
        self.assertFalse(process_identity_matches(123, identity))

    def test_new_boot_changes_identity(self):
        identity = process_start_identity(123)
        self.boot = 'aaaaaaaa-2222-3333-4444-555555555555'
        self.assertFalse(process_identity_matches(123, identity))

    def test_malformed_or_missing_proc_stays_unverified(self):
        for value in ['123 (x) S 1', '124 (x) S ' + '0 ' * 25, 'malformed']:
            self.stat = value
            self.assertEqual(process_start_identity(123), '')
        self.assertEqual(process_start_identity(999999), '')
        self.assertFalse(process_identity_matches(123, ''))

    def test_invalid_boot_stays_unverified(self):
        self.boot = 'invalid boot'
        self.assertEqual(process_start_identity(123), '')

    def test_legacy_records_keep_their_original_comparison(self):
        self.assertTrue(process_identity_matches(123, 'Wed Dec  2 22:08:08 2026'))
        self.assertFalse(process_identity_matches(123, 'Wed Dec 2 22:08:07 2026'))

    def test_macos_format_is_unchanged(self):
        with patch.object(sys, 'platform', 'darwin'):
            self.assertEqual(process_start_identity(123), 'Wed Dec 2 22:08:08 2026')

unittest.main(argv=['process-identity'], verbosity=2)
`;
