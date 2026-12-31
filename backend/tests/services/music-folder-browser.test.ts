import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { attachedDrives, MusicFolderBrowser } from '../../src/services/music-folder-browser.js';

test('lists mounted local disks and skips network shares and unrelated mounts', () => {
  const mounts = [
    '1 0 8:1 / /drives/runtime/Extreme\\040Pro ro - exfat /dev/sda1 ro',
    '2 0 8:2 / /drives/desktop/Albums ro - ext4 /dev/nvme0n1p2 ro',
    '3 0 0:9 / /drives/desktop/Network ro - cifs //pc/Music ro',
    '4 0 0:8 / /drives/runtime/Share ro - nfs server:/music ro',
    '5 0 8:3 / /other/Drive ro - ext4 /dev/sdb1 ro',
  ];
  assert.deepEqual(attachedDrives(mounts.join('\n')), [
    { name: 'Extreme Pro', path: '/drives/runtime/Extreme Pro' },
    { name: 'Albums', path: '/drives/desktop/Albums' },
  ]);
});

test('browses folders only, blocks escapes and detects missing folders', async (t) => {
  // Windows runners may expose the temporary directory through a short-name alias.
  const root = await mkdtemp(path.join(await realpath(os.tmpdir()), 'music-picker-'));
  t.after(() => rm(root, { force: true, recursive: true }));
  const music = path.join(root, 'Music');
  const albums = path.join(music, 'Albums');
  await mkdir(albums, { recursive: true });
  await mkdir(path.join(music, '.hidden'));
  await writeFile(path.join(music, 'file.txt'), 'ignored');
  await symlink(root, path.join(music, 'outside'), 'junction');
  const browser = new MusicFolderBrowser(music, async () => '');
  assert.deepEqual((await browser.list(music)).folders, [{ name: 'Albums', path: albums }]);
  assert.equal((await browser.list(albums)).parent, music);
  assert.equal((await browser.list(music)).parent, null);
  assert.equal(await browser.available(path.join(music, 'outside')), false);
  assert.equal(await browser.available(root), false);
  await rm(albums, { recursive: true });
  assert.equal(await browser.available(albums), false);
  await assert.rejects(browser.list(albums));
});
