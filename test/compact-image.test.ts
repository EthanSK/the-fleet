import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

test('image reclamation restores mounts across failures and refuses unsafe identities', () => {
  const result = spawnSync('python3', ['-B', fileURLToPath(new URL('./compact_image_test.py', import.meta.url))],
    { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
});
