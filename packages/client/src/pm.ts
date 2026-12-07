/** pm-AMM YES price from a decoded market account (P = Phi((y - x) / L), reserves accrued to now). */
export function capitalPhi(z: number) {
  // Abramowitz-Stegun erf approximation (|err| < 1.5e-7)
  const t = 1 / (1 + 0.3275911 * Math.abs(z / Math.SQRT2));
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2);
  return 0.5 * (1 + Math.sign(z) * y);
}
type Num = { toString(): string };
export function pmYesPrice(m: { reserveYes: Num; reserveNo: Num; lZero: Num; lastAccrualTs: Num; endTs: Num; resolved: boolean; winningSide: number }, now = Date.now() / 1000) {
  if (m.resolved) return m.winningSide === 1 ? 1 : 0;
  const x = Number(m.reserveYes.toString());
  const y = Number(m.reserveNo.toString());
  const lZero = Number(m.lZero.toString());
  const end = Number(m.endTs.toString());
  const last = Number(m.lastAccrualTs.toString());
  const lLast = lZero * Math.sqrt(Math.max(end - last, 1));
  if (!lLast) return 0.5;
  void now;
  return capitalPhi((y - x) / lLast);
}
