/** Which 3D design fits a room type, read from its beds. A layout with no design keeps the line drawing, so no bed is ever drawn that is not there. */
export type Design = "double" | "twin" | "family" | "suite";
export function roomDesign(beds: string | null | undefined, size?: string | number | null): Design | null {
  const n = { big: 0, small: 0 };
  for (const [, c, k] of (beds ?? "").toLowerCase().matchAll(/(\d+)\s+(king|queen|double|twin|single)/g)) n[k === "single" || k === "twin" ? "small" : "big"] += Number(c);
  if (n.big === 1 && !n.small) return Number(size) >= 35 ? "suite" : "double";
  if (!n.big && n.small === 2) return "twin";
  if (n.big === 1 && n.small === 2) return "family";
  return null;
}
export const designPicture = (d: Design, when: "day" | "night") => `/design/${d}-${when}.webp`;
export const designTurn = (d: Design, when: "day" | "night") => `/design/${d}-${when}-360.webp`;
