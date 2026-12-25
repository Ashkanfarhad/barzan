import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSessionToken,
  hashPasscode,
  isValidSession,
  revokeSessionToken,
  verifyEnvPasscode,
  verifyPasscodeHash,
} from './auth';

test('hashPasscode and verifyPasscodeHash normalize Kurdish digits and verify safely', () => {
  const stored = hashPasscode('١٢١٢');
  assert.equal(verifyPasscodeHash('1212', stored), true);
  assert.equal(verifyPasscodeHash('١٢١٢', stored), true);
  assert.equal(verifyPasscodeHash('9999', stored), false);
});

test('verifyEnvPasscode matches normalized Kurdish and ASCII digits', () => {
  assert.equal(verifyEnvPasscode('١٢١٢', '1212'), true);
  assert.equal(verifyEnvPasscode('1212', '١٢١٢'), true);
  assert.equal(verifyEnvPasscode('1213', '1212'), false);
});

test('signed session tokens verify cleanly, reject tampering, expiry, and revocation', () => {
  const testEnv = { SESSION_SECRET: 'unit-test-signing-secret' } as NodeJS.ProcessEnv;
  const now = Date.now();
  const token = createSessionToken(testEnv, now);

  assert.equal(isValidSession(token, testEnv, now + 1000), true);
  // Tampered signature must fail
  assert.equal(isValidSession(`${token}x`, testEnv, now + 1000), false);
  // Different secret must fail
  assert.equal(
    isValidSession(token, { SESSION_SECRET: 'other-secret' } as NodeJS.ProcessEnv, now + 1000),
    false,
  );
  // Expired token must fail
  assert.equal(isValidSession(token, testEnv, now + 25 * 60 * 60 * 1000), false);
  // Revoked token must fail
  revokeSessionToken(token, testEnv);
  assert.equal(isValidSession(token, testEnv, now + 1000), false);
});
