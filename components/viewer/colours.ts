import { Color, type ColorRepresentation } from "three";

// The colour of a part the 3MF gives none: the 3D view's (parts.ts) and the parts list's swatch.
export const GREY = 0xc8ccd2;
export const GREY_HEX = "#c8ccd2";

/** The lightness (HSL, 0–1) the view draws a colour at least with. Black plastic drawn black is a flat silhouette: no light shades it. */
export const MIN_LIGHTNESS = 0.16;

/** The colour the 3D view draws for a filament's colour: the same hue and saturation, lifted to `min` (MIN_LIGHTNESS, more on a dark page:
 * --view-min-lightness) when it is darker. The swatches and the feedback keep the filament's own colour. */
export function forView(colour: ColorRepresentation, min = MIN_LIGHTNESS): Color {
  const c = new Color(colour);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (hsl.l < min) c.setHSL(hsl.h, hsl.s, min);
  return c;
}
