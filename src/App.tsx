import { useCallback, useEffect, useState } from 'react';
import { Lock, MessageCircle, Phone, X } from 'lucide-react';
import type { AdminStatus, BrandingInfo, ContactInfo, ProductItem } from './types';
import { buildTelHref, buildWhatsAppHref } from './lib/passcode';
import starterCoverBanner from './assets/images/showroom_cover_banner_1798294191407.jpg';
import { BrandLogo } from './components/BrandLogo';
import { ProductImage } from './components/ProductImage';
import { Lightbox } from './components/Lightbox';
import { AdminGate } from './components/AdminGate';
import { AdminPanel } from './components/AdminPanel';

type ViewMode = 'catalog' | 'admin';

const DEFAULT_CONTACT: ContactInfo = {
  phone: '07505634303',
  whatsapp: '07505634303',
};

const EMPTY_BRANDING: BrandingInfo = {
  logoUrl: '',
  bannerUrl: '',
};

export default function App() {
  const [view, setView] = useState<ViewMode>('catalog');
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [contact, setContact] = useState<ContactInfo>(DEFAULT_CONTACT);
  const [branding, setBranding] = useState<BrandingInfo>(EMPTY_BRANDING);
  const [bannerFailed, setBannerFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [showContactNotice, setShowContactNotice] = useState(false);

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
      const data = (await response.json()) as {
        products?: ProductItem[];
        contact?: ContactInfo;
        branding?: BrandingInfo;
      };
      setProducts(Array.isArray(data.products) ? data.products : []);
      setContact({
        phone:
          typeof data.contact?.phone === 'string' && data.contact.phone
            ? data.contact.phone
            : DEFAULT_CONTACT.phone,
        whatsapp:
          typeof data.contact?.whatsapp === 'string' && data.contact.whatsapp
            ? data.contact.whatsapp
            : DEFAULT_CONTACT.whatsapp,
      });
      setBranding({
        logoUrl: typeof data.branding?.logoUrl === 'string' ? data.branding.logoUrl : '',
        bannerUrl: typeof data.branding?.bannerUrl === 'string' ? data.branding.bannerUrl : '',
      });
      setBannerFailed(false);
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
    setShowContactNotice(false);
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

  const telHref = buildTelHref(contact.phone);
  const whatsappHref = buildWhatsAppHref(contact.whatsapp);

  if (view === 'admin') {
    if (adminToken) {
      return (
        <AdminPanel
          token={adminToken}
          products={products}
          contact={contact}
          branding={branding}
          defaultLogoUrl={starterCoverBanner}
          onProductsChange={setProducts}
          onContactChange={setContact}
          onBrandingChange={(next) => {
            setBranding(next);
            setBannerFailed(false);
          }}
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
                  className="inline-flex h-11 items-center justify-center rounded-xl bg-[#14212d] px-5 text-sm font-medium text-white transition-colors hover:bg-[#1f3142]"
                >
                  دووبارە هەوڵ بدەرەوە
                </button>
                <button
                  type="button"
                  onClick={closeAdmin}
                  className="inline-flex h-11 items-center justify-center rounded-xl border border-[#e5dfd5] bg-white px-5 text-sm font-medium text-[#14212d] transition-colors hover:bg-[#f8f5f0]"
                >
                  گەڕانەوە
                </button>
              </div>
            </div>
          ) : (
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-[#ede8df] border-t-[#b58a4d]" />
          )}
        </div>
      );
    }

    return (
      <AdminGate
        status={adminStatus}
        logoUrl={branding.logoUrl || branding.bannerUrl}
        onAuthenticated={(token) => {
          setAdminToken(token);
          setAdminStatus({
            configured: true,
            source: adminStatus.source === 'env' ? 'env' : 'stored',
          });
        }}
        onBack={closeAdmin}
      />
    );
  }

  const customLogoUrl = branding.logoUrl || branding.bannerUrl;
  const headerSquareSrc = !bannerFailed && customLogoUrl ? customLogoUrl : starterCoverBanner;

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#14212d]">
      {/* Soft warm ivory top wash with slightly larger bronze-framed square logo at top-right */}
      <div className="app-top-wash">
        <header className="pt-safe sticky top-0 z-30">
          <div className="mx-auto grid max-w-6xl grid-cols-[154px_1fr_44px] items-center gap-2 px-3 py-3 sm:grid-cols-[240px_1fr_52px] sm:gap-4 sm:px-8 sm:py-4 lg:grid-cols-[316px_1fr_316px]">
            {/* Top-right (RTL start) wider & taller luxury bronze-framed showroom logo */}
            <div className="relative h-[112px] w-[154px] shrink-0 p-[3px] sm:h-[152px] sm:w-[240px] sm:p-[4px] lg:h-[172px] lg:w-[316px]">
              {/* Delicate architectural corner accents */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-0 top-0 h-3.5 w-3.5 rounded-tr-[11px] border-r-[1.5px] border-t-[1.5px] border-[#966f38]/75 sm:h-4 sm:w-4 sm:rounded-tr-[13px]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-0 h-3.5 w-3.5 rounded-tl-[11px] border-l-[1.5px] border-t-[1.5px] border-[#966f38]/75 sm:h-4 sm:w-4 sm:rounded-tl-[13px]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 right-0 h-3.5 w-3.5 rounded-br-[11px] border-b-[1.5px] border-r-[1.5px] border-[#966f38]/75 sm:h-4 sm:w-4 sm:rounded-br-[13px]"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-0 h-3.5 w-3.5 rounded-bl-[11px] border-b-[1.5px] border-l-[1.5px] border-[#966f38]/75 sm:h-4 sm:w-4 sm:rounded-bl-[13px]"
              />

              <div className="logo-bronze-frame h-full w-full rounded-[16px] p-[2.5px] sm:rounded-[20px] sm:p-[3px]">
                <div className="h-full w-full rounded-[13.5px] bg-[#fffdfa] p-[2.5px] shadow-[inset_0_1px_3px_rgba(142,102,48,0.16)] sm:rounded-[17px] sm:p-[3.5px]">
                  <div
                    className={`h-full w-full overflow-hidden rounded-[11px] ring-1 ring-inset ring-[#b58a4d]/45 sm:rounded-[13.5px] ${
                      !bannerFailed && customLogoUrl ? 'bg-white p-1 sm:p-1.5' : 'bg-[#f8f5f0]'
                    }`}
                  >
                    <img
                      src={headerSquareSrc}
                      alt="پێشانگای ئاشتی"
                      referrerPolicy="no-referrer"
                      loading="eager"
                      onError={() => {
                        if (!bannerFailed) {
                          setBannerFailed(true);
                        }
                      }}
                      className={`h-full w-full ${
                        !bannerFailed && customLogoUrl
                          ? 'object-contain object-center'
                          : 'object-cover object-center'
                      }`}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-center">
              <h1 className="inline-flex max-w-full items-center justify-center truncate whitespace-nowrap rounded-full border-[1.5px] border-[#b58a4d] bg-gradient-to-b from-[#fffdfa] to-[#f7f1e6] px-3 py-1.5 text-[14px] font-semibold tracking-tight text-[#14212d] shadow-[0_2px_12px_-2px_rgba(181,138,77,0.22)] sm:px-6 sm:text-[19px]">
                پێشانگای ئاشتی
              </h1>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={openAdmin}
                aria-label="بەشی ئەدمین"
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-2xl text-[#5f6b76] transition-all duration-150 hover:bg-white/80 hover:text-[#966f38] active:scale-[0.96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d]"
              >
                <Lock className="h-[18px] w-[18px] stroke-[1.75]" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="header-bronze-line mt-1 h-px w-full sm:mt-1.5" aria-hidden="true" />
        </header>

        <div className="mx-auto flex max-w-6xl items-center justify-center gap-2.5 px-4 pb-5 pt-4 text-center sm:gap-3.5 sm:pb-6 sm:pt-5">
          <span className="hidden h-px w-7 bg-[#b58a4d]/50 sm:inline-block" aria-hidden="true" />
          <p className="text-[13px] font-medium leading-relaxed text-[#4f5b66] sm:text-[14px]">
            ئێمە لە خزمەت ئێوەداین بە باشترین کوالێتی
          </p>
          <span className="hidden h-px w-7 bg-[#b58a4d]/50 sm:inline-block" aria-hidden="true" />
        </div>
      </div>

      {/* Opens straight into the clean, pure-white image-only app feed */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-10 pt-1 sm:px-8 sm:pt-2">
        {loading ? (
          <div
            className="grid grid-cols-2 gap-3.5 sm:gap-6 md:grid-cols-3 lg:gap-7"
            aria-label="وێنەکان باردەکرێن"
          >
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="aspect-square w-full animate-pulse rounded-[20px] bg-[#f8f5f0] ring-1 ring-inset ring-[#b58a4d]/25 sm:rounded-[26px]"
              />
            ))}
          </div>
        ) : loadError ? (
          <div className="flex min-h-[55vh] flex-col items-center justify-center gap-4 text-center">
            <p className="text-sm font-medium text-[#b42318]">{loadError}</p>
            <button
              type="button"
              onClick={() => void fetchProducts()}
              className="inline-flex h-11 items-center justify-center rounded-xl bg-[#14212d] px-6 text-sm font-medium text-white transition-colors hover:bg-[#1f3142]"
            >
              دووبارە هەوڵ بدەرەوە
            </button>
          </div>
        ) : products.length === 0 ? (
          <div className="flex min-h-[55vh] items-center justify-center text-center">
            <p className="text-sm text-[#5f6b76]">هیچ وێنەیەک نییە.</p>
          </div>
        ) : (
          <div
            className="grid grid-cols-2 gap-3.5 sm:gap-6 md:grid-cols-3 lg:gap-7"
            data-testid="product-grid"
          >
            {products.map((product, index) => (
              <button
                key={product.id}
                type="button"
                onClick={() => setLightboxIndex(index)}
                aria-label={product.alt}
                style={{ animationDelay: `${Math.min(index * 40, 240)}ms` }}
                className="animate-gallery-item product-bronze-frame group block aspect-square w-full cursor-pointer rounded-[20px] p-[2.5px] transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d] sm:rounded-[26px] sm:p-[3px]"
              >
                <div className="h-full w-full rounded-[17.5px] bg-white p-[3px] sm:rounded-[23px] sm:p-[4px]">
                  <div className="h-full w-full overflow-hidden rounded-[14.5px] bg-white ring-1 ring-inset ring-[#b58a4d]/25 sm:rounded-[19px]">
                    <ProductImage
                      src={product.imageUrl}
                      alt={product.alt}
                      priority={index < 6}
                      className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                    />
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </main>

      {/* Quiet app footer with simple, classy bronze & slate contact button(s) */}
      {!loading && !loadError && products.length > 0 && (
        <footer className="pb-safe flex flex-col items-center justify-center gap-4 bg-white px-4 pb-10 pt-4 text-center">
          <div className="flex items-center gap-2.5" aria-hidden="true">
            <span className="h-px w-8 bg-[#ede8df]" />
            <span className="h-1.5 w-1.5 rotate-45 bg-[#b58a4d]/75" />
            <span className="h-px w-8 bg-[#ede8df]" />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3">
            {telHref && (
              <a
                href={telHref}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[#14212d] px-6 text-sm font-medium text-white shadow-[0_6px_18px_-8px_rgba(20,33,45,0.45)] transition-colors hover:bg-[#1f3142] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d]"
              >
                <Phone className="h-4 w-4 stroke-[1.8]" aria-hidden="true" />
                <span>پەیوەندی</span>
              </a>
            )}

            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border-[1.5px] border-[#b58a4d] bg-gradient-to-b from-[#fffdfa] to-[#f7f1e6] px-6 text-sm font-medium text-[#14212d] shadow-[0_4px_14px_-6px_rgba(142,102,48,0.3)] transition-colors hover:border-[#966f38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d]"
              >
                <MessageCircle className="h-4 w-4 stroke-[1.8] text-[#966f38]" aria-hidden="true" />
                <span>واتساپ</span>
              </a>
            )}

            {!telHref && !whatsappHref && (
              <button
                type="button"
                onClick={() => setShowContactNotice(true)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border-[1.5px] border-[#b58a4d] bg-gradient-to-b from-[#fffdfa] to-[#f7f1e6] px-6 text-sm font-medium text-[#14212d] shadow-[0_4px_14px_-6px_rgba(142,102,48,0.3)] transition-colors hover:border-[#966f38] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d]"
              >
                <Phone className="h-4 w-4 stroke-[1.8] text-[#966f38]" aria-hidden="true" />
                <span>پەیوەندی</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 text-[#5f6b76]">
            <div className="flex h-6 w-6 items-center justify-center overflow-hidden rounded-lg">
              <BrandLogo logoUrl={customLogoUrl} iconClassName="h-4 w-4 text-[#14212d]/80" />
            </div>
            <span className="text-[13px] font-medium tracking-tight text-[#14212d]/85">
              پێشانگای ئاشتی
            </span>
          </div>
        </footer>
      )}

      {showContactNotice && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#14212d]/25 px-5 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="پەیوەندی"
          onClick={() => setShowContactNotice(false)}
        >
          <div
            className="product-bronze-frame w-full max-w-[320px] rounded-[24px] p-[2.5px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="rounded-[21.5px] bg-white p-6 text-center">
              <div className="mb-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowContactNotice(false)}
                  aria-label="داخستن"
                  className="-m-2 inline-flex h-10 w-10 items-center justify-center rounded-full text-[#5f6b76] transition-colors hover:bg-[#f8f5f0] hover:text-[#14212d]"
                >
                  <X className="h-4.5 w-4.5 stroke-[1.8]" aria-hidden="true" />
                </button>
              </div>
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#f8f5f0] text-[#966f38] ring-1 ring-inset ring-[#b58a4d]/25">
                <Phone className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
              </div>
              <h2 className="text-base font-semibold text-[#14212d]">پەیوەندی</h2>
              <p className="mt-2 text-sm leading-6 text-[#5f6b76]">
                هێشتا ژمارەی تەلەفۆن یان واتساپ دانەنراوە. بەڕێوەبەر دەتوانێت لە بەشی ئەدمینەوە زیادی بکات.
              </p>
              <button
                type="button"
                onClick={() => setShowContactNotice(false)}
                className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#14212d] text-sm font-medium text-white transition-colors hover:bg-[#1f3142]"
              >
                باشە
              </button>
            </div>
          </div>
        </div>
      )}

      {lightboxIndex !== null && (
        <Lightbox
          products={products}
          activeIndex={lightboxIndex}
          whatsappNumber={contact.whatsapp || DEFAULT_CONTACT.whatsapp}
          logoUrl={customLogoUrl}
          onClose={() => setLightboxIndex(null)}
          onNavigate={setLightboxIndex}
        />
      )}
    </div>
  );
}
