// Projects, profile runs and finished-run history through the local API.
// Execution is injected; the CLI run path, coordinator admission, operation
// lifecycle, abandonment sweep and receipt index are the real ones.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, promises as fs } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { registerProject } from '../src/registry.ts';
import { recordRun } from '../src/service/catalog.ts';
import { runProfile, type RunRequest, type RunResult } from '../src/run/runJob.ts';
import { testMachine } from './helpers/fixtures.ts';
import type { RemoteExit, RemoteProcess } from '../src/transport/transport.ts';
import { report, startServiceFixture, writeRun, type ServiceFixture } from './helpers/serviceFixture.ts';

test('a slow history receipt leaves health, state and operation requests responsive', { timeout: 5_000 }, async (context) => {
  const f = await startServiceFixture();
  let signalReceiptRead!: () => void;
  let releaseDisk!: () => void;
  const receiptReadStarted = new Promise<void>(resolve => { signalReceiptRead = resolve; });
  const diskReady = new Promise<void>(resolve => { releaseDisk = resolve; });
  const result = writeRun(f.paths.runsDir, '20261110-slow-receipt-fixture');
  recordRun(f.paths, result, { operationId: 'fixture', owner: 'history-test' });
  const readFile = fs.readFile;
  context.mock.method(fs, 'readFile', async (...args: Parameters<typeof readFile>) => {
    if (args[0] === result.receiptPath) {
      signalReceiptRead();
      await diskReady;
    }
    return readFile(...args);
  });
  const history = f.call('GET', '/v1/runs?limit=1');
  try {
    await receiptReadStarted;
    assert.equal((await f.call('GET', '/v1/health')).status, 200);
    assert.equal((await f.call('GET', '/v1/state')).status, 200);
    assert.equal((await f.call('GET', '/v1/operations')).status, 200);
  } finally {
    releaseDisk();
    const reply = await history;
    assert.equal(reply.status, 200);
    assert.equal((reply.body['runs'] as { jobId: string }[])[0]?.jobId, result.receipt.jobId);
    await f.close();
  }
});

function registerExample(f: ServiceFixture, argv = ['npm', 'test']): void {
  const source = join(f.root, 'example'); mkdirSync(source, { recursive: true });
  writeFileSync(join(source, 'package.json'), '{}\n');
  writeFileSync(join(source, 'fleet.json'), JSON.stringify({ schemaVersion: 1, id: 'example', description: 'Example project', sync: { include: ['package.json', 'fleet.json'] },
    profiles: {
      test: { description: 'Run tests', kind: 'test', argv, timeoutMinutes: 5, env: { API_SECRET: 'hidden-value' },
        requires: { tools: [argv[0] === 'bash' ? 'bash' : 'node'] }, success: { minTestCount: { pattern: 'tests (\\d+)', min: 1 } } },
      device: { description: 'Physical device check', kind: 'test', argv: ['true'], timeoutMinutes: 1, blocked: 'Needs the attached device' },
    },
    localOnly: [{ command: 'npm run device', reason: 'Uses the attached hardware' }] }));
  registerProject(f.paths, join(source, 'fleet.json'), source, false);
}

async function addWorker(f: ServiceFixture): Promise<void> {
  const revision = String((await f.call('GET', '/v1/config')).body['revision']);
  assert.equal((await f.call('POST', '/v1/machines', { revision, id: 'mini', target: 'Mac-Mini' })).status, 200);
  f.reports.set('Mac-Mini', report('fp-mini'));
}

async function until(condition: () => Promise<boolean>, timeoutMs = 5000): Promise<void> {
  const started = Date.now();
  while (!(await condition())) {
    if (Date.now() - started > timeoutMs) throw new Error('Condition not reached in time.');
    await new Promise((done) => setTimeout(done, 20));
  }
}

/** Execution that runs until the test finishes it or the run is cancelled. */
function controllableExecution(storeFor: (request: RunRequest) => string) {
  const finishers: (() => void)[] = [];
  let count = 0;
  const execute = (request: RunRequest): Promise<RunResult> => new Promise((resolve) => {
    count += 1;
    const jobId = `20261101-12000${count}-example-test-00000${count}`;
    request.interrupts?.onInterrupt(() => resolve(writeRun(storeFor(request), jobId, { outcome: 'cancelled' })));
    finishers.push(() => resolve(writeRun(storeFor(request), jobId, { stdout: `${'x'.repeat(3000)}\n# tests 3\n` })));
  });
  return { execute, finish: (index: number) => finishers[index]?.() };
}

test('two API cancels while preparing source prevent supervisor startup and release the claim', async () => {
  let resume = () => {};
  const gate = new Promise<void>(resolve => { resume = resolve; });
  let starts = 0;
  const f = await startServiceFixture({ execute: async request => {
    await gate;
    return runProfile({ ...request, machine: testMachine(), preflightReport: report('fp-mini', { tools: new Map([['node', true]]) }),
      transport: { description: 'no session expected', isConnectionFailure: () => false,
        start() { starts++; throw new Error('Unexpected supervisor'); } } });
  } });
  try {
    registerExample(f); await addWorker(f);
    const response = await f.call('POST', '/v1/projects/example/run', { profile: 'test', machine: 'mini' });
    const id = String(response.body['operationId']);
    await until(async () => f.executed.length === 1);
    for (let i = 0; i < 2; i++) assert.equal((await f.call('POST', `/v1/operations/${id}/cancel`)).status, 200);
    resume();
    const read = async () => (await f.call('GET', `/v1/operations/${id}`)).body;
    await until(async () => (await read())['status'] === 'complete');
    assert.equal(starts, 0);
    assert.equal((await read())['outcome'], 'cancelled');
    assert.deepEqual((await read())['jobIds'], []);
    assert.equal(f.coordinator.reservationById(id), undefined);
  } finally { resume(); await f.close(); }
});

test('cancel after a lost stream checks identity and reaches only the original shared job', { timeout: 30000 }, async () => {
  let worker: RemoteProcess | undefined;
  let disconnect = () => {};
  const f = await startServiceFixture({ execute: request => {
    const machine = { ...request.machine, limits: { ...testMachine().limits, maxConcurrentJobs: 2 } };
    return runProfile({ ...request, machine, preflightReport: report('fp-mini', { tools: new Map([['bash', true]]) }),
      transport: { description: 'lost stream', isConnectionFailure: () => true, start(command) {
        const child = request.transport.start(command);
        if (!command.includes('fleet-runner-supervisor')) return child;
        worker = child;
        const lost = new Promise<RemoteExit>(resolve => {
          disconnect = () => {
            child.stdin.end(); child.stdout.destroy(); child.stderr.destroy();
            resolve({ code: 255, signal: null });
          };
        });
        return { ...child, exited: Promise.race([child.exited, lost]) };
      } } });
  } });
  try {
    registerExample(f, ['bash', '-c', 'echo LINK_READY; sleep 12; echo tests 1']); await addWorker(f);
    const response = await f.call('POST', '/v1/projects/example/run', { profile: 'test', machine: 'mini', detached: true });
    const id = String(response.body['operationId']);
    const read = async () => (await f.call('GET', `/v1/operations/${id}`)).body;
    const cancel = () => f.call('POST', `/v1/operations/${id}/cancel`);
    assert.equal(response.status, 202, response.text);
    await until(async () => {
      const current = await read();
      assert.notEqual(current['status'], 'complete', String(current['output']));
      return String(current['output']).includes('LINK_READY');
    });
    const jobId = f.executed[0]?.jobId;
    assert.ok(jobId && worker);
    const root = join(f.root, String(f.executed[0]?.machine.remoteRoot).replace(/^~\//, ''));
    const directory = join(root, 'jobs', jobId);
    const sharedLocks = ['neighbour', jobId].map(jobId => ({ state: 'busy' as const, jobId, label: 'example/test', orphaned: false }));
    f.reports.set('Mac-Mini', report('wrong-worker', { admissionFree: false, sharedLocks }));
    disconnect();
    await until(async () => (await read())['status'] === 'complete');
    assert.equal((await read())['outcome'], 'error');
    assert.equal(f.coordinator.reservationById(id)?.state, 'unverified');
    assert.equal((await cancel()).status, 409);
    assert.equal((await read())['cancelRequested'], false);
    assert.equal(existsSync(join(directory, 'cancel-requested')), false);
    f.reports.set('Mac-Mini', report('fp-mini', { admissionFree: false, sharedLocks: sharedLocks.slice(0, 1) }));
    assert.equal((await cancel()).status, 409);
    f.reports.set('Mac-Mini', report('fp-mini', { admissionFree: false, sharedLocks }));
    for (const reply of await Promise.all([cancel(), cancel()])) assert.equal(reply.body['cancellationRequested'], true, reply.text);
    assert.equal((await read())['cancelRequested'], true);
    await worker.exited;
    assert.match(readFileSync(join(directory, 'result'), 'utf8'), /reason=cancelled/);
    assert.equal(existsSync(join(root, 'locks/shared', jobId)), false);
    assert.equal((await read())['outcome'], 'error');
    assert.equal(f.executed.length, 1);
  } finally { disconnect(); await worker?.exited; await f.close(); }
});

test('API cancellation is idempotent; an explicit force disconnect signals only once more', async () => {
  const counts: number[] = [];
  let finish: (() => void) | undefined;
  const f = await startServiceFixture({ execute: (request) => new Promise((resolve) => {
    request.interrupts?.onInterrupt((count) => counts.push(count));
    finish = () => resolve(writeRun(request.paths.runsDir, `20261102-cancel-fixture-${f.executed.length}`, { outcome: 'cancelled' }));
  }) });
  try {
    registerExample(f); await addWorker(f);
    for (const forceFirst of [false, true]) {
      counts.length = 0;
      const previous = f.executed.length;
      const response = await f.call('POST', '/v1/projects/example/run', { profile: 'test', machine: 'mini' });
      const id = String(response.body['operationId']);
      await until(async () => f.executed.length > previous);
      assert.equal((await f.call('POST', `/v1/operations/${id}/cancel`, forceFirst ? { forceDisconnect: true } : undefined)).status, 200);
      await f.call('POST', `/v1/operations/${id}/cancel`, {});
      assert.deepEqual(counts, forceFirst ? [1, 2] : [1]);
      await f.call('POST', `/v1/operations/${id}/cancel`, { forceDisconnect: true });
      await f.call('POST', `/v1/operations/${id}/cancel`, { forceDisconnect: true });
      assert.deepEqual(counts, [1, 2]);
      finish?.();
      await until(async () => (await f.call('GET', `/v1/operations/${id}`)).body['status'] === 'complete');
    }
  } finally { finish?.(); await f.close(); }
});

test('the real CLI preserves intentional second-Ctrl-C force disconnect', async () => {
  const counts: number[] = [];
  let finish: (() => void) | undefined;
  const f = await startServiceFixture({ execute: (request) => new Promise((resolve) => {
    request.interrupts?.onInterrupt((count) => counts.push(count));
    finish = () => resolve(writeRun(request.paths.runsDir, '20261102-cli-cancel-fixture', { outcome: 'cancelled' }));
  }) });
  let child: ReturnType<typeof spawn> | undefined;
  try {
    registerExample(f); await addWorker(f);
    child = spawn(process.execPath, [fileURLToPath(new URL('../bin/the-fleet.js', import.meta.url)), 'run', 'example', 'test', '--machine', 'mini'],
      { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, THE_FLEET_HOME: f.paths.home } });
    const exit = new Promise<number | null>((resolve, reject) => { child!.once('exit', resolve); child!.once('error', reject); });
    await until(async () => f.executed.length === 1);
    child.kill('SIGINT'); await until(async () => counts.length === 1);
    child.kill('SIGINT'); await until(async () => counts.length === 2);
    assert.deepEqual(counts, [1, 2]);
    finish?.();
    assert.equal(await exit, 7);
  } finally { finish?.(); child?.kill('SIGTERM'); await f.close(); }
});

test('projects summarize live manifests without environment values and isolate a broken manifest', async () => {
  const f = await startServiceFixture();
  try {
    registerExample(f);
    const other = join(f.root, 'broken'); mkdirSync(other);
    writeFileSync(join(other, 'fleet.json'), JSON.stringify({ schemaVersion: 1, id: 'broken', sync: { include: ['x'] }, profiles: { check: { description: 'c', kind: 'check', argv: ['true'], timeoutMinutes: 1 } } }));
    registerProject(f.paths, join(other, 'fleet.json'), other, false);
    writeFileSync(join(other, 'fleet.json'), '{ not json');

    const reply = await f.call('GET', '/v1/projects');
    const projects = reply.body['projects'] as Record<string, unknown>[];
    const example = projects.find((project) => project['id'] === 'example')!;
    const profiles = example['profiles'] as Record<string, unknown>[];
    assert.deepEqual(profiles.map((profile) => profile['name']), ['test', 'device']);
    assert.equal(profiles[0]?.['success'], 'exit 0 · at least 1 test(s) via /tests (\\d+)/');
    assert.equal(profiles[1]?.['blocked'], 'Needs the attached device');
    assert.deepEqual(example['localOnly'], [{ command: 'npm run device', reason: 'Uses the attached hardware' }]);
    assert.doesNotMatch(reply.text, /hidden-value/);
    assert.match(String(projects.find((project) => project['id'] === 'broken')?.['error']), /not valid JSON/);
  } finally { await f.close(); }
});

test('a plan reads the source a run would send without contacting a worker', async () => {
  const f = await startServiceFixture();
  try {
    registerExample(f); await addWorker(f);
    const plan = await f.call('POST', '/v1/projects/example/plan', { profile: 'test' });
    assert.equal(plan.status, 200, plan.text);
    assert.equal((plan.body['source'] as { files: number }).files, 2);
    assert.equal(plan.body['machine'], 'mini');
    assert.deepEqual(plan.body['command'], ['npm', 'test']);
    assert.match((await f.call('POST', '/v1/projects/example/plan', { profile: 'device' })).body['error'] as string, /blocked/);
    assert.equal(f.executed.length, 0);
  } finally { await f.close(); }
});

test('a detached profile run outlives its client; an ordinary one is cancelled; observing never keeps work alive', async () => {
  const control = controllableExecution((request) => request.paths.runsDir);
  const f = await startServiceFixture({ execute: control.execute, abandonAfterMs: 200, sweepIntervalMs: 20 });
  try {
    registerExample(f); await addWorker(f);
    assert.match((await f.call('POST', '/v1/projects/example/run', { profile: 'device' })).body['error'] as string, /blocked/);
    assert.equal((await f.call('POST', '/v1/projects/example/run', { profile: 'test', bogus: 1 })).status, 400);

    const ordinary = await f.call('POST', '/v1/projects/example/run', { profile: 'test', machine: 'mini', owner: 'dashboard' });
    assert.equal(ordinary.status, 202, ordinary.text);
    const ordinaryId = String(ordinary.body['operationId']);
    // Watching through observe=1 is not a heartbeat, so the abandoned run is cancelled.
    await until(async () => (await f.call('GET', `/v1/operations/${ordinaryId}?observe=1`)).body['status'] === 'complete');
    const cancelled = await f.call('GET', `/v1/operations/${ordinaryId}?observe=1`);
    assert.equal(cancelled.body['exitCode'], 7, cancelled.text);
    assert.equal(cancelled.body['cancelRequested'], true);

    const detached = await f.call('POST', '/v1/projects/example/run', { profile: 'test', machine: 'mini', owner: 'The Fleet app', detached: true });
    const detachedId = String(detached.body['operationId']);
    await until(async () => f.executed.length === 2);
    await new Promise((done) => setTimeout(done, 400));
    const list = (await f.call('GET', '/v1/operations')).body['operations'] as Record<string, unknown>[];
    const running = list.find((operation) => operation['id'] === detachedId)!;
    assert.equal(running['status'], 'running', 'nobody polled it, and it kept running');
    assert.equal(running['machineId'], 'mini'); assert.equal(running['label'], 'example/test'); assert.equal(running['detached'], true);
    control.finish(1);
    await until(async () => (await f.call('GET', `/v1/operations/${detachedId}?observe=1`)).body['status'] === 'complete');
    const finished = await f.call('GET', `/v1/operations/${detachedId}?observe=1`);
    assert.equal(finished.body['exitCode'], 0, finished.text);
    assert.equal((await f.call('POST', `/v1/operations/${detachedId}/cancel`)).status, 409);
    assert.deepEqual(finished.body['jobIds'], ['20261101-120002-example-test-000002']);
    assert.deepEqual((await f.call('GET', '/v1/state')).body['reservations'], [], 'both runs released their ownership');
  } finally { await f.close(); }
});

test('history covers every run store a coordinated run used and reports removed receipts honestly', async () => {
  let external = '';
  const control = controllableExecution(() => external);
  const f = await startServiceFixture({ execute: control.execute });
  try {
    external = join(f.root, 'external.noindex'); mkdirSync(external);
    registerExample(f); await addWorker(f);
    writeRun(f.paths.runsDir, '20261031-090000-example-test-aaaaaa', { outcome: 'failed', finishedAt: '2026-10-31T09:00:00.000Z' });
    const started = await f.call('POST', '/v1/command', { owner: 'cli', cwd: f.root, argv: ['run', 'example', 'test', '--machine', 'mini'], runsDirectory: external });
    assert.equal(started.status, 202, started.text);
    await until(async () => f.executed.length === 1);
    control.finish(0);
    const operationId = String(started.body['operationId']);
    await until(async () => (await f.call('GET', `/v1/operations/${operationId}`)).body['status'] === 'complete');

    const runs = (await f.call('GET', '/v1/runs')).body['runs'] as Record<string, unknown>[];
    assert.deepEqual(runs.map((run) => run['jobId']), ['20261101-120001-example-test-000001', '20261031-090000-example-test-aaaaaa']);
    assert.equal(runs[0]?.['directory'], join(external, '20261101-120001-example-test-000001'));
    assert.equal(runs[0]?.['owner'], 'cli'); assert.equal(runs[0]?.['testCount'], 3); assert.equal(runs[1]?.['outcome'], 'failed');

    const detail = await f.call('GET', '/v1/runs/20261101-120001-example-test-000001?tail=1024');
    const stdout = (detail.body['logs'] as { stdout: { text: string; truncated: boolean; bytes: number } }).stdout;
    assert.equal(stdout.truncated, true); assert.ok(stdout.text.length <= 1024); assert.match(stdout.text, /# tests 3/);
    assert.equal((detail.body['receipt'] as { jobId: string }).jobId, '20261101-120001-example-test-000001');

    rmSync(join(external, '20261101-120001-example-test-000001'), { recursive: true });
    const pruned = ((await f.call('GET', '/v1/runs')).body['runs'] as Record<string, unknown>[])[0]!;
    assert.equal(pruned['available'], false); assert.equal(pruned['outcome'], 'passed', 'the index still says what happened');
    assert.equal((await f.call('GET', '/v1/runs/20261101-120001-example-test-000001')).body['available'], false);
    assert.equal((await f.call('GET', '/v1/runs/..%2F..%2Fetc')).status, 400);
    assert.equal((await f.call('GET', '/v1/runs/20200101-000000-none-test-000000')).status, 404);
    assert.equal((await f.call('GET', '/v1/runs?project=example&limit=1')).body['runs'] instanceof Array, true);
  } finally { await f.close(); }
});

test('operations report the outcome their receipt decided, not a guess from the exit code', async () => {
  let crash = false;
  const f = await startServiceFixture({ execute: async (request) => {
    if (crash) throw new Error('Unexpected fixture failure');
    return writeRun(request.paths.runsDir, request.jobId ?? '20261105-aborted-fixture', { outcome: 'aborted', abort: { reason: 'source-changed', path: 'package.json' } });
  } });
  const finished = async (started: Promise<{ body: Record<string, unknown> }>): Promise<Record<string, unknown>> => {
    const id = String((await started).body['operationId']);
    await until(async () => (await f.call('GET', `/v1/operations/${id}`)).body['status'] === 'complete');
    return (await f.call('GET', `/v1/operations/${id}`)).body;
  };
  try {
    registerExample(f); await addWorker(f);
    const aborted = await finished(f.call('POST', '/v1/projects/example/run', { profile: 'test', machine: 'mini' }));
    assert.equal(aborted['exitCode'], 2, 'exit code unchanged from when source-change stops were errors');
    assert.equal(aborted['outcome'], 'aborted');
    const listed = ((await f.call('GET', '/v1/operations')).body['operations'] as Record<string, unknown>[]).find((operation) => operation['id'] === aborted['id']);
    assert.equal(listed?.['outcome'], 'aborted');

    // The same exit code without a receipt is an invalid request: an error.
    const invalid = await finished(f.call('POST', '/v1/command', { owner: 'cli', cwd: f.root, argv: ['run', 'example', 'missing'] }));
    assert.equal(invalid['exitCode'], 2);
    assert.equal(invalid['outcome'], 'error');

    crash = true;
    const crashed = await finished(f.call('POST', '/v1/projects/example/run', { profile: 'test', machine: 'mini' }));
    assert.equal(crashed['exitCode'], 1, 'exit code kept for compatibility');
    assert.equal(crashed['outcome'], 'error', 'an unexpected exception is not a failed job');
  } finally { await f.close(); }
});

test('resource measurements survive pruning without retaining the full job folder', async () => {
  const f = await startServiceFixture();
  const resources = { sampleCount: 3, sampleIntervalSeconds: 5 as const, peakRssKiB: 32768, peakProcessCpuPercent: 185.2 };
  const placement = { strategy: 'load-aware' as const, pressureLevel: 1, loadPerCpu: 0.4, occupiedSlots: 1 };
  try {
    const result = writeRun(f.paths.runsDir, '20261105-resource-history-fixture', { resources, placement });
    recordRun(f.paths, result, { operationId: 'fixture', owner: 'history-test' });
    const read = async () => ((await f.call('GET', '/v1/runs')).body['runs'] as Record<string, unknown>[])[0];
    assert.deepEqual((await read())?.['resources'], resources);
    rmSync(join(f.paths.runsDir, result.receipt.jobId), { recursive: true });
    const pruned = await read();
    assert.equal(pruned?.['available'], false);
    assert.deepEqual(pruned?.['resources'], resources);
    assert.deepEqual(pruned?.['placement'], placement);
    assert.equal(pruned?.['jobSeconds'], result.receipt.timing.jobSeconds);
    assert.equal(pruned?.['sourceDigest'], result.receipt.source.digest);
  } finally { await f.close(); }
});

test('health reports the running version so apps can tell an older service apart', async () => {
  const f = await startServiceFixture();
  try {
    const health = await f.call('GET', '/v1/health');
    assert.equal(health.body['application'], 'The Fleet'); assert.equal(health.body['protocolVersion'], 1);
    assert.match(String(health.body['version']), /^\d+\.\d+\.\d+$/);
    const unknown = await f.call('GET', '/v1/nothing');
    assert.equal(unknown.status, 404); assert.equal(unknown.body['code'], 'unknown-route');
  } finally { await f.close(); }
});
