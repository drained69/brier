/** pm-AMM YES price from a decoded market account (P = Phi((y - x) / L), reserves accrued to now). */
export function capitalPhi(z: number) {
  // Abramowitz-Stegun erf approximation (|err| < 1.5e-7)
  const t = 1 / (1 + 0.3275911 * Math.abs(z / Math.SQRT2));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return 0.5 * (1 + Math.sign(z) * y);
}
type Num = { toString(base?: number): string };
/** BN/bigint/number -> number via hex (avoids relying on BN's base-10 path, which we've seen return "…NaN"). */
const toNum = (v: Num) => {
  if (typeof v === "number") return v;
  if (typeof v === "bigint") return Number(v);
  const h = v.toString(16);
  return h.startsWith("-") ? -Number(BigInt(`0x${h.slice(1)}`)) : Number(BigInt(`0x${h}`));
};
export function pmYesPrice(m: { reserveYes: Num; reserveNo: Num; lZero: Num; lastAccrualTs: Num; endTs: Num; resolved: boolean; winningSide: number }, now = Date.now() / 1000) {
  if (m.resolved) return m.winningSide === 1 ? 1 : 0;
  const x = toNum(m.reserveYes);
  const y = toNum(m.reserveNo);
  const lZero = toNum(m.lZero);
  const end = toNum(m.endTs);
  const last = toNum(m.lastAccrualTs);
  const lLast = lZero * Math.sqrt(Math.max(end - last, 1));
  if (!lLast) return 0.5;
  void now;
  return capitalPhi((y - x) / lLast);
}
