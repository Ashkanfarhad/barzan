const DIGIT_MAP: Record<string, string> = {
  // Arabic-Indic digits (used on Kurdish/Arabic keyboards)
  '٠': '0',
  '١': '1',
  '٢': '2',
  '٣': '3',
  '٤': '4',
  '٥': '5',
  '٦': '6',
  '٧': '7',
  '٨': '8',
  '٩': '9',
  // Extended Arabic-Indic / Persian digits
  '۰': '0',
  '۱': '1',
  '۲': '2',
  '۳': '3',
  '۴': '4',
  '۵': '5',
  '۶': '6',
  '۷': '7',
  '۸': '8',
  '۹': '9',
};

/**
 * Converts Kurdish, Arabic-Indic, and Persian numerals to ASCII digits and trims spaces.
 */
export function normalizePasscode(raw: string): string {
  if (typeof raw !== 'string') {
    return '';
  }
  let out = '';
  for (const ch of raw.trim()) {
    out += DIGIT_MAP[ch] ?? ch;
  }
  return out;
}

/**
 * Validates that a passcode meets simple length bounds after numeral normalization.
 */
export function isValidPasscodeFormat(raw: string): boolean {
  const normalized = normalizePasscode(raw);
  return normalized.length >= 4 && normalized.length <= 24;
}

/**
 * Validates a user-supplied image URL, allowing only http: and https: protocols.
 */
export function isValidImageUrl(raw: string): boolean {
  if (typeof raw !== 'string') {
    return false;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Formats a count using Kurdish/Arabic-Indic numerals for natural RTL reading.
 */
export function toKurdishDigits(value: number): string {
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(Math.max(0, Math.floor(value)))
    .split('')
    .map((ch) => {
      const code = ch.charCodeAt(0) - 48;
      return code >= 0 && code <= 9 ? arabicDigits[code] : ch;
    })
    .join('');
}

/**
 * Returns a new array with the element at `index` moved by `delta` (-1 or +1).
 */
export function moveItem<T>(items: T[], index: number, delta: -1 | 1): T[] {
  const targetIndex = index + delta;
  if (index < 0 || index >= items.length || targetIndex < 0 || targetIndex >= items.length) {
    return items;
  }
  const copy = [...items];
  const [item] = copy.splice(index, 1);
  copy.splice(targetIndex, 0, item);
  return copy;
}

/**
 * Sanitizes a phone or WhatsApp number by normalizing Kurdish/Persian digits
 * and stripping formatting characters while keeping an optional leading '+'.
 */
export function sanitizeContactNumber(raw: unknown): string {
  if (typeof raw !== 'string') {
    return '';
  }
  const normalized = normalizePasscode(raw);
  const trimmed = normalized.trim();
  if (!trimmed) {
    return '';
  }
  const hasPlus = trimmed.startsWith('+');
  const digitsOnly = trimmed.replace(/\D/g, '').slice(0, 15);
  if (digitsOnly.length < 7) {
    return '';
  }
  return hasPlus ? `+${digitsOnly}` : digitsOnly;
}

/**
 * Builds a safe tel: href from a user-configured phone number, or null if invalid.
 */
export function buildTelHref(raw: string): string | null {
  const cleaned = sanitizeContactNumber(raw);
  return cleaned ? `tel:${cleaned}` : null;
}

/**
 * Builds a safe WhatsApp wa.me URL from a configured number, or null if invalid.
 */
export function buildWhatsAppHref(raw: string): string | null {
  const cleaned = sanitizeContactNumber(raw);
  if (!cleaned) {
    return null;
  }
  const digits = cleaned.replace(/^\+/, '').replace(/^00/, '');
  if (digits.length < 7) {
    return null;
  }
  return `https://wa.me/${digits}`;
}
