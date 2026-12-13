// Exercise the actual inline worker probe and job admission together, with
// controlled Linux and Windows disk readings. Run with node --test test/wslDisk.test.ts.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { preflightCommand } from '../src/remote/remoteScripts.ts';
import { evaluatePreflight, parsePreflight } from '../src/run/preflight.ts';
import { temporaryDirectory, testMachine, writeFiles } from './helpers/fixtures.ts';

const windows = 'C:\\ 248239100 150660960 97578140 61% /mnt/c';
const virtual = '988058172';
const drivers = 'drivers 248239100 248239100 0 100% /usr/lib/wsl/drivers';

for (const { name, kernel = '6.18.58.1-microsoft-standard-WSL2', guest = virtual, host, expected } of [
  { name: 'Windows is nearly full despite a terabyte of virtual space', host: 'C:\\ 248239100 247339100 900000 99% /mnt/c', expected: 900000 },
  { name: 'Windows has room and the drivers share is irrelevant', host: [drivers, windows].join('\n'), expected: 97578140 },
  { name: 'the guest has less room', guest: '1234567', host: windows, expected: 1234567 },
  { name: 'multiple drives have different free space', host: [windows, 'D:\\ 9000000 6111399 2888601 68% /mnt/d'].join('\n'), expected: 2888601 },
  { name: 'no Windows drive is mounted', host: drivers, expected: 0 },
  { name: 'the host probe fails', host: '', expected: 0 },
  { name: 'invalid Windows free space', host: windows.replace('97578140', '-'), expected: 0 },
  { name: 'invalid guest free space', guest: '-', host: windows, expected: 0 },
  { name: 'native Linux retains its ordinary disk reading', kernel: '6.8.0-generic', host: '', expected: Number(virtual) },
]) {
  test('worker disk check when ' + name, () => {
    const home = temporaryDirectory();
    try {
      writeFiles(home.path, {
        uname: '#!/bin/sh\ncase "$1" in -r) echo "$KERNEL" ;; -s) echo Linux ;; *) /usr/bin/uname "$@" ;; esac\n',
        df: [
          '#!/bin/sh',
          'echo "Filesystem 1024-blocks Used Available Capacity Mounted on"',
          'case "$*" in',
          '  "-Pk -t 9p -t drvfs") [ -n "$WINDOWS" ] || exit 1; printf "%s\\n" "$WINDOWS" ;;',
          '  "-Pk $HOME") echo "/dev/sdd 1055762868 14001224 $GUEST 2% /" ;;',
          '  *) exit 1 ;;',
          'esac',
        ].join('\n'),
      });
      for (const file of ['uname', 'df']) chmodSync(join(home.path, file), 0o700);
      const machine = testMachine({ limits: { ...testMachine().limits, minFreeDiskGiB: 8 } });
      const output = execFileSync('/bin/sh', ['-c', preflightCommand(machine, [], [])], {
        encoding: 'utf8',
        env: { ...process.env, HOME: home.path, PATH: home.path + ':' + process.env.PATH, KERNEL: kernel, GUEST: guest, WINDOWS: host },
      });
      const report = parsePreflight(output);
      assert.equal(report.complete, true);
      assert.equal(report.diskFreeBytes, expected * 1024);
      const decision = evaluatePreflight(report, machine, undefined, { ignoreHeavyProcesses: false, nowEpoch: 0 });
      assert.equal(decision.refusals.some(refusal => refusal.kind === 'disk'), expected < 8 * 1024 ** 2);
    } finally { home.cleanup(); }
  });
}
