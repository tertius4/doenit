/**
 * A list's look: an icon from a fixed set and one of eight colours. Pure, so tests/list-style.test.js can run it.
 * The ids are stored on the list; each icon is drawn by the `list-<id>` symbol in static/icons.svg and each colour is
 * the CSS variable `--color-list-<id>` in app.css. Unknown ids (from a newer version) are shown as no icon / grey.
 */

export const LIST_ICONS = [
  "huis",
  "werk",
  "inkopies",
  "kos",
  "gesondheid",
  "geld",
  "reis",
  "tuin",
  "motor",
  "boek",
  "kinders",
  "troeteldier",
  "sport",
  "gereedskap",
  "geskenk",
  "skool",
  "musiek",
  "kamera",
  "kalender",
  "ster",
  "idee",
  "hart",
  "wereld",
  "vlag",
] as const;

export const LIST_COLORS = ["blou", "oranje", "groen", "geel", "pers", "pienk", "rooi", "grys"] as const;

export type ListIcon = (typeof LIST_ICONS)[number];
export type ListColor = (typeof LIST_COLORS)[number];

export const DEFAULT_LIST_COLOR: ListColor = "grys";

export function cleanIcon(icon: unknown): ListIcon | null {
  return LIST_ICONS.includes(icon as ListIcon) ? (icon as ListIcon) : null;
}

export function cleanColor(color: unknown): ListColor | null {
  return LIST_COLORS.includes(color as ListColor) ? (color as ListColor) : null;
}

/** The sprite symbol for a list's icon, or null when the badge shows a letter. */
export function iconSymbol(icon: unknown): string | null {
  const clean = cleanIcon(icon);
  return clean ? `list-${clean}` : null;
}

/** The CSS colour for a list: its own, or grey. */
export function colorVar(color: unknown): string {
  return `var(--color-list-${cleanColor(color) ?? DEFAULT_LIST_COLOR})`;
}

/** The letter a list without an icon shows: the first letter or digit of its name. */
export function listLetter(name: string | null | undefined): string {
  const match = (name ?? "").match(/[\p{L}\p{N}]/u);
  return match ? match[0].toLocaleUpperCase() : "?";
}
