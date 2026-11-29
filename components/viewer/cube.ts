// The view cube's geometry, pure (no three, no DOM), for the cube over the view and for tests. The scene is the 3MF turned Y-up: x to the
// right, y up, z towards the viewer of the front. Each face of the cube is a 3 × 3 grid: the middle looks straight at that face, an edge
// cell from between two faces, a corner cell from between three (as a CAD program's view cube does).

export type Vec = readonly [number, number, number];
export type FaceName = "front" | "back" | "right" | "left" | "top" | "bottom";

export interface Face {
  name: FaceName;
  /** Out of the face, and the face's own right and up as its label reads, in scene axes. */
  normal: Vec;
  right: Vec;
  up: Vec;
  /** How CSS turns a face drawn towards the viewer to this side (before it is pushed out by half the cube). */
  css: string;
}

// CSS's y points down where the scene's points up; the rotations below are worked out for that (rotateX(90deg) turns a face's out to
// CSS -y, the scene's up).
export const FACES: readonly Face[] = [
  { name: "front", normal: [0, 0, 1], right: [1, 0, 0], up: [0, 1, 0], css: "rotateY(0deg)" },
  { name: "right", normal: [1, 0, 0], right: [0, 0, -1], up: [0, 1, 0], css: "rotateY(90deg)" },
  { name: "back", normal: [0, 0, -1], right: [-1, 0, 0], up: [0, 1, 0], css: "rotateY(180deg)" },
  { name: "left", normal: [-1, 0, 0], right: [0, 0, 1], up: [0, 1, 0], css: "rotateY(-90deg)" },
  { name: "top", normal: [0, 1, 0], right: [1, 0, 0], up: [0, 0, -1], css: "rotateX(90deg)" },
  { name: "bottom", normal: [0, -1, 0], right: [1, 0, 0], up: [0, 0, 1], css: "rotateX(-90deg)" },
];

/** The cells of a face, row by row from its top: column (-1 left, 0, 1 right) and row (1 top, 0, -1 bottom). */
export const CELLS: readonly (readonly [number, number])[] = [1, 0, -1].flatMap((row) => [-1, 0, 1].map((col) => [col, row] as const));

/**
 * Where the camera looks from for a face's cell: a unit vector from what is shown to the camera. Straight down or up is nudged a hair
 * towards the front, so the orbit keeps its heading (it can't tell where "front" is when looking along its own up).
 */
export function cellDirection(face: Face, col: number, row: number): Vec {
  const v = [0, 1, 2].map((i) => face.normal[i]! + col * face.right[i]! + row * face.up[i]!);
  if (Math.abs(v[0]!) < 1e-9 && Math.abs(v[2]!) < 1e-9) v[2] = 1e-4;
  const l = Math.hypot(...v);
  return [v[0]! / l, v[1]! / l, v[2]! / l];
}

/**
 * The cube's CSS transform for a camera: `inverse` is the camera's world inverse (three's matrixWorldInverse.elements, column-major), so
 * the cube shows the side the camera looks at. Its rotation only, with CSS's y flipped both ways.
 */
export function cubeTransform(inverse: ArrayLike<number>): string {
  const s = [1, -1, 1];
  const out: number[] = [];
  for (let col = 0; col < 4; col++)
    for (let row = 0; row < 4; row++) out.push(col < 3 && row < 3 ? round(s[row]! * inverse[col * 4 + row]! * s[col]!) : col === row ? 1 : 0);
  return `matrix3d(${out.join(",")})`;
}

const round = (n: number) => Math.round(n * 1e5) / 1e5 || 0;
