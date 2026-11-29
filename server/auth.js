/**
 * Nevrossa Health AI — Authentication primitives
 *
 * - Passwords are hashed with scrypt (random 16-byte salt, 64-byte key).
 * - Sessions are stateless HMAC-SHA256 signed tokens carried in an httpOnly cookie.
 * - No credentials or secrets are ever sent to the browser.
 */

import crypto from 'node:crypto';

export const SESSION_COOKIE = 'nevrossa_session';
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
export const REMEMBER_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const DEMO_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

const SCRYPT_KEY_BYTES = 64;
const MIN_SECRET_LENGTH = 32;

let ephemeralSecret = null;

function getSessionSecret() {
  const configured = process.env.SESSION_SECRET;
  if (typeof configured === 'string' && configured.length >= MIN_SECRET_LENGTH) {
    return configured;
  }
  if (!ephemeralSecret) {
    ephemeralSecret = crypto.randomBytes(32).toString('hex');
    console.warn(
      '[Nevrossa Auth] SESSION_SECRET is missing or shorter than 32 characters. ' +
        'Using a per-process ephemeral secret: sessions will not survive a restart ' +
        'and will not work across multiple server instances. Set SESSION_SECRET in .env.'
    );
  }
  return ephemeralSecret;
}

/** Hash a plaintext password into a self-describing `scrypt$salt$hash` string. */
export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEY_BYTES);
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

/** Constant-time verification of a password against a stored hash. */
export function verifyPassword(password, storedHash) {
  try {
    const [scheme, saltHex, hashHex] = String(storedHash || '').split('$');
    if (scheme !== 'scrypt' || !saltHex || !hashHex) return false;

    const expected = Buffer.from(hashHex, 'hex');
    const derived = crypto.scryptSync(String(password), Buffer.from(saltHex, 'hex'), expected.length);
    if (expected.length !== derived.length) return false;
    return crypto.timingSafeEqual(expected, derived);
  } catch {
    return false;
  }
}

/** Create a signed session token containing the given claims. */
export function signSession(claims, ttlMs = SESSION_TTL_MS) {
  const now = Date.now();
  const payload = { ...claims, iat: now, exp: now + ttlMs };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

/** Verify a session token's signature and expiry. Returns claims or null. */
export function verifySession(token) {
  if (typeof token !== 'string') return null;
  const separator = token.lastIndexOf('.');
  if (separator <= 0) return null;

  const encoded = token.slice(0, separator);
  const signature = token.slice(separator + 1);
  const expected = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const provided = Buffer.from(signature);
  const expectedBuf = Buffer.from(expected);
  if (provided.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(provided, expectedBuf)) return null;

  try {
    const claims = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (!claims || typeof claims.exp !== 'number' || claims.exp < Date.now()) return null;
    return claims;
  } catch {
    return null;
  }
}

/** Parse a Cookie header into a plain object. */
export function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return out;

  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const name = part.slice(0, eq).trim();
    if (!name) continue;
    const raw = part.slice(eq + 1).trim();
    try {
      out[name] = decodeURIComponent(raw);
    } catch {
      out[name] = raw;
    }
  }
  return out;
}

function cookieAttributes(maxAgeMs) {
  const attrs = [
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    `Max-Age=${Math.max(0, Math.floor(maxAgeMs / 1000))}`,
  ];
  if (process.env.NODE_ENV === 'production') attrs.push('Secure');
  return attrs;
}

/** Build a Set-Cookie value for an authenticated session. */
export function sessionCookie(token, maxAgeMs) {
  return [`${SESSION_COOKIE}=${token}`, ...cookieAttributes(maxAgeMs)].join('; ');
}

/** Build a Set-Cookie value that clears the session. */
export function clearedSessionCookie() {
  return [`${SESSION_COOKIE}=`, ...cookieAttributes(0)].join('; ');
}

/** Read and verify the session from an Express request. */
export function readSession(req) {
  const cookies = parseCookies(req.headers?.cookie);
  return verifySession(cookies[SESSION_COOKIE]);
}

/** Express middleware: reject unauthenticated requests. */
export function requireAuth(req, res, next) {
  const session = readSession(req);
  if (!session) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  req.session = session;
  return next();
}

/** Express middleware: require one of the given roles. Must run after requireAuth. */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.session) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (!roles.includes(req.session.role)) {
      return res.status(403).json({ error: 'Insufficient permissions for this action.' });
    }
    return next();
  };
}
