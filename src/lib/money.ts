// Amounts are stored in cents and shown with the language's separator: « 185,00 € » / "€185.00"
import { locale } from '../i18n/tr';

const money = (cents: number, digits: number) => (cents / 100).toLocaleString(locale(), {
  style: 'currency', currency: 'EUR', minimumFractionDigits: digits, maximumFractionDigits: digits,
});

export const euros = (cents: number) => money(cents, 2);

/** For cards and lists: cents only when there are some (« 185 € », « 12,50 € ») */
export const shortEuros = (cents: number) => money(cents, cents % 100 === 0 ? 0 : 2);

/** The number alone, for sentences that already carry the € sign */
export const decimalAmount = (cents: number) =>
  (cents / 100).toLocaleString(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 });
