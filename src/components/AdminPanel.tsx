import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Link2,
  LogOut,
  Trash2,
} from 'lucide-react';
import type { ProductItem } from '../types';
import { isValidImageUrl, moveItem, toKurdishDigits } from '../lib/passcode';
import { ProductImage } from './ProductImage';

interface AdminPanelProps {
  token: string;
  products: ProductItem[];
  onProductsChange: (next: ProductItem[]) => void;
  onBack: () => void;
  onLogout: () => void;
  onSessionExpired: () => void;
}

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB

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

export function AdminPanel({
  token,
  products,
  onProductsChange,
  onBack,
  onLogout,
  onSessionExpired,
}: AdminPanelProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [showUrlForm, setShowUrlForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null,
  );

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setFeedback(null);
    setUploading(true);

    const files = Array.from(fileList);
    let addedCount = 0;
    let currentProducts = [...products];
    let lastError = '';

    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        lastError = 'تکایە تەنها فایلی وێنە هەڵبژێرە.';
        continue;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        lastError = 'قەبارەی هەر وێنەیەک نابێت لە ٨ مێگابایت زیاتر بێت.';
        continue;
      }

      try {
        const dataUrl = await readFileAsDataUrl(file);
        const response = await fetch('/api/admin/products/upload', {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({ dataUrl }),
        });

        if (response.status === 401) {
          onSessionExpired();
          return;
        }

        const data = (await response.json()) as { product?: ProductItem; error?: string };
        if (!response.ok || !data.product) {
          lastError = data.error || 'هەڵەیەک ڕوویدا لە زیادکردنی وێنەکە.';
          continue;
        }
        currentProducts = [data.product, ...currentProducts];
        onProductsChange(currentProducts);
        addedCount += 1;
      } catch {
        lastError = 'نەتوانرا وێنەکە بار بکرێت، تکایە دووبارە هەوڵ بدەرەوە.';
      }
    }

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    setUploading(false);

    if (addedCount > 0 && !lastError) {
      setFeedback({
        type: 'success',
        text: `${toKurdishDigits(addedCount)} وێنە بە سەرکەوتوویی زیادکرا.`,
      });
    } else if (lastError) {
      setFeedback({ type: 'error', text: lastError });
    }
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    void handleUploadFiles(event.target.files);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void handleUploadFiles(event.dataTransfer.files);
  };

  const handleAddByUrl = async (event: FormEvent) => {
    event.preventDefault();
    setFeedback(null);
    const trimmed = urlInput.trim();
    if (!isValidImageUrl(trimmed)) {
      setFeedback({
        type: 'error',
        text: 'تکایە لینکێکی دروست بنووسە کە بە https:// یان http:// دەست پێبکات.',
      });
      return;
    }

    setUploading(true);
    try {
      const response = await fetch('/api/admin/products/url', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ imageUrl: trimmed }),
      });

      if (response.status === 401) {
        onSessionExpired();
        return;
      }

      const data = (await response.json()) as { product?: ProductItem; error?: string };
      if (!response.ok || !data.product) {
        setFeedback({ type: 'error', text: data.error || 'هەڵەیەک ڕوویدا لە زیادکردنی وێنەکە.' });
        return;
      }

      onProductsChange([data.product, ...products]);
      setUrlInput('');
      setShowUrlForm(false);
      setFeedback({ type: 'success', text: 'وێنەکە بە سەرکەوتوویی زیادکرا.' });
    } catch {
      setFeedback({ type: 'error', text: 'پەیوەندی بە سێرڤەرەوە نەکرا.' });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    setFeedback(null);
    setBusyId(id);
    try {
      const response = await fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.status === 401) {
        onSessionExpired();
        return;
      }

      const data = (await response.json()) as { products?: ProductItem[]; error?: string };
      if (!response.ok || !data.products) {
        setFeedback({ type: 'error', text: data.error || 'نەتوانرا وێنەکە بسڕێتەوە.' });
        return;
      }
      onProductsChange(data.products);
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', text: 'وێنەکە سڕایەوە.' });
    } catch {
      setFeedback({ type: 'error', text: 'پەیوەندی بە سێرڤەرەوە نەکرا.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const nextList = moveItem(products, index, delta);
    if (nextList === products) return;
    setFeedback(null);
    const previousList = products;
    onProductsChange(nextList);

    try {
      const response = await fetch('/api/admin/products/reorder', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({ orderedIds: nextList.map((item) => item.id) }),
      });

      if (response.status === 401) {
        onSessionExpired();
        return;
      }

      const data = (await response.json()) as { products?: ProductItem[]; error?: string };
      if (!response.ok || !data.products) {
        onProductsChange(previousList);
        setFeedback({ type: 'error', text: data.error || 'نەتوانرا ڕیزبەندییەکە بگۆڕدرێت.' });
        return;
      }
      onProductsChange(data.products);
    } catch {
      onProductsChange(previousList);
      setFeedback({ type: 'error', text: 'پەیوەندی بە سێرڤەرەوە نەکرا.' });
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#111111]">
      <header className="pt-safe sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-[#f0f0f0] bg-white px-3 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-[#111111] transition-colors hover:bg-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] whitespace-nowrap shrink-0"
        >
          <ArrowRight className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
          <span>گەڕانەوە</span>
        </button>

        <span className="truncate text-sm font-semibold text-[#111111] whitespace-nowrap shrink-0">
          بەڕێوەبردنی وێنەکان
        </span>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-[#595959] transition-colors hover:bg-[#f5f5f5] hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] whitespace-nowrap shrink-0"
        >
          <LogOut className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
          <span>دەرچوون</span>
        </button>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 pb-safe">
        {/* Upload section */}
        <section aria-label="زیادکردنی وێنەی نوێ" className="mb-10">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-2xl border border-dashed px-6 py-10 text-center transition-colors ${
              dragging ? 'border-[#111111] bg-[#fafafa]' : 'border-[#d6d6d6] bg-white'
            }`}
          >
            <ImagePlus className="mb-3 h-7 w-7 stroke-[1.5] text-[#111111]" aria-hidden="true" />
            <p className="text-base font-medium text-[#111111]">
              زیادکردنی وێنەی کاڵا
            </p>
            <p className="mt-1 text-sm text-[#595959]">
              وێنەیەک یان چەند وێنەیەک لە مۆبایل یان کۆمپیوتەر هەڵبژێرە
            </p>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              onChange={handleFileChange}
              className="sr-only"
              id="product-image-upload"
            />

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-[#111111] px-6 text-sm font-medium text-white transition-colors hover:bg-[#2a2a2a] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] whitespace-nowrap shrink-0"
              >
                {uploading ? 'باردەکرێت...' : 'هەڵبژاردنی وێنە'}
              </button>

              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  setFeedback(null);
                  setShowUrlForm((prev) => !prev);
                }}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#e0e0e0] bg-white px-5 text-sm font-medium text-[#111111] transition-colors hover:bg-[#f7f7f7] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] whitespace-nowrap shrink-0"
              >
                <Link2 className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
                <span>زیادکردن بە لینک</span>
              </button>
            </div>
          </div>

          {showUrlForm && (
            <form onSubmit={handleAddByUrl} className="mt-4 flex flex-col gap-3 sm:flex-row">
              <label htmlFor="image-url-input" className="sr-only">
                لینکی وێنە
              </label>
              <input
                id="image-url-input"
                type="url"
                dir="ltr"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/product.jpg"
                className="h-11 flex-1 rounded-xl border border-[#e0e0e0] bg-white px-4 text-left text-sm text-[#111111] placeholder:text-[#999999] focus:border-[#111111] focus:outline-none"
              />
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-[#111111] px-6 text-sm font-medium text-white transition-colors hover:bg-[#2a2a2a] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                زیادکردن
              </button>
            </form>
          )}

          {feedback && (
            <p
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`mt-4 text-sm font-medium ${
                feedback.type === 'error' ? 'text-[#b42318]' : 'text-[#111111]'
              }`}
            >
              {feedback.text}
            </p>
          )}
        </section>

        {/* Existing images grid */}
        <section aria-label="وێنەکانی ئێستا">
          <div className="mb-5 flex items-baseline justify-between border-b border-[#f0f0f0] pb-3">
            <h2 className="text-base font-semibold text-[#111111]">
              وێنەکان
            </h2>
            <span className="text-sm text-[#595959] tabular-nums">
              {toKurdishDigits(products.length)} وێنە
            </span>
          </div>

          {products.length === 0 ? (
            <div className="py-20 text-center">
              <p className="text-sm text-[#595959]">هێشتا هیچ وێنەیەک زیاد نەکراوە.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5">
              {products.map((product, index) => {
                const isConfirming = confirmDeleteId === product.id;
                const isBusy = busyId === product.id;
                return (
                  <div
                    key={product.id}
                    className="flex flex-col overflow-hidden rounded-xl border border-[#efefef] bg-white"
                  >
                    <div className="aspect-square w-full overflow-hidden bg-white">
                      <ProductImage
                        src={product.imageUrl}
                        alt={product.alt}
                        className="object-cover"
                      />
                    </div>

                    <div className="flex min-h-[48px] items-center justify-between border-t border-[#f2f2f2] px-2 py-1">
                      {isConfirming ? (
                        <div className="flex w-full items-center justify-between gap-2 px-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(product.id)}
                            className="inline-flex min-h-[36px] flex-1 items-center justify-center rounded-lg bg-[#b42318] px-2 text-xs font-medium text-white transition-colors hover:bg-[#912018] disabled:opacity-50 whitespace-nowrap"
                          >
                            {isBusy ? '...' : 'بسڕەوە'}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setConfirmDeleteId(null)}
                            className="inline-flex min-h-[36px] flex-1 items-center justify-center rounded-lg border border-[#e0e0e0] bg-white px-2 text-xs font-medium text-[#111111] transition-colors hover:bg-[#f7f7f7] whitespace-nowrap"
                          >
                            پاشگەزبوون
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => void handleMove(index, -1)}
                              aria-label={`بردنە پێشەوەی وێنەی ${toKurdishDigits(index + 1)}`}
                              className="inline-flex min-h-[40px] min-w-[36px] items-center justify-center rounded-lg text-[#595959] transition-colors hover:bg-[#f5f5f5] hover:text-[#111111] disabled:opacity-25"
                            >
                              <ChevronRight className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={index === products.length - 1}
                              onClick={() => void handleMove(index, 1)}
                              aria-label={`بردنە دواوەی وێنەی ${toKurdishDigits(index + 1)}`}
                              className="inline-flex min-h-[40px] min-w-[36px] items-center justify-center rounded-lg text-[#595959] transition-colors hover:bg-[#f5f5f5] hover:text-[#111111] disabled:opacity-25"
                            >
                              <ChevronLeft className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(product.id)}
                            aria-label={`سڕینەوەی وێنەی ${toKurdishDigits(index + 1)}`}
                            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#595959] transition-colors hover:bg-[#fef3f2] hover:text-[#b42318]"
                          >
                            <Trash2 className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <div className="mt-10 flex justify-center">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-sm font-medium text-[#595959] transition-colors hover:bg-[#f5f5f5] hover:text-[#111111]"
          >
            <span>بینینی فرۆشگا</span>
            <ArrowLeft className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
          </button>
        </div>
      </main>
    </div>
  );
}
