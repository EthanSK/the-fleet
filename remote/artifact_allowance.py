"""Audit a finished job's explicit artifact allowance under Fleet's clear guard.

Sent inline only by lock clear --job JOB --max-artifact-mib N. This is not
automatic retention or a shared/profile setting. — GPT-6.1 Sol
"""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import stat
import sys
import tempfile


def main() -> None:
    job = Path(sys.argv[1])
    text = sys.argv[2]
    if not re.fullmatch(r'[1-9][0-9]{0,3}', text) or not 1 <= int(text) <= 8192:
        raise ValueError('invalid allowance')
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]*', job.name) or job.parent.name != 'jobs':
        raise ValueError('invalid job')
    if not job.is_absolute() or job.resolve() != job or job.is_symlink():
        raise ValueError('unsafe job')
    marker = regular_bytes(job / '.fleet-job')
    if marker:
        raise ValueError('invalid marker')
    meta = job / 'meta'
    if meta.is_symlink() or not meta.is_dir():
        raise ValueError('unsafe metadata')
    if os.path.lexists(job / 'artifacts.pending') or os.path.lexists(job / 'artifacts.tar'):
        raise ValueError('archive already captured')
    budget = meta / 'max-artifact-kb'
    previous = regular_bytes(budget)
    previous_kib = budget_value(previous)
    requested_kib = int(text) * 1024
    if requested_kib < previous_kib:
        raise ValueError('allowance cannot reduce the bound')
    if requested_kib == previous_kib:
        return
    original = meta / 'max-artifact-kb.original'
    original_bytes = regular_bytes(original) if os.path.lexists(original) else previous
    if budget_value(original_bytes) > previous_kib:
        raise ValueError('original bound mismatch')
    audit = meta / 'artifact-allowances.jsonl'
    descriptor = os.open(audit, os.O_RDWR | os.O_APPEND | os.O_CREAT | os.O_NOFOLLOW | os.O_NONBLOCK, 0o600)
    try:
        audit_info = os.fstat(descriptor)
        if not stat.S_ISREG(audit_info.st_mode) or audit_info.st_nlink != 1:
            raise ValueError('unsafe audit')
        if audit_info.st_size and os.pread(descriptor, 1, audit_info.st_size - 1) != b'\n':
            raise ValueError('incomplete prior audit request')
        if not os.path.lexists(original):
            atomic_bytes(original, original_bytes, exclusive=True)
        identity = (job / '.fleet-job').lstat()
        record = {'schemaVersion': 1, 'jobId': job.name,
                  'markerDevice': identity.st_dev, 'markerInode': identity.st_ino,
                  'requestedAt': datetime.now(timezone.utc).isoformat(),
                  'originalMaxArtifactKiB': budget_value(original_bytes),
                  'previousMaxArtifactKiB': previous_kib, 'requestedMaxArtifactKiB': requested_kib}
        # Audit the request durably before making it effective. A crash before
        # replacement leaves the old authoritative bound. — GPT-6.1 Sol
        with os.fdopen(descriptor, 'ab', closefd=False) as stream:
            stream.write((json.dumps(record, separators=(',', ':')) + '\n').encode())
            stream.flush()
            os.fsync(stream.fileno())
        atomic_bytes(budget, f'{requested_kib}\n'.encode())
    finally:
        os.close(descriptor)


def regular_bytes(path: Path) -> bytes:
    descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(descriptor, 'rb') as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_size > 64:
            raise ValueError('unsafe metadata file')
        return stream.read(65)


def budget_value(data: bytes) -> int:
    if not re.fullmatch(rb'[1-9][0-9]*\n?', data) or not 1 <= int(data) <= 8192 * 1024:
        raise ValueError('invalid artifact bound')
    return int(data)


def atomic_bytes(path: Path, data: bytes, exclusive: bool = False) -> None:
    descriptor, name = tempfile.mkstemp(prefix='.artifact-allowance-', dir=path.parent)
    try:
        with os.fdopen(descriptor, 'wb') as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        if exclusive:
            os.link(name, path)
        else:
            os.replace(name, path)
        directory = os.open(path.parent, os.O_RDONLY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    finally:
        if os.path.exists(name):
            os.unlink(name)


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError) as error:
        detail = str(error) if isinstance(error, ValueError) else type(error).__name__
        print('artifact allowance refused: ' + detail, file=sys.stderr)
        sys.exit(1)
