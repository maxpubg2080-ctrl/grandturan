export interface FxRateInfo {
  pair: 'USD/UZS';
  rate: number;
  diff: number;
  date: string;
  source: 'CBU' | 'ER-API' | 'cache' | 'fallback';
  updatedAt: string;
}

export function fmtRateNumber(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '—';
  const rounded = Math.round(value);
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function fmtUzsFromUsd(usd: number, rate: number): string {
  if (!Number.isFinite(usd) || !Number.isFinite(rate) || rate <= 0) return "0 so'm";
  return `${fmtRateNumber(usd * rate)} so'm`;
}

export function fmtUsdFromUzs(uzs: number, rate: number): string {
  if (!Number.isFinite(uzs) || !Number.isFinite(rate) || rate <= 0) return '$0';
  const val = uzs / rate;
  if (Math.abs(val) >= 100) {
    return `$${fmtRateNumber(val)}`;
  }
  return `$${val.toFixed(2)}`;
}

export function convertDealAmount(amount: number, fromCurrency: string, rate: number): string {
  if (!Number.isFinite(amount) || !Number.isFinite(rate) || rate <= 0) return '';
  if ((fromCurrency || 'USD').toUpperCase() === 'UZS') {
    return fmtUsdFromUzs(amount, rate);
  }
  return fmtUzsFromUsd(amount, rate);
}

export function computeDealsSummary(
  deals: Array<{
    odam?: number;
    xarajat?: number;
    summa?: number;
    foyda?: number;
    valyuta?: string;
    qarz?: number;
  }>
): {
  count: number;
  passengers: number;
  profitByCurrency: Record<string, number>;
  bruttoByCurrency: Record<string, number>;
  nettoByCurrency: Record<string, number>;
  debtByCurrency: Record<string, number>;
  unpaidCount: number;
} {
  const profitByCurrency: Record<string, number> = {};
  const bruttoByCurrency: Record<string, number> = {};
  const nettoByCurrency: Record<string, number> = {};
  const debtByCurrency: Record<string, number> = {};
  let passengers = 0;
  let unpaidCount = 0;

  for (const d of deals) {
    const cur = (d.valyuta || 'USD').toUpperCase();
    const netto = Number(d.xarajat || 0);
    const brutto = Number(d.summa || 0);
    const foyda = d.foyda !== undefined ? Number(d.foyda) : brutto - netto;
    const debt = Number(d.qarz || 0);

    passengers += Math.max(1, Number(d.odam || 1));
    profitByCurrency[cur] = (profitByCurrency[cur] || 0) + foyda;
    bruttoByCurrency[cur] = (bruttoByCurrency[cur] || 0) + brutto;
    nettoByCurrency[cur] = (nettoByCurrency[cur] || 0) + netto;
    if (debt > 0) {
      unpaidCount += 1;
      debtByCurrency[cur] = (debtByCurrency[cur] || 0) + debt;
    }
  }

  return {
    count: deals.length,
    passengers,
    profitByCurrency,
    bruttoByCurrency,
    nettoByCurrency,
    debtByCurrency,
    unpaidCount,
  };
}
