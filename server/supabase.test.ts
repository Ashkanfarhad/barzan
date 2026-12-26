import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSupabaseHeaders,
  extractStorageFilenameFromUrl,
  getSupabaseConfig,
  mapSupabaseRowToProduct,
  normalizeSupabaseUrl,
} from './supabase';

test('normalizeSupabaseUrl enforces https and rejects private/loopback URLs', () => {
  assert.equal(
    normalizeSupabaseUrl('https://example-proj.supabase.co/'),
    'https://example-proj.supabase.co',
  );
  assert.equal(normalizeSupabaseUrl('http://example-proj.supabase.co'), null);
  assert.equal(normalizeSupabaseUrl('https://localhost:54321'), null);
  assert.equal(normalizeSupabaseUrl('https://127.0.0.1'), null);
  assert.equal(normalizeSupabaseUrl(''), null);
});

test('getSupabaseConfig supports SUPABASE_SECRET_KEY and falls back to null when missing', () => {
  assert.equal(getSupabaseConfig({}), null);
  const cfg = getSupabaseConfig({
    SUPABASE_URL: 'https://demo.supabase.co/',
    SUPABASE_SECRET_KEY: 'test-placeholder',
  });
  assert.deepEqual(cfg, {
    url: 'https://demo.supabase.co',
    secretKey: 'test-placeholder',
    bucket: 'product-images',
  });
});

test('buildSupabaseHeaders omits Authorization Bearer for sb_secret_ keys and keeps it for legacy JWT keys', () => {
  const modernHeaders = buildSupabaseHeaders({
    url: 'https://demo.supabase.co',
    secretKey: 'sb_secret_example_placeholder',
    bucket: 'product-images',
  });
  assert.equal(modernHeaders.apikey, 'sb_secret_example_placeholder');
  assert.equal('Authorization' in modernHeaders, false);

  const legacyHeaders = buildSupabaseHeaders({
    url: 'https://demo.supabase.co',
    secretKey: 'eyJhbGciOiJIUzI1NiJ9.legacy.sig',
    bucket: 'product-images',
  });
  assert.equal(legacyHeaders.apikey, 'eyJhbGciOiJIUzI1NiJ9.legacy.sig');
  assert.equal(legacyHeaders.Authorization, 'Bearer eyJhbGciOiJIUzI1NiJ9.legacy.sig');
});

test('mapSupabaseRowToProduct converts snake_case row to ProductItem', () => {
  const mapped = mapSupabaseRowToProduct({
    id: 'abc',
    image_url: 'https://demo.supabase.co/storage/v1/object/public/product-images/a1b2c3d4.jpg',
    alt: 'چیمەنتۆ',
    sort_order: 2,
    created_at: '2026-12-25T00:00:00Z',
  });
  assert.deepEqual(mapped, {
    id: 'abc',
    imageUrl: 'https://demo.supabase.co/storage/v1/object/public/product-images/a1b2c3d4.jpg',
    alt: 'چیمەنتۆ',
    sortOrder: 2,
    createdAt: '2026-12-25T00:00:00Z',
  });
});

test('extractStorageFilenameFromUrl extracts only valid files belonging to configured bucket', () => {
  const cfg = {
    url: 'https://demo.supabase.co',
    secretKey: 'test-placeholder',
    bucket: 'product-images',
  };
  assert.equal(
    extractStorageFilenameFromUrl(
      'https://demo.supabase.co/storage/v1/object/public/product-images/a1b2c3d4-e5f6.jpg',
      cfg,
    ),
    'a1b2c3d4-e5f6.jpg',
  );
  assert.equal(
    extractStorageFilenameFromUrl('https://other.example.com/a1b2c3d4-e5f6.jpg', cfg),
    null,
  );
  assert.equal(
    extractStorageFilenameFromUrl(
      'https://demo.supabase.co/storage/v1/object/public/product-images/../secret.jpg',
      cfg,
    ),
    null,
  );
});
