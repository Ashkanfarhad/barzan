import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { ProductItem } from '../types';
import { ProductImage } from './ProductImage';

interface LightboxProps {
  products: ProductItem[];
  activeIndex: number;
  onClose: () => void;
  onNavigate: (nextIndex: number) => void;
}

export function Lightbox({ products, activeIndex, onClose, onNavigate }: LightboxProps) {
  const touchStartX = useRef<number | null>(null);
  const current = products[activeIndex];
  const hasMultiple = products.length > 1;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      } else if (event.key === 'ArrowLeft' && hasMultiple) {
        // In RTL, ArrowLeft advances to the next item visually.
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
      <div className="pt-safe flex h-14 shrink-0 items-center justify-end px-3 sm:px-6">
        <button
          type="button"
          onClick={onClose}
          aria-label="داخستن"
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[#111111] transition-colors hover:bg-[#f3f3f3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
        >
          <X className="h-6 w-6 stroke-[1.75]" aria-hidden="true" />
        </button>
      </div>

      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4 pb-10 sm:px-16">
        {hasMultiple && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="وێنەی پێشوو"
            className="absolute right-2 top-1/2 z-10 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#111111] transition-colors hover:bg-[#f3f3f3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] sm:right-6"
          >
            <ChevronRight className="h-6 w-6 stroke-[1.75]" aria-hidden="true" />
          </button>
        )}

        <div className="flex h-full max-h-[80vh] w-full max-w-4xl items-center justify-center">
          <ProductImage
            src={current.imageUrl}
            alt={current.alt}
            priority
            className="transition-opacity duration-200"
          />
        </div>

        {hasMultiple && (
          <button
            type="button"
            onClick={goNext}
            aria-label="وێنەی دواتر"
            className="absolute left-2 top-1/2 z-10 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-[#111111] transition-colors hover:bg-[#f3f3f3] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] sm:left-6"
          >
            <ChevronLeft className="h-6 w-6 stroke-[1.75]" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
}
