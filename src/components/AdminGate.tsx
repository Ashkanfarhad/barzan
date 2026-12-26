import { useState, type FormEvent } from 'react';
import { ArrowRight, Delete } from 'lucide-react';
import type { AdminStatus } from '../types';
import { isValidPasscodeFormat, normalizePasscode } from '../lib/passcode';
import { BrandLogo } from './BrandLogo';

interface AdminGateProps {
  status: AdminStatus;
  logoUrl?: string;
  onAuthenticated: (token: string) => void;
  onBack: () => void;
}

const KEYPAD_KEYS = ['١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function AdminGate({ status, logoUrl, onAuthenticated, onBack }: AdminGateProps) {
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isSetupMode = !status.configured;

  const submitCode = async (rawCode: string) => {
    setError('');
    const normalized = normalizePasscode(rawCode);
    if (!normalized) {
      setError('تکایە کۆدی ئەدمین بنووسە.');
      return;
    }
    if (isSetupMode && !isValidPasscodeFormat(normalized)) {
      setError('کۆدی ئەدمین دەبێت لە نێوان ٤ بۆ ٢٤ ژمارە یان پیت بێت.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isSetupMode ? '/api/admin/setup' : '/api/admin/login';
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: normalized }),
      });
      const data = (await response.json()) as { token?: string; error?: string };
      if (!response.ok || !data.token) {
        setError(data.error || 'نەتوانرا بچیتە ژوورەوە، دووبارە هەوڵ بدەرەوە.');
        return;
      }
      onAuthenticated(data.token);
    } catch {
      setError('پەیوەندی بە سێرڤەرەوە نەکرا، تکایە دووبارە هەوڵ بدەرەوە.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitCode(passcode);
  };

  const appendDigit = (digit: string) => {
    if (submitting || passcode.length >= 24) return;
    setError('');
    setPasscode((prev) => prev + digit);
  };

  const removeLastDigit = () => {
    if (submitting) return;
    setError('');
    setPasscode((prev) => prev.slice(0, -1));
  };

  return (
    <div className="min-h-screen bg-white text-[#14212d]">
      <header className="pt-safe sticky top-0 z-20 bg-white/95 backdrop-blur-md">
        <div className="mx-auto grid h-[68px] max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 sm:px-8">
          <div className="flex justify-start">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap shrink-0 rounded-full px-3 text-sm font-medium text-[#14212d] transition-colors hover:bg-[#f8f5f0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d]"
            >
              <ArrowRight className="h-4.5 w-4.5 stroke-[1.75]" aria-hidden="true" />
              <span>گەڕانەوە</span>
            </button>
          </div>
          <span className="inline-flex items-center justify-center whitespace-nowrap shrink-0 rounded-full border-[1.5px] border-[#b58a4d] bg-gradient-to-b from-[#fffdfa] to-[#f7f1e6] px-4 py-1 text-[15px] font-semibold tracking-tight text-[#14212d] shadow-[0_2px_10px_-2px_rgba(181,138,77,0.2)] sm:px-5 sm:text-[17px]">
            پێشانگای ئاشتی
          </span>
          <div aria-hidden="true" />
        </div>
        <div className="header-bronze-line h-px w-full" aria-hidden="true" />
      </header>

      <main className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-[360px] flex-col justify-center px-6 py-10">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-white p-1.5 text-[#14212d] ring-1 ring-inset ring-[#b58a4d]/25 shadow-[0_4px_14px_-6px_rgba(142,102,48,0.2)]">
            <BrandLogo logoUrl={logoUrl} iconClassName="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#14212d]">
            {isSetupMode ? 'دیاریکردنی کۆدی ئەدمین' : 'بەشی ئەدمین'}
          </h1>
          <p className="mt-2 text-sm leading-6 text-[#5f6b76]">
            {isSetupMode
              ? 'بۆ یەکەم جار کۆدێک دابنێ (بۆ نموونە ١٢١٢).'
              : 'کۆدی ئەدمین بنووسە بۆ بەڕێوەبردنی وێنەکان.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="admin-passcode-input" className="sr-only">
              کۆدی ئەدمین
            </label>
            <input
              id="admin-passcode-input"
              type="password"
              dir="ltr"
              inputMode="numeric"
              autoComplete={isSetupMode ? 'new-password' : 'current-password'}
              value={passcode}
              onChange={(e) => {
                setError('');
                setPasscode(e.target.value);
              }}
              placeholder={isSetupMode ? '١٢١٢' : '••••'}
              autoFocus
              className="h-14 w-full rounded-2xl border border-[#e5dfd5] bg-[#fcfbf8] pe-4 ps-[calc(1rem+0.28em)] text-center text-2xl font-medium tracking-[0.28em] text-[#14212d] tabular-nums transition-colors placeholder:tracking-[0.28em] placeholder:text-[#c7bfb2] focus:border-[#b58a4d] focus:bg-white focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-center text-sm font-medium text-[#b42318]">
              {error}
            </p>
          )}

          <div className="grid grid-cols-3 gap-2.5 pt-2" dir="ltr" aria-label="ژمارەکان">
            {KEYPAD_KEYS.map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => appendDigit(digit)}
                className="flex h-14 items-center justify-center rounded-2xl border border-[#ede8df] bg-white text-xl font-medium text-[#14212d] shadow-[0_2px_8px_rgba(20,33,45,0.025)] transition-all hover:border-[#b58a4d]/50 hover:bg-[#f8f5f0] active:scale-[0.97] active:bg-[#f1ece2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d]"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setError('');
                setPasscode('');
              }}
              className="flex h-14 items-center justify-center rounded-2xl border border-[#ede8df] bg-white text-xs font-medium text-[#5f6b76] transition-all hover:border-[#b58a4d]/50 hover:bg-[#f8f5f0] hover:text-[#14212d] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d]"
            >
              پاککردنەوە
            </button>
            <button
              type="button"
              onClick={() => appendDigit('٠')}
              className="flex h-14 items-center justify-center rounded-2xl border border-[#ede8df] bg-white text-xl font-medium text-[#14212d] shadow-[0_2px_8px_rgba(20,33,45,0.025)] transition-all hover:border-[#b58a4d]/50 hover:bg-[#f8f5f0] active:scale-[0.97] active:bg-[#f1ece2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d]"
            >
              ٠
            </button>
            <button
              type="button"
              onClick={removeLastDigit}
              aria-label="سڕینەوەی دوایین ژمارە"
              className="flex h-14 items-center justify-center rounded-2xl border border-[#ede8df] bg-white text-[#14212d] transition-all hover:border-[#b58a4d]/50 hover:bg-[#f8f5f0] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d]"
            >
              <Delete className="h-5 w-5 stroke-[1.7]" aria-hidden="true" />
            </button>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-3 flex h-12 w-full items-center justify-center rounded-2xl bg-[#14212d] px-6 text-sm font-semibold text-white transition-all hover:bg-[#1f3142] active:scale-[0.99] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#b58a4d]"
          >
            {submitting
              ? 'چاوەڕوان بە...'
              : isSetupMode
                ? 'پاشەکەوتکردن و چوونە ژوورەوە'
                : 'چوونە ژوورەوە'}
          </button>
        </form>
      </main>
    </div>
  );
}
