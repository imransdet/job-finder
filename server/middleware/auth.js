import jwt from 'jsonwebtoken';
import { config } from '../config.js';

// Single-user auth. If APP_PASSWORD is unset, auth is open (dev mode) and all requests pass.
export function authMiddleware(req, res, next) {
  if (!config.auth.password) {
    return next(); // dev mode: no password configured
  }
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Missing auth token' });
  }
  try {
    req.user = jwt.verify(token, config.auth.jwtSecret);
    return next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export function issueToken() {
  return jwt.sign({ sub: 'candidate' }, config.auth.jwtSecret, { expiresIn: '30d' });
}

export function login(req, res) {
  // If no password configured, hand back a token freely (dev convenience).
  if (!config.auth.password) {
    return res.json({ token: issueToken(), authRequired: false });
  }
  const { password } = req.body || {};
  if (password !== config.auth.password) {
    return res.status(401).json({ error: 'Incorrect password' });
  }
  return res.json({ token: issueToken(), authRequired: true });
}
