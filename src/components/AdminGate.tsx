import { useState, type FormEvent } from 'react';
import { ArrowRight, Delete } from 'lucide-react';
import type { AdminStatus } from '../types';
import { isValidPasscodeFormat, normalizePasscode } from '../lib/passcode';

interface AdminGateProps {
  status: AdminStatus;
  onAuthenticated: (token: string) => void;
  onBack: () => void;
}

const KEYPAD_KEYS = ['١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function AdminGate({ status, onAuthenticated, onBack }: AdminGateProps) {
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
    <div className="min-h-screen bg-white text-[#111111]">
      <header className="pt-safe sticky top-0 z-20 flex h-14 items-center justify-between border-b border-[#f0f0f0] bg-white px-3 sm:px-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-2 text-sm font-medium text-[#111111] transition-colors hover:bg-[#f5f5f5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111] whitespace-nowrap shrink-0"
        >
          <ArrowRight className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
          <span>گەڕانەوە</span>
        </button>
        <span className="text-sm font-semibold text-[#111111] whitespace-nowrap shrink-0">
          بەشی ئەدمین
        </span>
        <div className="w-[88px] shrink-0" aria-hidden="true" />
      </header>

      <main className="mx-auto flex min-h-[calc(100vh-3.5rem)] w-full max-w-sm flex-col justify-center px-6 py-10">
        <div className="mb-8 text-center">
          <h1 className="text-2xl font-semibold tracking-tight text-[#111111]">
            {isSetupMode ? 'دیاریکردنی کۆدی ئەدمین' : 'چوونە ژوورەوەی ئەدمین'}
          </h1>
          <p className="mt-2 text-sm leading-6 text-[#595959]">
            {isSetupMode
              ? 'بۆ یەکەم جار کۆدێک دابنێ بۆ چوونە ژوورەوە (بۆ نموونە ١٢١٢).'
              : 'کۆدی ئەدمین بنووسە بۆ زیادکردن یان لابردنی وێنەکان.'}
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
              className="h-14 w-full rounded-xl border border-[#e0e0e0] bg-white pe-4 ps-[calc(1rem+0.25em)] text-center text-2xl font-medium tracking-[0.25em] text-[#111111] tabular-nums placeholder:tracking-[0.25em] placeholder:text-[#b5b5b5] focus:border-[#111111] focus:outline-none"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="text-center text-sm font-medium text-[#b42318]"
            >
              {error}
            </p>
          )}

          {/* Thumb-friendly numeric keypad for app-like entry */}
          <div
            className="grid grid-cols-3 gap-2 pt-2"
            dir="ltr"
            aria-label="ژمارەکان"
          >
            {KEYPAD_KEYS.map((digit) => (
              <button
                key={digit}
                type="button"
                onClick={() => appendDigit(digit)}
                className="flex h-14 items-center justify-center rounded-xl border border-[#efefef] bg-white text-xl font-medium text-[#111111] transition-colors hover:bg-[#f7f7f7] active:bg-[#ededed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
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
              className="flex h-14 items-center justify-center rounded-xl border border-[#efefef] bg-white text-sm font-medium text-[#595959] transition-colors hover:bg-[#f7f7f7] active:bg-[#ededed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
            >
              پاککردنەوە
            </button>
            <button
              type="button"
              onClick={() => appendDigit('٠')}
              className="flex h-14 items-center justify-center rounded-xl border border-[#efefef] bg-white text-xl font-medium text-[#111111] transition-colors hover:bg-[#f7f7f7] active:bg-[#ededed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
            >
              ٠
            </button>
            <button
              type="button"
              onClick={removeLastDigit}
              aria-label="سڕینەوەی دوایین ژمارە"
              className="flex h-14 items-center justify-center rounded-xl border border-[#efefef] bg-white text-[#111111] transition-colors hover:bg-[#f7f7f7] active:bg-[#ededed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
            >
              <Delete className="h-5 w-5 stroke-[1.75]" aria-hidden="true" />
            </button>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 flex h-12 w-full items-center justify-center rounded-xl bg-[#111111] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#2a2a2a] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#111111]"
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
