// Isolated filesystem and public CLI checks for explicit artifact allowances.
// No real worker or private configuration is used. — GPT-6.1 Sol
import assert from 'node:assert/strict';
import { existsSync, linkSync, readFileSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { join } from 'node:path';
import { test } from 'node:test';
import { main } from '../src/cli/main.ts';
import { controlCommand } from '../src/remote/remoteScripts.ts';
import { runControl } from '../src/run/remoteChecks.ts';
import { temporaryDirectory, testEnvironment, testMachine, waitUntil, writeFiles } from './helpers/fixtures.ts';

test('artifact allowance preserves original bytes, audits each increase and repeats idempotently', () => {
  const env = temporaryDirectory();
  try {
    const job = join(env.path, 'jobs', 'finished-job');
    writeFiles(job, { '.fleet-job': '', 'meta/max-artifact-kb': '1024\n' });
    for (const allowance of ['4', '4', '8']) execFileSync('python3', ['-B', helper, job, allowance]);
    assert.equal(readFileSync(join(job, 'meta/max-artifact-kb.original'), 'utf8'), '1024\n');
    assert.equal(readFileSync(join(job, 'meta/max-artifact-kb'), 'utf8'), '8192\n');
    const audit = readFileSync(join(job, 'meta/artifact-allowances.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
    assert.deepEqual(audit.map(row => [row.originalMaxArtifactKiB, row.previousMaxArtifactKiB, row.requestedMaxArtifactKiB]),
      [[1024, 1024, 4096], [1024, 4096, 8192]]);
    assert.equal(audit.every(row => row.jobId === 'finished-job' && Number.isInteger(row.markerInode)), true);
    assert.notEqual(spawnSync('python3', ['-B', helper, job, '2']).status, 0);
    assert.equal(readFileSync(join(job, 'meta/max-artifact-kb'), 'utf8'), '8192\n');
  } finally { env.cleanup(); }
});

for (const unsafe of ['budget', 'original', 'audit', 'linked-audit', 'incomplete-audit', 'pending', 'archive', 'marker'] as const) {
  test(`artifact allowance refuses unsafe ${unsafe} without changing the bound or external target`, () => {
    const env = temporaryDirectory();
    try {
      const job = join(env.path, 'jobs', 'finished-job');
      const outside = join(env.path, 'outside');
      writeFileSync(outside, '1024\n');
      writeFiles(job, { '.fleet-job': '', 'meta/max-artifact-kb': '1024\n' });
      if (unsafe === 'linked-audit') linkSync(outside, join(job, 'meta/artifact-allowances.jsonl'));
      else if (unsafe === 'incomplete-audit') writeFiles(job, { 'meta/artifact-allowances.jsonl': '{"requestedMaxArtifactKiB":' });
      else if (unsafe === 'pending' || unsafe === 'archive') writeFiles(job, { [unsafe === 'pending' ? 'artifacts.pending' : 'artifacts.tar']: '' });
      else {
        const target = { budget: 'meta/max-artifact-kb', original: 'meta/max-artifact-kb.original', audit: 'meta/artifact-allowances.jsonl', marker: '.fleet-job' }[unsafe];
        if (unsafe === 'budget' || unsafe === 'marker') unlinkSync(join(job, target));
        symlinkSync(outside, join(job, target));
      }
      assert.notEqual(spawnSync('python3', ['-B', helper, job, '4']).status, 0);
      assert.equal(readFileSync(outside, 'utf8'), '1024\n');
      assert.equal(readFileSync(join(job, 'meta/max-artifact-kb'), 'utf8'), '1024\n');
    } finally { env.cleanup(); }
  });
}

test('artifact allowance CLI rejects missing targets and invalid bounds before contacting a worker', async () => {
  const env = testEnvironment();
  let calls = 0;
  try {
    const context = { ...env.context, transportFor: () => { calls++; return env.transport; } };
    for (const value of ['0', '-1', '1.5', '8193', 'Infinity', '01']) {
      assert.equal(await main(['lock', 'clear', '--job', 'finished-job', '--max-artifact-mib', value], context), 2);
    }
    assert.equal(await main(['lock', 'clear', '--max-artifact-mib', '4'], context), 2);
    assert.equal(await main(['lock', 'clear', '--job', '../another-job', '--max-artifact-mib', '4'], context), 2);
    assert.equal(calls, 0);
    assert.equal(existsSync(join(env.remoteRoot, 'locks')), false);
    assert.throws(() => controlCommand(testMachine(), 'reap-stale', 'finished-job', 4));
    assert.throws(() => controlCommand(testMachine(), 'clear-stale', undefined, 4));
  } finally { env.cleanup(); }
});

test('artifact allowance cannot mutate a retained job while a neighbour holds kernel admission', { timeout: 10000 }, async () => {
  const env = testEnvironment();
  const job = join(env.remoteRoot, 'jobs', 'finished-job');
  writeFiles(job, { '.fleet-job': '', 'meta/max-artifact-kb': '1024\n' });
  writeFiles(env.remoteRoot, { 'locks/admission': '' });
  const ready = join(env.root, 'neighbour-ready');
  const neighbour = spawn('python3', ['-c', "import fcntl,sys; f=open(sys.argv[1],'r+'); fcntl.flock(f,fcntl.LOCK_SH); open(sys.argv[2],'w').close(); sys.stdin.read()", join(env.remoteRoot, 'locks/admission'), ready], { stdio: ['pipe', 'ignore', 'ignore'] });
  const exited = once(neighbour, 'exit');
  try {
    assert.equal(await waitUntil(() => existsSync(ready), 3000), true);
    assert.equal((await runControl(env.transport, testMachine(), 'clear-stale', 'finished-job', 4)).result, 'busy');
    assert.equal(readFileSync(join(job, 'meta/max-artifact-kb'), 'utf8'), '1024\n');
    assert.equal(existsSync(join(job, 'meta/artifact-allowances.jsonl')), false);
    assert.equal(neighbour.exitCode, null);
  } finally {
    neighbour.stdin.end();
    await exited;
    env.cleanup();
  }
});

const helper = new URL('../remote/artifact_allowance.py', import.meta.url).pathname;
