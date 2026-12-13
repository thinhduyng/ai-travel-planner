import type { Locale } from '../storage';

export function parseCurrencyDigits(raw: string): number | null {
  const digits = raw.replace(/[^\d]/g, '').trim();
  if (!digits) return null;
  const val = Number(digits);
  if (!Number.isSafeInteger(val) || val < 0) return null;
  return val;
}

export function formatCurrencyInputString(amount: number, locale: Locale): string {
  return Math.max(0, Math.round(amount)).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US');
}

interface CurrencyInputProps {
  value: string;
  onChange: (next: string) => void;
  locale: Locale;
  ariaLabel: string;
  onFocus?: () => void;
  presets?: number[];
}

export function CurrencyInput({
  value,
  onChange,
  locale,
  ariaLabel,
  onFocus,
  presets,
}: CurrencyInputProps) {
  const handleChange = (raw: string) => {
    const cleaned = raw.replace(/[^\d]/g, '');
    if (!cleaned) {
      onChange('');
      return;
    }
    const num = Number(cleaned);
    if (Number.isSafeInteger(num)) {
      onChange(formatCurrencyInputString(num, locale));
    }
  };

  return (
    <div>
      <span className="input-currency-wrap">
        <input
          type="text"
          inputMode="numeric"
          aria-label={ariaLabel}
          value={value}
          onFocus={onFocus}
          onChange={(e) => handleChange(e.target.value)}
        />
        <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>₫</span>
      </span>
      {presets && presets.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
          {presets.map((amt) => (
            <button
              key={amt}
              type="button"
              className="chip tabular"
              style={{ minHeight: 34, padding: '0 10px', fontSize: 12 }}
              onClick={() => {
                onFocus?.();
                onChange(formatCurrencyInputString(amt, locale));
              }}
            >
              {formatCurrencyInputString(amt, locale)} ₫
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
