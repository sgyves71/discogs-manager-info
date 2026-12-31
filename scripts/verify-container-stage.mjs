import { spawn, spawnSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { stageApiPort, stageDatabaseUrl, stageHost } from './stage-safety.mjs';

const api = `http://${stageHost}:${stageApiPort}`;
const frontend = `http://${stageHost}:5174`;
const interactive = process.argv[2] === '--demo-catalog';
const verifyDemo = process.argv[2] === '--verify-demo-catalog';
const demo = interactive || verifyDemo;
const env = {
  ...process.env,
  APP_ENV: 'stage',
  HOST: stageHost,
  PORT: String(stageApiPort),
  DATABASE_URL: stageDatabaseUrl,
  STAGE_DISCOGS_MODE: 'mock',
  STAGE_DEMO_CATALOG: demo ? '1' : '0',
  E2E_STAGE: 'true',
  E2E_STAGE_FIXTURE: verifyDemo ? 'demo-catalog-v1' : 'synthetic-catalog-v1',
  E2E_API_URL: api,
  E2E_APP_URL: frontend,
  VITE_API_PROXY_TARGET: api,
};
const servers = [];

async function waitForStage() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (servers.some(server => server.exitCode !== null || server.signalCode !== null)) {
      throw new Error('A Stage server exited during startup.');
    }
    const ready = await fetch(`${frontend}/api/health`, { signal: AbortSignal.timeout(2000) })
      .then(response => response.ok, () => false);
    if (ready) return;
    await delay(250);
  }
  throw new Error('Stage startup timed out.');
}

try {
  for (const script of ['create-stage-db', demo ? 'seed-demo-catalog' : 'seed-stage-db']) {
    const result = spawnSync(process.execPath, [`scripts/${script}.mjs`], { env, stdio: 'inherit' });
    if (result.status !== 0) throw new Error(`${script} failed.`);
  }
  servers.push(spawn(process.execPath, ['backend/dist/index.js'], { env, stdio: 'inherit' }));
  servers.push(spawn(process.execPath, [
    '../node_modules/vite/bin/vite.js', 'preview', '--host', interactive ? '0.0.0.0' : stageHost, '--port', '5174', '--strictPort',
  ], { cwd: 'frontend', env, stdio: 'inherit' }));
  await waitForStage();
  if (interactive) {
    console.log('Interactive demo ready on container port 5174.');
    await new Promise(resolve => {
      process.once('SIGTERM', resolve);
      process.once('SIGINT', resolve);
      for (const server of servers) server.once('exit', () => {
        process.exitCode = 1;
        resolve();
      });
    });
  } else {
    // The sync demo requires a fresh, unsynced catalog. Run demos in their own containers.
    const filters = verifyDemo ? ['stage-demo-catalog.spec.ts']
      : process.argv.length > 2 ? process.argv.slice(2) : ['--grep-invert', '@demo-'];
    const tests = spawnSync(process.execPath, [
      '../node_modules/@playwright/test/cli.js', 'test', ...filters,
    ], { cwd: 'e2e', env, stdio: 'inherit' });
    process.exitCode = tests.status ?? 1;
  }
} finally {
  for (const server of servers) server.kill('SIGTERM');
}
