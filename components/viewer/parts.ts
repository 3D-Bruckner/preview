// The parts of the version's facts (backend/threemf) found in what three's ThreeMFLoader built. Its output follows the file: one child of
// the root per build item, in order; in an object made of components (a Bambu project's) one child per component, in order; a mesh
// object is a group of its meshes. So the facts' item list and component indices name each mesh's part, without a parser of our own.
// What no part claims (a modifier, a negative part, a support blocker) is dropped.
import { Box3, Loader, Mesh, MeshStandardMaterial, Vector3, type Material, type MeshPhongMaterial, type Object3D } from "three";
import type { Facts, FactsPart } from "@/backend/client";
import { forView, GREY } from "./colours";

export type PartMesh = { key: string; mesh: Mesh };

const matte = { roughness: 0.55, metalness: 0, flatShading: true } as const;

/** The loader's material as a matte plastic of its own, its colour (or vertex colours, or texture) kept; grey where the 3MF gives none. */
export function plastic(m: Material): MeshStandardMaterial {
  const from = m as MeshPhongMaterial;
  if (m.name === Loader.DEFAULT_MATERIAL_NAME && !from.vertexColors) return new MeshStandardMaterial({ color: GREY, ...matte, roughness: 0.6 });
  return new MeshStandardMaterial({
    name: from.name,
    color: forView(from.color),
    map: from.map ?? null,
    vertexColors: from.vertexColors,
    transparent: from.transparent,
    opacity: from.opacity,
    ...matte,
  });
}

/** The mesh's new material; the loader's is given back (disposing one a clone shares again is harmless). */
function material(m: Material, part: FactsPart | null, facts: Facts): MeshStandardMaterial {
  const colour = part?.slot ? facts.slots[part.slot - 1]?.color : null;
  const out = colour && !(m as MeshPhongMaterial).vertexColors ? new MeshStandardMaterial({ color: forView(colour), ...matte }) : plastic(m);
  m.dispose();
  return out;
}

/** Every mesh under `o`: a material of its own (a clone shares its original's), the part's name, a shadow. */
function dress(o: Object3D, part: FactsPart | null, facts: Facts, out: PartMesh[]): void {
  o.traverse((m) => {
    if (!(m instanceof Mesh)) return;
    m.material = Array.isArray(m.material) ? m.material.map((x: Material) => material(x, part, facts)) : material(m.material, part, facts);
    m.castShadow = true;
    if (part) {
      m.name = part.key;
      out.push({ key: part.key, mesh: m });
    }
  });
}

/**
 * Tags the loader's meshes with the facts' parts and gives them their filament's colour; drops what no part claims. Facts without parts
 * (a version not read yet) keep every mesh, untagged, in the loader's colours.
 */
export function tagParts(root: Object3D, facts: Facts): PartMesh[] {
  const out: PartMesh[] = [];
  if (facts.parts.length === 0) {
    dress(root, null, facts, out);
    return out;
  }
  const drop: Object3D[] = [];
  root.children.forEach((item, i) => {
    const parts = facts.parts.filter((p) => p.object === facts.items[i]);
    const whole = parts.find((p) => p.components === null);
    if (parts.length === 0) drop.push(item);
    else if (whole) dress(item, whole, facts, out);
    else
      item.children.forEach((component, j) => {
        const part = parts.find((p) => p.components?.includes(j));
        if (part) dress(component, part, facts, out);
        else drop.push(component);
      });
  });
  for (const o of drop) o.removeFromParent();
  return out;
}

/**
 * A Bambu project's plates moved close together: the file places them at the bed's spacing (five plates of an H2C span a metre), which
 * leaves the parts small in the view. Each plate's items keep their places on it; the plates are laid in rows (plate 1 at the back
 * left), a small gap apart. Runs on the loader's root before tagParts, while its children are still the build items in order, and before
 * it is turned Y-up (the file is Z-up, y to the back). Build items on no plate are laid out as one more.
 */
export function packPlates(root: Object3D, facts: Facts): void {
  if (facts.plates.length < 2) return;
  const groups: Object3D[][] = facts.plates.map(() => []);
  const loose: Object3D[] = [];
  root.children.forEach((item, i) => {
    const plate = facts.plates.findIndex((p) => p.objects.includes(facts.items[i] ?? ""));
    (plate >= 0 ? groups[plate]! : loose).push(item);
  });
  const sets = [...groups, loose].filter((g) => g.length > 0);
  if (sets.length < 2) return;
  root.updateMatrixWorld(true);
  const boxes = sets.map((g) => g.reduce((b, o) => b.expandByObject(o, true), new Box3()));
  const sizes = boxes.map((b) => b.getSize(new Vector3()));
  const gap = Math.max(...sizes.map((s) => Math.max(s.x, s.y))) * 0.1;
  const columns = Math.ceil(Math.sqrt(sets.length));
  let back = 0;
  for (let start = 0; start < sets.length; start += columns) {
    const row = sets.slice(start, start + columns).map((_, k) => start + k);
    const depth = Math.max(...row.map((k) => sizes[k]!.y));
    let x = 0;
    for (const k of row) {
      const centre = boxes[k]!.getCenter(new Vector3());
      const dx = x - boxes[k]!.min.x;
      const dy = -(back + depth / 2) - centre.y;
      for (const o of sets[k]!) {
        o.position.x += dx;
        o.position.y += dy;
      }
      x += sizes[k]!.x + gap;
    }
    back += depth + gap;
  }
}
