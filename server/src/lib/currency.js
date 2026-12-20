// Multi-currency — all prices are stored in INR and converted for display/payment.
import { Currency } from '../models/index.js';
import { loadSettings, saveSetting } from './settings.js';

const ORDER = ['USD', 'GBP', 'EUR', 'CAD', 'AUD', 'INR'];
let cache = null;
let cacheAt = 0;

export async function getCurrencies(force = false) {
  if (!force && cache && Date.now() - cacheAt < 60_000) return cache;
  const rows = await Currency.find({ is_active: true }).lean();
  rows.sort((a, b) => {
    if ((a.sort_order || 0) !== (b.sort_order || 0)) return (a.sort_order || 0) - (b.sort_order || 0);
    const ia = ORDER.indexOf(a.code), ib = ORDER.indexOf(b.code);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.code.localeCompare(b.code);
  });
  const list = {};
  for (const c of rows) list[c.code] = { code: c.code, symbol: c.symbol, name: c.name, rate: c.rate, stripe_ok: c.stripe_ok, ...formatOptions(c) };
  if (!Object.keys(list).length) list.INR = { code: 'INR', symbol: '₹', name: 'Indian Rupee', rate: 1, stripe_ok: true };
  cache = list;
  cacheAt = Date.now();
  return list;
}

export function invalidateCurrencies() { cache = null; }

/** The visitor's currency: session → cookie → shop default. */
export async function getActiveCurrency(req) {
  const all = await getCurrencies();
  const s = await loadSettings();
  let code = req?.session?.currency || req?.cookies?.arena_currency || s.active_currency || 'USD';
  if (!all[code]) code = s.active_currency;
  return all[code] || Object.values(all)[0];
}

/**
 * The display format of a currency, with the shop defaults filled in
 * (INR: no decimals; AED: symbol after the amount; others: symbol before, 2 decimals, 1,234.56).
 * The same rules are used in the browser (client/src/lib/format.js).
 */
export function formatOptions(c = {}) {
  const code = c.code || 'INR';
  const pick = (v, d) => (v === null || v === undefined ? d : v);
  return {
    decimals: Math.max(0, Math.min(3, Number(pick(c.decimals, code === 'INR' ? 0 : 2)))),
    symbol_position: pick(c.symbol_position, code === 'AED' ? 'after' : 'before'),
    symbol_space: !!pick(c.symbol_space, code === 'AED'),
    thousands_sep: pick(c.thousands_sep, ','),
    decimal_sep: pick(c.decimal_sep, '.'),
    grouping: pick(c.grouping, 'standard'),
    show_code: !!c.show_code,
  };
}

export function decimals(code, cur) { return cur ? formatOptions(cur).decimals : (code === 'INR' ? 0 : 2); }

export function convertAmount(inr, cur) {
  const d = formatOptions(cur).decimals;
  const f = 10 ** d;
  return Math.round(Number(inr) * Number(cur.rate) * f) / f;
}

/** 1234567.5 → "1,234,567.50" (or "12,34,567.50" / "1.234.567,50" …) using the currency's format. */
export function formatNumber(amount, cur) {
  const o = formatOptions(cur);
  const neg = Number(amount) < 0;
  const [int, frac] = Math.abs(Number(amount) || 0).toFixed(o.decimals).split('.');
  let grouped;
  if (o.grouping === 'indian' && int.length > 3) {
    const head = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, o.thousands_sep);
    grouped = head + o.thousands_sep + int.slice(-3);
  } else grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, o.thousands_sep);
  return (neg ? '-' : '') + grouped + (frac ? o.decimal_sep + frac : '');
}

/** A number already in the currency, with its symbol (and code) as configured. */
export function formatAmount(amount, cur) {
  const o = formatOptions(cur);
  const n = formatNumber(amount, cur);
  const sp = o.symbol_space ? ' ' : '';
  const s = o.symbol_position === 'after' ? `${n}${sp}${cur.symbol}` : `${cur.symbol}${sp}${n}`;
  return o.show_code ? `${s} ${cur.code}` : s;
}

/** An INR price shown in the visitor's currency. */
export function formatPrice(inr, cur) { return formatAmount(convertAmount(inr, cur), cur); }

export async function formatInCurrency(amount, code) {
  const all = await getCurrencies();
  const cur = all[code] || (await Currency.findOne({ code }).lean()) || { code, symbol: code + ' ' };
  return formatAmount(amount, cur);
}

export function formatINR(amount) { return '₹' + Math.round(Number(amount) || 0).toLocaleString('en-US'); }

/** Currencies PayPal accepts for cross-border payments (INR → USD). */
export async function paypalCurrency(cur) {
  const ok = ['USD', 'GBP', 'EUR', 'CAD', 'AUD', 'SGD'];
  if (ok.includes(cur.code)) return cur;
  const all = await getCurrencies();
  return all.USD || cur;
}

/** Refresh rates once a day from a free API when Admin → Settings → "Update rates automatically" is on. */
export async function maybeUpdateRates(force = false) {
  const s = await loadSettings();
  if (!force && s.rates_auto_update !== '1') return null;
  if (!force && s.rates_updated_at && Date.parse(s.rates_updated_at) > Date.now() - 86_400_000) return null;
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/INR', { signal: AbortSignal.timeout(6000) });
    const data = await r.json();
    if (!data?.rates) return 'Could not reach the exchange-rate service.';
    const all = await getCurrencies(true);
    for (const code of Object.keys(all)) {
      if (code !== 'INR' && data.rates[code]) await Currency.updateOne({ code }, { rate: Math.round(data.rates[code] * 1e6) / 1e6 });
    }
    await saveSetting('rates_updated_at', new Date().toISOString());
    invalidateCurrencies();
    return 'ok';
  } catch {
    return 'Could not reach the exchange-rate service.';
  }
}
