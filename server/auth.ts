import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { normalizePasscode } from '../src/lib/passcode.ts';

export interface StoredPasscodeHash {
  salt: string;
  hash: string;
}

interface SessionRecord {
  expiresAt: number;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_FAILED_ATTEMPTS = 10;

const sessions = new Map<string, SessionRecord>();
const failedAttempts = new Map<string, RateLimitEntry>();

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

export function createSessionToken(): string {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

export function revokeSessionToken(token: string): void {
  if (token) {
    sessions.delete(token);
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

export function isValidSession(token: string | null): boolean {
  if (!token) {
    return false;
  }
  const record = sessions.get(token);
  if (!record) {
    return false;
  }
  if (Date.now() > record.expiresAt) {
    sessions.delete(token);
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
