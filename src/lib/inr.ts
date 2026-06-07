// GOALS PAGE TEST — added 2026-06-07
// New file on branch `admin-goals-test`. Delete to revert.
//
// Indian-numbering currency formatters used across the Goals page.

/** Full INR with Indian grouping: 45000000 -> "₹4,50,00,000". */
export function formatINR(n: number): string {
  const safe = Number.isFinite(n) ? Math.round(n) : 0;
  return "₹" + new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 }).format(safe);
}

/** Compact INR for tight spaces: 45000000 -> "₹4.5 Cr", 250000 -> "₹2.5 L". */
export function formatCompactINR(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  const abs = Math.abs(safe);
  if (abs >= 1e7) return "₹" + trim(safe / 1e7) + " Cr";
  if (abs >= 1e5) return "₹" + trim(safe / 1e5) + " L";
  if (abs >= 1e3) return "₹" + trim(safe / 1e3) + "K";
  return formatINR(safe);
}

function trim(v: number): string {
  // 4.50 -> "4.5", 4.00 -> "4"
  return v.toFixed(2).replace(/\.?0+$/, "");
}
