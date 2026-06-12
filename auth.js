const crypto = require('crypto');

// ─── Password hashing ───────────────────────────────────────────────────────
// Equivalent of Laravel's Hash::make / Hash::check, using Node's built-in
// scrypt so we don't need an extra dependency. Stored format: "salt:hash".

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || typeof stored !== 'string') return false;
  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;
  const hashBuf = Buffer.from(hash, 'hex');
  const testBuf = crypto.scryptSync(String(password), salt, 64);
  if (hashBuf.length !== testBuf.length) return false;
  return crypto.timingSafeEqual(hashBuf, testBuf);
}

module.exports = { hashPassword, verifyPassword };
