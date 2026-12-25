import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {
  detectImageType,
  isSafeUploadFilename,
  parseUploadedImage,
  resolveConfinedPath,
  sanitizeAltText,
  sanitizeExternalImageUrl,
} from './validation';

test('detectImageType identifies PNG, JPEG, GIF, and WebP magic bytes and rejects junk', () => {
  const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  assert.deepEqual(detectImageType(pngHeader), { ext: 'png', mime: 'image/png' });

  const jpgHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepEqual(detectImageType(jpgHeader), { ext: 'jpg', mime: 'image/jpeg' });

  const webpHeader = Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary');
  assert.deepEqual(detectImageType(webpHeader), { ext: 'webp', mime: 'image/webp' });

  const gifHeader = Buffer.from('GIF89a\x01\x00\x01\x00\x00\x00', 'binary');
  assert.deepEqual(detectImageType(gifHeader), { ext: 'gif', mime: 'image/gif' });

  const svgFake = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  assert.equal(detectImageType(svgFake), null);
});

test('parseUploadedImage rejects spoofed MIME types that fail magic-byte check', () => {
  const fakePng = `data:image/png;base64,${Buffer.from('not-a-real-image-file').toString('base64')}`;
  assert.equal(parseUploadedImage(fakePng), null);

  const realPngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const realPng = `data:image/png;base64,${realPngBytes.toString('base64')}`;
  const parsed = parseUploadedImage(realPng);
  assert.ok(parsed);
  assert.equal(parsed.detected.ext, 'png');
});

test('resolveConfinedPath blocks path traversal and non-image extensions', () => {
  const base = path.resolve('/tmp/uploads-test');
  assert.equal(isSafeUploadFilename('../etc/passwd'), false);
  assert.equal(isSafeUploadFilename('a1b2c3d4-e5f6.svg'), false);
  assert.equal(isSafeUploadFilename('a1b2c3d4-e5f6.jpg'), true);

  assert.equal(resolveConfinedPath(base, '../secret.jpg'), null);
  assert.equal(resolveConfinedPath(base, 'a1b2c3d4-e5f6.png'), path.resolve(base, 'a1b2c3d4-e5f6.png'));
});

test('sanitizeExternalImageUrl permits http/https and blocks dangerous schemes', () => {
  assert.equal(sanitizeExternalImageUrl('https://cdn.example.com/item.webp'), 'https://cdn.example.com/item.webp');
  assert.equal(sanitizeExternalImageUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeExternalImageUrl('data:text/html,<h1>x</h1>'), null);
  assert.equal(sanitizeAltText('   '), 'کاڵای بیناسازی');
});
