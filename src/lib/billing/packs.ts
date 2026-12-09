/**
 * Credit packs. PRICES BELOW ARE PLACEHOLDERS. Set the real ones with CREDIT_PACKS (JSON) once real session costs are
 * measured (spec s10). Example: [{"id":"s","credits":50,"amountMinor":2500,"label":"50 credits"}]
 * amountMinor is in the smallest unit of CREDIT_CURRENCY (cents for USD).
 */
export type Pack = { id: string; credits: number; amountMinor: number; label: string };

const DEFAULTS: Pack[] = [
  { id: "starter", credits: 50, amountMinor: 2500, label: "50 credits" },
  { id: "standard", credits: 150, amountMinor: 6500, label: "150 credits" },
  { id: "practice", credits: 400, amountMinor: 15000, label: "400 credits" },
];

export const currency = () => (process.env.CREDIT_CURRENCY ?? "USD").toUpperCase();

export function packs(): Pack[] {
  const raw = process.env.CREDIT_PACKS;
  if (!raw) return DEFAULTS;
  try {
    const list = JSON.parse(raw) as Pack[];
    const ok = Array.isArray(list) && list.length > 0 && list.every((p) => p.id && Number.isInteger(p.credits) && p.credits > 0 && Number.isInteger(p.amountMinor) && p.amountMinor > 0);
    return ok ? list : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

export const getPack = (id: string) => packs().find((p) => p.id === id);
export const formatMoney = (minor: number, cur = currency()) => `${(minor / 100).toFixed(2)} ${cur}`;
