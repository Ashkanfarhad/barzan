import { useEffect, useState } from 'react';
import { BrandMark } from './BrandMark';

interface BrandLogoProps {
  logoUrl?: string;
  imageClassName?: string;
  iconClassName?: string;
}

/**
 * Renders the owner-uploaded logo when available, falling back smoothly to the
 * default architectural arch BrandMark when empty or if the image fails to load.
 */
export function BrandLogo({
  logoUrl,
  imageClassName = 'h-full w-full object-contain',
  iconClassName = 'h-5 w-5',
}: BrandLogoProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [logoUrl]);

  const trimmed = typeof logoUrl === 'string' ? logoUrl.trim() : '';
  if (!trimmed || failed) {
    return <BrandMark className={iconClassName} />;
  }

  return (
    <img
      src={trimmed}
      alt="پێشانگای ئاشتی"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={imageClassName}
    />
  );
}
