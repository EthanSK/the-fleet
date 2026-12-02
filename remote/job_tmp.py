"""Own short Linux temporary paths for isolated jobs, finalizers and stale cleanup.

Composed into the inline shell library and finalize.py; no worker installation.
The sibling owner survives partial deletion, and existing admission guards own
every mutation. macOS and legacy jobs retain their original job/tmp path.
— GPT-6.1 Sol
"""
import contextlib
import hashlib
import json
import os
from pathlib import Path
import stat
import sys
from typing import Iterator, Optional


def prepare_job_tmp(job: Path) -> str:
    if sys.platform != 'linux':
        (job / 'tmp').mkdir(exist_ok=True)
        return str(job / 'tmp') + '/'
    with job_tmp_parent(job, True) as (parent, name, expected, path):
        owner = read_tmp_owner(parent, name)
        if owner is None:
            if tmp_entry_exists(parent, name):
                raise ValueError('Unmarked isolated temporary directory.')
            fd = os.open(name + '.owner', os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=parent)
            with os.fdopen(fd, 'w') as stream:
                json.dump(expected, stream)
                stream.flush()
                os.fsync(stream.fileno())
        elif owner != expected:
            raise ValueError('Isolated temporary ownership does not match the job.')
        ensure_tmp_directory(parent, name)
        return path + '/'


def resolve_job_tmp(job: Path) -> str:
    if sys.platform == 'linux':
        with job_tmp_parent(job, False) as (parent, name, expected, path):
            if parent is not None:
                owner = read_tmp_owner(parent, name)
                if owner is not None:
                    if owner != expected:
                        raise ValueError('Isolated temporary ownership does not match the job.')
                    ensure_tmp_directory(parent, name)
                    return path + '/'
                if tmp_entry_exists(parent, name):
                    raise ValueError('Unmarked isolated temporary directory.')
    return str(job / 'tmp') + '/'


def clean_job_tmp(job: Path) -> None:
    if sys.platform != 'linux':
        return
    with job_tmp_parent(job, False) as (parent, name, expected, _path):
        if parent is None:
            return
        owner = read_tmp_owner(parent, name)
        if owner is None:
            if tmp_entry_exists(parent, name):
                raise ValueError('Unmarked isolated temporary directory.')
            return
        if owner != expected:
            raise ValueError('Isolated temporary ownership does not match the job.')
        if tmp_entry_exists(parent, name):
            remove_tmp_directory(parent, name)
        os.unlink(name + '.owner', dir_fd=parent)


# Keep the directory short even when the marked job's path is long. Discovery
# came from the Linux qualification owner (model unverified); fixed by GPT-6.1 Sol.
# Owner first, directory second; cleanup removes them in reverse order. — GPT-6.1 Sol
@contextlib.contextmanager
def job_tmp_parent(job: Path, create: bool) -> Iterator[tuple[Optional[int], str, dict[str, object], str]]:
    if job.is_symlink() or not job.is_absolute():
        raise ValueError('Isolated temporary job is not verified.')
    with os.fdopen(os.open(job / '.fleet-job', os.O_RDONLY | os.O_NOFOLLOW)) as marker:
        info = os.fstat(marker.fileno())
        contents = marker.read(4097)
    if not stat.S_ISREG(info.st_mode) or info.st_uid != os.geteuid() or len(contents) > 4096:
        raise ValueError('Isolated temporary job marker is not verified.')
    expected = {'v': 1, 'uid': os.geteuid(), 'job': str(job.resolve()), 'device': info.st_dev, 'inode': info.st_ino, 'contents': contents}
    name = hashlib.sha256(('fleet-isolated-tmp-v1\0' + str(job.resolve())).encode()).hexdigest()[:20]
    parent_name = 'fleet-' + str(os.geteuid())
    path = '/tmp/' + parent_name + '/' + name
    root = os.open('/tmp', os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    parent = None
    try:
        root_info = os.fstat(root)
        if root_info.st_uid != 0 or not root_info.st_mode & stat.S_ISVTX:
            raise ValueError('System temporary root is not verified.')
        if create:
            try:
                os.mkdir(parent_name, 0o700, dir_fd=root)
            except FileExistsError:
                pass
        try:
            parent = os.open(parent_name, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=root)
        except FileNotFoundError:
            if create:
                raise
        if parent is not None:
            info = os.fstat(parent)
            if info.st_uid != os.geteuid() or stat.S_IMODE(info.st_mode) != 0o700:
                raise ValueError('Isolated temporary parent is not private.')
        yield parent, name, expected, path
    finally:
        if parent is not None:
            os.close(parent)
        os.close(root)


def read_tmp_owner(parent: int, name: str) -> object:
    try:
        fd = os.open(name + '.owner', os.O_RDONLY | os.O_NOFOLLOW, dir_fd=parent)
    except FileNotFoundError:
        return None
    with os.fdopen(fd) as stream:
        info = os.fstat(stream.fileno())
        if not stat.S_ISREG(info.st_mode) or info.st_uid != os.geteuid() or info.st_mode & 0o077 or info.st_size > 16384:
            raise ValueError('Isolated temporary owner is not private.')
        value = json.load(stream)
        if not isinstance(value, dict):
            raise ValueError('Isolated temporary owner is not a record.')
        return value


def tmp_entry_exists(parent: int, name: str) -> bool:
    try:
        os.stat(name, dir_fd=parent, follow_symlinks=False)
        return True
    except FileNotFoundError:
        return False


def ensure_tmp_directory(parent: int, name: str) -> None:
    try:
        os.mkdir(name, 0o700, dir_fd=parent)
    except FileExistsError:
        pass
    fd = os.open(name, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=parent)
    try:
        if os.fstat(fd).st_uid != os.geteuid():
            raise ValueError('Isolated temporary directory is not owned by this user.')
    finally:
        os.close(fd)


# Descriptor-relative deletion never follows a job-created symlink. The owner
# record remains outside this tree until the last rmdir succeeds. — GPT-6.1 Sol
def remove_tmp_directory(parent: int, name: str) -> None:
    fd = os.open(name, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=parent)
    try:
        info = os.fstat(fd)
        if info.st_uid != os.geteuid():
            raise ValueError('Isolated temporary directory is not owned by this user.')
        os.fchmod(fd, stat.S_IMODE(info.st_mode) | 0o700)
        for entry in os.listdir(fd):
            if stat.S_ISDIR(os.stat(entry, dir_fd=fd, follow_symlinks=False).st_mode):
                remove_tmp_directory(fd, entry)
            else:
                os.unlink(entry, dir_fd=fd)
    finally:
        os.close(fd)
    os.rmdir(name, dir_fd=parent)
