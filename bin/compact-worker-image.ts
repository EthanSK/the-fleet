// Foreground idle maintenance for Ethan's self-pruning Fleet disk images.
// Reuses coordinator drains and paired transport. This does not start a service.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveStatePaths } from '../src/paths.ts';
import { loadMachines } from '../src/registry.ts';
import { findMachine } from '../src/schema/machines.ts';
import { callApi } from '../src/service/client.ts';
import { writeJsonAtomically } from '../src/fileState.ts';
import { SshTransport } from '../src/transport/sshTransport.ts';
import { shellQuote } from '../src/transport/shellQuote.ts';

const [name, flag] = process.argv.slice(2);
if (!name || (flag !== undefined && flag !== '--apply')) {
  throw new Error('Usage: node bin/compact-worker-image.ts <machine> [--apply]');
}
const paths = resolveStatePaths();
const selected = findMachine(loadMachines(paths), name);
if (!selected || !selected.rootVolume?.backingVolume) throw new Error('Worker needs a configured backing volume.');
const machine = selected;
const settings = JSON.stringify({ ...machine.rootVolume, pathPrepend: machine.pathPrepend,
  dockerContext: machine.env['DOCKER_CONTEXT'] });
const helper = readFileSync(new URL('../remote/compact_image.py', import.meta.url), 'utf8');
const receiptPath = join(paths.home, `compact-${machine.id}.json`);

async function remote(mode: string): Promise<Record<string, unknown>> {
  const child = SshTransport.forMachine(machine).start(
    ['python3', '-c', shellQuote(helper), shellQuote(mode), shellQuote(settings)].join(' '));
  child.stdin.end();
  let output = '', errors = '';
  child.stdout.on('data', (chunk: Buffer) => { output += chunk.toString(); });
  child.stderr.on('data', (chunk: Buffer) => { errors = (errors + chunk.toString()).slice(-4000); });
  const exit = await child.exited;
  if (exit.code !== 0) throw new Error(`Image maintenance failed (${exit.code}): ${errors}`);
  return JSON.parse(output) as Record<string, unknown>;
}

if (flag !== '--apply') {
  console.log(JSON.stringify(await remote('inspect')));
} else {
  // A drain is only a barrier. Activation proves existing jobs and resources
  // finished; a busy worker is deferred and immediately unblocked.
  const lease = await callApi(paths, 'POST', '/v1/reservations', {
    owner: process.env['CODEX_THREAD_ID'] ?? 'Fleet image maintenance',
    label: 'Reclaim unused work-image storage', machines: [machine.id], ttlSeconds: 3600,
    claim: { mode: 'drain', resources: [] },
  });
  const reservation = lease['reservation'] as { id: string };
  const credentials = { id: reservation.id, token: lease['token'] };
  writeJsonAtomically(receiptPath, { ...credentials, machine: machine.id, status: 'reserved' });
  let canRelease = true;
  let result: Record<string, unknown> | undefined;
  try {
    const activation = await callApi(paths, 'POST', '/v1/activate', credentials);
    if (activation['ready'] !== true) {
      console.log(JSON.stringify({ status: 'deferred', reason: 'Worker still has active or unverified work.' }));
    } else {
      const current = findMachine(loadMachines(paths), machine.id);
      if (JSON.stringify(current) !== JSON.stringify(machine)) throw new Error('Worker settings changed.');
      canRelease = false;
      result = await remote('compact');
      canRelease = result['mounted'] === true;
      writeJsonAtomically(receiptPath, { ...credentials, machine: machine.id, result });
      console.log(JSON.stringify(result));
      if (result['status'] === 'failed') process.exitCode = 1;
    }
  } finally {
    if (canRelease) {
      await callApi(paths, 'POST', '/v1/release', credentials);
      writeJsonAtomically(receiptPath, { machine: machine.id, status: 'released', result });
    } else {
      console.error(`Reservation kept. Verify the original mount before recovering ${receiptPath}.`);
    }
  }
}
