import { Matrix4, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { cellDirection, CELLS, cubeTransform, FACES } from "./cube";

const face = (name: string) => FACES.find((f) => f.name === name)!;
const close = (a: readonly number[], b: readonly number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 3));

describe("view cube", () => {
  it("looks straight at a side from its middle, nudging straight down off the orbit's axis", () => {
    close(cellDirection(face("front"), 0, 0), [0, 0, 1]);
    close(cellDirection(face("right"), 0, 0), [1, 0, 0]);
    const top = cellDirection(face("top"), 0, 0);
    expect(top[1]).toBeGreaterThan(0.999);
    expect(top[2]).toBeGreaterThan(0);
  });

  it("gives an edge or a corner the same direction from every side that shares it", () => {
    const s = Math.SQRT1_2;
    // The front's top edge is the top's bottom edge.
    close(cellDirection(face("front"), 0, 1), [0, s, s]);
    close(cellDirection(face("top"), 0, -1), [0, s, s]);
    // The front-right-top corner, from the front, the right and the top.
    const c = 1 / Math.sqrt(3);
    close(cellDirection(face("front"), 1, 1), [c, c, c]);
    close(cellDirection(face("right"), -1, 1), [c, c, c]);
    close(cellDirection(face("top"), 1, -1), [c, c, c]);
    expect(CELLS).toHaveLength(9);
  });

  it("turns the cube with the camera: from the front it shows the front, from the right its right side faces the viewer", () => {
    expect(cubeTransform(new Matrix4().elements)).toBe("matrix3d(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)");
    const camera = new PerspectiveCamera();
    camera.position.set(10, 0, 0);
    camera.lookAt(new Vector3());
    camera.updateMatrixWorld();
    const m = cubeTransform(camera.matrixWorldInverse.elements).slice(9, -1).split(",").map(Number);
    // The right side's out (scene +x, CSS +x) ends up towards the viewer (CSS +z).
    const out = [m[0]!, m[1]!, m[2]!];
    close(out, [0, 0, 1]);
  });
});
