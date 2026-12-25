import { useState } from 'react';
import { ImageOff } from 'lucide-react';

interface ProductImageProps {
  src: string;
  alt: string;
  className?: string;
  priority?: boolean;
}

export function ProductImage({
  src,
  alt,
  className = '',
  priority = false,
}: ProductImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-[#f8f8f8] text-[#999999] ${className}`}
        role="img"
        aria-label={alt}
      >
        <ImageOff className="h-7 w-7 stroke-[1.5]" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      onError={() => setFailed(true)}
      className={`h-full w-full select-none ${className.includes('object-') ? '' : 'object-contain'} ${className}`}
      draggable={false}
    />
  );
}
