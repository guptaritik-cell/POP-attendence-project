// Global colour rule for every percentage shown in the app.
//
//   < 50%         red
//   50% – < 80%   yellow
//   80% – 90%     amber
//   > 90% – 100%  green
//
// "Lower is better" metrics (Absent %, Leave %) are inverted: the rule is
// applied to (100 − value), so 5% absent is green and 60% absent is red.

export type PercentBand = "red" | "yellow" | "amber" | "green";

export const PERCENT_COLORS: Record<PercentBand, string> = {
  red:    "#f87171",
  yellow: "#facc15",
  amber:  "#f59e0b",
  green:  "#4ade80",
};

/** Excel (white background) variants of the same bands. */
export const PERCENT_COLORS_XLSX: Record<PercentBand, string> = {
  red:    "C62828",
  yellow: "B8A000",
  amber:  "E07B00",
  green:  "2E7D32",
};

export function percentBand(pct: number, opts: { invert?: boolean } = {}): PercentBand {
  const v = opts.invert ? 100 - pct : pct;
  if (v < 50) return "red";
  if (v < 80) return "yellow";
  if (v <= 90) return "amber";
  return "green";
}

export function percentColor(pct: number, opts: { invert?: boolean } = {}): string {
  return PERCENT_COLORS[percentBand(pct, opts)];
}

export const PERCENT_RULE_TEXT = "< 50% red · 50–79% yellow · 80–90% amber · > 90% green (Absent % / Leave % inverted)";
