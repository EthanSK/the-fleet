# Fleet Runner lessons

- Idle jobs and a stopped Docker VM do not establish that a work image is free: read-only status wrappers also pin its filesystem. Before normal detach, check native open handles and wait only while observed readers remain, with a bounded deadline. Save busy-detach holders in result JSON before restoring the VM; a post-restoration process list cannot identify the original blocker. Retry only normal busy refusals, never force eject. The guarded Mini entry point qualified this path on 5 December 2026, preserving image identity, original capacity and ownership, restoring Docker and releasing its claim. A later successful retry does not establish which process caused an earlier unrecorded refusal.

- A sparse work image can retain USB allocation after normal job scratch deletion. Compare allocated band bytes with native APFS volume use and snapshots before calling it retained live files. Foreground reclamation must hold an activated coordinator drain, detach normally, compact with hdiutil, restore the exact backing image and volume UUID, and retain ownership if restoration is unverified. The daily reviewer invokes Fleet's maintenance helper when authorized; no independent prune timer is needed. Basic compaction can leave partly used bands allocated. A native shrink-to-minimum, compact and grow-to-original-capacity cycle packs a dedicated single-volume APFS image without replacing it or changing its UUID. Verify restored capacity before remounting. An idle Colima virtiofs share can still pin the disk; only pause the configured matching Docker profile when it contains no running or stopped containers and no Kubernetes, and restore it before release. Regression checks cover busy detach, failed compact, failed remount, mismatched identity and runtime preservation. Verified on 2-3 December 2026.

- Linux Unix-domain sockets can exceed their pathname limit before a browser test starts when `TMPDIR` includes the full Fleet job ID. Isolated Linux temp paths therefore need a short private namespace shared by the supervisor, finalizer and guarded stale cleanup. Keep ownership outside the disposable tree so partial deletion can be retried, bind it to the existing empty `.fleet-job` marker's inode, and reject mismatches or symlinks. Derive the lookup name from the job path, not the marker inode: replacing a marker must expose the ownership mismatch rather than hide the old directory at a different name. Preserve macOS and old job-local temporary paths.

- Linux `ps -o lstart=` is a formatted wall-clock time, not an immutable kernel process identity. WSL2 qualification observed the same supervisor's displayed start change while `/proc/PID/stat` field 22 stayed constant. Use boot ID plus start ticks consistently in shell checks, upload owners and finalizers; parse after the final comm parenthesis because names can contain spaces/parentheses. Keep old records on their original comparison path and missing kernel identity unverified, rather than silently weakening ownership or rewriting live records. One canonical helper can be composed into all disposable scripts. Qualify exact cancellation, finalization, returned hashes and neighbour preservation on Linux and the real Mini.

- A reachable ship can time out during status inventory rather than SSH setup. On a real M1, jobs/cache `du` scans took 19/3/30 seconds while a harmless command on the same paired route returned in 0.52 seconds. Bound optional status size scans together, kill/reap only their own counter on expiry, omit failed totals and expose incomplete inventory separately from admission. Keep ownership/results independent of these counts; never infer a Tailscale outage from the generic 45-second command deadline alone.

- Noninteractive SwiftPM checks of this project's public Sparkle download can stop before testing because the worker's Keychain is locked. Use SwiftPM's documented --disable-keychain for that public-dependency check instead of unlocking or changing credentials. The desktop profile carries the option; its real Mini run completed with no failures.

- launchd resolves a relative program using its system PATH, rather than the job's EnvironmentVariables PATH. Record Python's absolute sys.executable during service installation, as the CLI already does for Node with process.execPath. Fresh bootstrap rejected relative python3 with error 5 on a Homebrew controller; an absolute interpreter registered successfully. Resolve through Python itself so a pyenv shim is not mistaken for the interpreter.

- Concurrent dependency-cache access does not make its mutable retained source concurrent. A blocking per-project source guard can make several uploads consume their whole deadline behind one stalled sender, before receiver rsync or any test starts. Attempt the source guard nonblockingly for explicitly concurrent caches and reuse the existing private-job fallback when busy; keep exclusive-cache serialization, upload/cache usage guards, SHA verification and peer data intact. A peer-held-lock regression timed out on the blocking implementation and passed with the peer still alive, including cancellation of a second disposable upload.

- Apple's openrsync defaults to F_NOCACHE. Repeated checksum reads of freshly staged external scratch can be much slower than using its advertised --cache option. Qualify with a real complete snapshot, not a tiny benchmark alone: a 3,980-file/50.5MB Mini source-only run verified all hashes and artifacts with a competing retained-source lock held; sender rsync took9s, staging23s and the complete run91s. Preserve -c and independent SHA checks. Apple forwards --cache to the peer, so keep that option sender-local for older/GNU receivers. These measurements do not establish the cause of unrelated historical EOF failures.

- A registered run's --source override changes the files, not the registered recipe. Qualify a changed recipe from a worktree with one-time submit using its full manifest. Packaging profiles must include every input the packager reads, including LICENSE and LICENSING.md; checking source alone missed the latter input until a real worker build exercised it.

- Diagnose a missing log tail by comparing the controller log, retained worker log and producer's own saved report. Equal worker/controller bytes locate loss before collection. On POSIX, Node writes to pipes/FIFOs asynchronously: writableNeedDrain=false does not prove queued writes completed before process.exit. An Nx 23.3.1 probe lost the tail of an 11,008-byte FIFO write at exactly 8,192 bytes; awaiting the write callback preserved it. Fix producer completion rather than adding timed padding or assuming receipt success proves a complete console report.

- Saved runs, one-time submits and external reservations must share automatic memory-based worker selection. Rank by memory pressure and available RAM plus unused usable swap. CPU and job-slot use are diagnostics in placement; the coordinator still checks current leases synchronously for ownership, configured limits and resource conflicts. The saved default only breaks equal memory comparisons and explicit pins remain binding. Never replay a failed or uncertain admitted job on another machine. User-requested — 2026-11-19.

- Native-notification tests must inject an explicit recorder or no-op sender. A PATH substitute is not safe isolation: a local Node launcher can prepend real tool directories and bypass the fake sender. The installed-wiring probe produced a real fixture banner; direct sender injection removed that path.

- Disk alerts belong to actual operations and typed causes, not generic busy errors or state polling. Keep one sender attempt across worker skips and later archive failures; notification failure must not change job results. Preserve a typed free-space cause across both streamed completion and stale archive capture, while ordinary USB size routing stays quiet.

- A Docker VM has its own disk budget. Host free-space admission can pass while Colima's container-data filesystem is full; inspect the guest filesystem and its actual host backing path. External returned-artifact storage does not establish where Docker data lives. Supported Colima disk growth needs a stopped VM, so coordinate the existing stack owner's guarded export/stop first, preserve volume identities, then verify the effective guest filesystem and Docker after startup. A larger YAML value alone is not proof of usable space. The normal restart may also reclaim host blocks already free inside the VM; do not infer a need to delete datasets from the host's allocated image size.

- Large temporary files should use a private worker destination only for a real sequential consumer. The output archive writer is shared by internal and external storage; uploads stream directly. Pin and verify the mount's UUID/device before creation, use no-follow descriptors for writes/reads/deletes, and keep hot source/cache/TMPDIR/Docker paths internal. Per-job tokens and ACK-aware cleanup preserve uncertain or unacknowledged output. Concurrent APFS O_CREAT may report ENOENT while the other creator's inode exists; create a permanent guard exclusively or open that exact existing inode without deletion, timed retries or path fallback.

- Recognize CLI help before state validation, service startup or any command side effect, including reservations and service installation. Share the check with the internal dispatcher; stop recognizing Fleet flags at `--` so profile help still reaches its command. Verify real CLI help makes zero socket requests, including through the legacy alias.

- A submit worker selector must be parsed before service startup and mapped explicitly to its API field. Use the shared closed argument parser so singular pins, ordered lists, equals syntax, repeats, missing values and unknown options cannot silently become default worker selection. Wrappers can set the client-only THE_FLEET_MACHINE default without copying their private request; explicit CLI flags override it and later invocations remain automatic when it is absent. Exercise the real CLI-to-socket request and unchanged inner request, not only API selection.
- An rsync unexpected EOF alone does not identify its peer's failure. Preserve the SSH launch code and terminal exit/signal, explain fixed receiver refusals, and record a receiver worker's signal without printing routes or job environment. A controller ABORT sent after syncSource fails is cleanup evidence, not the original transport cause; absence of command-start markers proves the tests never started. Do not guess a network, disk or app cause when the original peer diagnostics were not retained.

- Stale-lock deletion and new-job admission must share a kernel guard. Checking a removable lock twice does not make it atomic: another clearer can delete a new owner's lock after an earlier stale observation. Keep the admission inode permanent. Verified by an overlapping-cleanup probe and lifecycle regression.
- A successful test result is only one phase. Preserve later connection/artifact errors and require confirmed lock release before a passed receipt. A dropped RELEASED/BYE regression proves this boundary.
- Artifact limits use logical file bytes, including sparse files, and a hard archive-file limit. Allocated blocks undercount tar expansion. Every required artifact needs verified returned content and every regular file needs an expected remote hash.

- An output rejected before an archive exists still needs source retention. Returning ordinary failure from an oversized normal capture let the supervisor delete the only report copy; use the existing capture-failure status so source and ownership survive, as they already do for failed external archive capture. Verify unchanged ordinary returns, repeated guarded refusal and recovery after an inspected exact-job budget increase without replaying the original command or rewriting its failed receipt. Keep sparse logical-size qualification separate from ordinary report recovery: legacy native tar sparse encodings can be rejected as undeclared paths by the existing extractor.
- An explicit recovery allowance belongs to the exact stale job under the existing kernel admission guard, never to a profile/global setting or automatic retry. Preserve its original budget and audit the finite request before replacement; an audit request alone does not prove replacement completed. Pending archives keep their captured bound, and the new recovery receipt records original/effective bounds before normal ACK. Busy neighbours and unsafe metadata must refuse before any budget change.
- Arm artifact capture before reading the supervisor stream: RESULT, archive header and bytes may arrive in one SSH chunk before an awaited continuation runs.
- Profile scratch can be directly under JOB_DIR, not only src/tmp. Clean every owned child except an explicit small evidence/control list after its processes exit and artifacts return. Do not let DerivedData survive as retained logs.
- Uploaders need separate lifecycle ownership: they use a second SSH connection outside the test process group. A per-job kernel transfer guard, terminal-state check and receiver cancellation prevent cleanup racing a still-writing or delayed upload.
- Do not import uploaded Python source during an in-progress transfer. Even a help/diagnostic command can generate __pycache__, and the exact input-count check correctly rejects that altered snapshot. Use -B for read-only probes or run them outside the source snapshot.
- macOS Bash 3.2 read timeout and EOF both return status 1. The separate control reader records EOF explicitly. Before verified upload it aborts preparation; after upload it only records loss of the controller. Explicit cancellation and the original deadline remain authoritative.
- Better Git's test host needs short temporary paths for macOS IPC sockets. Leave isolatedTmp false and use its disposable Mini-only fixture workflow. Do not set its MacBook placement flag.
- Detached resources require a finite, idempotent, ownership-checked profile finalizer. Run it after the job group stops and before capture/deletion, including explicit stale recovery; failure retains source and ownership. Keep the admission and per-hook guard in the hook's children too.
- Artifact ACK means verified extraction, hashes and complete declared outputs. EOF and NACK retain the bounded archive and original hash declaration; recovery verifies again before remote deletion. Refuse new jobs at the pending archive cap instead of rotating the only result away.
- Keep machine/project configuration separate from large returned artifacts. The explicit run-directory override requires an existing absolute .noindex directory, so a missing external scratch mount cannot cause an invented mount directory or silent local fallback.
- Successful stale finalizer recovery is also an artifact-capture boundary: the hook may only then prepare its reports. Use the shared bounded capture before scratch deletion, retain source/ownership if it cannot capture all declared outputs, and reuse an existing pending archive on repeated clears. A first-failure → retry-success → verified-recovery regression preserves the original failed result and receipt. Keep ordinary unverified-return archive retention intact when hash collection fails; the stricter stale-capture error must not change normal-return cleanup semantics.
- Ordered worker selection may advance only after read-only refusal or a conclusive BUSY admission. A nonzero run result is not retry permission: admission or an uncertain reply fixes the worker choice. Compare physical fingerprints, including the dispatching computer, rather than trusting registry names alone.
- Rsync needs an independent local input copy. Hardlinks change when an editor rewrites the original inode and can let rsync read beyond the planned size. Reuse the bounded hash-checked tar reader for staging, then recheck the original before starting the job. Reclaim abandoned staging only after every recorded local owner is gone, preserving logs and results.
- Apple openrsync splits its remote-program string and can alter nested quoting. Pass a fixed program placeholder through rsync and give the existing SSH adapter the already quoted receiver command. Keep receiver scripts in disposable job metadata, as with the finalizer, never in retained source caches.
- Crafted tar fixtures need the same macOS metadata suppression as production archives, including append calls. An M1 Max run returned an unexpected `._dir` member before reaching the intended symlink-traversal assertion; `--no-mac-metadata` and `COPYFILE_DISABLE=1` preserved the intended check.

- A local coordinator must have process-lifetime kernel ownership, including concurrent CLI auto-starts. The Python wrapper and Node child both hold the permanent flock descriptor; never unlink that inode. Six simultaneous clients and stop/start were verified.
- Use short-lived HTTP connections for the local API. Reusing a keep-alive connection can make a stopped service appear reachable through an old socket, invalidating restart checks. The singleton regression covers this.
- External reservation expiry is uncertainty, not evidence of stopped work. Preserve ownership on expiry/restart and require a fresh idle observation plus the token for release. Managed crash recovery may clear only its own verified-idle reservation.
- An external client can time out during worker preflight, before it receives a release token. Recheck the request's connection immediately before persisting the claim. An API regression closes the real client socket while inspection is blocked, then proves that the next client can reserve and release the slot. Self-improved — 2026-11-17.
- Keep private project adapters and retired-worker guidance outside the generic package. Preserve legacy CLI and protocol names as compatibility paths while the new name delegates to one coordinator.
- A dashboard must never become another client's heartbeat. The desktop app polls operations with `observe=1`, and runs it starts are `detached`, so viewing abandoned work still lets it be cancelled while quitting the app cancels nothing. Verified by the detached/ordinary/observed run regression.
- An app opened from the Dock has no shell PATH, nvm or THE_FLEET_HOME. The login service plist records the exact Node, CLI script and state folder the service uses, so discovery prefers it after explicit app settings and only then searches installed commands. Starting the service goes through the CLI's kernel-locked auto-start, never a second launcher.
- ImageRenderer draws no AppKit-backed scroll view on macOS, even with a fixed height. Headless screen tests lay content out inline through `FleetScroll`'s environment flag; List rows are rendered individually. Four whole-screen renders were blank before this and draw after it.
- Revalidate worker destinations after an awaited probe, immediately before granting external ownership. A settings save or removal can finish while that probe waits; the same destination check protects managed runs and reservations. Deferred-probe regressions cover changed routes, changed roots and removed workers.
- A changed desktop connection invalidates pending results, errors, navigation and polling bookkeeping. Cancelling a Swift task alone does not cancel its blocking Unix-socket read; generation checks keep old replies out of the new connection. Delayed health and state tests reproduce the boundary.
- A recovery control on one worker must pass that worker through to the coordinator. Keep the existing global API available for callers explicitly recovering the whole fleet; never silently expand a per-worker action to other reservations.

- Foreground automatic maintenance requires both coordinator ownership and the existing remote kernel guard. Keep state discovery read-only; protect active, expired and restarted reservations, recheck the exact marked stale job under the guard, and retain uncertain cleanup ownership. A resident-memory snapshot and historical swap use are diagnostic evidence, never proof of a leak or permission to stop arbitrary work.
- A full one-time manifest should use parseManifest and the existing planView/planRun rather than recreating profile fields or digest logic. Stable manifest.id preserves the existing per-project rsync source identity without changing shared cache semantics; keep CLI status/receipt prefixes consistent across registered and one-time routes.
- An rsync progress line can precede the process itself. Two 3,936/4,149-file jobs spent roughly ten minutes before remote execution while sampled controller threads were reading completed SD staging files. Hash the original as it is copied, rely on the receiver's exact manifest check for staged bytes, and recheck the live source before permitting execution. Report these phases separately. Keep run-store I/O off the coordinator's request thread and bound log-tail reads, because a slow external results volume must not stop other clients polling. A delayed receipt-read regression covers concurrent health, state and operations requests.
- Client adapters that validate the public receipt must accept the typed `aborted` outcome. A source-change stop returns exit 2, a receipt and no started job. The AIMVS watch had an older closed enum and surfaced a parser error instead of the source-change reason. Fix the adapter and preserve the Fleet receipt classification.

- Cancel API retries must be idempotent. Preserve the CLI's deliberate second Ctrl-C through an explicit forceDisconnect request; handle a force request arriving before an ordinary cancellation and keep later repeats from adding signals. Real CLI-signal and API regressions cover this boundary.
- A shared cache can be under its size limit yet lack space for rsync's retained source plus replacement reserve. Use bounded disposable job source in that case, retaining the same verification and upload guard; never evict dependencies or another project to make source fit. An already-over-limit non-concurrent cache still refuses safely. Explicitly concurrent caches may remain over their retention cap while a neighbour uses them: use disposable source instead of refusing, and tolerate vanished dependency entries only during approximate cache measurement. Source verification remains strict.

- Shared worker capacity needs two kinds of ownership: kernel reader/writer admission plus inherited bounded slots/resources, and per-job owner records. Legacy exclusive work must keep taking the same permanent admission inode. Deduplicate remote owner records against preallocated coordinator job IDs when reporting/admitting capacity; unknown records still consume a slot. Never classify a stale/orphaned PGID as verified managed CPU work.
- An indexed client runtime can reuse the existing kernel-owned ordinary job slot instead of inventing a second allocator or capacity setting. Expose its one-based identity only after acquiring that slot, before the separate E2E loop reuses its iteration variable. Simultaneous jobs must observe different identities, and cancellation/reuse must preserve the neighbour. A slot can be reused after the supervisor exits, including a cleanup failure, so clients still need their normal runtime ownership checks before using its derived ports.
- Cache access, mutable source sync and retention have different lifetimes. Serialize source sync/materialization per cache/project, allow proven concurrent cache tools to overlap, and protect eviction with cache usage guards plus recorded cache claims. Children can close inherited extra file descriptors, so a surviving orphan's owner record must also prevent eviction. Keep access/usage lock roles in disjoint hashed namespaces. Exact-job controls must refuse a missing target instead of falling through to a neighbour.
- A pre-session failure needs explicit never-started proof. A busy neighbour prevents whole-worker idle recovery but does not mean the refused run started; release only that proved-never-started lease. After a session is attempted, retain the conservative remote verification boundary.
- Shared owner directories already carry their preallocated job IDs before owner files exist. Preserve that identity in startup observations and ignore vanished/free records to avoid double-counting a managed lease. CLI status and native worker derivations must consume shared records, match cancellation by job ID, and keep activity separate from the coordinator's availability decision.
- Returned files need their archive mtimes restored after hash verification through the already-open output descriptor. Fresh extraction times destroy ordering used by consumers such as Playwright's last-failed profile selection. Honor per-file and global PAX mtime overrides, including an empty per-file override and pre-epoch fractional values; Node numeric strings avoid its negative-number-to-now conversion. Keep path, symlink, size and hash checks intact and share this behavior with artifact recovery.

- PAX fixtures must give an empty per-file mtime override a known classic header. Python 3.9's writer zeroes that header when PAX mtime is present, while Python 3.13 retains the original time. Preserve a stdlib-generated USTAR header for that fixture instead of changing correct extraction to satisfy different generated input. Check tool versions inside the actual profile shell: login-shell PATH can differ from preflight.

- A state-home migration must coordinate with both the permanent service inode and concurrent launchers. Resolve old default-home callers through one completed migration record, refuse incomplete/conflicting homes, and open startup logs only after the parent guard. An atomic rename preserves receipt bytes and inodes; rewrite only mutable pointers. Verify the live inventory, settings and ownership as well as byte hashes and inode identity; legacy callers must reach the same migrated coordinator.
- Shared returned-results settings need an independent revision and per-operation capture. New jobs re-read the preference; admitted jobs keep their destination. A missing external drive must block writes without hiding Settings. Native save failures and connection changes must retain the correct server state and never silently redirect a run.
- An exit code is not an outcome. A source-change stop shares exit 2 with usage errors, and a crash exits 1 like a failing test. That made protective stops look like Fleet errors. Record the typed outcome (`aborted` plus `abort.path`) in the receipt and index, and have operations report it. Clients then read one classification instead of re-deriving it. Older records are reinterpreted only from exact evidence: the unchanged message without a cleanup note, a confirmed release and no job start. Keep the stored receipt unchanged; unconfirmed cleanup stays an error. Mark a pruned index explicitly when classifying it: a full receipt missing evidence is damaged, not deliberately shortened history.

## Signed app updates (2026-11-05)

- Embed Sparkle.framework in Contents/Frameworks and add @executable_path/../Frameworks to the executable rpath. Verify the final bundle with --check-packaged-launch; a successful Swift link and codesign verification alone do not prove it loads.
- Ad-hoc test packages must not enable hardened-runtime library validation. Developer ID release signing re-signs Sparkle's nested helpers, then its framework and the outer app with the same identity and a timestamp.
- Release signing accepts only the CI archive whose SHA-256 and source commit match its receipt. Apple must accept notarization, and the final archive must retain a validated stapled ticket before generating the signed feed. Signing keys remain in Keychain.
- Sparkle updates only the desktop client. Its lifetime is separate from the shared coordinator and detached jobs; do not restart or replace that service during an app update. Check for Updates is distinct from the Fleet menu's worker-refresh Check Now.

## 2026-11-05 — Reuse checksum-verified release signing tools

Release workflows invoke the signing host's versioned Sparkle copy at `~/.local/share/sparkle-tools/2.10.1/bin`, after comparing it with the freshly downloaded, checksum-verified SDK. Provision this directory during signing-host setup; a missing or mismatched copy blocks signing instead of invoking an unverified or disposable helper. Keep per-app Keychain accounts and public-key checks. Reusing identical tool bytes does not promise approval survives a tool upgrade or a changed key.

## 2026-11-06 — Independent ordinary and E2E ceilings

A whole-ship external reservation can report zero free capacity while consuming only one ordinary slot. Raising slot limits cannot bypass that deliberate exclusive claim. Classify browser/E2E work once from explicit metadata or known command/profile tokens (including extra CLI arguments), and carry that decision through coordinator reservations, preflight and remote kernel admission. E2E work takes both an ordinary slot and a separate E2E slot; old unknown managed records count conservatively for the E2E ceiling. Keep expiry as uncertain ownership, not automatic proof of cleanup.

## 2026-11-15 — Failed artifact returns own their writers and partial copies

- Transport exit does not close a file writer. An interrupted binary payload must destroy its writer, and both complete and interrupted returns must await the writer's `close` event before extraction or removal. A complete payload followed immediately by SSH exit still needs its queued writes drained. Exercise both boundaries with real file descriptors.
- Each recovery needs an exclusively created directory, including concurrent attempts in the same millisecond. Remove that directory only before its verified local receipt exists, after the session and writer have closed. Save the receipt before ACK; if ACK or its confirmation is lost, preserve the verified local recovery because the worker may already have deleted its original.
- Ordered admission stores individual worker refusals in `FleetError.details`. The operation error boundary must append those details to its retained output, rather than keeping only the final no-worker message. Preserve selection, ownership and no-replay rules while improving diagnostics.

## Source-transfer and completed-return safeguards

- A pending-output cap is managed-job admission information, not an uncertain transport failure or active slot count. Share the existing marker count between preflight and the supervisor, and retain the supervisor's pre-upload recheck for races. Only that proved-pre-start guard uses conclusive refusal; generic errors and admitted execution remain non-replayable. Direct-SSH reservations do not use managed archive capacity. Controlled real-supervisor tests cover the late cap, skipped and pinned candidates, neighbour ownership and a transport error after command execution.

- Remote diagnostic inventories must expand a configured leading `~` on the remote host, then require an absolute existing worker root before treating an empty result as evidence. `Path("~/FleetRunner.noindex")` inspects a literal relative folder; it falsely reported no jobs or pending archives until corrected to the Mini home path. Keep raw invalid observations marked as superseded rather than silently presenting them as verified cleanup.

- A fresh helper process does not prove a long-running coordinator uses newly installed transport code. Compare daemon start time with the installed edit and inspect actual sender arguments after an idle-safe supported refresh. Verify every installed runtime file against the complete merged snapshot: matching forwarding and transport files alone missed older artifact recovery and operation-error handling in a partially patched candidate. A three-way M1 qualification observed --cache plus -c on every live sender and three real receiver children, then verified native payload hashes, returned reports and cleanup. Keep generated source plus staging on the same SD separate from normal internal-source placement when interpreting preparation time.

- Lock release and BYE can follow a missing artifact ACK. Normal-return disposal must require verified content and declared outputs, successful completion, and no existing retained-for-recovery notice. Remove only the known local transport archive; preserve extracted reports, receipts and uncertain or unverified copies. The worker pending-archive policy is a separate boundary.

- Fully ephemeral controller source copies belong under the state home's `source-staging.noindex`, independently of `TMPDIR` and the retained results folder. The default state home is internal; explicit state-home overrides are respected. Keep the owner beside the copy so dead-owner cleanup works without the SD results drive, and preserve legacy run-folder cleanup. Delete the payload before its ownership records; unknown files and live or uncertain owners are preserved. This implements Ethan's 2026-11-15 storage-lifetime decision. A controlled 1024-file, 16 MiB creation probe took 7.132 s on SD versus 0.182 s internally; it does not establish the cause of earlier whole-upload spikes.

- Record both controller and sender PIDs before allowing rsync to read source. A shell waiting for `go` on stdin, then `exec` with the same PID, closes the crash window without a second ownership registry: EOF before the PID update launches no reader. Exact-controller SIGKILL tests before and after that update verified no untracked reader, preservation while a sender lives, and reclamation after it exits. Do not replace this with a timing delay or delete uncertain legacy ownership.

## 2026-11-16 — Separate bulk-transfer speed from disk-control queries

- A fast SSH status call does not establish bulk bandwidth, and a slow `diskutil info` does not establish slow file writes. After the admitted job returned normally, a 2 MiB transfer into memory took 20.1 seconds while a separate 2 MiB SD write, fsync and verified read took 0.095 seconds. Compare these paths without replaying the original job or disturbing its writer, archive or ownership.
- A checksum-verified 1 MiB diagnostic exposed 18 repeated TCP data segments and 105 selective acknowledgements. Its receive window stayed above 0.48 MiB during the middle of the transfer, with no zero-window events. These observations support delivery loss/reordering and retransmission on the connection path, but do not identify the responsible physical hop or prove a Tailscale bug. Retain only the diagnostic flow's headers; sampled counts are not a packet-loss percentage.
- Tailscale 1.104.2's `tstun_in_from_wg_drop` counter also covers packets consumed by its userspace network stack. Its inbound hook returns `DropSilently` after handing data to that stack, and the wrapper increments the counter for non-Accept results. Do not treat that total as measured network loss. See the matching [wrapper](https://github.com/tailscale/tailscale/blob/v1.104.2/net/tstun/wrap.go#L1276-L1283) and [userspace hook](https://github.com/tailscale/tailscale/blob/v1.104.2/wgengine/netstack/netstack.go#L938-L944).

## 2026-11-18 — Reservations with lost responses

- Check the reservation request's connection immediately before creating the claim. A timeout during worker checks otherwise leaves a lease whose release token was never delivered. The store holds only a hash, and expiry alone cannot prove the owner's direct SSH work stopped. Use the exact external recovery command for an expired claim after verifying that work stopped.
- Expired desktop claims can be recovered through the running coordinator after confirming that the owner’s external work stopped. A fresh probe must identify the same ship, show a free admission guard and exclude running job groups, active locks, uncertain shared owners and heavy processes. An unrelated stale managed lock can retain an oversized report without blocking release of the expired desktop claim. Keep that report and its reservation, and recheck the target's expiry and forwards after the probe. Offline recovery still requires the original idle guard and exclusive coordinator lock. A process supervisor can reacquire that lock immediately after a graceful stop, so offline maintenance can queue on it before asking the idle coordinator to stop.

## 2026-11-19 — Reconcile interrupted managed claims per worker

- Recovering 13 claims by running preflight and a status inventory for each one queued 26 SSH commands behind one API deadline. Probe each worker once in parallel, without inventorying its jobs and caches. Keep the live physical identity and the current reservation object tied to the evidence before deleting a controller claim.
- A matching terminal result alone is recorded before finalization. When another job is active, require the exact finished job's cleaned scratch, successful finalizer when configured, and released worker lock before returning its slot. Keep matching stale, starting and active owners. If a folder is absent or pruned, use the fresh idle admission guard and complete lock listing. Recovering only the controller claim preserves pending archives and leaves the worker-side clear under its existing exclusive guard.
- Live verification on November 20 used an idle coordinator stop and the same kernel guard to switch the LaunchAgent and both CLI entry points together. The new coordinator released nine confirmed old claims and retained four with matching worker locks. Check the actual service process path after activation because distinct local builds can have the same version string.

## 2026-11-20 — Finalizer signal denied

- A permission denial when signalling a finalizer's process group must still reach the bounded stop check and write the finalizer result. A denied signal alone cannot establish that a group is alive or stopped. A fault-injected TERM denial verified escalation and a recorded timeout. Denying both signals verified the surviving child kept its inherited guard and the result marked it stuck.

## 2026-11-21 — Acknowledged output can precede the final receipt

- The worker can remove its pending archive marker after the controller verifies output and sends ACK, while slow worker cleanup still delays the canonical receipt. Check the original coordinator operation, returned files and receipt timeline before calling this archive loss. Show verification and cleanup separately, refuse a second recovery for that exact active job, and use the indexed receipt when a completed return has no pending archive. The API regression holds the real supervisor after ACK and tests discovery from a separate run store.

## 2026-11-22 — Interactive-build overhead

- A stable project ID shares one retained source tree across its worktrees. Compare consecutive source manifests before blaming rsync for retransmission: an observed 1,603-file cross-worktree difference exactly matched its transferred-file count. A concurrent `source cache busy` fallback intentionally starts empty and loses deltas; distinguish that from cache eviction, a new cache identity or a failed transfer. Reusing dependency downloads does not retain an installed disposable workspace.
- Returned artifacts are a complete tar, while SSH already applies stream compression (`-C`). Keep logical artifact size, rsync protocol bytes and actual wire bytes distinct. In an observed slow return, the archive was ready about two seconds after execution, while controller file extraction happened more than fifteen minutes later. A small source delta alone cannot solve that output path.
- A runner receipt passing does not prove that a client published its output. A client can correctly reject a completed build when selected source changes during the return. Broad input sets and long transfers enlarge that window; preserve the check and coordinate stable edit batches before proposing dependency-aware input narrowing.
- Phase messages must reach the actual consumer. New `Job ended`, `Receiving output` and `Output verified` messages in a checkout were absent from the installed candidate, and a client's fixed allowlist would filter them even after installation. Verify both deployed producer and consumer before claiming a progress fix. Evidence: private overhead investigation, Codex chat `01a203a9-a349-7d12-a208-234e401a824f`; no runtime or routing changes were made.

- Seed concurrent rsync runs from a verified per-worktree baseline and apply deltas to a private receiving tree. The final exact hash check is on the execution tree. A late upload must leave a baseline published since it seeded intact. A Mini qualification sent 262,642 rsync protocol bytes cold and 191 warm on the same three-file fixture.
- Hash declared setup environment before expanding job-specific paths. On the real Mini, a job-local Node cache path otherwise made consecutive dependency identities differ even with identical files and tools. Only overlap disposable source deletion with a return after archive capture, and join cleanup under admission. A failed finalizer may return prepared reports once the hook and its writer guard have stopped, while the original source and stale lock remain for a guarded retry. A three-job Mini qualification verified the warm copy, finalizer retry and removal of the disposable source and archives.
- A profile with volatile job metadata can list its setup declarations in `cache.setup.declaredEnv`. The key, install commands and runtime probes use that same scope. The regular job can still read its selection and source identity. Two installed-runner jobs on the Mini returned distinct selections while reusing the same installed dependencies.

## 2026-11-26 — External worker roots need volume identity and real filesystem qualification

- `remoteRoot` moves jobs, caches and locks together; `largeScratch` only moves transfer archives. A cache symlink is incompatible with the existing source/setup guards. Keep a worker's working files and reusable copies on the same clone-capable volume when avoiding cross-disk restores is the goal.
- An optional `rootVolume` reuses the archive helper's native UUID, device and free-space checks before root access. A sparse image also needs its backing volume checked. Preserve the separate internal macOS disk reserve, and allow cancellation/recovery when space is low. A real detached-image probe refused before creating any fallback folder.
- Qualify exact modes, links, native locks and metadata files, not only execution of a mode-0700 probe. One actual ExFAT device exposed both 0644 and 0755 as 0700 and produced AppleDouble sidecars; an APFS sparse image on it preserved the required primitives. Real tar and incremental-source jobs then returned verified artifacts and released ownership, and cold/warm Swift builds executed 81 reported tests with one optional image-export skip.
- Native `ditto` can consume literal AppleDouble files as attributes instead of copying those directory entries. A full migration comparison caught two such vendor files. Restore their literal bytes when preserving an exact cache tree, and verify content, links and permissions before removing the source. Preserve old pending output at its original path: archive ownership records can contain absolute job paths.
- Retained source and setup trees must fit by the same allocated KiB measurement used for eviction. On APFS, hundreds of one-byte files occupied many allocation blocks. Measure the private clone and named cache under the publication guard and discard incomplete `du` totals. The real Mini passed with disposable source and setup at an intentionally small cache limit. Keep the remote budget for both explicit and automatic stale cleanup above the finalizer limit, since they invoke the same hook before capturing outputs and deleting scratch.

## 2026-11-27 — Qualify VM file shares after moving the work root

- A regular host file can be absent inside a container VM. Moving the Mini's work root without changing Colima's explicit shares left the new path on the guest's own ext4 disk; Docker's short bind syntax made the missing initializer appear as a directory and the E2E setup exited 126. Keep dependent VM shares in the migration checklist. Under an activated drain, preserve the old share, add the new root persistently, restart the idle VM, and compare an actual source file through a real container plus a fresh bidirectional write probe. The repaired virtiofs share passed both, with Docker volumes and the selected context preserved.
- A nested `colima ssh` can consume the remaining input of an outer `bash -s` probe. The first inspection exited 0 after only its mount command, without running the container checks. Pass the complete remote program with stdin closed, or execute a saved script, and require explicit completion markers and the actual expected evidence before claiming success.

## 2026-12-09 — Controller sleep must not terminate a verified remote job

- Correlate a browser crash with worker lifecycle before changing the browser. An interrupted Firefox trace recorded Page crashed about 385 ms after the supervisor recorded control EOF, followed by Terminated and a disconnected/143 result; the controller Mac was in clamshell sleep. This is evidence of Fleet-initiated shutdown, not an independently established Firefox engine defect.
- Reuse detached managed-operation semantics for CLI run/submit so a sleeping controller cannot trigger polling abandonment. After verified upload, keep the worker deadline and inherited admission through execution, finalization and cleanup on EOF/HUP. Explicit cancellation remains distinct. Before upload, EOF must still abort without starting a command.
- A surviving supervisor is insufficient if tee exits on EPIPE and closes the job FIFO. The inline stdlib log pump must keep draining into its owned log after its forwarding pipe closes. Verify full stdout/stderr, one command and one finalizer, a busy guard while running, retained hashes and ordinary recovery/ACK cleanup on real routes; preserve the original interrupted receipt.

## 2026-12-12 — Cancellation and recovery after an interrupted run

- Remember a cancellation even before a session exists. Check again after asynchronous preparation, then use the existing never-started proof to release just that claim. After a disconnect a completed operation can still own a running job. Verify the physical ship, current claim and exact busy lock before reusing job-specific cancellation. Duplicate requests share the result. Never rewrite the interrupted receipt.
- A directory of 2,100 one-byte files exceeded a 1 MiB limit plus 1 MiB metadata. Internal tar failure returned an ordinary error, so retaining only a special exit code erased the source. Keep source and ownership on every failed capture. Distinguish this from a captured archive missing one declaration. Accept that partial return only explicitly, after checking all file hashes and saving local evidence.

## 2026-12-13 — Check dashboard drawing after a job ends

A repeating SwiftUI opacity animation kept the Overview redrawing after a
running ship became available. Changing only the lamp in the same hosted
Overview isolated the cost. Animate opacity on the running lamp's own layer,
remove the animation on teardown and leave static indicators in Reduce Motion.
Keep the shared clock at the time labels so elapsed seconds don't rebuild the
rest of the screen. When checking this, cover running → finished in the same
window, then compare app and coordinator CPU time separately. A fresh launch
with an empty queue can miss the bug. Found and fixed by GPT-6.3 Astra.

## 2026-12-13 — Check availability independently of shared ownership

An active job, a shared reservation and a pending-report refusal can coexist.
Keep the coordinator's admission decision separate from the job identity used
for cancellation. Replay the same shared claim below, at and above the report
limit, then fill all slots below the limit. Check the narrowest card too.

A pending marker can appear before finalizers finish. Require fresh release
evidence for the exact job and match the physical ship before retrying.
Rotate candidates so a job still finishing cannot hide a completed neighbour.
Save the verified receipt outside normal run rotation before acknowledging
delivery. The original test result must survive a successful recovery.
Found and fixed by GPT-6.3 Astra.

## 2026-12-13 — Verify the ocean in the app window

A standalone hosting controller showed sky behind the toolbar while the same
view in the app's WindowGroup showed a grey strip. The Overview needs a hidden
window toolbar background. Apply colour to the individual labels so the sky
remains visible. Check a real WindowGroup in both appearances and navigate away
and back to verify the other pages retain their titles.
The hosted renderer left 8/255 opacity in the bottom row when the fade ended
at the exact boundary. End it inside the view and check the last row is clear
as well as sampling the transition above it.
Found and fixed by GPT-6.3 Astra.

## 2026-12-13 — Fade the ocean layers together

Adding the moving water over the still painting raised the opacity at 89% of
the banner height to 86%. Composite the layers before applying the fade.
Check the result in a real window too. The sun should stay fixed across the
loop and playback should stop when the window is covered or minimised, or
when the user leaves Overview.
Found and fixed by GPT-6.3 Astra.

## 2026-12-13 — Verify first setup without a personal inventory

A working service hides missing installation steps. Start from the packaged
command with a disposable home and socket. Check the empty inventory before
pairing, then confirm that adding the ship leaves the Bridge config intact.
Agent Bridge setup prints the pairing command for the other account. Running
one local pair command only authorizes the incoming key on that computer.
An offline pairing and a simulated SSH response can check discovery and
registration. They cannot establish that Remote Login or a real route works.

## 2026-12-14 — Pause only when the ocean is hidden

Check the window behind both a partial and an opaque full cover. Losing
keyboard focus alone should leave the water playing. Compare the playhead
while covered and after uncovering to catch a restart from the beginning.
On the website, open a fresh link to `#ships`. Smooth scrolling on initial
navigation briefly exposed the hero and fetched Three.js. Applying smooth
scrolling to focused navigation let the browser jump straight to the section.
Confirm the ocean bundle loads only when scrolling back to the water.
Verified by GPT-6.3 Astra.

## 2026-12-14 — Check both sides of the waterline

The underwater canvas extends behind the waves. Observing its whole box
ran the dive clock while the ship still covered it. Observe the exposed
water instead. Check frame counts with the ship filling the screen, the
waterline in view and the setup guide open. Open and close the gallery
while watching the space above setup. Its height moves the whales even
when the browser viewport stays the same.

Delay the wildlife models separately when testing the first visit.
A fast HTML response can hide a second wait if the helm depends on every
fish arriving. Check that the crew can sail while the animals load, then
block the wildlife request and verify the download and setup links.
Limit the shared connection as well. Requests for the reef and wildlife
competed with the flagship even when nothing waited for them. Starting the
ship alongside Three.js, ahead of the reef, and using lossless WebP on
the ship cut the average wait for controls from 9.7 to 4.3 seconds in two
uncached Chrome runs per version at 12 Mbps with an 80 ms request delay.

Check the shield edge on a multisampled target before and after bloom.
One negative edge value raised to a fractional power produced a NaN.
Bloom spread it into a large black square. Interpolate within the covered
part of the pixel and clamp the input before the power. Replaying the same
460 Tempest frames took the black-frame count from 11 to zero.
Verified by GPT-6.3 Astra.

## 2026-12-15 — Follow the whole trip to the island and back

Test the end of a drag at the jetty, then cast off without centring the
camera. A black frame can be the inside of a sail. Check the sightline
through the actual flagship mesh as well as the final image. The old
Tempest crossing had 12 frames with most of the centre row almost black
in a fixed-step replay. The new path cleared all 230 samples.

Pause combat independently of the ships and their crews. Check the
escorts before the controls return, when switching seas at the dock and
when turning back halfway. Check a partially scrolled phone layout too.
A few exposed pixels under the jetty need a shorter reflection fade.

Verified by GPT-6.3 Astra.

## 2026-12-15 — Check where the waves touch the glass

A smooth fade can hide missing triangles. At 10 pixels of scroll, High
Seas missed 90,997 contacts over 120 frames at 1,936 columns. The waves
can move sideways out of view. Extending the near grid and applying the
same projection to both ends of each crossing reduced that count to zero.

Check the actual GPU cross section and the visible image separately.
Try the first pixel of a scroll, a full dive, zoom and a turn on wide
and narrow screens. A subpixel dive can have complete geometry without
any pixel becoming fully transparent.

Verified by GPT-6.3 Astra.

## 2026-12-15 — Keep light moving through the glass

Even a complete row of wave heights can produce a visible seam. Bending
the visible ocean doubled the reflections, and compressing each column
independently flattened troughs. Leave the sailing view intact. Fit one
scale to the full crossing and refract its existing light into the dive.

Compare crests and troughs at identical times. In the same High Seas
frame, the longest run of identical edge heights fell from 160 to 60 CSS
pixels. The final sweep across four seas found no gaps in 720 frames.
Also pause before the first dive. Scrolling must update the view even
when neither animation clock is running.

Verified by GPT-6.3 Astra with a visual review by Claude Opus 5.5.

## 2026-12-15 — Let a blast outlive the ship

Drawing a blast inside the visible-rival loop cut it off as soon as the
wreck went under. Capture the impact point once and age the explosion
independently. Keep the stern and mainmast on the hull long enough to
see them submerge, then reset their pose for the next arrival.

Check the actual exported model just before hiding it and after reuse.
In the default wide view the ivory escort initially hid the wreck. A
clearer approach and smoke that thins during overlapping hits made the
plunge visible. Check the full frame too. A cropped view missed a
fireball above the crest in Sunbreak.

Verified by GPT-6.3 Astra.
