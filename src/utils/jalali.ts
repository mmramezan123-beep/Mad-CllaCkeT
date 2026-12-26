import { toJalaali } from 'jalaali-js';

const PERSIAN_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

const PERSIAN_WEEKDAYS = [
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
  'شنبه',
];

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

/**
 * Converts an ISO date string (YYYY-MM-DD or full ISO) or Date into formatted Jalali date.
 * Example: "۱۴۰۵/۰۸/۳۰" or "سه‌شنبه ۳۰ آبان ۱۴۰۵"
 */
export function formatJalaliDate(
  dateInput: string | Date | number | null | undefined,
  mode: 'numeric' | 'long' | 'short' = 'numeric'
): string {
  if (!dateInput) return '—';
  const date = typeof dateInput === 'string' || typeof dateInput === 'number'
    ? new Date(dateInput)
    : dateInput;
  if (Number.isNaN(date.getTime())) return String(dateInput);

  const { jy, jm, jd } = toJalaali(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate()
  );

  if (mode === 'long') {
    const weekday = PERSIAN_WEEKDAYS[date.getDay()];
    return `${weekday} ${toPersianDigits(jd)} ${PERSIAN_MONTHS[jm - 1]} ${toPersianDigits(jy)}`;
  }

  if (mode === 'short') {
    return `${toPersianDigits(jd)} ${PERSIAN_MONTHS[jm - 1]}`;
  }

  const mm = String(jm).padStart(2, '0');
  const dd = String(jd).padStart(2, '0');
  return toPersianDigits(`${jy}/${mm}/${dd}`);
}

export function formatJalaliShort(
  dateInput: string | Date | number | null | undefined
): string {
  return formatJalaliDate(dateInput, 'short');
}

export function formatJalaliTime(dateInput: string | Date | number | null | undefined): string {
  if (!dateInput) return '—';
  const date = typeof dateInput === 'string' || typeof dateInput === 'number'
    ? new Date(dateInput)
    : dateInput;
  if (Number.isNaN(date.getTime())) return '—';
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return toPersianDigits(`${hh}:${mm}`);
}

/**
 * Formats an integer amount in Iranian Toman with comma separators.
 * Compact mode outputs "۴۸۰ میلیون تومان" or "۱.۲ میلیارد تومان".
 */
export function formatToman(amount: number, compact = false): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const sign = safe < 0 ? '−' : '';
  const abs = Math.abs(safe);

  if (compact) {
    if (abs >= 1_000_000_000) {
      const val = (abs / 1_000_000_000).toFixed(2).replace(/\.00$/, '');
      return `${sign}${toPersianDigits(val)} میلیارد تومان`;
    }
    if (abs >= 1_000_000) {
      const val = (abs / 1_000_000).toFixed(1).replace(/\.0$/, '');
      return `${sign}${toPersianDigits(val)} میلیون تومان`;
    }
  }

  const formatted = abs.toLocaleString('en-US');
  return `${sign}${toPersianDigits(formatted)} تومان`;
}

/**
 * Formats film script pages in standard 1/8th page increments (e.g., 26 eighths => "۳ ۲/۸ صفحه").
 */
export function formatScriptEighths(totalEighths: number): string {
  const sign = totalEighths < 0 ? '−' : '';
  const abs = Math.abs(Math.round(totalEighths));
  const whole = Math.floor(abs / 8);
  const rem = abs % 8;
  if (whole === 0 && rem === 0) return '۰ صفحه';
  if (whole === 0) return `${sign}${toPersianDigits(rem)}/۸ صفحه`;
  if (rem === 0) return `${sign}${toPersianDigits(whole)} صفحه`;
  return `${sign}${toPersianDigits(whole)} و ${toPersianDigits(rem)}/۸ صفحه`;
}

export function addDaysIso(baseIso: string, deltaDays: number): string {
  const d = new Date(baseIso);
  d.setDate(d.getDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}
