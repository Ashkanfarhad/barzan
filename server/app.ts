import express from 'express';
import fs from 'node:fs';
import {
  clearFailedAttempts,
  createSessionToken,
  extractBearerToken,
  hashPasscode,
  isRateLimited,
  recordFailedAttempt,
  requireAdminAuth,
  revokeSessionToken,
  verifyEnvPasscode,
  verifyPasscodeHash,
} from './auth.ts';
import {
  UPLOADS_DIR,
  addProduct,
  deleteProduct,
  getAdminPasscodeHash,
  getBrandingInfo,
  getContactInfo,
  listProducts,
  reorderProducts,
  saveAdminPasscodeHashAtomic,
  saveBrandingInfo,
  saveContactInfo,
  saveUploadedImageFile,
} from './store.ts';
import {
  getMimeFromFilename,
  parseUploadedImage,
  resolveConfinedPath,
  sanitizeAltText,
  sanitizeExternalImageUrl,
} from './validation.ts';
import { isValidPasscodeFormat, sanitizeContactNumber } from '../src/lib/passcode.ts';

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function getClientIpKey(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

export function createApiApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  // Basic security headers for every response
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public: list product images, showroom contact numbers, and custom branding
  app.get('/api/products', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const [products, contact, branding] = await Promise.all([
        listProducts(),
        getContactInfo(),
        getBrandingInfo(),
      ]);
      res.json({ products, contact, branding });
    } catch (error) {
      console.error('Failed to list products:', error);
      res.status(500).json({ error: 'هەڵەیەک ڕوویدا لە هێنانی وێنەکان.' });
    }
  });

  // Public: serve validated local uploaded image files safely (used when Supabase is not configured)
  app.get('/api/uploads/:filename', (req, res) => {
    const filename = req.params.filename;
    const fullPath = resolveConfinedPath(UPLOADS_DIR, filename);
    if (!fullPath || !fs.existsSync(fullPath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', getMimeFromFilename(filename));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(fullPath);
  });

  // Admin status (never exposes any secret or hash)
  app.get('/api/admin/status', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      const envCode = getEnvPasscode();
      if (envCode) {
        res.json({ configured: true, source: 'env' });
        return;
      }
      const stored = await getAdminPasscodeHash();
      if (stored) {
        res.json({ configured: true, source: 'stored' });
        return;
      }
      res.json({ configured: false, source: 'none' });
    } catch (error) {
      console.error('Admin status error:', error);
      res.status(500).json({ error: 'هەڵەیەک ڕوویدا لە پشکنینی دۆخی ئەدمین.' });
    }
  });

  // One-time admin passcode setup (locked once configured or when ADMIN_PASSCODE env var is set)
  app.post('/api/admin/setup', async (req, res) => {
    try {
      if (getEnvPasscode()) {
        res.status(409).json({ error: 'کۆدی ئەدمین پێشتر دیاریکراوە.' });
        return;
      }
      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
      if (!isValidPasscodeFormat(passcode)) {
        res.status(400).json({ error: 'کۆدی ئەدمین دەبێت لە نێوان ٤ بۆ ٢٤ ژمارە یان پیت بێت.' });
        return;
      }
      const passcodeHash = hashPasscode(passcode);
      const saved = await saveAdminPasscodeHashAtomic(passcodeHash);
      if (!saved) {
        res.status(409).json({ error: 'کۆدی ئەدمین پێشتر دیاریکراوە.' });
        return;
      }
      const token = createSessionToken();
      res.status(201).json({ token });
    } catch (error) {
      console.error('Admin setup error:', error);
      res.status(500).json({ error: 'هەڵەیەک ڕوویدا لە دانانی کۆدی ئەدمین.' });
    }
  });

  // Admin login
  app.post('/api/admin/login', async (req, res) => {
    try {
      const ipKey = getClientIpKey(req);
      if (isRateLimited(ipKey)) {
        res.status(429).json({ error: 'زۆر جار هەوڵت دا، تکایە کەمێک دواتر هەوڵ بدەرەوە.' });
        return;
      }

      const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
      if (!passcode.trim()) {
        res.status(400).json({ error: 'تکایە کۆدی ئەدمین بنووسە.' });
        return;
      }

      const envCode = getEnvPasscode();
      let valid = false;
      if (envCode) {
        valid = verifyEnvPasscode(passcode, envCode);
      } else {
        const stored = await getAdminPasscodeHash();
        if (!stored) {
          res.status(409).json({ error: 'تکایە سەرەتا کۆدی ئەدمین دابنێ.' });
          return;
        }
        valid = verifyPasscodeHash(passcode, stored);
      }

      if (!valid) {
        recordFailedAttempt(ipKey);
        res.status(401).json({ error: 'کۆدەکە هەڵەیە، دووبارە هەوڵ بدەرەوە.' });
        return;
      }

      clearFailedAttempts(ipKey);
      const token = createSessionToken();
      res.json({ token });
    } catch (error) {
      console.error('Admin login error:', error);
      res.status(500).json({ error: 'هەڵەیەک ڕوویدا لە چوونە ژوورەوە.' });
    }
  });

  // Admin logout
  app.post('/api/admin/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      revokeSessionToken(token);
    }
    res.json({ ok: true });
  });

  // Protected: upload a product image file (base64 data URL validated via magic bytes)
  app.post('/api/admin/products/upload', requireAdminAuth, async (req, res) => {
    try {
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const parsed = parseUploadedImage(dataUrl);
      if (!parsed) {
        res.status(400).json({
          error: 'فایلەکە وێنەیەکی دروست نییە یان قەبارەکەی زیاترە لە ٨ مێگابایت.',
        });
        return;
      }
      const imageUrl = await saveUploadedImageFile(parsed.buffer, parsed.detected.ext);
      const alt = sanitizeAltText(req.body?.alt);
      const product = await addProduct(imageUrl, alt);
      res.status(201).json({ product });
    } catch (error) {
      console.error('Upload error:', error);
      res.status(500).json({ error: 'هەڵەیەک ڕوویدا لە بارکردنی وێنەکە.' });
    }
  });

  // Protected: add a product image by direct http/https URL
  app.post('/api/admin/products/url', requireAdminAuth, async (req, res) => {
    try {
      const imageUrl = sanitizeExternalImageUrl(req.body?.imageUrl);
      if (!imageUrl) {
        res.status(400).json({ error: 'تکایە لینکێکی دروستی وێنە بنووسە.' });
        return;
      }
      const alt = sanitizeAltText(req.body?.alt);
      const product = await addProduct(imageUrl, alt);
      res.status(201).json({ product });
    } catch (error) {
      console.error('Add URL error:', error);
      res.status(500).json({ error: 'هەڵەیەک ڕوویدا لە زیادکردنی وێنەکە.' });
    }
  });

  // Protected: reorder product images
  app.patch('/api/admin/products/reorder', requireAdminAuth, async (req, res) => {
    try {
      const orderedIds = Array.isArray(req.body?.orderedIds)
        ? req.body.orderedIds.filter((id: unknown): id is string => typeof id === 'string')
        : null;
      if (!orderedIds || orderedIds.length === 0) {
        res.status(400).json({ error: 'ڕیزبەندییەکە دروست نییە.' });
        return;
      }
      const products = await reorderProducts(orderedIds);
      res.json({ products });
    } catch (error) {
      console.error('Reorder error:', error);
      res.status(500).json({ error: 'هەڵەیەک ڕوویدا لە گۆڕینی ڕیزبەندی.' });
    }
  });

  // Protected: update optional phone / WhatsApp contact info
  app.patch('/api/admin/contact', requireAdminAuth, async (req, res) => {
    try {
      const rawPhone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : '';
      const rawWhatsapp = typeof req.body?.whatsapp === 'string' ? req.body.whatsapp.trim() : '';
      const phone = rawPhone ? sanitizeContactNumber(rawPhone) : '';
      const whatsapp = rawWhatsapp ? sanitizeContactNumber(rawWhatsapp) : '';
      if (rawPhone && !phone) {
        res.status(400).json({ error: 'ژمارەی تەلەفۆن دروست نییە.' });
        return;
      }
      if (rawWhatsapp && !whatsapp) {
        res.status(400).json({ error: 'ژمارەی واتساپ دروست نییە.' });
        return;
      }
      const contact = await saveContactInfo({ phone, whatsapp });
      res.json({ contact });
    } catch (error) {
      console.error('Save contact error:', error);
      res.status(500).json({ error: 'هەڵەیەک ڕوویدا لە پاشەکەوتکردنی ژمارەکان.' });
    }
  });

  // Protected: upload custom showroom logo or large cover banner
  app.post('/api/admin/branding/upload', requireAdminAuth, async (req, res) => {
    try {
      const kind = req.body?.kind;
      if (kind !== 'logo' && kind !== 'banner') {
        res.status(400).json({ error: 'جۆری وێنەکە دروست نییە.' });
        return;
      }
      const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl : '';
      const parsed = parseUploadedImage(dataUrl);
      if (!parsed) {
        res.status(400).json({
          error: 'فایلەکە وێنەیەکی دروست نییە یان قەبارەکەی زیاترە لە ٨ مێگابایت.',
        });
        return;
      }
      const imageUrl = await saveUploadedImageFile(parsed.buffer, parsed.detected.ext);
      const current = await getBrandingInfo();
      const next =
        kind === 'logo'
          ? { ...current, logoUrl: imageUrl }
          : { ...current, bannerUrl: imageUrl };
      const branding = await saveBrandingInfo(next);
      res.status(201).json({ branding });
    } catch (error) {
      console.error('Branding upload error:', error);
      res.status(500).json({ error: 'هەڵەیەک ڕوویدا لە بارکردنی وێنەکە.' });
    }
  });

  // Protected: clear custom logo or reset cover banner back to starter photo
  app.delete('/api/admin/branding/:kind', requireAdminAuth, async (req, res) => {
    try {
      const kind = req.params.kind;
      if (kind !== 'logo' && kind !== 'banner') {
        res.status(400).json({ error: 'جۆری وێنەکە دروست نییە.' });
        return;
      }
      const current = await getBrandingInfo();
      const next =
        kind === 'logo' ? { ...current, logoUrl: '' } : { ...current, bannerUrl: '' };
      const branding = await saveBrandingInfo(next);
      res.json({ branding });
    } catch (error) {
      console.error('Branding reset error:', error);
      res.status(500).json({ error: 'هەڵەیەک ڕوویدا لە گەڕاندنەوەی وێنەکە.' });
    }
  });

  // Protected: delete a product image
  app.delete('/api/admin/products/:id', requireAdminAuth, async (req, res) => {
    try {
      const deleted = await deleteProduct(req.params.id);
      if (!deleted) {
        res.status(404).json({ error: 'وێنەکە نەدۆزرایەوە.' });
        return;
      }
      const products = await listProducts();
      res.json({ ok: true, products });
    } catch (error) {
      console.error('Delete error:', error);
      res.status(500).json({ error: 'هەڵەیەک ڕوویدا لە سڕینەوەی وێنەکە.' });
    }
  });

  // Return clean JSON on body parse / payload too large errors
  app.use(
    (
      err: Error & { status?: number; type?: string },
      _req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (err?.type === 'entity.too.large' || err?.status === 413) {
        res.status(413).json({ error: 'قەبارەی وێنەکە زۆر گەورەیە.' });
        return;
      }
      if (err?.status === 400) {
        res.status(400).json({ error: 'داواکارییەکە دروست نییە.' });
        return;
      }
      next(err);
    },
  );

  return app;
}
