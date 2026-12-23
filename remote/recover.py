"""Stream one immutable retained archive; delete only after verified client ACK."""
import fcntl
import contextlib
import json
import os
from pathlib import Path
import re
import runpy
import select
import signal
import stat
import sys
import time

STALL_SECONDS = 15 * 60
MAX_TRANSFER_SECONDS = 6 * 60 * 60


def stream_archive(source):
    """Renew the stall timer after each write within one fixed limit. Found and fixed by GPT-6.3 Astra."""
    # The recovery timeout used to stop slow copies even as bytes arrived.
    # Bound blocked reads and writes even if the peer stays connected.
    deadline = time.monotonic() + MAX_TRANSFER_SECONDS
    while True:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise TimeoutError('Report transfer time limit reached')
        signal.setitimer(signal.ITIMER_REAL, min(STALL_SECONDS, remaining))
        data = source.read(1024 * 1024)
        if not data:
            break
        sys.stdout.buffer.write(data)
    sys.stdout.buffer.flush()


root, job_id = sys.argv[1:3]
automatic_budget = int(sys.argv[3]) if len(sys.argv) == 4 else None
if not re.fullmatch(r'[a-z0-9][a-z0-9-]*', job_id):
    sys.exit(64)
job = Path(root) / 'jobs' / job_id
if job.is_symlink() or not (job / '.fleet-job').is_file() or not (job / 'artifacts.pending').is_file():
    print('@@FR ERROR no retained artifact archive', flush=True)
    sys.exit(1)
lock = os.open(job / 'recovery.guard', os.O_CREAT | os.O_RDWR, 0o600)
try:
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
except BlockingIOError:
    print('@@FR ERROR recovery already active', flush=True)
    sys.exit(1)
signal.setitimer(signal.ITIMER_REAL, STALL_SECONDS)
archive = job / 'artifacts.tar'
roots = (job / 'meta/artifacts').read_text().splitlines()
limit = int((job / 'meta/max-artifact-kb').read_text()) * 1024
stack = contextlib.ExitStack()
scratch = None
if (job / 'meta/large-scratch-owner.json').exists():
    # Read the exact helper uploaded for this job, without generating bytecode
    # inside immutable metadata. Its descriptor pins the verified volume.
    sys.dont_write_bytecode = True
    scratch = runpy.run_path(str(job / 'meta/large_scratch.py'))
    stack.enter_context(scratch['archive_guard'](job))
    source = stack.enter_context(scratch['open_archive'](job))
else:
    if archive.is_symlink():
        sys.exit(1)
    source = stack.enter_context(archive.open('rb'))
size = os.fstat(source.fileno()).st_size
if not 1 <= limit <= 8192 * 1024 * 1024 or size > limit + 1048576:
    sys.exit(1)
if automatic_budget is not None:
    # Hold incomplete sets for explicit partial recovery. Check before
    # streaming since an interrupted return can be several gigabytes.
    if size > automatic_budget or limit > automatic_budget:
        print('@@FR ERROR Not enough space for automatic recovery.', flush=True)
        sys.exit(1)
    paths = {line.split('  ', 1)[1].removeprefix('./') for line in (job / 'meta/artifact-hashes').read_text().splitlines()
             if '  ' in line and not line.startswith('\\')}
    if not paths or not all(any(path == name or path.startswith(name + '/') for path in paths) for name in roots):
        print('@@FR ERROR Some files are missing. Review the incomplete report.', flush=True)
        sys.exit(1)
metadata = {'roots': roots, 'maxBytes': limit}
original = job / 'meta/max-artifact-kb.original'
if os.path.lexists(original):
    descriptor = os.open(original, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(descriptor, 'rb') as stream:
        info = os.fstat(stream.fileno())
        value = stream.read(65)
        if not stat.S_ISREG(info.st_mode) or info.st_size > 64 or not re.fullmatch(rb'[1-9][0-9]*\n?', value):
            sys.exit(1)
        original_limit = int(value) * 1024
        if not 1 <= original_limit <= limit:
            sys.exit(1)
        metadata['originalMaxBytes'] = original_limit
print('@@FR RECOVERY ' + json.dumps(metadata), flush=True)
for line in (job / 'meta/artifact-hashes').read_text().splitlines():
    if line.startswith('\\') or '  ' not in line:
        continue
    digest, path = line.split('  ', 1)
    print('@@FR AF ' + digest + ' ' + path.removeprefix('./'), flush=True)
print('@@FR ARTIFACTS ' + str(size), flush=True)
try:
    stream_archive(source)
    # Give verification and cleanup their own bounded window, even when
    # the last bytes arrived near the transfer limit. Found and fixed by GPT-6.3 Astra.
    signal.setitimer(signal.ITIMER_REAL, STALL_SECONDS)
    if select.select([sys.stdin], [], [], 600)[0] and sys.stdin.buffer.readline(1024) in (b'ACK\n', b'ACK-PARTIAL\n'):
        source.close()
        if scratch:
            scratch['cleanup_archive'](job, acknowledged=True)
        else:
            archive.unlink()
        (job / 'artifacts.pending').unlink()
        print('@@FR RECOVERED', flush=True)
    else:
        print('@@FR RETAINED', flush=True)
    print('@@FR BYE', flush=True)
except (BrokenPipeError, ConnectionError):
    pass  # The pending marker and archive survive loss of the reader.
finally:
    stack.close()
