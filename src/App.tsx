import { useCallback, useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import type { AdminStatus, ProductItem } from './types';
import { ProductImage } from './components/ProductImage';
import { Lightbox } from './components/Lightbox';
import { AdminGate } from './components/AdminGate';
import { AdminPanel } from './components/AdminPanel';

type ViewMode = 'catalog' | 'admin';

export default function App() {
  const [view, setView] = useState<ViewMode>('catalog');
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Admin session token is kept strictly in React memory (never persisted to localStorage).
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatus | null>(null);
  const [adminStatusError, setAdminStatusError] = useState('');

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const response = await fetch('/api/products');
      if (!response.ok) {
        throw new Error('Failed to load');
      }
      const data = (await response.json()) as { products?: ProductItem[] };
      setProducts(Array.isArray(data.products) ? data.products : []);
    } catch {
      setLoadError('نەتوانرا وێنەکان بار بکرێن، تکایە دووبارە هەوڵ بدەرەوە.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchAdminStatus = useCallback(async () => {
    setAdminStatusError('');
    try {
      const response = await fetch('/api/admin/status');
      if (!response.ok) {
        throw new Error('Failed to check status');
      }
      const data = (await response.json()) as AdminStatus;
      setAdminStatus(data);
    } catch {
      setAdminStatusError('نەتوانرا پەیوەندی بە بەشی ئەدمینەوە بکرێت.');
    }
  }, []);

  useEffect(() => {
    void fetchProducts();
  }, [fetchProducts]);

  const openAdmin = () => {
    setLightboxIndex(null);
    setView('admin');
    if (!adminToken) {
      void fetchAdminStatus();
    }
  };

  const closeAdmin = () => {
    setView('catalog');
    void fetchProducts();
  };

  const handleLogout = async () => {
    const tokenToRevoke = adminToken;
    setAdminToken(null);
    if (tokenToRevoke) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenToRevoke}` },
        });
      } catch {
        // Ignore network error during logout cleanup.
      }
    }
    void fetchAdminStatus();
  };

  const handleSessionExpired = () => {
    setAdminToken(null);
    void fetchAdminStatus();
  };

  if (view === 'admin') {
    if (adminToken) {
      return (
        <AdminPanel
          token={adminToken}
          products={products}
          onProductsChange={setProducts}
          onBack={closeAdmin}
          onLogout={() => void handleLogout()}
          onSessionExpired={handleSessionExpired}
        />
      );
    }

    if (!adminStatus) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-white px-6 text-center">
          {adminStatusError ? (
            <div className="space-y-4">
              <p className="text-sm font-medium text-[#b42318]">{adminStatusError}</p>
              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void fetchAdminStatus()}
                  className="inline-flex h-11 items-center justify-center rounded-xl bg-[#111111] px-5 text-sm font-medium text-white"
                >
                  دووبارە هەوڵ بدەرەوە
                </button>
                <button
                  type="button"
                  onClick={closeAdmin}
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-[#e0e0e0] bg-white px-5 text-sm font-medium text-[#111111]"
                >
                  گەڕانەوە
                </button>
              </div>
            </div>
          ) : (
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#e5e5e5] border-t-[#111111]" />
          )}
        </div>
      );
    }

    return (
      <AdminGate
        status={adminStatus}
        onAuthenticated={(token) => {
          setAdminToken(token);
          setAdminStatus({ configured: true, source: adminStatus.source === 'env' ? 'env' : 'stored' });
        }}
        onBack={closeAdmin}
      />
    );
  }

  return (
    <div className="min-h-screen bg-white text-[#111111]">
      {/* Minimal pure-white app top bar (56px, well under 15% mobile height cap) */}
      <header className="pt-safe sticky top-0 z-30 flex h-14 items-center justify-between bg-white/95 px-4 backdrop-blur-sm sm:px-6">
        <span className="text-base font-semibold tracking-tight text-[#111111] whitespace-nowrap shrink-0">
          فرۆشگای بیناسازی
        </span>

        <button
          type="button"
          onClick={openAdmin}
          aria-label="بەشی ئەدمین"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#111111] transition-colors hover:bg-[#f4f4f4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] shrink-0"
        >
          <Lock className="h-4.5 w-4.5 stroke-[1.75]" aria-hidden="true" />
        </button>
      </header>

      {/* Pure white image-only vertical scroll feed */}
      <main className="mx-auto w-full max-w-5xl px-3 pb-16 pt-2 sm:px-6 sm:pt-6 lg:px-8">
        {loading ? (
          <div
            className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 md:gap-6"
            aria-label="وێنەکان باردەکرێن"
          >
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-square w-full animate-pulse rounded-xl bg-[#f7f7f7]"
              />
            ))}
          </div>
        ) : loadError ? (
          <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
            <p className="text-sm font-medium text-[#b42318]">{loadError}</p>
            <button
              type="button"
              onClick={() => void fetchProducts()}
              className="inline-flex h-11 items-center justify-center rounded-xl bg-[#111111] px-6 text-sm font-medium text-white transition-colors hover:bg-[#2a2a2a]"
            >
              دووبارە هەوڵ بدەرەوە
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="flex min-h-[60vh] items-center justify-center text-center">
            <p className="text-sm text-[#595959]">هیچ وێنەیەک نییە.</p>
          </div>
        ) : (
          <div
            className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 md:gap-6"
            data-testid="product-grid"
          >
            {products.map((product, index) => (
              <button
                key={product.id}
                type="button"
                onClick={() => setLightboxIndex(index)}
                aria-label={product.alt}
                className="group block aspect-square w-full cursor-pointer overflow-hidden rounded-xl bg-white transition-transform duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
              >
                <ProductImage
                  src={product.imageUrl}
                  alt={product.alt}
                  priority={index < 6}
                  className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                />
              </button>
            ))}
          </div>
        )}
      </main>

      {lightboxIndex !== null && (
        <Lightbox
          products={products}
          activeIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNavigate={setLightboxIndex}
        />
      )}
    </div>
  );
}
