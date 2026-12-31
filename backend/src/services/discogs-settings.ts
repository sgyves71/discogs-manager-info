import { randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import axios from 'axios';
import { Router } from 'express';
import { getDiscogsUsername } from '../discogs.js';

// Only the host operator can read the setup code. Rotate it after each change.
export function createDiscogsSettings(directory: string, apply: (token: string) => void, validate = getDiscogsUsername) {
  const router = Router();
  const tokenFile = path.join(directory, '.discogs-token');
  const codeFile = path.join(directory, '.discogs-setup-code');
  const rotate = () => {
    const code = randomBytes(16).toString('hex');
    writeFileSync(codeFile, code, { mode: 0o600 });
    return code;
  };
  let code = rotate();
  let checking = false;
  router.put('/api/discogs/settings', async (req, res) => {
    if (!req.is('application/json')) return res.sendStatus(415);
    const { setupCode, token } = req.body ?? {};
    if (typeof setupCode !== 'string' || Buffer.byteLength(setupCode) !== code.length ||
      !timingSafeEqual(Buffer.from(setupCode), Buffer.from(code))) {
      return res.status(403).json({ error: 'Check the setup code on the computer running DiscKeeper.' });
    }
    if (typeof token !== 'string' || !token.trim() || /\s/.test(token.trim()) || token.length > 256) {
      return res.status(400).json({ error: 'Enter a Discogs token.' });
    }
    if (checking) return res.status(409).json({ error: 'A connection check is already running.' });
    checking = true;
    try {
      await validate(token.trim());
      code = rotate();
      const temporary = tokenFile + '.tmp';
      writeFileSync(temporary, token.trim(), { mode: 0o600 });
      renameSync(temporary, tokenFile);
      apply(token.trim());
      res.json({ configured: true });
    } catch (error) {
      if (axios.isAxiosError(error) && [401, 403].includes(error.response?.status ?? 0)) {
        return res.status(401).json({ error: 'Discogs rejected the token. Check it and try again.' });
      }
      res.status(502).json({ error: 'Unable to verify or save the token. Check the connection and try again.' });
    } finally {
      checking = false;
    }
  });
  return { router, savedToken: existsSync(tokenFile) ? readFileSync(tokenFile, 'utf8').trim() : undefined };
}
