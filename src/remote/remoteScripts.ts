// Builds the remote commands that run Fleet Runner's bash scripts.
//
// The scripts in ../../remote are sent inline on every invocation
// (`/bin/bash -c '<lib.sh + script>' name args...`) rather than installed on
// the fleet machine. That avoids version skew between this CLI and the
// machine, needs no setup step there, and leaves nothing behind except the
// managed .noindex root. Every argument is a single quoted shell word.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Machine } from '../schema/machines.ts';
import type { Profile } from '../schema/manifest.ts';
import { e2eLimit, profileClaim } from '../run/capacity.ts';
import { inlineBashCommand, remotePathWord, shellQuote } from '../transport/shellQuote.ts';

const REMOTE_DIRECTORY = new URL('../../remote/', import.meta.url);

function loadScript(name: 'supervisor.sh' | 'preflight.sh' | 'control.sh'): string {
  const library = readFileSync(fileURLToPath(new URL('lib.sh', REMOTE_DIRECTORY)), 'utf8');
  const script = readFileSync(fileURLToPath(new URL(name, REMOTE_DIRECTORY)), 'utf8');
  return `FR_PROCESS_IDENTITY_CODE=${shellQuote(processIdentitySource())}\nFR_JOB_TMP_CODE=${shellQuote(jobTmpSource())}\n${library}\n${script}`;
}

function guardedCommand(machine: Machine, mode: 'supervisor' | 'shared' | 'clear', script: string, name: string, args: string[]): string {
  const guard = readFileSync(fileURLToPath(new URL('guard.py', REMOTE_DIRECTORY)), 'utf8');
  return onRootVolume(machine, ['python3', '-c', shellQuote(guard), remotePathWord(machine.remoteRoot), shellQuote(mode), shellQuote(script), shellQuote(name), ...args].join(' '), mode === 'clear' ? 'access' : 'start');
}

export interface SupervisorArguments {
  readonly jobId: string;
  readonly nonce: string;
  readonly timeoutSeconds: number;
  readonly label: string;
  readonly profile?: Profile;
}

export function supervisorCommand(machine: Machine, args: SupervisorArguments): string {
  const claim = args.profile ? profileClaim(args.profile, machine) : undefined;
  const shared = claim?.mode === 'shared';
  return guardedCommand(machine, shared ? 'shared' : 'supervisor', loadScript('supervisor.sh'), 'fleet-runner-supervisor', [
    remotePathWord(machine.remoteRoot),
    shellQuote(args.jobId),
    shellQuote(args.nonce),
    shellQuote(String(Math.round(args.timeoutSeconds))),
    shellQuote(String(machine.limits.terminateGraceSeconds)),
    shellQuote(String(Math.round(machine.limits.uploadTimeoutMinutes * 60))),
    shellQuote(String(machine.limits.keepJobs)),
    shellQuote(args.label),
    shellQuote(JSON.stringify({ slots: machine.limits.maxConcurrentJobs, workload: claim?.workload ?? 'standard', e2eSlots: e2eLimit(machine), resources: claim?.resources ?? [], cache: claim?.cache, cacheMaxKiB: args.profile?.cache ? Math.round(args.profile.cache.maxGiB * 1024 ** 2) : 0 })),
  ]);
}

export function preflightCommand(machine: Machine, extraPathPrepend: readonly string[], tools: readonly string[], recoveryJobs: readonly string[] = []): string {
  return onRootVolume(machine, inlineBashCommand(loadScript('preflight.sh'), 'fleet-runner-preflight', [
    remotePathWord(machine.remoteRoot),
    shellQuote([...extraPathPrepend, ...machine.pathPrepend].join(':')),
    shellQuote(tools.join(',')),
    shellQuote(machine.limits.heavyProcessNames.join(',')),
    shellQuote(recoveryJobs.join(',')),
  ]), 'observe');
}

export type ControlAction = 'status' | 'cancel' | 'clear-stale' | 'reap-stale';

export function controlCommand(machine: Machine, action: ControlAction, expectedJobId?: string, maxArtifactMiB?: number): string {
  if (maxArtifactMiB !== undefined && (action !== 'clear-stale' || !expectedJobId
    || !Number.isInteger(maxArtifactMiB) || maxArtifactMiB < 1 || maxArtifactMiB > 8192)) throw new Error('Invalid artifact recovery allowance.');
  const args = [
    remotePathWord(machine.remoteRoot),
    shellQuote(action),
    shellQuote(String(machine.limits.terminateGraceSeconds)),
    shellQuote(expectedJobId ?? ''),
    ...(maxArtifactMiB === undefined ? [] : [shellQuote(String(maxArtifactMiB))]),
  ];
  const allowance = maxArtifactMiB === undefined ? '' : `FR_ARTIFACT_ALLOWANCE_CODE=${shellQuote(readFileSync(new URL('artifact_allowance.py', REMOTE_DIRECTORY), 'utf8'))}\n`;
  return action === 'clear-stale' || action === 'reap-stale'
    ? guardedCommand(machine, 'clear', allowance + loadScript('control.sh'), 'fleet-runner-control', args)
    : onRootVolume(machine, inlineBashCommand(loadScript('control.sh'), 'fleet-runner-control', args), action === 'status' ? 'observe' : 'access');
}

/**
 * Extracts the upload stream into the job folder the supervisor created.
 * Refuses unless the folder carries the supervisor's marker and has no
 * src/meta yet, so an upload can never overwrite another checkout.
 */
export function uploadCommand(jobDirectory: string): string {
  const script = trackedProcessPythonScript('upload.py');
  return ['python3', '-c', shellQuote(script), shellQuote(jobDirectory)].join(' ');
}

/** Compose canonical process identity and finalizer temporary ownership. — GPT-6.1 Sol */
export function trackedProcessPythonScript(name: 'upload.py' | 'finalize.py' | 'rsync_receive.py'): string {
  return `${processIdentitySource()}\n${name === 'finalize.py' ? jobTmpSource() + '\n' : ''}${readFileSync(new URL(name, REMOTE_DIRECTORY), 'utf8')}`;
}

/** Compose the same temporary ownership code into launch and recovery. — GPT-6.1 Sol */
function jobTmpSource(): string {
  return readFileSync(new URL('job_tmp.py', REMOTE_DIRECTORY), 'utf8');
}

/** Shell inspection and Python launchers must compare the same identity. — GPT-6.1 Sol */
function processIdentitySource(): string {
  return readFileSync(new URL('process_identity.py', REMOTE_DIRECTORY), 'utf8');
}

export function rsyncReceiverCommand(jobDirectory: string): string {
  // Like finalize.py, these are disposable job metadata, never installed or
  // retained in the source cache. Keeping code out of --rsync-path also avoids
  // openrsync interpreting Python's quotes while splitting the remote command.
  return ['python3', shellQuote(`${jobDirectory}/meta/rsync-receive.py`), shellQuote(jobDirectory), shellQuote(`${jobDirectory}/meta/rsync-worker.py`)].join(' ');
}

export function recoveryCommand(machine: Machine, jobId: string, automaticBudget?: number): string {
  const script = readFileSync(fileURLToPath(new URL('recover.py', REMOTE_DIRECTORY)), 'utf8');
  return onRootVolume(machine, ['python3', '-c', shellQuote(script), remotePathWord(machine.remoteRoot), shellQuote(jobId),
    ...(automaticBudget === undefined ? [] : [shellQuote(String(automaticBudget))])].join(' '), 'access');
}

/** Reuses archive volume identity checks before any external work-root access. — GPT-6.1 Sol */
function onRootVolume(machine: Machine, command: string, mode: 'observe' | 'access' | 'start'): string {
  if (machine.rootVolume === undefined) return command;
  const wrapper = readFileSync(new URL('../../remote/root_volume.py', import.meta.url), 'utf8');
  const owner = readFileSync(new URL('../../remote/large_scratch.py', import.meta.url), 'utf8');
  const settings = { ...machine.rootVolume, minFreeGiB: machine.limits.minFreeDiskGiB };
  return ['python3', '-c', shellQuote(wrapper), remotePathWord(machine.remoteRoot), shellQuote(mode), shellQuote(JSON.stringify(settings)), shellQuote(owner), shellQuote(command)].join(' ');
}
