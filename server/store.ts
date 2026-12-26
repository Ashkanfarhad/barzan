import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { BrandingInfo, ContactInfo, ProductItem } from '../src/types.ts';
import type { StoredPasscodeHash } from './auth.ts';
import {
  getSupabaseConfig,
  supabaseAddProduct,
  supabaseDeleteProduct,
  supabaseDeleteStorageFileByUrl,
  supabaseGetAdminPasscodeHash,
  supabaseGetBrandingInfo,
  supabaseGetContactInfo,
  supabaseListProducts,
  supabaseReorderProducts,
  supabaseSaveAdminPasscodeHashAtomic,
  supabaseSaveBrandingInfo,
  supabaseSaveContactInfo,
  supabaseUploadImage,
} from './supabase.ts';
import { resolveConfinedPath } from './validation.ts';

interface StoreData {
  products: ProductItem[];
  adminPasscodeHash: StoredPasscodeHash | null;
  contact?: ContactInfo;
  branding?: BrandingInfo;
}

const DEFAULT_CONTACT: ContactInfo = {
  phone: '07505634303',
  whatsapp: '07505634303',
};

const DEFAULT_BRANDING: BrandingInfo = {
  logoUrl: '',
  bannerUrl: '',
};

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_FILE = path.resolve(DATA_DIR, 'store.json');

const SEED_PRODUCTS: ProductItem[] = [
  {
    id: 'seed-cement-bag',
    imageUrl: '/src/assets/images/cement_bag_1798205604981.jpg',
    alt: 'چیمەنتۆ',
    sortOrder: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'seed-ceramic-tile',
    imageUrl: '/src/assets/images/ceramic_tile_1798205606232.jpg',
    alt: 'کاشی و پۆرسلین',
    sortOrder: 1,
    createdAt: '2026-01-01T00:01:00.000Z',
  },
  {
    id: 'seed-steel-rebar',
    imageUrl: '/src/assets/images/steel_rebar_1798205606563.jpg',
    alt: 'شیشی بیناسازی',
    sortOrder: 2,
    createdAt: '2026-01-01T00:02:00.000Z',
  },
  {
    id: 'seed-red-brick',
    imageUrl: '/src/assets/images/red_brick_1798205605950.jpg',
    alt: 'خشتی سوور',
    sortOrder: 3,
    createdAt: '2026-01-01T00:03:00.000Z',
  },
  {
    id: 'seed-paint-bucket',
    imageUrl: '/src/assets/images/paint_bucket_1798205605628.jpg',
    alt: 'بۆیاخی دیوار',
    sortOrder: 4,
    createdAt: '2026-01-01T00:04:00.000Z',
  },
  {
    id: 'seed-pvc-pipes',
    imageUrl: '/src/assets/images/pvc_pipes_1798205605963.jpg',
    alt: 'بۆری پی ڤی سی',
    sortOrder: 5,
    createdAt: '2026-01-01T00:05:00.000Z',
  },
];

function ensureDirectories(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function writeStore(data: StoreData): void {
  ensureDirectories();
  const tempPath = `${STORE_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_FILE);
}

function readStore(): StoreData {
  ensureDirectories();
  if (!fs.existsSync(STORE_FILE)) {
    const initial: StoreData = {
      products: [...SEED_PRODUCTS],
      adminPasscodeHash: null,
      contact: { ...DEFAULT_CONTACT },
      branding: { ...DEFAULT_BRANDING },
    };
    writeStore(initial);
    return initial;
  }
  const raw = fs.readFileSync(STORE_FILE, 'utf8');
  const parsed = JSON.parse(raw) as Partial<StoreData>;
  return {
    products: Array.isArray(parsed.products) ? parsed.products : [...SEED_PRODUCTS],
    adminPasscodeHash: parsed.adminPasscodeHash ?? null,
    contact: {
      phone: typeof parsed.contact?.phone === 'string' ? parsed.contact.phone : '',
      whatsapp: typeof parsed.contact?.whatsapp === 'string' ? parsed.contact.whatsapp : '',
    },
    branding: {
      logoUrl: typeof parsed.branding?.logoUrl === 'string' ? parsed.branding.logoUrl : '',
      bannerUrl: typeof parsed.branding?.bannerUrl === 'string' ? parsed.branding.bannerUrl : '',
    },
  };
}

const IS_VERCEL = Boolean(process.env.VERCEL);

function assertLocalWriteAllowed(): void {
  if (IS_VERCEL) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }
}

export async function listProducts(): Promise<ProductItem[]> {
  const sb = getSupabaseConfig();
  if (sb) {
    return supabaseListProducts(sb, SEED_PRODUCTS);
  }
  if (IS_VERCEL) {
    return [...SEED_PRODUCTS];
  }
  const store = readStore();
  return [...store.products].sort((a, b) => a.sortOrder - b.sortOrder);
}

export async function addProduct(imageUrl: string, alt: string): Promise<ProductItem> {
  const sb = getSupabaseConfig();
  if (sb) {
    return supabaseAddProduct(sb, imageUrl, alt);
  }
  assertLocalWriteAllowed();
  const store = readStore();
  const shifted = store.products.map((item) => ({
    ...item,
    sortOrder: item.sortOrder + 1,
  }));
  const newItem: ProductItem = {
    id: crypto.randomUUID(),
    imageUrl,
    alt,
    sortOrder: 0,
    createdAt: new Date().toISOString(),
  };
  store.products = [newItem, ...shifted];
  writeStore(store);
  return newItem;
}

export async function saveUploadedImageFile(
  buffer: Buffer,
  ext: 'jpg' | 'png' | 'webp' | 'gif',
): Promise<string> {
  const sb = getSupabaseConfig();
  if (sb) {
    return supabaseUploadImage(sb, buffer, ext);
  }
  assertLocalWriteAllowed();
  ensureDirectories();
  const filename = `${crypto.randomUUID()}.${ext}`;
  const fullPath = resolveConfinedPath(UPLOADS_DIR, filename);
  if (!fullPath) {
    throw new Error('Invalid upload target path');
  }
  fs.writeFileSync(fullPath, buffer);
  return `/api/uploads/${filename}`;
}

export async function deleteProduct(id: string): Promise<boolean> {
  const sb = getSupabaseConfig();
  if (sb) {
    return supabaseDeleteProduct(sb, id);
  }
  assertLocalWriteAllowed();
  const store = readStore();
  const target = store.products.find((item) => item.id === id);
  if (!target) {
    return false;
  }
  store.products = store.products
    .filter((item) => item.id !== id)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((item, idx) => ({ ...item, sortOrder: idx }));
  writeStore(store);

  if (target.imageUrl.startsWith('/api/uploads/')) {
    const filename = target.imageUrl.slice('/api/uploads/'.length);
    const fullPath = resolveConfinedPath(UPLOADS_DIR, filename);
    if (fullPath && fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }
  return true;
}

export async function reorderProducts(orderedIds: string[]): Promise<ProductItem[]> {
  const sb = getSupabaseConfig();
  if (sb) {
    return supabaseReorderProducts(sb, orderedIds, SEED_PRODUCTS);
  }
  assertLocalWriteAllowed();
  const store = readStore();
  const byId = new Map(store.products.map((item) => [item.id, item]));
  const reordered: ProductItem[] = [];
  const seen = new Set<string>();

  for (const id of orderedIds) {
    const found = byId.get(id);
    if (found && !seen.has(id)) {
      seen.add(id);
      reordered.push({ ...found, sortOrder: reordered.length });
    }
  }
  for (const item of store.products) {
    if (!seen.has(item.id)) {
      reordered.push({ ...item, sortOrder: reordered.length });
    }
  }

  store.products = reordered;
  writeStore(store);
  return reordered;
}

export async function getAdminPasscodeHash(): Promise<StoredPasscodeHash | null> {
  const sb = getSupabaseConfig();
  if (sb) {
    return supabaseGetAdminPasscodeHash(sb);
  }
  if (IS_VERCEL) {
    return null;
  }
  return readStore().adminPasscodeHash;
}

export async function saveAdminPasscodeHashAtomic(
  passcodeHash: StoredPasscodeHash,
): Promise<boolean> {
  const sb = getSupabaseConfig();
  if (sb) {
    return supabaseSaveAdminPasscodeHashAtomic(sb, passcodeHash);
  }
  assertLocalWriteAllowed();
  const store = readStore();
  if (store.adminPasscodeHash) {
    return false;
  }
  store.adminPasscodeHash = passcodeHash;
  writeStore(store);
  return true;
}

export async function getContactInfo(): Promise<ContactInfo> {
  const sb = getSupabaseConfig();
  if (sb) {
    const saved = await supabaseGetContactInfo(sb);
    return {
      phone: saved.phone || DEFAULT_CONTACT.phone,
      whatsapp: saved.whatsapp || DEFAULT_CONTACT.whatsapp,
    };
  }
  if (IS_VERCEL) {
    return { ...DEFAULT_CONTACT };
  }
  const stored = readStore().contact;
  return {
    phone: stored?.phone || DEFAULT_CONTACT.phone,
    whatsapp: stored?.whatsapp || DEFAULT_CONTACT.whatsapp,
  };
}

export async function saveContactInfo(contact: ContactInfo): Promise<ContactInfo> {
  const sb = getSupabaseConfig();
  if (sb) {
    return supabaseSaveContactInfo(sb, contact);
  }
  assertLocalWriteAllowed();
  const store = readStore();
  store.contact = {
    phone: contact.phone,
    whatsapp: contact.whatsapp,
  };
  writeStore(store);
  return store.contact;
}

async function deleteUploadedAssetIfOwned(imageUrl: string): Promise<void> {
  if (!imageUrl) {
    return;
  }
  const sb = getSupabaseConfig();
  if (sb) {
    await supabaseDeleteStorageFileByUrl(sb, imageUrl);
    return;
  }
  if (imageUrl.startsWith('/api/uploads/')) {
    const filename = imageUrl.slice('/api/uploads/'.length);
    const fullPath = resolveConfinedPath(UPLOADS_DIR, filename);
    if (fullPath && fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }
}

export async function getBrandingInfo(): Promise<BrandingInfo> {
  const sb = getSupabaseConfig();
  if (sb) {
    return supabaseGetBrandingInfo(sb);
  }
  if (IS_VERCEL) {
    return { ...DEFAULT_BRANDING };
  }
  const stored = readStore().branding;
  return {
    logoUrl: typeof stored?.logoUrl === 'string' ? stored.logoUrl : '',
    bannerUrl: typeof stored?.bannerUrl === 'string' ? stored.bannerUrl : '',
  };
}

export async function saveBrandingInfo(next: BrandingInfo): Promise<BrandingInfo> {
  const sb = getSupabaseConfig();
  const normalized: BrandingInfo = {
    logoUrl: typeof next.logoUrl === 'string' ? next.logoUrl : '',
    bannerUrl: typeof next.bannerUrl === 'string' ? next.bannerUrl : '',
  };

  if (sb) {
    const previous = await supabaseGetBrandingInfo(sb).catch(() => ({ ...DEFAULT_BRANDING }));
    const saved = await supabaseSaveBrandingInfo(sb, normalized);
    if (previous.logoUrl && previous.logoUrl !== saved.logoUrl) {
      await deleteUploadedAssetIfOwned(previous.logoUrl).catch(() => undefined);
    }
    if (previous.bannerUrl && previous.bannerUrl !== saved.bannerUrl) {
      await deleteUploadedAssetIfOwned(previous.bannerUrl).catch(() => undefined);
    }
    return saved;
  }

  assertLocalWriteAllowed();
  const store = readStore();
  const previous = store.branding ?? { ...DEFAULT_BRANDING };
  store.branding = normalized;
  writeStore(store);

  if (previous.logoUrl && previous.logoUrl !== normalized.logoUrl) {
    await deleteUploadedAssetIfOwned(previous.logoUrl).catch(() => undefined);
  }
  if (previous.bannerUrl && previous.bannerUrl !== normalized.bannerUrl) {
    await deleteUploadedAssetIfOwned(previous.bannerUrl).catch(() => undefined);
  }
  return store.branding;
}
