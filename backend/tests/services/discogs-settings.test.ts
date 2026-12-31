import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { once } from 'node:events';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import express from 'express';
import { createDiscogsSettings } from '../../src/services/discogs-settings.js';

test('only the host setup code can install a validated token, and it cannot be reused', async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'discogs-settings-'));
  let active = '';
  const settings = createDiscogsSettings(directory, value => { active = value; }, async token => {
    if (token === 'bad') throw { isAxiosError: true, response: { status: 401 } };
    return 'test-user';
  });
  const app = express();
  app.use(express.json(), settings.router);
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    await rm(directory, { recursive: true, force: true });
  });
  await once(server, 'listening');
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = 'http://127.0.0.1:' + address.port + '/api/discogs/settings';
  const code = await readFile(path.join(directory, '.discogs-setup-code'), 'utf8');
  const update = (setupCode: string, token: string) => fetch(url, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ setupCode, token }),
  });
  assert.equal((await update('wrong', 'good')).status, 403);
  assert.equal((await update(code, 'bad')).status, 401);
  assert.equal(active, '');
  const saved = await update(code, 'good');
  assert.deepEqual(await saved.json(), { configured: true });
  assert.equal(active, 'good');
  assert.equal((await update(code, 'second')).status, 403);
  assert.equal(await readFile(path.join(directory, '.discogs-token'), 'utf8'), 'good');
  assert.equal((await fetch(url)).status, 404);
});
