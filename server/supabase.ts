import crypto from 'node:crypto';
import type { ProductItem } from '../src/types.ts';
import type { StoredPasscodeHash } from './auth.ts';
import { getMimeFromFilename, isSafeUploadFilename } from './validation.ts';

export interface SupabaseConfig {
  url: string;
  secretKey: string;
  bucket: string;
}

export interface SupabaseProductRow {
  id: string;
  image_url: string;
  alt: string;
  sort_order: number;
  created_at: string;
}

/**
 * Validates that a configured Supabase base URL is HTTPS and not a private/loopback address.
 */
export function normalizeSupabaseUrl(raw: string | undefined): string | null {
  if (!raw || typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function cleanEnvValue(raw: string | undefined): string {
  return (raw ?? '').trim().replace(/^["']|["']$/g, '').trim();
}

export function getSupabaseConfig(env: NodeJS.ProcessEnv = process.env): SupabaseConfig | null {
  const url = normalizeSupabaseUrl(cleanEnvValue(env.SUPABASE_URL));
  const secretKey = cleanEnvValue(env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY);
  const rawBucket = cleanEnvValue(env.SUPABASE_STORAGE_BUCKET) || 'product-images';
  const bucket = /^[a-z0-9][a-z0-9._-]{0,62}$/i.test(rawBucket) ? rawBucket : 'product-images';
  if (!url || !secretKey) {
    return null;
  }
  return { url, secretKey, bucket };
}

export function mapSupabaseRowToProduct(row: SupabaseProductRow): ProductItem {
  return {
    id: row.id,
    imageUrl: row.image_url,
    alt: row.alt || 'کاڵای بیناسازی',
    sortOrder: Number.isFinite(row.sort_order) ? row.sort_order : 0,
    createdAt: row.created_at,
  };
}

export function extractStorageFilenameFromUrl(
  imageUrl: string,
  config: SupabaseConfig,
): string | null {
  const prefix = `${config.url}/storage/v1/object/public/${encodeURIComponent(config.bucket)}/`;
  if (!imageUrl.startsWith(prefix)) {
    return null;
  }
  const filename = imageUrl.slice(prefix.length);
  return isSafeUploadFilename(filename) ? filename : null;
}

export function buildSupabaseHeaders(
  config: SupabaseConfig,
  extra: Record<string, string> = {},
): Record<string, string> {
  const headers: Record<string, string> = {
    apikey: config.secretKey,
    ...extra,
  };
  // Modern Supabase secret keys (sb_secret_...) are NOT JWTs and are rejected
  // if sent in Authorization: Bearer. Only attach Bearer for legacy JWT keys.
  if (!config.secretKey.startsWith('sb_')) {
    headers.Authorization = `Bearer ${config.secretKey}`;
  }
  return headers;
}

function buildHeaders(config: SupabaseConfig, extra: Record<string, string> = {}): Record<string, string> {
  return buildSupabaseHeaders(config, extra);
}

async function ensureSeeded(
  config: SupabaseConfig,
  seedProducts: ProductItem[],
): Promise<void> {
  const checkRes = await fetch(
    `${config.url}/rest/v1/app_settings?select=value&key=eq.seeded_v1&limit=1`,
    { headers: buildHeaders(config) },
  );
  if (!checkRes.ok) {
    throw new Error(`Supabase settings check failed (${checkRes.status})`);
  }
  const rows = (await checkRes.json()) as Array<{ value: string }>;
  if (rows.length > 0) {
    return;
  }

  const existingRes = await fetch(
    `${config.url}/rest/v1/products?select=id&limit=1`,
    { headers: buildHeaders(config) },
  );
  if (!existingRes.ok) {
    throw new Error(`Supabase products check failed (${existingRes.status})`);
  }
  const existing = (await existingRes.json()) as Array<{ id: string }>;

  if (existing.length === 0 && seedProducts.length > 0) {
    const payload = seedProducts.map((item, idx) => ({
      image_url: item.imageUrl,
      alt: item.alt,
      sort_order: idx,
    }));
    const insertRes = await fetch(`${config.url}/rest/v1/products`, {
      method: 'POST',
      headers: buildHeaders(config, {
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      }),
      body: JSON.stringify(payload),
    });
    if (!insertRes.ok) {
      throw new Error(`Supabase seed insert failed (${insertRes.status})`);
    }
  }

  await fetch(`${config.url}/rest/v1/app_settings`, {
    method: 'POST',
    headers: buildHeaders(config, {
      'Content-Type': 'application/json',
      Prefer: 'resolution=ignore-duplicates,return=minimal',
    }),
    body: JSON.stringify({ key: 'seeded_v1', value: 'true' }),
  });
}

export async function supabaseListProducts(
  config: SupabaseConfig,
  seedProducts: ProductItem[],
): Promise<ProductItem[]> {
  await ensureSeeded(config, seedProducts);
  const res = await fetch(
    `${config.url}/rest/v1/products?select=id,image_url,alt,sort_order,created_at&order=sort_order.asc,created_at.desc`,
    { headers: buildHeaders(config) },
  );
  if (!res.ok) {
    throw new Error(`Supabase list failed (${res.status})`);
  }
  const rows = (await res.json()) as SupabaseProductRow[];
  return rows.map(mapSupabaseRowToProduct);
}

export async function supabaseAddProduct(
  config: SupabaseConfig,
  imageUrl: string,
  alt: string,
): Promise<ProductItem> {
  const minRes = await fetch(
    `${config.url}/rest/v1/products?select=sort_order&order=sort_order.asc&limit=1`,
    { headers: buildHeaders(config) },
  );
  let nextSortOrder = 0;
  if (minRes.ok) {
    const minRows = (await minRes.json()) as Array<{ sort_order: number }>;
    if (minRows.length > 0 && Number.isFinite(minRows[0].sort_order)) {
      nextSortOrder = minRows[0].sort_order - 1;
    }
  }

  const res = await fetch(`${config.url}/rest/v1/products`, {
    method: 'POST',
    headers: buildHeaders(config, {
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    }),
    body: JSON.stringify({
      image_url: imageUrl,
      alt,
      sort_order: nextSortOrder,
    }),
  });
  if (!res.ok) {
    throw new Error(`Supabase insert failed (${res.status})`);
  }
  const inserted = (await res.json()) as SupabaseProductRow[];
  if (!inserted[0]) {
    throw new Error('Supabase insert returned no row');
  }
  return mapSupabaseRowToProduct(inserted[0]);
}

export async function supabaseUploadImage(
  config: SupabaseConfig,
  buffer: Buffer,
  ext: 'jpg' | 'png' | 'webp' | 'gif',
): Promise<string> {
  const filename = `${crypto.randomUUID()}.${ext}`;
  const encodedBucket = encodeURIComponent(config.bucket);
  const uploadUrl = `${config.url}/storage/v1/object/${encodedBucket}/${filename}`;

  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: buildHeaders(config, {
      'Content-Type': getMimeFromFilename(filename),
      'x-upsert': 'false',
    }),
    body: new Uint8Array(buffer),
  });
  if (!res.ok) {
    throw new Error(`Supabase storage upload failed (${res.status})`);
  }
  return `${config.url}/storage/v1/object/public/${encodedBucket}/${filename}`;
}

export async function supabaseDeleteProduct(
  config: SupabaseConfig,
  id: string,
): Promise<boolean> {
  const fetchRes = await fetch(
    `${config.url}/rest/v1/products?select=id,image_url&id=eq.${encodeURIComponent(id)}&limit=1`,
    { headers: buildHeaders(config) },
  );
  if (!fetchRes.ok) {
    throw new Error(`Supabase fetch before delete failed (${fetchRes.status})`);
  }
  const rows = (await fetchRes.json()) as Array<{ id: string; image_url: string }>;
  if (rows.length === 0) {
    return false;
  }

  const delRes = await fetch(
    `${config.url}/rest/v1/products?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: buildHeaders(config, { Prefer: 'return=minimal' }),
    },
  );
  if (!delRes.ok) {
    throw new Error(`Supabase delete failed (${delRes.status})`);
  }

  const storageFilename = extractStorageFilenameFromUrl(rows[0].image_url, config);
  if (storageFilename) {
    const encodedBucket = encodeURIComponent(config.bucket);
    await fetch(`${config.url}/storage/v1/object/${encodedBucket}/${storageFilename}`, {
      method: 'DELETE',
      headers: buildHeaders(config),
    }).catch(() => undefined);
  }

  return true;
}

export async function supabaseReorderProducts(
  config: SupabaseConfig,
  orderedIds: string[],
  seedProducts: ProductItem[],
): Promise<ProductItem[]> {
  for (let index = 0; index < orderedIds.length; index += 1) {
    const id = orderedIds[index];
    const res = await fetch(
      `${config.url}/rest/v1/products?id=eq.${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        headers: buildHeaders(config, {
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        }),
        body: JSON.stringify({ sort_order: index }),
      },
    );
    if (!res.ok) {
      throw new Error(`Supabase reorder failed (${res.status})`);
    }
  }
  return supabaseListProducts(config, seedProducts);
}

export async function supabaseGetAdminPasscodeHash(
  config: SupabaseConfig,
): Promise<StoredPasscodeHash | null> {
  const res = await fetch(
    `${config.url}/rest/v1/app_settings?select=value&key=eq.admin_passcode_hash&limit=1`,
    { headers: buildHeaders(config) },
  );
  if (!res.ok) {
    throw new Error(`Supabase passcode read failed (${res.status})`);
  }
  const rows = (await res.json()) as Array<{ value: string }>;
  if (!rows[0]?.value) {
    return null;
  }
  const parsed = JSON.parse(rows[0].value) as Partial<StoredPasscodeHash>;
  if (typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
    return { salt: parsed.salt, hash: parsed.hash };
  }
  return null;
}

export async function supabaseSaveAdminPasscodeHashAtomic(
  config: SupabaseConfig,
  passcodeHash: StoredPasscodeHash,
): Promise<boolean> {
  const res = await fetch(`${config.url}/rest/v1/app_settings`, {
    method: 'POST',
    headers: buildHeaders(config, {
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    }),
    body: JSON.stringify({
      key: 'admin_passcode_hash',
      value: JSON.stringify(passcodeHash),
    }),
  });
  if (res.status === 409) {
    return false;
  }
  if (!res.ok) {
    throw new Error(`Supabase passcode save failed (${res.status})`);
  }
  return true;
}

export interface StoredContactInfo {
  phone: string;
  whatsapp: string;
}

export async function supabaseGetContactInfo(
  config: SupabaseConfig,
): Promise<StoredContactInfo> {
  const res = await fetch(
    `${config.url}/rest/v1/app_settings?select=value&key=eq.contact_info&limit=1`,
    { headers: buildHeaders(config) },
  );
  if (!res.ok) {
    throw new Error(`Supabase contact read failed (${res.status})`);
  }
  const rows = (await res.json()) as Array<{ value: string }>;
  if (!rows[0]?.value) {
    return { phone: '', whatsapp: '' };
  }
  try {
    const parsed = JSON.parse(rows[0].value) as Partial<StoredContactInfo>;
    return {
      phone: typeof parsed.phone === 'string' ? parsed.phone : '',
      whatsapp: typeof parsed.whatsapp === 'string' ? parsed.whatsapp : '',
    };
  } catch {
    return { phone: '', whatsapp: '' };
  }
}

export async function supabaseSaveContactInfo(
  config: SupabaseConfig,
  contact: StoredContactInfo,
): Promise<StoredContactInfo> {
  const res = await fetch(`${config.url}/rest/v1/app_settings`, {
    method: 'POST',
    headers: buildHeaders(config, {
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    }),
    body: JSON.stringify({
      key: 'contact_info',
      value: JSON.stringify(contact),
    }),
  });
  if (!res.ok) {
    throw new Error(`Supabase contact save failed (${res.status})`);
  }
  return contact;
}

export interface StoredBrandingInfo {
  logoUrl: string;
  bannerUrl: string;
}

export async function supabaseDeleteStorageFileByUrl(
  config: SupabaseConfig,
  imageUrl: string,
): Promise<void> {
  const storageFilename = extractStorageFilenameFromUrl(imageUrl, config);
  if (!storageFilename) {
    return;
  }
  const encodedBucket = encodeURIComponent(config.bucket);
  await fetch(`${config.url}/storage/v1/object/${encodedBucket}/${storageFilename}`, {
    method: 'DELETE',
    headers: buildHeaders(config),
  }).catch(() => undefined);
}

export async function supabaseGetBrandingInfo(
  config: SupabaseConfig,
): Promise<StoredBrandingInfo> {
  const res = await fetch(
    `${config.url}/rest/v1/app_settings?select=value&key=eq.branding_info&limit=1`,
    { headers: buildHeaders(config) },
  );
  if (!res.ok) {
    throw new Error(`Supabase branding read failed (${res.status})`);
  }
  const rows = (await res.json()) as Array<{ value: string }>;
  if (!rows[0]?.value) {
    return { logoUrl: '', bannerUrl: '' };
  }
  try {
    const parsed = JSON.parse(rows[0].value) as Partial<StoredBrandingInfo>;
    return {
      logoUrl: typeof parsed.logoUrl === 'string' ? parsed.logoUrl : '',
      bannerUrl: typeof parsed.bannerUrl === 'string' ? parsed.bannerUrl : '',
    };
  } catch {
    return { logoUrl: '', bannerUrl: '' };
  }
}

export async function supabaseSaveBrandingInfo(
  config: SupabaseConfig,
  branding: StoredBrandingInfo,
): Promise<StoredBrandingInfo> {
  const res = await fetch(`${config.url}/rest/v1/app_settings`, {
    method: 'POST',
    headers: buildHeaders(config, {
      'Content-Type': 'application/json',
      Prefer: 'resolution=merge-duplicates,return=minimal',
    }),
    body: JSON.stringify({
      key: 'branding_info',
      value: JSON.stringify(branding),
    }),
  });
  if (!res.ok) {
    throw new Error(`Supabase branding save failed (${res.status})`);
  }
  return branding;
}
