const crypto = require('node:crypto');
const { config } = require('./config');

const SALT = 'modular-core-salt-v1';

function hashPassword(secret) {
  return crypto.scryptSync(String(secret), SALT, 32).toString('hex');
}

function verifyPassword(secret, storedHash) {
  if (!secret || !storedHash) return false;
  const computed = hashPassword(secret);
  const bufA = Buffer.from(computed, 'hex');
  const bufB = Buffer.from(storedHash, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signToken(payload, expiresInSeconds = 28800, type = 'access') {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const nowSec = Math.floor(Date.now() / 1000);
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      sub: payload.sub || payload.id,
      empresa_id: payload.empresa_id !== undefined ? payload.empresa_id : null,
      type,
      iat: nowSec,
      exp: nowSec + expiresInSeconds,
    })
  ).toString('base64url');

  const signature = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${header}.${body}`)
    .digest('base64url');

  return `${header}.${body}.${signature}`;
}

function issueSessionTokens(user, empresaNombre = null) {
  const claims = {
    id: user.id,
    sub: user.id,
    nombre: user.nombre,
    username: user.username,
    email: user.email || null,
    rol: user.rol,
    empresa_id: user.empresa_id !== undefined ? user.empresa_id : null,
    empresa_nombre: empresaNombre,
  };
  const accessToken = signToken(claims, 28800, 'access');
  const refreshToken = signToken(claims, 604800, 'refresh');
  return {
    token: accessToken,
    access_token: accessToken,
    refresh_token: refreshToken,
  };
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, signature] = parts;
  const expected = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${header}.${body}`)
    .digest('base64url');
  if (signature !== expected) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

module.exports = {
  hashPassword,
  verifyPassword,
  signToken,
  issueSessionTokens,
  verifyToken,
};
