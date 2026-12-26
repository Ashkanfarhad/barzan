import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTelHref,
  buildWhatsAppHref,
  isValidImageUrl,
  isValidPasscodeFormat,
  moveItem,
  normalizePasscode,
  sanitizeContactNumber,
  toKurdishDigits,
} from './passcode';

test('normalizePasscode converts Kurdish/Arabic and Persian digits to ASCII', () => {
  assert.equal(normalizePasscode('١٢١٢'), '1212');
  assert.equal(normalizePasscode('۱۲۱۲'), '1212');
  assert.equal(normalizePasscode('  ١٢12  '), '1212');
  assert.equal(normalizePasscode('٠٩٨٧٦٥٤٣٢١'), '0987654321');
});

test('isValidPasscodeFormat enforces length bounds after normalization', () => {
  assert.equal(isValidPasscodeFormat('١٢١٢'), true);
  assert.equal(isValidPasscodeFormat('123456'), true);
  assert.equal(isValidPasscodeFormat('123'), false);
  assert.equal(isValidPasscodeFormat('   '), false);
  assert.equal(isValidPasscodeFormat('1'.repeat(25)), false);
});

test('isValidImageUrl allows only http and https URLs', () => {
  assert.equal(isValidImageUrl('https://example.com/brick.jpg'), true);
  assert.equal(isValidImageUrl('http://example.com/tile.png'), true);
  assert.equal(isValidImageUrl('javascript:alert(1)'), false);
  assert.equal(isValidImageUrl('data:image/png;base64,abc'), false);
  assert.equal(isValidImageUrl('/relative/path.jpg'), false);
  assert.equal(isValidImageUrl(''), false);
});

test('toKurdishDigits renders non-negative integers in Arabic-Indic digits', () => {
  assert.equal(toKurdishDigits(0), '٠');
  assert.equal(toKurdishDigits(6), '٦');
  assert.equal(toKurdishDigits(12), '١٢');
  assert.equal(toKurdishDigits(1212), '١٢١٢');
});

test('moveItem swaps items cleanly without mutating original array', () => {
  const original = ['a', 'b', 'c'];
  assert.deepEqual(moveItem(original, 1, -1), ['b', 'a', 'c']);
  assert.deepEqual(moveItem(original, 1, 1), ['a', 'c', 'b']);
  assert.deepEqual(moveItem(original, 0, -1), ['a', 'b', 'c']);
  assert.deepEqual(moveItem(original, 2, 1), ['a', 'b', 'c']);
  assert.deepEqual(original, ['a', 'b', 'c']);
});

test('contact helpers normalize Kurdish digits and reject invalid or short inputs', () => {
  assert.equal(sanitizeContactNumber('+٩٦٤ ٧٥٠-١٢٣ ٤٥٦٧'), '+9647501234567');
  assert.equal(sanitizeContactNumber('07501234567'), '07501234567');
  assert.equal(sanitizeContactNumber('12345'), '');
  assert.equal(buildTelHref('0750 123 4567'), 'tel:07501234567');
  assert.equal(buildTelHref('javascript:alert(1)'), null);
  assert.equal(buildWhatsAppHref('+964 750 123 4567'), 'https://wa.me/9647501234567');
  assert.equal(buildWhatsAppHref('009647501234567'), 'https://wa.me/9647501234567');
  assert.equal(buildWhatsAppHref('abc'), null);
});
