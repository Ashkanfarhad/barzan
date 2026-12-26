import { useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Link2,
  LogOut,
  Phone,
  Trash2,
} from 'lucide-react';
import type { ContactInfo, ProductItem } from '../types';
import { prepareImageForUpload } from '../lib/imageCompress';
import { isValidImageUrl, moveItem, toKurdishDigits } from '../lib/passcode';
import { BrandMark } from './BrandMark';
import { ProductImage } from './ProductImage';

interface AdminPanelProps {
  token: string;
  products: ProductItem[];
  contact: ContactInfo;
  onProductsChange: (next: ProductItem[]) => void;
  onContactChange: (next: ContactInfo) => void;
  onBack: () => void;
  onLogout: () => void;
  onSessionExpired: () => void;
}

const MAX_FILE_SIZE_BYTES = 12 * 1024 * 1024; // 12 MB pre-compression

export function AdminPanel({
  token,
  products,
  contact,
  onProductsChange,
  onContactChange,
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
  const [phoneInput, setPhoneInput] = useState(contact.phone);
  const [whatsappInput, setWhatsappInput] = useState(contact.whatsapp);
  const [savingContact, setSavingContact] = useState(false);
  const [contactFeedback, setContactFeedback] = useState<{
    type: 'error' | 'success';
    text: string;
  } | null>(null);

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
        lastError = 'قەبارەی هەر وێنەیەک نابێت لە ١٢ مێگابایت زیاتر بێت.';
        continue;
      }

      try {
        const dataUrl = await prepareImageForUpload(file);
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

  const handleSaveContact = async (event: FormEvent) => {
    event.preventDefault();
    setContactFeedback(null);
    setSavingContact(true);
    try {
      const response = await fetch('/api/admin/contact', {
        method: 'PATCH',
        headers: authHeaders,
        body: JSON.stringify({
          phone: phoneInput.trim(),
          whatsapp: whatsappInput.trim(),
        }),
      });
      if (response.status === 401) {
        onSessionExpired();
        return;
      }
      const data = (await response.json()) as { contact?: ContactInfo; error?: string };
      if (!response.ok || !data.contact) {
        setContactFeedback({
          type: 'error',
          text: data.error || 'نەتوانرا ژمارەکان پاشەکەوت بکرێن.',
        });
        return;
      }
      onContactChange(data.contact);
      setPhoneInput(data.contact.phone);
      setWhatsappInput(data.contact.whatsapp);
      setContactFeedback({ type: 'success', text: 'ژمارەی پەیوەندی پاشەکەوت کرا.' });
    } catch {
      setContactFeedback({ type: 'error', text: 'پەیوەندی بە سێرڤەرەوە نەکرا.' });
    } finally {
      setSavingContact(false);
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#111111]">
      <header className="pt-safe sticky top-0 z-20 border-b border-[#efefef] bg-white/95 backdrop-blur-md">
        <div className="mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:px-8">
          <div className="flex justify-start">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-sm font-medium text-[#111111] transition-colors hover:bg-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] whitespace-nowrap shrink-0"
            >
              <ArrowRight className="h-4.5 w-4.5 stroke-[1.75]" aria-hidden="true" />
              <span>گەڕانەوە</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <BrandMark className="h-5 w-5 text-[#111111]" />
            <span className="truncate text-base font-semibold tracking-tight text-[#111111] whitespace-nowrap shrink-0">
              پێشانگای ئاشتی
            </span>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3 text-sm font-medium text-[#666666] transition-colors hover:bg-[#f5f5f5] hover:text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] whitespace-nowrap shrink-0"
            >
              <LogOut className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
              <span>دەرچوون</span>
            </button>
          </div>
        </div>
      </header>

      <main className="pb-safe mx-auto w-full max-w-5xl px-4 py-8 sm:px-8 sm:py-10">
        <section aria-label="زیادکردنی وێنەی نوێ" className="mb-12">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-[24px] border border-dashed px-6 py-11 text-center transition-all ${
              dragging
                ? 'border-[#111111] bg-[#fafafa]'
                : 'border-[#dcdcdc] bg-[#fcfcfc] hover:border-[#bdbdbd]'
            }`}
          >
            <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#e8e8e8] bg-white text-[#111111] shadow-[0_4px_14px_rgba(0,0,0,0.03)]">
              <ImagePlus className="h-5 w-5 stroke-[1.6]" aria-hidden="true" />
            </div>
            <h1 className="text-base font-semibold text-[#111111]">
              زیادکردنی وێنەی کاڵا
            </h1>
            <p className="mt-1 text-sm text-[#666666]">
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

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-[#111111] px-6 text-sm font-medium text-white transition-all hover:bg-[#262626] active:scale-[0.985] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] whitespace-nowrap shrink-0"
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
                className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#dfdfdf] bg-white px-5 text-sm font-medium text-[#111111] transition-colors hover:border-[#c8c8c8] hover:bg-[#fafafa] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] whitespace-nowrap shrink-0"
              >
                <Link2 className="h-4 w-4 stroke-[1.7]" aria-hidden="true" />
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
                className="h-11 flex-1 rounded-xl border border-[#dfdfdf] bg-white px-4 text-left text-sm text-[#111111] placeholder:text-[#a0a0a0] focus:border-[#111111] focus:outline-none"
              />
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-[#111111] px-6 text-sm font-medium text-white transition-colors hover:bg-[#262626] disabled:opacity-50 whitespace-nowrap shrink-0"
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

        <section aria-label="وێنەکانی ئێستا">
          <div className="mb-6 flex items-baseline justify-between border-b border-[#efefef] pb-3.5">
            <h2 className="text-base font-semibold text-[#111111]">
              وێنەکان
            </h2>
            <span className="text-sm text-[#666666] tabular-nums">
              {toKurdishDigits(products.length)} وێنە
            </span>
          </div>

          {products.length === 0 ? (
            <div className="py-20 text-center">
              <p className="text-sm text-[#666666]">هێشتا هیچ وێنەیەک زیاد نەکراوە.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6">
              {products.map((product, index) => {
                const isConfirming = confirmDeleteId === product.id;
                const isBusy = busyId === product.id;
                return (
                  <div
                    key={product.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-[#ededed] bg-white transition-shadow hover:shadow-[0_10px_28px_-12px_rgba(0,0,0,0.08)]"
                  >
                    <div className="aspect-square w-full overflow-hidden bg-white">
                      <ProductImage
                        src={product.imageUrl}
                        alt={product.alt}
                        className="object-cover"
                      />
                    </div>

                    <div className="flex min-h-[48px] items-center justify-between border-t border-[#f2f2f2] px-2.5 py-1">
                      {isConfirming ? (
                        <div className="flex w-full items-center justify-between gap-2 px-0.5">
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
                              className="inline-flex min-h-[40px] min-w-[36px] items-center justify-center rounded-lg text-[#666666] transition-colors hover:bg-[#f5f5f5] hover:text-[#111111] disabled:opacity-25"
                            >
                              <ChevronRight className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={index === products.length - 1}
                              onClick={() => void handleMove(index, 1)}
                              aria-label={`بردنە دواوەی وێنەی ${toKurdishDigits(index + 1)}`}
                              className="inline-flex min-h-[40px] min-w-[36px] items-center justify-center rounded-lg text-[#666666] transition-colors hover:bg-[#f5f5f5] hover:text-[#111111] disabled:opacity-25"
                            >
                              <ChevronLeft className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(product.id)}
                            aria-label={`سڕینەوەی وێنەی ${toKurdishDigits(index + 1)}`}
                            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#666666] transition-colors hover:bg-[#fef3f2] hover:text-[#b42318]"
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

        <section
          aria-label="ژمارەی پەیوەندی"
          className="mt-12 rounded-[24px] border border-[#ede8df] bg-[#fcfbf8] p-5 sm:p-6"
        >
          <div className="mb-4 flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#966f38] ring-1 ring-inset ring-[#b58a4d]/25">
              <Phone className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#14212d]">پەیوەندی</h2>
              <p className="text-xs text-[#5f6b76]">
                ئارەزوومەندانەیە — بۆ دەرکەوتنی دوگمەی پەیوەندی و واتساپ
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveContact} className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <div>
              <label htmlFor="admin-phone-input" className="mb-1.5 block text-xs font-medium text-[#4f5b66]">
                ژمارەی تەلەفۆن
              </label>
              <input
                id="admin-phone-input"
                type="tel"
                dir="ltr"
                value={phoneInput}
                onChange={(e) => {
                  setContactFeedback(null);
                  setPhoneInput(e.target.value);
                }}
                placeholder="07501234567"
                className="h-11 w-full rounded-xl border border-[#e5dfd5] bg-white px-3.5 text-left text-sm text-[#14212d] placeholder:text-[#bdb5a8] focus:border-[#b58a4d] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="admin-whatsapp-input" className="mb-1.5 block text-xs font-medium text-[#4f5b66]">
                ژمارەی واتساپ
              </label>
              <input
                id="admin-whatsapp-input"
                type="tel"
                dir="ltr"
                value={whatsappInput}
                onChange={(e) => {
                  setContactFeedback(null);
                  setWhatsappInput(e.target.value);
                }}
                placeholder="+9647501234567"
                className="h-11 w-full rounded-xl border border-[#e5dfd5] bg-white px-3.5 text-left text-sm text-[#14212d] placeholder:text-[#bdb5a8] focus:border-[#b58a4d] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingContact}
              className="inline-flex h-11 items-center justify-center rounded-xl bg-[#14212d] px-6 text-sm font-medium text-white transition-colors hover:bg-[#1f3142] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {savingContact ? 'پاشەکەوت...' : 'پاشەکەوتکردن'}
            </button>
          </form>

          {contactFeedback && (
            <p
              role={contactFeedback.type === 'error' ? 'alert' : 'status'}
              className={`mt-3 text-xs font-medium ${
                contactFeedback.type === 'error' ? 'text-[#b42318]' : 'text-[#14212d]'
              }`}
            >
              {contactFeedback.text}
            </p>
          )}
        </section>

        <div className="mt-10 flex justify-center">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#ede8df] bg-white px-6 text-sm font-medium text-[#5f6b76] transition-colors hover:border-[#b58a4d]/50 hover:bg-[#f8f5f0] hover:text-[#14212d]"
          >
            <span>بینینی پێشانگای ئاشتی</span>
            <ArrowLeft className="h-4 w-4 stroke-[1.75]" aria-hidden="true" />
          </button>
        </div>
      </main>
    </div>
  );
}
