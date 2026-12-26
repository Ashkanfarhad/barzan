import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, MessageCircle, X } from 'lucide-react';
import type { ProductItem } from '../types';
import { buildProductWhatsAppHref, toKurdishDigits } from '../lib/passcode';
import { BrandLogo } from './BrandLogo';
import { ProductImage } from './ProductImage';

interface LightboxProps {
  products: ProductItem[];
  activeIndex: number;
  whatsappNumber: string;
  logoUrl?: string;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
}

export function Lightbox({
  products,
  activeIndex,
  whatsappNumber,
  logoUrl,
  onClose,
  onNavigate,
}: LightboxProps) {
  const touchStartX = useRef<number | null>(null);
  const current = products[activeIndex];
  const hasMultiple = products.length > 1;
  const showDots = hasMultiple && products.length <= 12;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowLeft' && hasMultiple) {
        onNavigate((activeIndex + 1) % products.length);
      } else if (event.key === 'ArrowRight' && hasMultiple) {
        onNavigate((activeIndex - 1 + products.length) % products.length);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeIndex, hasMultiple, onClose, onNavigate, products.length]);

  if (!current) {
    return null;
  }

  const goPrev = () => onNavigate((activeIndex - 1 + products.length) % products.length);
  const goNext = () => onNavigate((activeIndex + 1) % products.length);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const whatsappProductHref = buildProductWhatsAppHref(whatsappNumber, current, origin);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-white"
      role="dialog"
      aria-modal="true"
      aria-label="بینینی وێنەی کاڵا"
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (!hasMultiple || touchStartX.current === null) return;
        const deltaX = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
        touchStartX.current = null;
        if (Math.abs(deltaX) > 48) {
          if (deltaX > 0) {
            goNext();
          } else {
            goPrev();
          }
        }
      }}
    >
      <div className="app-top-wash shrink-0">
        <div className="pt-safe mx-auto grid h-[68px] w-full max-w-6xl grid-cols-[44px_1fr_44px] items-center gap-2 px-3 sm:px-8">
          <div className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-2xl bg-white/90 p-1 text-[#14212d] ring-1 ring-inset ring-[#b58a4d]/25">
            <BrandLogo logoUrl={logoUrl} iconClassName="h-5 w-5" />
          </div>

          <div className="flex justify-center">
            <span className="inline-flex max-w-full items-center justify-center truncate whitespace-nowrap rounded-full border-[1.5px] border-[#b58a4d] bg-gradient-to-b from-[#fffdfa] to-[#f7f1e6] px-4 py-1 text-[15px] font-semibold tracking-tight text-[#14212d] shadow-[0_2px_10px_-2px_rgba(181,138,77,0.2)] sm:px-5 sm:text-[17px]">
              پێشانگای ئاشتی
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="داخستن"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#ede8df] bg-white text-[#14212d] transition-colors hover:border-[#b58a4d]/50 hover:bg-[#f8f5f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d]"
          >
            <X className="h-5 w-5 stroke-[1.7]" aria-hidden="true" />
          </button>
        </div>
        <div className="header-bronze-line h-px w-full" aria-hidden="true" />
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4 py-4 sm:px-20 sm:py-6">
        {hasMultiple && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="وێنەی پێشوو"
            className="absolute right-3 top-1/2 z-10 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full border border-[#ede8df] bg-white/95 text-[#14212d] shadow-[0_6px_20px_rgba(20,33,45,0.06)] transition-all hover:border-[#b58a4d]/55 hover:bg-[#f8f5f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d] sm:right-8"
          >
            <ChevronRight className="h-5 w-5 stroke-[1.7]" aria-hidden="true" />
          </button>
        )}

        {/* Matching brushed-bronze frame around the enlarged image */}
        <div
          key={current.id}
          className="animate-lightbox-reveal product-bronze-frame aspect-square w-[min(72vw,54vh,490px)] rounded-[22px] p-[3px] sm:w-[min(80vw,54vh,490px)] sm:rounded-[30px] sm:p-[3.5px]"
        >
          <div className="h-full w-full rounded-[21px] bg-white p-[5px] sm:rounded-[26.5px] sm:p-[7px]">
            <div className="h-full w-full overflow-hidden rounded-[16px] bg-white ring-1 ring-inset ring-[#b58a4d]/25 sm:rounded-[20px]">
              <ProductImage
                src={current.imageUrl}
                alt={current.alt}
                priority
                className="object-contain"
              />
            </div>
          </div>
        </div>

        {hasMultiple && (
          <button
            type="button"
            onClick={goNext}
            aria-label="وێنەی دواتر"
            className="absolute left-3 top-1/2 z-10 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full border border-[#ede8df] bg-white/95 text-[#14212d] shadow-[0_6px_20px_rgba(20,33,45,0.06)] transition-all hover:border-[#b58a4d]/55 hover:bg-[#f8f5f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d] sm:left-8"
          >
            <ChevronLeft className="h-5 w-5 stroke-[1.7]" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="pb-safe flex shrink-0 flex-col items-center justify-center gap-4 px-4 pb-6 pt-1">
        {whatsappProductHref && (
          <a
            href={whatsappProductHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[48px] items-center justify-center gap-2.5 whitespace-nowrap rounded-full border border-[#b58a4d]/45 bg-[#14212d] px-7 text-sm font-medium text-white shadow-[0_10px_26px_-10px_rgba(20,33,45,0.42)] transition-all duration-150 hover:bg-[#1d2f40] active:scale-[0.985] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d]"
          >
            <MessageCircle className="h-[18px] w-[18px] stroke-[1.9] text-[#4ade80]" aria-hidden="true" />
            <span>زانیاری لە واتساپ</span>
          </a>
        )}

        {hasMultiple &&
          (showDots ? (
            <div
              className="flex items-center justify-center gap-2"
              role="tablist"
              aria-label="هەڵبژاردنی وێنە"
            >
              {products.map((item, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-label={`وێنەی ${toKurdishDigits(idx + 1)}`}
                    onClick={() => onNavigate(idx)}
                    className={`h-2 rounded-full transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d] ${
                      isActive
                        ? 'w-6 bg-[#b58a4d]'
                        : 'w-2 bg-[#dfd7c9] hover:bg-[#c5a370]'
                    }`}
                  />
                );
              })}
            </div>
          ) : (
            <div
              className="flex items-center justify-center gap-1.5 text-[13px] font-medium text-[#5f6b76] tabular-nums"
              dir="ltr"
            >
              <span className="text-[#14212d]">{toKurdishDigits(activeIndex + 1)}</span>
              <span className="text-[#b58a4d]" aria-hidden="true">/</span>
              <span>{toKurdishDigits(products.length)}</span>
            </div>
          ))}
      </div>
    </div>
  );
}
