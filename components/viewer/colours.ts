import { Color, type ColorRepresentation } from "three";

// The colour of a part the 3MF gives none: the 3D view's (parts.ts) and the parts list's swatch.
export const GREY = 0xc8ccd2;
export const GREY_HEX = "#c8ccd2";

/** The lightness (HSL, 0–1) the view draws a colour at least with. Black plastic drawn black is a flat silhouette: no light shades it. */
export const MIN_LIGHTNESS = 0.16;

/** The colour the 3D view draws for a filament's colour: the same hue and saturation, lifted to MIN_LIGHTNESS when it is darker. The
 * swatches and the feedback keep the filament's own colour. */
export function forView(colour: ColorRepresentation): Color {
  const c = new Color(colour);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (hsl.l < MIN_LIGHTNESS) c.setHSL(hsl.h, hsl.s, MIN_LIGHTNESS);
  return c;
}
