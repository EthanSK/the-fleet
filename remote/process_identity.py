"""Process identity shared by Fleet's inline shell and Python launchers.

The controller composes this original into each disposable script; workers need
no installed helper. Linux uses kernel start ticks plus the boot identity so a
wall-clock adjustment cannot turn the same process into an apparent orphan.
Found by model unverified (Linux qualification chat); fixed by GPT-6.1 Sol.
"""
from pathlib import Path
import subprocess
import sys


def process_start_identity(pid: int) -> str:
    """Return a start identity, or empty when it cannot be verified. — GPT-6.1 Sol"""
    if pid <= 0:
        return ''
    if sys.platform != 'linux':
        return _legacy_process_start(pid)
    try:
        stat = Path(f'/proc/{pid}/stat').read_text()
        # comm may contain spaces and parentheses; field 3 follows its final
        # closing parenthesis. starttime is field 22, index 19 from there.
        # https://man7.org/linux/man-pages/man5/proc_pid_stat.5.html
        end = stat.rfind(')')
        fields = stat[end + 1:].split()
        if end < 0 or stat.partition(' ')[0] != str(pid) or len(fields) <= 19 or not fields[19].isdigit():
            return ''
        boot = Path('/proc/sys/kernel/random/boot_id').read_text().strip()
        if not boot or any(c not in '0123456789abcdef-' for c in boot):
            return ''
        return f'linux:{boot}:{fields[19]}'
    except (OSError, ValueError):
        return ''


def process_identity_matches(pid: int, expected: str) -> bool:
    """Read old records in their original format without rewriting owners. — GPT-6.1 Sol"""
    if pid <= 0 or not expected:
        return False
    if expected.startswith('linux:'):
        return process_start_identity(pid) == expected
    return _legacy_process_start(pid) == ' '.join(expected.split())


def _legacy_process_start(pid: int) -> str:
    """Preserve macOS and legacy owner records' normalized ps value. — GPT-6.1 Sol"""
    try:
        result = subprocess.run(['ps', '-o', 'lstart=', '-p', str(pid)], capture_output=True, text=True)
        return ' '.join(result.stdout.split()) if result.returncode == 0 else ''
    except OSError:
        return ''
