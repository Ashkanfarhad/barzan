const MAX_DIMENSION = 1400;
const JPEG_QUALITY = 0.84;
const SKIP_COMPRESSION_BYTES = 280 * 1024; // 280 KB

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Invalid file data'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsDataURL(file);
  });
}

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to decode image'));
    img.src = dataUrl;
  });
}

export interface ImageCompressOptions {
  maxDimension?: number;
  preserveTransparency?: boolean;
}

/**
 * Resizes large camera images to at most 1400px (or custom maxDimension) and compresses
 * them to WebP/JPEG for fast uploads, Vercel serverless body-size compatibility, and minimal storage usage.
 */
export async function prepareImageForUpload(
  file: File,
  options: ImageCompressOptions = {},
): Promise<string> {
  const maxDimension = options.maxDimension ?? MAX_DIMENSION;
  const preserveTransparency = Boolean(options.preserveTransparency);
  const originalDataUrl = await readFileAsDataUrl(file);

  // Keep small files and animated GIFs untouched.
  if (file.type === 'image/gif' || file.size <= SKIP_COMPRESSION_BYTES) {
    return originalDataUrl;
  }

  try {
    const img = await loadImage(originalDataUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;
    if (!width || !height) {
      return originalDataUrl;
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return originalDataUrl;
    }

    // Preserve alpha channel for transparent PNG/WebP logos; otherwise blend onto crisp white.
    if (!preserveTransparency) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const webp = canvas.toDataURL('image/webp', JPEG_QUALITY);
    if (webp.startsWith('data:image/webp;base64,')) {
      return webp.length < originalDataUrl.length ? webp : originalDataUrl;
    }

    if (preserveTransparency && file.type === 'image/png') {
      const png = canvas.toDataURL('image/png');
      return png.length < originalDataUrl.length ? png : originalDataUrl;
    }

    const jpeg = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    return jpeg.length < originalDataUrl.length ? jpeg : originalDataUrl;
  } catch {
    return originalDataUrl;
  }
}
