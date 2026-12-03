import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const SESSION_TTL_SECONDS = 8 * 60 * 60;
const SESSION_COOKIE = 'habitat_session';
const PASSWORD_HASH_BYTES = 64;

export async function initializeAuth(pool) {
  const username = normalizeUsername(process.env.ADMIN_USERNAME);
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password || password.length < 8 || password.length > 128) {
    throw new Error('ADMIN_USERNAME and an ADMIN_PASSWORD between 8 and 128 characters are required.');
  }

  const schema = await readFile(new URL('../database/schema.sql', import.meta.url), 'utf8');
  await pool.query(schema);
  await pool.query('DELETE FROM auth_sessions WHERE expires_at <= now()');

  const passwordHash = await hashPassword(password);
  await pool.query(`
    INSERT INTO users (name, username, password_hash, role)
    VALUES ($1, $2, $3, 'admin')
    ON CONFLICT (username) DO NOTHING
  `, [process.env.ADMIN_NAME?.trim().slice(0, 120) || 'Administrador', username, passwordHash]);
}

export function normalizeUsername(value) {
  if (typeof value !== 'string') return '';
  const username = value.trim().toLowerCase();
  return /^[a-z0-9._-]{3,100}$/.test(username) ? username : '';
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const derived = await scrypt(password, salt, PASSWORD_HASH_BYTES, { maxmem: 64 * 1024 * 1024 });
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  const [, salt, hash] = typeof storedHash === 'string' ? storedHash.split('$') : [];
  if (!salt || !/^[a-f0-9]{32}$/.test(salt) || !hash || !/^[a-f0-9]{128}$/.test(hash)) {
    return false;
  }
  const expected = Buffer.from(hash, 'hex');
  const actual = await scrypt(password, salt, PASSWORD_HASH_BYTES, { maxmem: 64 * 1024 * 1024 });
  return timingSafeEqual(expected, actual);
}

export function hashSessionToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

export function createSessionToken() {
  return randomBytes(32).toString('hex');
}

export function readSessionToken(request) {
  const cookie = request.headers.cookie?.split(';').map(part => part.trim())
    .find(part => part.startsWith(`${SESSION_COOKIE}=`));
  const token = cookie?.slice(SESSION_COOKIE.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

export function sessionCookie(token, { clear = false } = {}) {
  const parts = [
    `${SESSION_COOKIE}=${clear ? '' : token}`,
    'Path=/api',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${clear ? 0 : SESSION_TTL_SECONDS}`,
  ];
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  return parts.join('; ');
}

export function createRequireUser(pool) {
  return async (request, response, next) => {
    const token = readSessionToken(request);
    if (!token) {
      return response.status(401).json({ error: 'Debes iniciar sesión para continuar.' });
    }

    const { rows } = await pool.query(`
      SELECT users.id, users.name, users.username, users.email, users.role,
             auth_sessions.token_hash
      FROM auth_sessions
      JOIN users ON users.id = auth_sessions.user_id
      WHERE auth_sessions.token_hash = $1 AND auth_sessions.expires_at > now()
    `, [hashSessionToken(token)]);
    if (!rows.length) {
      response.setHeader('Set-Cookie', sessionCookie('', { clear: true }));
      return response.status(401).json({ error: 'La sesión expiró. Inicia sesión nuevamente.' });
    }

    request.user = rows[0];
    request.sessionTokenHash = rows[0].token_hash;
    next();
  };
}

export function requireAdmin(request, response, next) {
  if (request.user?.role !== 'admin') {
    return response.status(403).json({ error: 'Se requiere una cuenta de administrador.' });
  }
  next();
}

export { SESSION_TTL_SECONDS };
