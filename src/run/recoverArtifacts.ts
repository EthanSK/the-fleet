// Recovery reuses the same framed stream, archive verification and ACK contract.
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync, statfsSync } from 'node:fs';
import { FleetError, usageError } from '../errors.ts';
import { ensurePrivateDir, type StatePaths } from '../paths.ts';
import { recoveryCommand } from '../remote/remoteScripts.ts';
import type { Machine } from '../schema/machines.ts';
import { checkRelativePath } from '../snapshot/relativePath.ts';
import { extractTarSafely } from '../snapshot/tar.ts';
import type { Transport } from '../transport/transport.ts';
import { JobSession } from './jobSession.ts';

export class NoRetainedArchiveError extends FleetError {
  constructor() { super('artifactVerification', 'no retained artifact archive'); }
}

export async function recoverArtifacts(paths: StatePaths, transport: Transport, machine: Machine, jobId: string,
  status?: (line: string) => void, options: { allowPartial?: boolean; automatic?: boolean } = {}): Promise<string> {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(jobId)) throw usageError('Invalid job id.');
  const parent = join(paths.runsDir, jobId);
  ensurePrivateDir(parent);
  // Each recovery exclusively owns its temporary directory. Failed cleanup
  // must never remove a concurrent recovery of this same retained report.
  const directory = join(parent, `recovered-${Date.now()}-${randomBytes(6).toString('hex')}.noindex`);
  mkdirSync(directory, { mode: 0o700 });
  const archive = join(directory, 'archive.tar.part');
  let session: JobSession;
  try {
    const disk = options.automatic ? statfsSync(directory) : undefined;
    const budget = disk ? Math.max(0, Math.floor((disk.bavail * disk.bsize - 1024 ** 3) / 2)) : undefined;
    session = new JobSession(transport, recoveryCommand(machine, jobId, budget), 'recovery', { onJobStdout: () => {}, onStderr: () => {} });
  } catch (error) {
    rmSync(directory, { recursive: true, force: true });
    throw error;
  }
  session.captureArtifactsTo(archive);
  let verified = false;
  try {
    const metadata = await session.waitFor(['RECOVERY', 'ERROR'], 45000);
    if (metadata.word === 'ERROR') {
      if (metadata.rest === 'no retained artifact archive') throw new NoRetainedArchiveError();
      throw new FleetError('artifactVerification', metadata.rest);
    }
    const value: unknown = JSON.parse(metadata.rest);
    if (typeof value !== 'object' || value === null) throw new Error('Invalid recovery metadata.');
    const { roots, maxBytes, originalMaxBytes } = value as Record<string, unknown>;
    if (!Array.isArray(roots) || roots.length === 0 || roots.some(root => typeof root !== 'string' || !checkRelativePath(root).ok)
        || typeof maxBytes !== 'number' || !Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > 8192 * 1024 * 1024) throw new Error('Invalid recovery bounds.');
    if (originalMaxBytes !== undefined && (typeof originalMaxBytes !== 'number' || !Number.isSafeInteger(originalMaxBytes)
      || originalMaxBytes < 1 || originalMaxBytes > maxBytes)) throw new Error('Invalid recovery bounds.');
    await session.waitFor(['ARTIFACTS'], 45000);
    status?.(`Receiving output from ${machine.id}.`);
    await session.artifactsWritten();
    status?.(`Verifying output from ${machine.id}.`);
    const expectedHashes = new Map(session.linesWith('AF').map(line => {
      const space = line.rest.indexOf(' '); return [line.rest.slice(space + 1), line.rest.slice(0, space)] as const;
    }));
    const result = await extractTarSafely(archive, join(directory, 'artifacts'), { allowedRoots: roots as string[], maxBytes, expectedHashes });
    // A missing declaration can be accepted explicitly. Never skip a hash,
    // including one whose path became a directory. Found and fixed by GPT-6.3 Astra.
    if (!result.files.length || result.files.length !== expectedHashes.size) {
      throw new FleetError('artifactVerification', 'Declared output has no verified returned content.');
    }
    const missingArtifacts = (roots as string[]).filter(root => !result.files.some(file => file.path === root || file.path.startsWith(`${root}/`)));
    const incomplete = missingArtifacts.length > 0;
    const missing = `Missing output: ${missingArtifacts.join(', ')}`;
    if (incomplete && !options.allowPartial) {
      throw new FleetError('artifactVerification', missing, [`To recover the verified files: the-fleet recover ${jobId} --machine ${machine.id} --allow-partial`]);
    }
    // Save the recovery evidence before allowing deletion of the remote copy.
    writeFileSync(join(directory, 'recovery.json'), JSON.stringify({ jobId, machine: machine.id, recoveredAt: new Date().toISOString(), artifacts: result.files, missingArtifacts,
      ...(originalMaxBytes === undefined ? {} : { artifactAllowance: { originalMaxBytes, maxBytes } }) }, null, 2));
    verified = true;
    const recovered = join(directory, 'artifacts');
    if (incomplete) status?.(`Partial recovery: ${recovered}`);
    session.send(incomplete ? 'ACK-PARTIAL' : 'ACK');
    if (!incomplete) status?.(`Output verified. Waiting for cleanup on ${machine.id}.`);
    await session.waitFor(['RECOVERED'], 45000);
    await session.waitFor(['BYE'], 45000);
    rmSync(archive);
    if (incomplete) throw new FleetError('artifactVerification', missing);
    return recovered;
  } catch (error) {
    if (!verified) session.send('NACK');
    throw error;
  } finally {
    session.closeInput();
    const timer = setTimeout(() => session.kill(), 10000);
    await session.exited;
    clearTimeout(timer);
    // ACK is sent only after the verified local receipt exists. Before that
    // boundary the worker retains its original, so this failed partial copy
    // is disposable. An ACK/confirmation failure keeps the verified recovery.
    if (!verified) rmSync(directory, { recursive: true, force: true });
  }
}
