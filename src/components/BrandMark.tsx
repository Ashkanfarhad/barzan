interface BrandMarkProps {
  className?: string;
  accentClassName?: string;
}

/**
 * Minimalist two-tone architectural arch monogram for پێشانگای ئاشتی.
 */
export function BrandMark({
  className = 'h-6 w-6',
  accentClassName = 'text-[#b58a4d]',
}: BrandMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M5 25V13L16 5.5L27 13V25"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12 25V18.5C12 16.2909 13.7909 14.5 16 14.5C18.2091 14.5 20 16.2909 20 18.5V25"
        className={accentClassName}
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1="3.5"
        y1="25"
        x2="28.5"
        y2="25"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  );
}
