# The Fleet

<img src="desktop/Resources/FleetShips.png" width="144" alt="The Fleet ship icon">

[Website](https://ethansk.github.io/the-fleet/) · [Try the example](https://ethansk.github.io/the-fleet/#example) · [Setup](https://ethansk.github.io/the-fleet/#setup) · [Ethan’s setup](https://ethansk.github.io/ethan-setup/)

Run builds and tests on your other Macs and Linux machines. Each computer is a
**ship**. The Fleet checks which ships have the tools and capacity for a job,
sends the selected files over SSH and brings the results back.

The Mac app, command line and coding agents share one view of running jobs
and reservations. You can also reserve a ship and use your own SSH connection.

Ships are called `workers` in existing protocol fields and `Worker*` model types;
those identifiers, command options and saved machine IDs remain compatible.

The Fleet is a generic TypeScript/Node package with an Agent Bridge extension.
It contains no personal machine inventory, addresses, credentials or project
registrations. Each installation supplies those in private configuration.
Former name: Fleet Runner. The `fleet-runner` command is a compatibility alias.

## Get started

[Download the macOS app](https://github.com/EthanSK/the-fleet/releases/latest/download/The-Fleet-macOS-universal.zip) · [Source and releases](https://github.com/EthanSK/the-fleet/releases)

**New here?** Follow the [two-computer setup guide](https://ethansk.github.io/the-fleet/#setup).
Already paired through Agent Bridge? [Check the connection and add the ship](https://ethansk.github.io/the-fleet/#add).
If the ship is already listed, [try a job](https://ethansk.github.io/the-fleet/#run).

On an Intel or Apple silicon Mac running macOS 14 or newer, unzip the download,
move The Fleet to Applications and open it. The first screen checks for [Node.js](https://nodejs.org/en/download)
(use a current LTS version, 22.18 or later), [Python 3](https://www.python.org/downloads/macos/) and SSH.
Install missing tools, then choose **Check again**. Choose **Install and start**
to install the included command for this account. You can skip Git and npm for this installation.
If the command is already installed, choose **Start The Fleet** if prompted.
An existing service connects automatically.

For Terminal access, run `export PATH="$HOME/.local/bin:$PATH"` and check
`the-fleet --version`. To keep that search path in new terminals, add the export
once to your shell profile (for example `~/.zshrc` for interactive zsh).
The app and command share a private service and the same list of ships.

### Command-line installation

On Linux, or to use only Terminal on a Mac, install Git, a current Node.js LTS
(22.18 or later), Python 3 and the OpenSSH client. Keep the checkout where you
want the command to live. For a new installation, run the following from its parent folder.

```sh
git clone https://github.com/EthanSK/the-fleet.git &&
mkdir -p "$HOME/.local/bin" &&
ln -s "$PWD/the-fleet/bin/the-fleet.js" "$HOME/.local/bin/the-fleet"
export PATH="$HOME/.local/bin:$PATH"
the-fleet --version
```

The command runs directly from source using Node’s built-in TypeScript support.
Only development and type checking need `npm ci`. [Pair your first ship](#install-and-pair-ships).

### Updates

The download is signed with Developer ID and notarized by Apple. The app checks for updates daily while open, downloads them automatically by default, and uses Sparkle's standard signed-update dialogs. Use **The Fleet → Check for Updates…** or **Settings → Updates** to check now or change automatic checks and downloads. App updates leave the shared service and its jobs running. The app never replaces an installed command.
For a source installation, update the checkout when idle. For an app-installed command, the link in `~/.local/bin` points to a private copy in `~/.local/share/the-fleet/desktop`. To update that copy, wait for jobs and reservations to finish, stop the idle service, move only that installer-created link aside for rollback and reopen the updated app. Choose **Install and start**. Keep the old copy until the new version is verified.

No App Store or package-manager release is provided. The existing [No-Sale license](LICENSE)
permits internal use and free redistribution; selling the covered software
requires a separate license.

## Architecture

```mermaid
flowchart LR
  Agents[Agents and apps] --> Bridge[Agent Bridge CLI / MCP extension]
  CLI[the-fleet CLI] --> Service[One local The Fleet coordinator]
  Bridge --> Service
  App[The Fleet desktop app] --> Service
  Service --> Config[Private inventory and project profiles]
  Service --> State[Load, processes, reservations, receipts]
  Service --> SSH[Agent Bridge pairing / SSH over Tailscale or LAN]
  SSH --> Workers[Ships: remote computers]
  Agents -. own SSH after reservation .-> Workers
```

- The local service listens on a user-private Unix socket. All normal CLI and
  Agent Bridge requests reach that same instance. A permanent kernel file lock
  prevents simultaneous startup, including launchd and concurrent callers.
- Ship observations include their timestamp, load averages, CPU count, memory,
  disk, detected heavy processes, remote job lock and recent jobs. Reservations
  identify the owning app and work. Detection of unrelated work is best effort;
  arbitrary SSH activity cannot be fully inferred from a process name.
- Managed jobs reuse the existing remote supervisor: selected source transfer,
  a per-ship kernel lock, deadlines, cancellation, verified outputs and receipts.
  There is no permanent ship daemon. A test failure never triggers a replay on
  another ship. Offline/busy refusals can advance to another registered ship.
- External SSH reservations coordinate cooperating clients. Renew while working,
  then stop your work and release. Expiry marks ownership uncertain; it does not
  claim that a process stopped. After a coordinator crash, `recover-reservations`
  clears only managed reservations with freshly verified idle ships. External
  reservations use their token for normal release, with exact operator recovery
  for expired claims when the token was lost.
- This is coordination for trusted local apps, not an executable-code sandbox.
  Your OS user can run arbitrary SSH and bypass it. Unreserved work is reported
  where observable but cannot be forced through this service.

## Install and pair ships

1. **On both computers**, use accounts you trust. Follow [Pair with Agent Bridge](https://ethansk.github.io/the-fleet/#pair) for the minimal command, SSH setup and two pairing commands. Each computer authorizes the other account’s SSH key. Verify the account, address and key with the other owner. Keep pairing tokens and keys private. Agent Bridge can also update local assistant instructions. Coding agents and the MCP extension are optional.
2. **On the ship**, use macOS or Linux with SSH access, Bash, a current Python 3 (3.9 or newer for recovery), tar, SHA-256 tools and standard utilities including `pgrep`, `mkfifo`, `tee`, `find` and `du`. On minimal Linux installs, check OpenSSH server, procps, coreutils and findutils. Install your project’s tools in the ship account’s noninteractive PATH. Only profiles using rsync need it on both ends. A ship needs no Fleet installation.
3. **On your computer**, run `agent-bridge list`, then `agent-bridge run MyShip hostname` using the exact paired name in place of `MyShip`. Check the hostname. Use **Add ship** in the app or run the first command below once. The example uses `desk` as the short Fleet name. Skip registration if the ship already appears.

```sh
the-fleet machine add desk --bridge-target MyShip --default
the-fleet doctor --machine desk
the-fleet state --fresh
```

**Doctor found no blocking problems** confirms the basic connection and tools.
Availability also depends on current jobs, capacity and your project's requirements.
[Preview and run a one-file example](https://ethansk.github.io/the-fleet/#run) before trying a full build.

### Troubleshooting

| What you see | What to check |
| --- | --- |
| Command not found | Run `export PATH="$HOME/.local/bin:$PATH"`, then `command -v the-fleet` and `command -v agent-bridge`. Run the missing tool’s install step only. If the command path is occupied, inspect the existing link first. |
| App can’t find a tool or start the service | Check `node --version` and `python3 --version`. In Settings → Locations check the command, Node and service folder. Use **Check again**. Inspect `service.log` in that folder for startup errors. |
| Nothing in Add ship | Run `agent-bridge list` as the same user. Check the config path shown in the app, normally `~/.agent-bridge/config`. If missing, [finish pairing](https://ethansk.github.io/the-fleet/#pair) on both computers. Choose **Check again** or **Reload list**. An already registered computer appears in the sidebar. |
| SSH timed out or permission denied | Keep the ship awake. Check Remote Login or sshd, the allowed user, address, key and network. Compare the SSH host fingerprint directly with the ship owner. A changed key needs investigation. Retry the hostname check first. |
| Reached, but tools missing | Use `agent-bridge run MyShip "command -v python3"` with the missing tool’s name. Install it on the ship or add its directory to that ship’s PATH in settings. Check again with `the-fleet doctor --machine desk`. |
| Busy or reserved | Look in Work and check `the-fleet state --fresh`. A connected ship may have no free slots. Wait for its work to finish or use another eligible ship. |

### Different networks

For machines on different networks, install and sign in to the same trusted [Tailscale network](https://tailscale.com/download) on each.
After pairing, run `agent-bridge config MyShip --internet-host YOUR_TAILSCALE_NAME` on the sending computer to set the pairing's `internet_host` to the stable tailnet IP or DNS name. This route
takes precedence over the LAN route. Enable the ship's normal SSH service and
pair it using an authorized SSH key. For a dedicated unattended ship, its owner
can disable device-key expiry in Tailscale's admin console; this is separate from
SSH-key authorization. Do not store Tailscale login tokens in project files. See the official [key-expiry guide](https://tailscale.com/kb/1028/key-expiry) and [MagicDNS guide](https://tailscale.com/docs/features/magicdns).

### Service and pairing settings

Agent Bridge owns host/user/SSH-key paths in its pairing config. The Fleet's
private `~/.the-fleet/machines.json` owns ship limits, aliases, tool PATH and
remote scratch root. One physical ship must use one scratch root. Never copy
private keys into a repository. SSH remembers new host identities and refuses
changed host keys; verify a new ship's fingerprint through a trusted channel.

The CLI auto-starts the local service. On macOS, `the-fleet service install`
writes an optional per-user LaunchAgent and prints its load command. It starts
at login and restarts after failure; it does not require administrator access.
On Linux, a user service can run:
`python3 /path/to/bin/service-lock.py /path/to/node /path/to/bin/the-fleet.js service serve`.
Set `THE_FLEET_HOME` consistently for all clients and the service to share one
installation. Legacy `FLEET_RUNNER_HOME` is also accepted. Different explicit
homes are independent installations, not a global scheduler.

`the-fleet <command> --help` (or `-h`) displays usage without starting or
contacting the service, reserving a ship or executing the command. Help after
the `--` separator belongs to the profile command and is passed through normally.

### Ship internals

Process owners use a platform start identity. On Linux this combines the
kernel's process start ticks with the boot ID, so wall-clock corrections do
not make a living supervisor appear orphaned. macOS keeps its existing
normalized `ps` start value. Older owner records remain readable in their
original format; installing a new controller never rewrites an active job's
ownership record. The identity helper has one source and is composed into
the inline supervisor checks, upload receivers and finalizers.

For profiles using `isolatedTmp`, Linux jobs use a short private directory
under `/tmp/fleet-<uid>/` so Unix socket names fit even with long job paths.
One ownership helper supplies the job, finalizer and guarded stale cleanup.
It removes that directory only at the normal scratch-cleanup boundary; failed
finalizers keep it for recovery. A sibling owner record survives interrupted
deletion. Unmarked paths, symlinks and mismatched owners are refused, while
older jobs and macOS keep their existing `job/tmp` behavior. Like other system
temporary files, these Linux files may disappear on reboot or OS temp cleanup;
durable reports still belong in declared artifacts.

## Agent Bridge extension

[Agent Bridge’s optional Fleet extension](https://github.com/EthanSK/agent-bridge/tree/main/extensions/the-fleet) documents installation. Its CLI delegates
`agent-bridge fleet ...` to this package. Its MCP server exposes
`bridge_fleet_state` and `bridge_fleet`; the latter submits jobs, polls operations,
cancels jobs and manages reservations. Set `THE_FLEET_BIN` in Agent Bridge's
environment if `the-fleet` is not on its PATH. No second runner is embedded in
Agent Bridge. Existing MCP clients need a reconnect after installing new tools.

## A request each time, or optional saved profiles

A recipe is simply saved job details: which source files, command, preparation,
limits and success evidence to use again. It is optional, and it is not a cached
answer. Every run reads current source, checks the ship and produces a receipt.
Saving a profile avoids repeatedly spelling out a complicated test command.

For a saved example, put this `the-fleet.json` in an empty directory. Run
`the-fleet register the-fleet.json --source .` there, then open **Projects**
and run **hello-fleet → check**. The ship receives only the manifest and prints
its hostname. For your own project change the ID, selected files and command.

```json
{
  "schemaVersion": 1,
  "id": "hello-fleet",
  "sync": { "include": ["the-fleet.json"] },
  "profiles": {
    "check": {
      "description": "Show the ship’s hostname",
      "kind": "check",
      "argv": ["hostname"],
      "timeoutMinutes": 1
    }
  }
}
```

For a one-time request, write JSON (or pipe it on stdin):

```json
{
  "project": "example",
  "source": "/path/to/current/worktree",
  "files": ["package.json", "package-lock.json", "src/**", "test/**"],
  "prepare": [["npm", "ci", "--no-audit", "--no-fund"]],
  "command": ["npm", "test"],
  "timeoutMinutes": 10,
  "requires": { "tools": ["node", "npm"] },
  "success": { "minTestCount": { "pattern": "# tests (\\d+)", "min": 1 } }
}
```

```sh
the-fleet submit request.json
the-fleet submit request.json --machine first
the-fleet submit request.json --machines first,second
the-fleet submit request.json --dry-run --machine first
the-fleet register /path/to/project/the-fleet.json --source /path/to/project
the-fleet run example test
the-fleet run example test --source /path/to/another/worktree
```

One-time requests are not registered. Saved manifests live wherever their owner
chooses; registrations store a pointer and source root in the private state
directory. Unpinned runs compare eligible ships by memory pressure, then by
available RAM plus usable swap. With equal headroom, more available RAM wins,
then the saved default. Saved runs, one-time submits and automatic external
reservations use the same comparison. CPU load is diagnostic. The coordinator
still checks live reservations and resource conflicts at admission.
A manifest's explicit `defaultMachine` preserves a project-specific ship rule.
Use `--machine worker` to pin a saved run or one-time submit to one ship.
Use `--machines first,second` for an ordered list of candidates. Submit rejects
unknown, repeated or conflicting ship options instead of ignoring them.
For wrappers that construct a private one-time request internally, set
`THE_FLEET_MACHINE=worker` on that wrapper's invocation. Its `submit` child uses
the same binding worker selector without changing the request JSON, registrations
or worker settings. Explicit `--machine` or `--machines` flags take precedence.
This environment control applies to normal and dry-run `submit` calls only;
without it, automatic selection is unchanged. For example:

```sh
THE_FLEET_MACHINE=first the-fleet submit request.json
```

No automatic local fallback runs tests on your laptop.
Physical hardware, real microphone/camera and live desktop tests still run on
the computer that owns those resources.

For the complete existing manifest contract, use
`{"source":"/path/to/worktree","manifest":{...},"profile":"test"}` instead of
the shorthand fields. `manifest` is the same schema-version-1 object used in
`the-fleet.json`; all exclusions, byte limits, extra inputs, environment, finalizer,
temporary-folder and output settings go through the same validator. No project
registration is created. Keep `manifest.id` stable to reuse verified rsync baselines for that project's
worktrees. A cache name alone does not identify a project.

`submit request.json --dry-run [--machine worker]` returns the existing source
plan, including `source.digest`, without contacting a ship or starting a job.
Use the same request and selected ship when comparing source after a build.
It reads current on-disk files, so edited inputs change the digest. Ship-specific
settings belong in private machine `env`; `requires.machineEnv` names settings a
ship must supply. Machine values override generic profile values.

Each new job also returns a small `resources` summary in its receipt: sampled
process-group peak RSS, peak summed process CPU percentages and sample count.
The existing supervisor samples approximately every five seconds while the job
is running, with no extra waiting or idle monitor. These are estimates: short
processes can be missed, RSS includes shared pages and ps CPU percentages are
process-lifetime averages. This starts a bounded measurement history; it does
not yet predict each workload's resource cost. The 500-entry controller index
keeps these small summaries, job duration and source digest after the full receipt folder is pruned. Automatic
receipts include `placement` values explaining the chosen ship.

## Run outcomes

Each receipt records one outcome. `passed`, `failed` and `timed-out` are the
job's own result; failing tests are a valid result. `cancelled`, `aborted` and
`refused` give no result: the run was cancelled, its source changed before the
job started (`abort.path` names the file and nothing ran), or no ship accepted
it. `error` means The Fleet itself failed: a connection or upload, output
verification, or cleanup it couldn't confirm. A source change with unconfirmed
cleanup stays an `error`. The desktop app shows results green or amber, no
result grey and errors red.

Exit codes are unchanged: an abort still exits 2 and output verification 8.
Receipts written before `aborted` existed recorded a source-change stop as
`error` and output verification as `failed`. Run history and `results` show
these as `aborted` (only with confirmed cleanup and no job start) and `error`.
The receipt files keep what they recorded. Finished operations report the same
`outcome`, so clients needn't infer it from the exit code.

## Shared controller setup

Register a project's recipe once with `the-fleet register` to enable it. Apps can
then resolve the current checkout through the same coordinator:

```sh
the-fleet project resolve --source "$PWD" --manifest "$PWD/the-fleet.json"
```

The JSON result is `{ "project": null }` for an unregistered workspace. A match
contains `id`, the current `sourceRoot`, and the current `manifestPath`. Linked
Git worktrees match by their common repository and project subdirectory. A
missing or mismatched recipe is an error; resolution never substitutes the
registered main checkout. Submit the current recipe and source with the normal
`the-fleet submit` command, preserving the app's per-run arguments/environment.

`GET /v1/config` exposes the effective `paths.runsDirectory` and a separate
`controller` object with `revision` and the optional `runsDirectory` override.
`PUT /v1/config/controller` accepts `{ "revision": "...", "runsDirectory":
"/existing/results.noindex" }`; use `null` to restore the default. The directory
must already exist. The private setting is stored in `settings.json`, separately
from the ship inventory. New jobs read it without restarting the service;
already-started jobs keep their destination. An explicit per-request destination
wins, followed by an environment override, the controller setting, then
`runs.noindex` under the state folder. An unavailable configured drive refuses
writes instead of quietly filling another disk; settings remain accessible.

## Shared job capacity

Ordinary managed jobs share a ship, up to private ship setting
`limits.maxConcurrentJobs` (default 2, range 1–16). These are **job slots**,
not estimates of a job's future CPU/RAM use. Disk and configured memory-pressure
limits still apply. The memory floor (`limits.minAvailableMemoryGiB`) uses
estimated available RAM plus unused swap reported by that OS. On macOS the swap
volume must also meet `limits.minFreeDiskGiB` before swap counts. Free disk does
not count as swap capacity, and host swap does not extend a guest VM.

On WSL2, the disk reading for both status and admission is the smaller of
Linux free space and free space on the mounted Windows drives. The virtual
disk can report spare capacity even after Windows runs out of room to grow it.
Keep the drive holding the distribution mounted in WSL. The guest cannot tell
which drive holds its virtual disk, so a second low drive can also limit work.
If no Windows drive is visible or a reading fails, the probe reports zero
usable space. Keep a positive `limits.minFreeDiskGiB` to block new work then.

Browser/E2E work also respects `limits.maxConcurrentE2eJobs`. Omit it to keep
older inventories' ordinary limit. Raising ordinary capacity need not raise this
separate ceiling. E2E jobs still consume an ordinary slot as well; both limits
must have room. The coordinator and inherited remote kernel locks enforce them.
State exposes the E2E limit and usage under `capacity.e2e`.

Shared managed jobs receive `FLEET_RUNNER_JOB_SLOT`, the one-based ordinary
slot held by the existing remote kernel guard. Simultaneous jobs on that ship
have different slot numbers; a released slot can be reused. Clients can derive
their existing indexed runtime ports from it without adding a second capacity
setting. It is an active-job identity, not a persistent reservation after a
failed cleanup; clients must retain their normal runtime ownership checks.

Profiles and one-time requests accept `workload: "e2e"` or `"standard"`.
Without an override, familiar `e2e`, `playwright` and `cypress` tokens in the
profile name or command select the E2E budget. For opaque scripts or dynamically
selected tests, declare the workload explicitly; the runner cannot infer hidden
commands. External reservations accept the same `claim.workload` or CLI
`--workload e2e`. This does not remove desktop, cache or exclusive conflicts.

Set a profile's `exclusive: true` for work which needs the ship alone.
Declare ship-local conflicts in `resources`, for example `["port:4200"]`.
GUI profiles automatically claim `desktop`. Each job still gets independent
source, temporary files, cancellation, finalizers, outputs and receipts.
Ordinary state includes every `assignments` entry and `capacity` with the
slot limit, usage, free slots and drain state. Named conflicts can refuse a
particular job even when a slot is free.

A named cache remains serialized unless its owner explicitly sets
`cache.concurrent: true` after checking its tools support simultaneous use.
Concurrent users can share the same cache name. Each worktree has a verified
rsync baseline that jobs copy into their own private trees. A full cache
can still run with disposable source. The optional `cache.setup` can reuse
installed dependencies with private copies on macOS. See the
[execution guide](docs/execution.md#reusing-installed-dependencies). On macOS,
the sender uses the OS file cache when supported; older/GNU receivers keep
their existing options. Fully ephemeral controller source copies use
`source-staging.noindex` under the Fleet state home, normally on the internal
SSD, and are removed after upload or reclaimed after a dead owner. Retained
logs, results and recovery archives stay in the configured external run store.
This staging location is independent of `TMPDIR` and the results setting;
an explicit state-home override relocates it with the rest of that state.
Cache usage stays protected through uploads and job
children. Post-job retention can evict an over-limit cache only after its last
user leaves; the limit is a retention cap, not a hard concurrent disk quota.
For a work root on a sparse disk image, deleting jobs releases space inside the
image. The image can keep unused bands allocated on its backing drive.
`node bin/compact-worker-image.ts <machine>` reads both measurements.
With `--apply`, it uses the existing coordinator drain and activates only after
the worker is idle. A configured Colima Docker profile is paused and resumed
only if its endpoint matches and no running or stopped containers or Kubernetes
are present;
its file share otherwise pins the image. Other readers, including Fleet status
probes, can also keep it busy. The helper waits only while native `lsof` observes
readers, then attempts normal detach. Up to three normal busy refusals are
recorded with process IDs and command names before restoring the runtime;
unverified or persistent readers leave the image mounted. It never forces detach.
For a dedicated single-volume APFS image, it uses native filesystem resize to pack live
blocks before `hdiutil compact`. It restores the original logical capacity,
volume UUID and ownership setting before releasing the reservation. Busy workers
are deferred. A failed restoration retains the reservation and its private recovery
receipt in the Fleet state home. Run this foreground command during an
authorized maintenance review when unused image allocation has grown materially.
Use immutable/versioned executable paths or setup-only locks when two versions
would otherwise replace each other's binaries. Do not opt in an unsafe tool.

Existing external reservations remain exclusive. An external client can opt
into slots through `reserve --shared --resources port:4200` (or API
`claim: {mode:"shared",resources:["port:4200"]}`). Keep the claim while using
SSH. For a shared external release while neighbours remain busy, explicitly
attest your own work stopped with `release --work-stopped`; the token is still
required. Expiry/restart retains the claim's capacity and conflicts until
verified release; neither proves an arbitrary SSH command ended.
If the client disconnects while worker checks are still running, the abandoned
request leaves the ship available for another reservation.

If an external reservation's token is lost, a local operator can recover the
exact expired claim through the running coordinator. Confirm that the owner's
SSH and GUI work has stopped and its port forwards have closed. Use Fleet state
to get the reservation ID, owner, ship ID and physical fingerprint:

```sh
the-fleet recover-external-reservation --id ID --owner OWNER --machine SHIP \
  --fingerprint FINGERPRINT --work-stopped
the-fleet state --fresh
```

Live recovery checks the same physical ship for active work and preserves
every other reservation and job. It can release the expired claim while a
separate, verified stale managed lock is retaining outputs. Normal release,
forwarding and renewal still require the token. When the coordinator is
already offline, recovery uses its exclusive local lock and requires a fully
idle ship. `--wait-for-stop` explicitly queues for that offline lock for up
to 15 seconds for older coordinators that lack the live route.

For maintenance, `reserve --drain` (API claim mode `drain`) stops new admission
without cancelling existing jobs. It returns `ready:false` and no connection.
Call `activate --id ... --token ...` after jobs finish; a fresh idle check and
no neighbouring claims are required before it becomes exclusive and returns
the connection. Keep renewing it. Releasing an unactivated drain cancels the
barrier. Legacy exclusive supervisors and maintenance share the same permanent
kernel admission inode with the shared readers, so they cannot overlap.

`cancel --job JOB --machine WORKER` and `lock clear --job JOB --machine WORKER`
target one shared job. Unscoped cancellation refuses to guess among shared
jobs. Stale recovery needs exclusive admission and never kills a neighbour.
`status` lists each shared job and its exact recovery target. The native app's
Work tab lists simultaneous operations. The ship cards, sidebar, profile picker
and Overview count use the same decision about new work. A shared reservation
or running job can leave slots available. Full means the slots are occupied.
Blocked means pending reports have reached the ship's limit, even if slots
are free. Reports turn amber at four fifths of the limit or with one place
left. Open a ship to see the reservations, reasons and pending job IDs.
Recover beside a report requests a verified transfer of just that job.

Status counts job/cache storage only within a shared five-second budget. Slow
or failed size scans leave those sizes unknown while locks and recent results
still return. State marks this as `storageInventoryComplete: false`; it does
not mean zero storage or unavailable job capacity. These best-effort inventory
counts do not change admission, cache-retention or artifact-size checks.

## Ship inspection and safe cleanup

`state --fresh` remains read-only. It now includes the top 20 processes by resident
memory (RSS), process IDs, parent/group IDs, owner IDs, CPU use and elapsed time.
Only executable names are collected, never command arguments. `memoryAssessment`
flags high resident use for investigation: at least 512 MiB or 10% of ship RAM,
whichever is larger. A snapshot does not establish a leak; shared resident pages
can be counted in several processes. Raw swap remains display-only.

`the-fleet maintain [--machine worker]` inspects and automatically reclaims only
an exact, marked stale Fleet job. The same bounded foreground check runs before
managed-job admission and external reservation requests. This check can release
an unverified managed reservation when the worker proves that job's cleanup
is complete. External reservations and active managed work stay protected.
Read-only discovery never cleans anything. There is no background watcher.
Managed admission and explicit maintenance can also retry a pending report
as described below. Requesting an external reservation does not retry reports.

Cleanup rechecks the observed job under the existing permanent kernel admission
guard. Its supervisor, job group, upload and finalizer must be gone. A missing
marker, changed job, symlink or unknown owner is retained. Existing finalizers and
bounded output capture run before scratch deletion, preserving failed evidence
and pending outputs. An uncertain cleanup keeps coordinator ownership for recovery.
Use `recover-reservations` to reconcile all interrupted managed reservations in
one lightweight inspection per worker. A finished job with a matching result,
finished finalizer and no remaining lock or scratch can be reconciled while
another job runs. An absent job without that completion evidence needs an
idle worker. A matching stale lock retains ownership for guarded cleanup even
after the process exits. Recovery leaves retained outputs in place. External
work uses its token for normal release or exact recovery for an expired claim.
The latest maintenance result is
included in ship state with its observation time.

## Discovery and your own SSH

```sh
the-fleet state --fresh
the-fleet reserve --owner my-agent --label "Focused tests" --machines worker
the-fleet renew --id RESERVATION_ID --token RESERVATION_TOKEN
the-fleet release --id RESERVATION_ID --token RESERVATION_TOKEN
```

Reserve returns connection information (including an SSH key path, never its
contents), current health, a reservation ID and a private token. Keep the token
out of shared logs. The ship remains reserved until release is verified.
Reservations are private mode-0600 state. Their stored token is hashed.
The `connection` also carries the ship's registered `remoteRoot`, `pathPrepend`
and optional `dockerContext`, so an owner can run its own commands in the
registered worker environment. Other machine environment values stay private.

### Loopback port forwards

```sh
the-fleet forward --id RESERVATION_ID --token RESERVATION_TOKEN --ports 3021,18101:18101
the-fleet forward stop --id RESERVATION_ID --token RESERVATION_TOKEN
```

An external reservation can ask the coordinator to hold `ssh -N -L` forwards
from this computer's `127.0.0.1` to the ship's `127.0.0.1` over the same paired
route. The coordinator owns that ssh session, so the forwards outlive the
client's CLI and browser sessions; they end on `forward stop`, on `release`
(after ssh has exited), or when the service itself stops. Nothing listens
outside loopback on either end, and nothing is installed on the ship.

The first `forward` request waits for SSH to bind its local listeners, or
fails with a fixed, address-free category such as an occupied local port.
A repeated request for the same ports returns the current forwarding state;
callers must require `state: "connected"` before using it. A repeat can return
`reconnecting` while SSH is being replaced. The same owner must finish a stop
before requesting those forwards again. A session that later drops
(sleep, a Tailscale blip, a ship reboot) is reconnected with bounded backoff
while the reservation keeps it; `state` shows each reservation's `forwarding`
with its `state` (`connecting`, `connected`, `reconnecting`, `failed`,
`stopped`), ports, attempt count and a fixed failure detail, without raw SSH
stderr or private routes. Whether the service
behind a remote port answers is the owning app's health check, not the
coordinator's. Forwards are not persisted: after a service restart, request
them again with the same reservation. A local port already forwarded by
another reservation is refused, naming its owner.

Clean shutdown and release wait for SSH to exit. A forced coordinator crash
outside a service manager can leave an orphaned SSH session holding local
ports; inspect and stop that exact process before reusing or releasing the
reservation. Expiry or a restarted coordinator does not prove those forwards
stopped. The launchd installation also owns its job's process group.

## Local API

HTTP runs over `~/.the-fleet/service.sock` (mode 0600), not an open TCP port.
`the-fleet rpc METHOD /v1/path [body.json|-]` uses the same API for integrations.

| Route | Purpose |
| --- | --- |
| GET /v1/health | Service identity and process ID |
| GET /v1/state?fresh=1 | Ship observations and ownership |
| POST /v1/submit | `{cwd, owner, request, machines?}` for one-time details |
| POST /v1/submit/plan | `{cwd, request, machine?}` for a one-time source preview |
| POST /v1/maintenance | `{machine?}` for inspection, guarded stale-job cleanup and a possible report retry |
| POST /v1/reports/recover | `{machine, fingerprint, jobId}` requests one verified report. HTTP 202 accepts the check. Read `reportRecovery` on the ship for its outcome. |
| POST /v1/command | `{cwd, owner, argv}` for existing CLI operations |
| GET /v1/operations/ID?offset=N | Poll output/result; also keeps job alive |
| POST /v1/operations/ID/cancel | Idempotent cancellation; optional `{forceDisconnect: true}` explicitly disconnects SSH |
| POST /v1/reservations | `{owner, label, machines?, ttlSeconds?, claim?}` |
| POST /v1/reservations/recover | `{id, owner, machineId, fingerprint, workStopped:true}`: recover one expired external claim |
| POST /v1/activate | `{id, token}`: activate a drained ship after fresh idle proof |
| POST /v1/renew or /v1/release | `{id, token, ttlSeconds?}` |
| POST /v1/forwards | `{id, token, forwards: [{localPort, remotePort}]}`: hold loopback ssh forwards for an external reservation |
| POST /v1/forwards/stop | `{id, token}`: end that reservation's forwards and wait for ssh to exit |
| POST /v1/recover?machine=ID | Verify and clear interrupted managed ownership for one ship; omit the query for the whole fleet |
| GET /v1/config | Ship settings, controller revision and effective results folder; environment names only |
| PUT /v1/config/controller | `{revision, runsDirectory: absoluteNoindexPath \| null}` shared results-folder default |
| POST /v1/projects/resolve | `{source, manifestPath?}` resolves current-worktree registration or returns `project: null` |
| GET /v1/pairings | Agent Bridge pairings with route kind; key paths reported as present, never shown |
| POST /v1/pairings/check | `{target, remoteRoot?, id?}` read-only check: reachability, identity, `sameAs`, `dispatchingComputer` |
| POST /v1/machines | `{revision, id, target, description?, aliases?, remoteRoot?, pathPrepend?, env?, limits?, makeDefault?}` |
| PUT /v1/machines/ID | `{revision, ...changed fields}`; `env` is `{NAME: {keep: true} \| {value}}` |
| DELETE /v1/machines/ID?revision=R | Remove the entry only; pairing, remote folder and runs stay |
| GET /v1/projects | Registered projects and profiles from their live manifests |
| POST /v1/projects/ID/plan | `{profile, machine?}` what a run would send; contacts no ship |
| POST /v1/projects/ID/run | `{profile, machine? \| machines?, owner?, detached?}` runs a saved profile |
| GET /v1/operations | Retained operations with label, owner, ship, job IDs and, once finished, `outcome` |
| GET /v1/runs?limit=N&project=P | Finished runs from receipts, across run stores |
| GET /v1/runs/JOB?tail=BYTES | One receipt with bounded stdout/stderr tails |

Submit returns an operation ID promptly. API clients poll within 75 seconds; an
abandoned non-detached operation is cancelled, with remote cleanup governed by
the supervisor. CLI polling is automatic; managed CLI `run` and `submit` use the
existing `detached: true` option so controller sleep does not abandon them.
Output retained in the service is bounded; full job logs/receipts live in the
private run store. `THE_FLEET_RUNS_DIRECTORY` (legacy
`FLEET_RUNNER_RUNS_DIRECTORY`) can select an existing absolute `.noindex` store.

`detached: true` (on submit, command or profile run) opts out of abandonment:
the operation is never cancelled for missing polls and still ends at its own
profile deadline or an explicit cancel. Add `observe=1` when polling an
operation you only watch; it reads output without acting as its heartbeat, so
abandoned work is still cancelled. The coordinator records where each managed
receipt was written in a bounded `run-index.json`, so run history covers every
run store; a pruned or unmounted receipt is listed as unavailable.

After source upload is verified, a dropped SSH connection leaves the bounded
worker job running under its original deadline. Explicit cancel still stops it.
Logs keep draining and available declared outputs remain for normal
`the-fleet recover JOB --machine SHIP`; no command is replayed. An upload that
never completed is still aborted. The original interrupted receipt stays an
error, rather than inventing a confirmed test result.

Cancel during source preparation prevents the supervisor from starting.
After a disconnect, cancelling a retained operation checks the original
reservation, ship identity and exact live job again. A successful request
means cancellation was requested. If the target cannot be verified, inspect
`the-fleet status --machine SHIP` before using `the-fleet cancel --machine SHIP --job JOB`.
Cancellation never releases a reservation on its own.

A foreground check before a managed run or during `maintain` can start one
automatic return per ship. The controller matches pending IDs to its last
500 indexed runs by ship name and physical identity. It checks a rotating
batch of up to eight candidates for finished cleanup. It attempts each
eligible transfer once per coordinator session while the ID is remembered.
The original result stays unchanged. An admission refused at the limit may
need another attempt after the report arrives. Jobs are never resubmitted.

State includes `pendingReportLimit`, `health.pendingArtifacts` and up to 500
`health.pendingJobs` IDs. The ship's `reportRecovery` shows the last transfer
and its destination or error. The app can request an older report explicitly.
Both paths recheck the ship and job, require space for the archive and
extraction, and verify the complete file set before acknowledging delivery.
Recovered files and a receipt go under `returned.noindex/JOB` inside the
controller's runs folder, outside normal run rotation. Manage these saved
copies separately. If the job is missing from the index or the service has
restarted after a failed transfer, ordinary CLI recovery is still available.

If a declared report is missing, ordinary recovery keeps the archive.
`the-fleet recover JOB --machine SHIP --allow-partial` saves the verified
files and lists missing outputs in `recovery.json` before acknowledging the
partial return. This clears the pending archive. Incomplete output still
exits 8 and the original receipt stays unchanged. A hash or extraction
failure always leaves the remote copy in place.

Ship-settings writes re-validate the whole registry with the CLI's parser and
need the `revision` they were based on; a stale revision gets HTTP 409 with
`code: "revision-conflict"`. Changing a ship's pairing or remote folder is
refused while it has a reservation or coordinated run; moving the remote folder
also needs the current folder's job lock verified free. A run admitted with
superseded route or folder settings is refused before it starts. Errors carry a
`code` (`invalid`, `busy`, `not-found`, `revision-conflict`, `unknown-route`).

See [managed execution](docs/execution.md) for source selection, optional rsync,
artifacts, cache limits, finalizers and recovery. See `the-fleet --help` for the
complete CLI. Internal `fleet-runner` protocol/path markers remain stable for
existing ships; they are not a second implementation.

Returned regular-file artifacts retain their tar/PAX modification times, to the
precision supported by Node and the destination filesystem. This also applies
to recovered artifacts. Paths, sizes and content hashes are still checked;
malformed or unrepresentable timestamps are rejected. Directory and symlink
timestamps are not restored.

If declared output exceeds a profile's `maxArtifactMiB`, no archive is sent.
The original output and job ownership are retained for inspection and explicit
recovery instead of deleting the only report copy. The original command is
not replayed, and its result remains recorded. Other jobs sharing that resource
may wait until the retained output and ownership are resolved.

After inspecting a finished job's complete output, an operator can explicitly
allow a larger return for that job alone:

```sh
the-fleet lock clear --machine worker --job JOB_ID --max-artifact-mib 576
the-fleet recover JOB_ID --machine worker
```

The optional allowance is a whole number from 1–8192 MiB and requires an exact
job ID. It never reduces the current bound or changes a profile or ship setting.
The same kernel admission and stale-owner checks apply, so a busy neighbour
refuses the change. Fleet saves the original budget and an audit of each explicit
increase before applying it. An already captured archive keeps its existing
bound. Capture still verifies and retains every declared output; normal recovery
checks hashes and records both original and recovery bounds before ACK. Failed
capture retains source and ownership. The original command, result and receipt
are never replayed or rewritten. Omit the option for the unchanged ordinary cap.

## Large temporary output archives

### External working volumes

`remoteRoot` can place the whole worker folder on an external Mac-formatted
volume. Jobs, build output, reusable dependencies and kernel locks then stay
together, so source/setup clones do not cross disks. Set its optional
`rootVolume` through the same revision-checked machine API:

```json
{
  "rootVolume": {
    "mountPoint": "/Volumes/Builds.noindex",
    "volumeUuid": "00000000-0000-4000-8000-000000000001",
    "backingVolume": {
      "mountPoint": "/Volumes/External",
      "volumeUuid": "00000000-0000-4000-8000-000000000002"
    }
  },
  "remoteRoot": "/Volumes/Builds.noindex/FleetRunner.noindex"
}
```

Use actual UUIDs. `backingVolume` is optional for a directly formatted drive;
include it for a sparse disk image so physical free space also limits admission.
The mounted work volume and backing drive are verified and pinned before the
normal scripts access the root. A missing or wrong volume refuses access without
creating a mount point or falling back to the internal disk. Observation does not
mount an image. Provision its native mounting separately. The internal macOS
disk still needs the configured reserve for swap and tools with their own paths.
Status, cancellation and recovery remain available when the volume is full.

Container VMs have their own host-directory shares. When moving `remoteRoot`,
update those shares as well, preserving any old paths still in use. Restart a VM
only after a drain reservation becomes exclusive and its other work has finished.
Before admitting container jobs, verify the new root inside the VM and run a real
bind-mounted container that reads an actual source file and exchanges a fresh
file with the host. Host filesystem and native-job checks do not prove VM access.

Changing the root or its volume identity requires that worker unreserved and
its old locks free. Preserve pending output and old receipts during migration;
changing this setting does not migrate or delete the old folder. Other workers
and existing internal-root configurations keep their current behavior.

### Output-transfer archives

Project `the-fleet.json` files describe jobs. Personal ship locations and devices
belong only in the private machine registry. A ship can opt into large-archive
scratch through its `largeScratch` setting, for example:

```json
{
  "mountPoint": "/Volumes/External",
  "volumeUuid": "00000000-0000-4000-8000-000000000001",
  "directory": "AgentScratch.noindex/the-fleet",
  "minFileMiB": 64,
  "minFreeGiB": 8
}
```

Replace the example UUID with the actual volume UUID. On macOS, inspect
`diskutil info -plist /Volumes/External`; on Linux the configured UUID must
resolve through `/dev/disk/by-uuid`. The mount must be a real non-root mount,
and the dedicated relative directory must include a `.noindex` component.
An existing empty root can be provisioned in advance. Unmarked personal
contents, symlink paths, wrong identities, read-only volumes and insufficient
free space are refused; the runner never creates a missing mount point.

Set this object through the existing revision-checked `PUT /v1/machines/ID`
API (along with its current `revision`); `largeScratch: null` disables it.
Unrelated settings edits retain it. Changing the destination requires that
ship to be unreserved. Keep real drive names and UUIDs out of project recipes.

The automatic consumer is the ship's output-transfer `artifacts.tar.part`
and `artifacts.tar`. When the combined logical size of declared outputs reaches
`minFileMiB` (default64), their archive is written into a unique owned directory
on the verified volume. Space for that archive plus `minFreeGiB` (default8)
must remain available. This is a space check, not a filesystem quota.

Small output archives, source, dependencies, caches, ordinary `TMPDIR` and Docker
keep their existing locations. This setting leaves hot job/cache paths unchanged. Upload tar is streamed directly and has
no temporary ship archive to relocate. This setting does not redirect all
temporary files or change where a project's build tools write their outputs.

The archive reader/writer and cleanup use pinned file descriptors and per-job
ownership. Hash verification, limits, ACK and recovery stay in force. Verified
return cleans the job's external archive directory on success, failure and
cancellation. Unacknowledged results remain recoverable; a changed/missing drive
or uncertain ownership retains output and the job's ownership for inspection.
The root ownership marker and allocation guard remain for later jobs.

## Disk-space notifications

The shared coordinator sends one controller-local notification when an actual
operation encounters an internal low-disk refusal or an external archive-space
refusal. A skipped ship still counts when another ship succeeds. Status
polling, ordinary busy slots, memory refusals and normal size-based USB use stay
quiet. The existing admission, archive selection and cleanup rules do not change.

The production service reuses `agent-bridge notify --local` from its PATH, with
its existing native notification support. Agent Bridge is optional; an absent
or failed sender is logged without changing the operation result or retrying the
notification. Other service embedders can supply `ApiOptions.notifyDiskSpace`;
isolated API fixtures default to no notification sender. No new monitor or
background polling is installed.

## Desktop app

`desktop/` is a native SwiftUI app named The Fleet that lives in the Dock. It
shows availability on a nautical chart. When you add a computer, the app picks
a random unused portrait from [30 ships](https://ethansk.github.io/the-fleet/#ships).
After all 30 are in use, it picks among the least used designs. These choices
stay on this Mac, keyed by fleet home and computer ID. The first time you open
an existing fleet, the app keeps the original three designs where possible.
No agent, network request or image generation is needed to pick a ship.
The hardware symbol and name identify the computer,
and a separate status badge shows whether it can take work. Each mark on the
load strip represents one CPU core. The cards also show memory, disk space,
current work, reservations and pending reports.

Open a ship to inspect its health, recent jobs and connection. Add ships from
Agent Bridge pairings, change their settings or remove them. You can run saved
profiles, view receipts and logs, and cancel coordinated runs.

The running light pulses until the work ends. It stays steady with Reduce
Motion enabled. The app pauses live output while the job view is in the
background and resumes from its last position when you return. Only the
on-screen log is shortened for large outputs. The saved logs are unchanged.

It is only a client of the one local coordinator over its socket. It never runs
jobs, stores ship settings or copies connection details. When nothing is
listening it can start the service through the installed CLI's own kernel-locked
auto-start, detached from the app. Quitting the app leaves the service and every
job running; runs it starts are `detached`. It finds the service folder and CLI
through the login service (`the-fleet service install`), `THE_FLEET_HOME`, an
installed `the-fleet` command, or its Settings window.

```sh
desktop/Scripts/package-app.sh          # writes desktop/build.noindex/The Fleet.app
```

The script compiles with SwiftPM, exports the transparent ship artwork from
`desktop/Resources/FleetShips.png` to every macOS icon size, assembles and
signs the bundle (ad-hoc unless `CODE_SIGN_IDENTITY` is set) and installs
nothing. `THE_FLEET_APP_BUILD_DIR` and `THE_FLEET_SWIFT_SCRATCH_PATH` move its
output. Building needs Xcode 16 or newer (Swift 6 toolchain) on macOS 14 or
newer. The app includes the command sources in Contents/Resources/FleetCommand.
It can install those for the current account. Node 22.18+, Python 3 and SSH are required. Packaging also creates
`The Fleet.app.zip`, preserving the bundle and executable permissions. The
`desktop-package` profile returns that ZIP through The Fleet with its hash
verified, so a ship build can be installed on the coordinating Mac.

## Development

```sh
npm ci
npm run typecheck
the-fleet register the-fleet.json --source "$PWD"
the-fleet run fleet-runner test
the-fleet run fleet-runner desktop            # Swift tests, including headless view rendering
the-fleet run fleet-runner desktop-package    # packages and signs the app on a worker
```

The core test suite uses disposable ship fixtures. Service tests cover
concurrent clients, alias contention, expiry, restart, API validation and kernel
singleton startup. Qualify lifecycle changes on a real ship too. Test fixtures
do not establish physical hardware or live desktop acceptance.

First-party code uses No-Sale Terms 1.0; see LICENSE and LICENSING.md. Source and the macOS download are published in this repository and its Releases.

### Overview ocean

Only the water below the painted horizon moves. The Mac app plays a silent,
local 18-second loop on a separate layer. It keeps playing while any part of
the window is visible, including in Low Power Mode and while another app has
focus. Fully covering, hiding or minimising the window pauses the loop.
Uncovering it resumes from the same frame. Leaving Overview releases the
player. Reduce Motion keeps the painted water still.

The wave renderer runs offline. To regenerate the bundled `Ocean.mp4` after
editing the waves, run `swift -O tools/render-ocean.swift` from the repository
root with FFmpeg and libx264 installed. Normal builds use the checked-in clip.

### Website

GitHub Pages serves [the website](https://ethansk.github.io/the-fleet/) from
`main` → `/docs`. Preview with `python3 -m http.server --bind 127.0.0.1 --directory docs`.
Edit the tagline in the two-line heading in `docs/index.html`. Run
`tools/site-assets.sh` on macOS to refresh the link titles and generate the
social card, web images and the Mac app’s ship sheet. Edit the original
illustrations in `tools/Artwork/`. The script uses Node.js, cwebp, ImageMagick and Chrome
(override the executable with `CHROME`). The ship selection example runs in
the browser with fictional data and never connects to a coordinator.

Choose a sea at the top of the page or open it directly.
[Tempest](https://ethansk.github.io/the-fleet/?sea=tempest) is the default.
Try [Northern Lights](https://ethansk.github.io/the-fleet/?sea=northern-lights),
[High Seas](https://ethansk.github.io/the-fleet/?sea=high-seas) or
[Sunbreak](https://ethansk.github.io/the-fleet/?sea=sunbreak).
Switching seas keeps the fleet and score in play. Copy the address to
share that view.

Drag to look around the flagship. Click a friendly ship or its matching
number at the top to take command. Click the water to fire there or the
sky to fire farther out. Click as fast as you like. Three hits on the red
sails sink a ship. The first rival appears
ahead after 12 seconds of play. Look to port or starboard for an immediate
encounter. Raise **Shield** on the ship under fire to intercept an incoming
shot. The shield faces the attack.

Click the island or choose **Sail to island** to dock. **Cast off** brings
you back to the battle with your ship and score intact.

Scroll past the waves to dive. Hold the pointer still to gather a school
of fish, then move it to guide them. Distant animals follow more slowly. For a longer battle, choose **Set sail**
to keep the sea in view while you read. **Dive** returns to the aquarium.
With a game control focused, use these keys.

| Keys | Action |
| --- | --- |
| Left and right arrows | Turn the camera |
| A, W, D | Look to port, ahead or starboard |
| 1, 2, 3 | Select the flagship, teal escort or ivory escort |
| F, S | Fire or raise a shield |
| Esc | Leave sailing mode |

The page, download link and setup guide work while the 3D scene loads.
At the surface, the ship loads first. The reef and wildlife arrive
independently. If you scroll straight to the aquarium, it can start
with either one. Both views share the same downloads.
Reduce Motion and browsers without WebGL 2 keep the still illustration.
The surface and aquarium use Three.js with separate animation clocks.
Each runs at up to 60 frames per second while visible. Pause or hide the
tab to stop both. Sustained slow frames lower detail in steps. Smooth
play brings it back up. Local storage remembers a detail level per scene
for up to a week or until the bundle changes. The score lasts for one visit.

Edit playback in `docs/water.js`. The 3D source lives in `tools/water/`.
Start with `ocean.js` for the surface or `aquarium.js` for the dive.
The editable ship, crew, island, reef, wreck and animals live in
`tools/Artwork/*.blend`. To refresh the models, run this from the project
root with Blender 5.3.1 on your path. You can narrow the loop to the
model you changed.

```sh
for model in Flagship Reef Wildlife Wreck Pelagic Island
do
  blender --background --factory-startup --disable-autoexec \
    "tools/Artwork/$model.blend" --python-exit-code 1 \
    --python tools/water/export.py || exit 1
done
```

Test and rebuild the self-hosted `docs/ocean.js` bundle after editing the
scene or exporting any models. The build also refreshes the asset URLs.
These tools are separate from the Mac app and command.

```sh
npm ci --prefix tools/water --ignore-scripts
npm test --prefix tools/water
npm run build --prefix tools/water
```

## Moving an existing state folder

New installations use `~/.the-fleet`. Existing `~/.fleet-runner` state keeps
working until its owner explicitly migrates it. Both CLI names, the Agent
Bridge extension and the desktop app still contact one coordinator. Custom
`THE_FLEET_HOME` (and legacy `FLEET_RUNNER_HOME`) folders keep their explicit
locations. Remote ship scratch names and protocol identifiers do not change.

Finish running jobs. On macOS, unload the login service if it is loaded:

```sh
launchctl bootout gui/"$(id -u)"/org.the-fleet.service
```

Then use:

```sh
the-fleet migrate-home --dry-run
the-fleet service stop
the-fleet migrate-home
```

The dry run makes no changes; it does not promise the service is stopped. The
actual migration refuses a live coordinator and locks out simultaneous startup.
It atomically renames the existing folder on the same filesystem; it does not
copy, merge or delete results. Ship settings, reservation ownership and
immutable receipt bytes stay unchanged. Mutable history and registration
pointers inside the old folder move with it; external result folders stay put.
The owned login-service plist is updated when present. Reload that service after
migration so launchd uses its new log paths, then open the updated desktop app.

If interrupted, run `the-fleet migrate-home` again. An incomplete migration
refuses coordinator startup. A completed migration record redirects clients
that still explicitly name the old default home, without creating another
writable state tree or a compatibility symlink. Two independent existing state
folders are an error requiring the owner to resolve them. No reservations are
released and no ship processes are stopped by migration.

## Release updates

Bump `package.json` and `package-lock.json` before publishing app changes. On a push to main, GitHub-hosted runners test the desktop package, build a universal Mac app and bind its archive hash to the source commit. A disposable hosted Mac verifies that exact artifact, signs it with Developer ID, notarizes and staples it, then signs the Sparkle feed using the existing key for `org.the-fleet.app`. It publishes the release only after these checks and verifies the public download. Existing release tags are never replaced.

This workflow publishes the desktop app; it does not restart, upgrade or replace the shared coordinator. It downloads checksum-verified Sparkle 2.10.1 tools into the job's temporary directory. See `.github/workflows/release.yml` and `scripts/release-app.py`.

## Release credentials

The release workflow signs on a disposable GitHub-hosted Mac. Its repository Actions secrets are APPLE_CERTIFICATE_P12_BASE64, APPLE_CERTIFICATE_PASSWORD, APPLE_ID, APPLE_TEAM_ID, APPLE_APP_SPECIFIC_PASSWORD and SPARKLE_ED25519_PRIVATE_KEY. The certificate export must include its private key, and the Sparkle key must match the public key already embedded in the app.

The job imports credentials into a temporary Keychain, verifies the selected build receipt, signs and notarizes the app, publishes with its scoped GitHub token, and verifies the public bytes. It removes temporary signing material on success or failure. No personal Mac or saved personal GitHub login is required.
