import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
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
} from './server/auth.ts';
import {
  UPLOADS_DIR,
  addProduct,
  deleteProduct,
  getAdminPasscodeHash,
  listProducts,
  reorderProducts,
  saveAdminPasscodeHashAtomic,
  saveUploadedImageFile,
} from './server/store.ts';
import {
  getMimeFromFilename,
  parseUploadedImage,
  resolveConfinedPath,
  sanitizeAltText,
  sanitizeExternalImageUrl,
} from './server/validation.ts';
import { isValidPasscodeFormat } from './src/lib/passcode.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE ?? '').trim();
}

function getClientIpKey(req: express.Request): string {
  return req.ip || req.socket.remoteAddress || 'unknown';
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '14mb' }));

  // Basic security headers for every response
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public: list product images
  app.get('/api/products', async (_req, res) => {
    try {
      const products = await listProducts();
      res.json({ products });
    } catch (error) {
      console.error('Failed to list products:', error);
      res.status(500).json({ error: 'هەڵەیەک ڕوویدا لە هێنانی وێنەکان.' });
    }
  });

  // Public: serve validated uploaded image files safely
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

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
