// Runs the real read-only status script with slow/failing disk counters. A
// storage inventory must not hide locks/results or leave its own scan alive.
// — GPT-6.1 Sol
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fetchStatus } from '../src/run/remoteChecks.ts';
import { shellQuote } from '../src/transport/shellQuote.ts';
import { testEnvironment, testMachine, writeFiles } from './helpers/fixtures.ts';

test('status reports measured storage and recent results without modifying evidence', async () => {
  const f = testEnvironment();
  try {
    const job = '20261201-120000-fixture-job-123456';
    const result = 'reason=completed\nexit_code=0\nstarted=1\nended=2\n';
    writeFiles(f.remoteRoot, { [`jobs/${job}/result`]: result, 'cache/deps/value': 'cached' });
    const status = await fetchStatus(f.transport, testMachine());
    assert.equal(status.storageInventoryComplete, true);
    assert.equal(status.lock.state, 'free');
    assert.ok((status.jobsKiB ?? 0) > 0);
    assert.ok((status.caches.find((cache) => cache.name === 'deps')?.kib ?? 0) > 0);
    assert.equal(status.jobs[0]?.jobId, job);
    assert.equal(readFileSync(join(f.remoteRoot, 'jobs', job, 'result'), 'utf8'), result);
  } finally { f.cleanup(); }
});

test('one bounded storage budget preserves lock/results, stops its scan and skips later scans', { timeout: 12000 }, async () => {
  const f = testEnvironment();
  const neighbour = spawn('/usr/bin/python3', ['-c', 'import time; time.sleep(60)']);
  try {
    const job = '20261201-120000-fixture-job-123456';
    writeFiles(f.remoteRoot, {
      [`jobs/${job}/result`]: 'reason=completed\nexit_code=0\nstarted=1\nended=2\n',
      [`locks/shared/${job}/owner`]: `job_id=${job}\nsupervisor_pid=99999999\nsupervisor_start=gone\njob_pgid=99999999\n`,
      'cache/a/value': 'a', 'cache/b/value': 'b',
    });
    const scanPid = join(f.root, 'scan.pid');
    const scanCalls = join(f.root, 'scan.calls');
    fakeDu(f, `printf '%s\\n' "$2" >> ${shellQuote(scanCalls)}\ncase "$2" in\n */jobs) printf '12\\t%s\\n' "$2";;\n *) echo $$ > ${shellQuote(scanPid)}; exec /usr/bin/python3 -c 'import time; time.sleep(60)';;\nesac\n`);
    const start = Date.now();
    const status = await fetchStatus(f.transport, testMachine());
    assert.ok(Date.now() - start < 10000, 'optional inventory must not consume the 45-second transport deadline');
    assert.equal(status.storageInventoryComplete, false);
    assert.equal(status.jobsKiB, 12);
    assert.deepEqual(status.caches, []);
    const lock = status.sharedLocks?.[0];
    if (lock?.state !== 'stale') assert.fail('the original stale owner must remain visible');
    assert.equal(lock.jobId, job);
    assert.equal(status.jobs[0]?.jobId, job);
    assert.equal(readFileSync(scanCalls, 'utf8').trim().split('\n').length, 2);
    const pid = Number(readFileSync(scanPid, 'utf8').trim());
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
    assert.equal(neighbour.exitCode, null);
    assert.ok(existsSync(join(f.remoteRoot, 'locks/shared', job, 'owner')));
  } finally {
    neighbour.kill('SIGKILL');
    await new Promise<void>((resolve) => { if (neighbour.exitCode !== null || neighbour.signalCode !== null) resolve(); else neighbour.once('close', () => resolve()); });
    f.cleanup();
  }
});

test('failed and malformed du totals remain unknown while other completed sizes survive', async () => {
  const f = testEnvironment();
  try {
    writeFiles(f.remoteRoot, { 'jobs/placeholder': '', 'cache/bad/value': '', 'cache/good/value': '', 'cache/malformed/value': '' });
    fakeDu(f, 'case "$2" in\n */bad) printf "999\\tbad\\n"; exit 1;;\n */malformed) printf "unknown\\tmalformed\\n";;\n *) printf "12\\t%s\\n" "$2";;\nesac\n');
    const status = await fetchStatus(f.transport, testMachine());
    assert.equal(status.storageInventoryComplete, false);
    assert.equal(status.jobsKiB, 12);
    assert.deepEqual(status.caches, [{ name: 'good', kib: 12 }]);
  } finally { f.cleanup(); }
});

/** Overrides only this disposable transport's disk counter. — GPT-6.1 Sol */
function fakeDu(f: ReturnType<typeof testEnvironment>, body: string): void {
  const bin = join(f.root, 'fake-bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'du'), '#!/bin/sh\n' + body);
  chmodSync(join(bin, 'du'), 0o700);
  const start = f.transport.start.bind(f.transport);
  f.transport.start = (command) => start(`PATH=${shellQuote(bin + ':/usr/bin:/bin:/usr/sbin:/sbin')} ${command}`);
}
