import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { normalizePasscode } from '../src/lib/passcode.ts';

export interface StoredPasscodeHash {
  salt: string;
  hash: string;
}

interface SessionPayload {
  exp: number;
  jti: string;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_FAILED_ATTEMPTS = 10;

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);
const revokedTokenIds = new Set<string>();
const failedAttempts = new Map<string, RateLimitEntry>();

/**
 * Derives a stable HMAC signing key from server env vars so sessions remain valid
 * across serverless cold starts (e.g. on Vercel), with a secure random in-memory
 * fallback for local preview when env vars are unset.
 */
function getSigningKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const explicit = (env.SESSION_SECRET ?? '').trim();
  if (explicit) {
    return crypto.createHash('sha256').update(`session:${explicit}`).digest();
  }
  const serverSecret = (
    env.SUPABASE_SECRET_KEY ||
    env.SUPABASE_SERVICE_ROLE_KEY ||
    env.ADMIN_PASSCODE ||
    ''
  ).trim();
  if (serverSecret) {
    return crypto
      .createHmac('sha256', serverSecret)
      .update('froshga-admin-session-key-v1')
      .digest();
  }
  return EPHEMERAL_FALLBACK_KEY;
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

function signPayload(encodedPayload: string, key: Buffer): string {
  const digest = crypto.createHmac('sha256', key).update(encodedPayload).digest();
  return toBase64Url(digest);
}

/**
 * Hashes a normalized passcode with a random 16-byte salt using scrypt.
 */
export function hashPasscode(rawPasscode: string): StoredPasscodeHash {
  const normalized = normalizePasscode(rawPasscode);
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(normalized, salt, 64).toString('hex');
  return { salt, hash: derived };
}

/**
 * Verifies a candidate passcode against a stored scrypt salt/hash using timing-safe equality.
 */
export function verifyPasscodeHash(rawPasscode: string, stored: StoredPasscodeHash): boolean {
  const normalized = normalizePasscode(rawPasscode);
  if (!normalized || !stored?.salt || !stored?.hash) {
    return false;
  }
  const derived = crypto.scryptSync(normalized, stored.salt, 64);
  const expected = Buffer.from(stored.hash, 'hex');
  if (derived.length !== expected.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * Verifies a candidate passcode against an env-provided plaintext passcode using SHA-256 + timingSafeEqual.
 */
export function verifyEnvPasscode(rawPasscode: string, envPasscode: string): boolean {
  const normalizedCandidate = normalizePasscode(rawPasscode);
  const normalizedEnv = normalizePasscode(envPasscode);
  if (!normalizedCandidate || !normalizedEnv) {
    return false;
  }
  const a = crypto.createHash('sha256').update(normalizedCandidate).digest();
  const b = crypto.createHash('sha256').update(normalizedEnv).digest();
  return crypto.timingSafeEqual(a, b);
}

/**
 * Creates a stateless HMAC-SHA256 signed Bearer token valid for 24 hours.
 */
export function createSessionToken(
  env: NodeJS.ProcessEnv = process.env,
  nowMs: number = Date.now(),
): string {
  const payload: SessionPayload = {
    exp: nowMs + SESSION_TTL_MS,
    jti: crypto.randomBytes(16).toString('hex'),
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signature = signPayload(encodedPayload, getSigningKey(env));
  return `${encodedPayload}.${signature}`;
}

function parseVerifiedPayload(
  token: string | null,
  env: NodeJS.ProcessEnv = process.env,
): SessionPayload | null {
  if (!token || typeof token !== 'string') {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 2) {
    return null;
  }
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) {
    return null;
  }
  const expectedSig = signPayload(encodedPayload, getSigningKey(env));
  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(fromBase64Url(encodedPayload).toString('utf8')) as Partial<SessionPayload>;
    if (typeof payload.exp !== 'number' || typeof payload.jti !== 'string') {
      return null;
    }
    return { exp: payload.exp, jti: payload.jti };
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string, env: NodeJS.ProcessEnv = process.env): void {
  const payload = parseVerifiedPayload(token, env);
  if (payload) {
    revokedTokenIds.add(payload.jti);
  }
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') {
    return null;
  }
  const match = header.match(/^Bearer\s+([A-Za-z0-9._-]+)$/);
  return match ? match[1] : null;
}

export function isValidSession(
  token: string | null,
  env: NodeJS.ProcessEnv = process.env,
  nowMs: number = Date.now(),
): boolean {
  const payload = parseVerifiedPayload(token, env);
  if (!payload) {
    return false;
  }
  if (nowMs > payload.exp) {
    return false;
  }
  if (revokedTokenIds.has(payload.jti)) {
    return false;
  }
  return true;
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!isValidSession(token)) {
    res.status(401).json({ error: 'تکایە سەرەتا کۆدی ئەدمین بنووسە.' });
    return;
  }
  next();
}

export function isRateLimited(ipKey: string): boolean {
  const now = Date.now();
  const entry = failedAttempts.get(ipKey);
  if (!entry) {
    return false;
  }
  if (now > entry.resetAt) {
    failedAttempts.delete(ipKey);
    return false;
  }
  return entry.count >= MAX_FAILED_ATTEMPTS;
}

export function recordFailedAttempt(ipKey: string): void {
  const now = Date.now();
  const entry = failedAttempts.get(ipKey);
  if (!entry || now > entry.resetAt) {
    failedAttempts.set(ipKey, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return;
  }
  entry.count += 1;
}

export function clearFailedAttempts(ipKey: string): void {
  failedAttempts.delete(ipKey);
}
