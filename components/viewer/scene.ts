// The 3D view's scene, in the browser only: ModelViewer imports this module (and three with it) lazily, once the page runs, so a page
// without a model never loads it. A 3MF from OpenSCAD or a slicer is Z-up and in millimetres; it is turned Y-up, set on the ground and
// framed by its box swept around, so its units don't matter. Each mesh is tagged with its part of the version's facts and coloured by its
// filament (parts.ts); a part the facts give no colour keeps the loader's (basematerials, colorgroups), else a neutral light grey. Nothing here needs eval, a worker or a blob: URL, so the page's CSP
// has nothing to allow.
import {
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  NeutralToneMapping,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  Sphere,
  Spherical,
  Vector3,
  VSMShadowMap,
  WebGLRenderer,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { ThreeMFLoader } from "three/addons/loaders/3MFLoader.js";
import type { Facts } from "@/backend/client";
import { forView, MIN_LIGHTNESS } from "./colours";
import { cubeTransform, type Vec } from "./cube";
import { packPlates, tagParts, type PartMesh } from "./parts";

/** The room left around what is framed: 1 would touch the view's edges. */
const ROOM = 1.3;

/** The direction the view opens with and fit goes back to: from the front, a little from the right and above. */
const ISO = new Vector3(0.8, 0.65, 1.4).normalize();
/** Width, depth and height in mm, in the 3MF's axes (x, y, z; z up). */
export type Size = { x: number; y: number; z: number };
const MOVE_MS = 300;

export interface View {
  /** Iso, framing what is shown (the focused parts, or the whole model). */
  fit(): void;
  /** Looks from that direction (a unit vector from what is shown to the camera, in the scene's axes: y up, z to the front) at what is
   * shown; stops the turntable. */
  setCamera(dir: Vec): void;
  /** Orthographic (parallel lines stay parallel, sizes don't shrink with distance) or perspective; the view keeps its framing. */
  setOrthographic(on: boolean): void;
  /** Shows only these parts, framed (null or none: everything, framed). */
  focus(keys: ReadonlySet<string> | null): void;
  /** Hides these parts (every placement); the framing stays. */
  setHidden(keys: ReadonlySet<string>): void;
  /** The page's look changed (a theme switch): lift the filaments to this lightness and light parts up in this accent. */
  setLook(look: { minLightness?: number; accent?: string }): void;
  /** Lights that part up in the accent (null: none). */
  highlight(key: string | null): void;
  /** Paints that part (every placement) in a filament's colour, #rrggbb; null: the file's own colour again. */
  setColour(key: string, hex: string | null): void;
  /** What is shown, measured. */
  size(): Size;
  /** The model's meshes, each named by its part's key ("" when the facts have no parts). */
  meshes(): readonly Mesh[];
  /** Turn the turntable on or off (off for good once the visitor has moved the view, or once it has made its partial turn). */
  setAutoRotate(on: boolean): void;
  /** Handle a key on the focused view: arrows turn it, + and − zoom. True if the key was the view's. */
  key(key: string): boolean;
  dispose(): void;
}

const FOV = 30;
/**
 * The turntable: about 45 degrees in 4.5 seconds, then still. It starts by itself, so it must stop by itself within 5 seconds (WCAG
 * 2.2.2). OrbitControls' speed s turns 6·s degrees a second when given the frame's time.
 */
const TURNTABLE_SPEED = 1.65;
export const TURNTABLE_SECONDS = 4.5;
/** A download that receives nothing for this long is given up, so the view shows its error instead of loading forever. */
export const STALL_MS = 30_000;
const KEY_TURN = Math.PI / 12;
const BLACK = new Color(0x000000);

/**
 * The 3MF's bytes, reporting how much has arrived (0..1, or null while the size is unknown). Throws when `signal` aborts, and when nothing
 * arrives (no answer, or no next chunk) for `stallMs`.
 */
export async function fetchModel(src: string, signal: AbortSignal, onProgress: (share: number | null) => void, stallMs = STALL_MS): Promise<ArrayBuffer> {
  const stop = new AbortController();
  const onAbort = () => stop.abort(signal.reason);
  signal.addEventListener("abort", onAbort);
  if (signal.aborted) onAbort();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const arm = () => {
    clearTimeout(timer);
    timer = setTimeout(() => stop.abort(new Error("3MF download stalled")), stallMs);
  };
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  try {
    arm();
    const res = await fetch(src, { signal: stop.signal });
    if (!res.ok || !res.body) throw new Error(`3MF answered ${res.status}`);
    const total = Number(res.headers.get("content-length")) || 0;
    const reader = res.body.getReader();
    for (;;) {
      arm();
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      loaded += value.byteLength;
      onProgress(total ? Math.min(loaded / total, 1) : null);
    }
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", onAbort);
  }
  const bytes = new Uint8Array(loaded);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.byteLength;
  }
  return bytes.buffer;
}

/** The 3MF as three objects, its meshes tagged with the facts' parts (parts.ts), turned Y-up; throws if it is no 3MF or holds no mesh. */
function parse(data: ArrayBuffer, facts: Facts): { model: Object3D; parts: PartMesh[] } {
  const model = new ThreeMFLoader().parse(data);
  if (!model) throw new Error("3MF holds no mesh");
  packPlates(model, facts);
  const parts = tagParts(model, facts);
  let meshes = 0;
  model.traverse((o) => void (o instanceof Mesh && meshes++));
  if (meshes === 0) throw new Error("3MF holds no mesh");
  model.rotation.x = -Math.PI / 2;
  return { model, parts };
}

/** Opens the view in `mount` (a canvas filling it): the model on a soft ground shadow, framed, turnable by touch, mouse and keyboard. */
export interface ViewOptions {
  /** Whether the turntable starts (not for a visitor who turned motion off). */
  autoRotate: boolean;
  onFirstFrame: () => void;
  /** The turntable started or stopped. */
  onRotating: (on: boolean) => void;
  /** Drawing failed (the loop is stopped). */
  onError: (error: unknown) => void;
  /** Whether camera moves glide (not for a visitor who turned motion off). Default true. */
  animate?: boolean;
  /** The highlight's colour (the page's accent). */
  accent?: string;
  /** What is shown changed size (at the start, and after focus and setHidden). */
  onSize?: (size: Size) => void;
  /** The least lightness to draw a filament at (forView); more on a dark page. Default MIN_LIGHTNESS. */
  minLightness?: number;
  /** Each part's volume (by its key, in the file's units cubed: only the ratios count), once, after the model is read: the Druck card shares a slot's grams by it. */
  onVolumes?: (volumes: ReadonlyMap<string, number>) => void;
  /** The visitor turned or zoomed the view themselves (the toolbar's direction no longer holds). */
  onUserMove?: () => void;
  /** The view cube's CSS transform (cube.ts), each time the camera turned. */
  onOrient?: (transform: string) => void;
}

export function openView(mount: HTMLElement, data: ArrayBuffer, facts: Facts, options: ViewOptions): View {
  const { model, parts } = parse(data, facts);
  const animate = options.animate ?? true;
  const scene = new Scene();

  // On the ground (y = 0), centred over the origin.
  model.updateMatrixWorld(true);
  const box = new Box3().setFromObject(model);
  const centre = box.getCenter(new Vector3());
  model.position.set(-centre.x, -box.min.y, -centre.z);
  model.updateMatrixWorld(true);
  const sphere = new Box3().setFromObject(model).getBoundingSphere(new Sphere());
  const r = Math.max(sphere.radius, 1e-3);
  scene.add(model);

  scene.add(new HemisphereLight(0xffffff, 0xb4b9c2, 1.5));
  const sun = new DirectionalLight(0xffffff, 2.2);
  sun.position.copy(sphere.center).add(new Vector3(-r * 1.4, r * 4, r * 1.2));
  sun.target.position.copy(sphere.center);
  sun.castShadow = true;
  // Wider than the ground (±3r, below): where the shadow camera ends, VSM darkens the ground a little, which shows as a faint line across
  // the view when that end lies on the ground. Seen slanted from the sun, ±4r covers more than ±3r on the ground.
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 12;
  sun.shadow.blurSamples = 16;
  Object.assign(sun.shadow.camera, { left: -r * 4, right: r * 4, top: r * 4, bottom: -r * 4, near: r * 0.1, far: r * 10 });
  scene.add(sun, sun.target);
  const fill = new DirectionalLight(0xffffff, 0.6);
  fill.position.copy(sphere.center).add(new Vector3(r * 2, r, -r * 1.5));
  scene.add(fill);

  // Only where a shadow can fall: the ShadowMaterial draws nothing elsewhere, and its edge must stay inside the shadow camera (above).
  const ground = new Mesh(new PlaneGeometry(r * 6, r * 6), new ShadowMaterial({ opacity: 0.18 }));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  // VSM, so the shadow's edge can be blurred (shadow.radius): a soft shadow, not a hard cut-out.
  renderer.shadowMap.type = VSMShadowMap;
  // Only the camera ever moves: the shadow is drawn once, not every frame.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const canvas = renderer.domElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  mount.appendChild(canvas);

  // Framed from the front, a little from the right and above; far enough that it fits both angles with room
  // around it (and the reset button clear of it). The sun is front-left, so the shadow falls back-right, where the camera sees it.
  const aspect = mount.clientWidth / Math.max(mount.clientHeight, 1) || 1;
  const perspective = new PerspectiveCamera(FOV, aspect, r / 100, r * 100);
  // Orthographic: its frustum is what the perspective camera sees at the target's distance (syncOrthographic), so switching keeps the
  // model's size on screen; zooming changes its zoom, not its distance.
  const orthographic = new OrthographicCamera(-1, 1, 1, -1, r / 100, r * 100);
  let camera: PerspectiveCamera | OrthographicCamera = perspective;
  const vertical = (FOV * Math.PI) / 360;
  /**
   * How far the camera stands towards `dir` for what is in `b` to fit both angles, with room around it, however it is turned about the
   * vertical axis (the turntable): the box swept around, not its sphere, which leaves a flat, wide model small.
   */
  const standOff = (b: Box3, dir: Vector3) => {
    const size = b.getSize(new Vector3());
    const across = Math.hypot(size.x, size.z) / 2;
    const right = new Vector3().crossVectors(new Vector3(0, 1, 0), dir);
    // Straight from above or below: any direction across will do.
    if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
    right.normalize();
    const up = new Vector3().crossVectors(dir, right);
    const tanV = Math.tan(vertical) / ROOM;
    const tanH = tanV * perspective.aspect;
    let far = 0;
    for (let k = 0; k < 32; k++) {
      const a = (k * Math.PI) / 16;
      for (const y of [-size.y / 2, size.y / 2]) {
        const p = new Vector3(Math.cos(a) * across, y, Math.sin(a) * across);
        far = Math.max(far, p.dot(dir) + Math.max(Math.abs(p.dot(right)) / tanH, Math.abs(p.dot(up)) / tanV));
      }
    }
    return Math.max(far, 1e-3);
  };
  const distance = standOff(new Box3().setFromObject(model, true), ISO);
  camera.position.copy(sphere.center).add(ISO.clone().multiplyScalar(distance));

  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(sphere.center);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.minDistance = r * 1.2;
  controls.maxDistance = distance * 3;
  // The orthographic camera zooms instead of coming closer: as far out and in as the perspective one goes.
  controls.minZoom = 1 / 3;
  controls.maxZoom = distance / (r * 1.2);
  controls.autoRotate = options.autoRotate;
  controls.autoRotateSpeed = TURNTABLE_SPEED;
  controls.update(0);

  let moved = false;
  let dirty = true;
  let first = true;
  let spun = 0;
  let last: number | undefined;
  const rotate = (on: boolean) => {
    if (controls.autoRotate === on) return;
    controls.autoRotate = on;
    options.onRotating(on);
  };
  const takeOver = () => {
    moved = true;
    rotate(false);
  };
  controls.addEventListener("change", () => (dirty = true));
  controls.addEventListener("start", () => {
    takeOver();
    options.onUserMove?.();
  });

  const resize = () => {
    const w = mount.clientWidth;
    const h = mount.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    perspective.aspect = w / h;
    perspective.updateProjectionMatrix();
    dirty = true;
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(mount);

  const meshes: Mesh[] = [];
  model.traverse((o) => void (o instanceof Mesh && meshes.push(o)));
  let min = options.minLightness ?? MIN_LIGHTNESS;
  const materials = (m: Mesh) => [m.material].flat() as MeshStandardMaterial[];
  // parts.ts lifted the colours to MIN_LIGHTNESS; a dark page asks for more. Each plain colour is kept as it came (`base`), and a picked
  // one as picked (`pick`), so a theme switch lifts from those again, up or down.
  for (const m of meshes) for (const mat of materials(m)) if (!mat.map && !mat.vertexColors) mat.userData.base = mat.color.getHex();
  const lift = (mat: MeshStandardMaterial) => {
    const from = (mat.userData.pick as string | undefined) ?? (mat.userData.base as number | undefined);
    if (from !== undefined) mat.color.copy(forView(from, min));
  };
  for (const m of meshes) for (const mat of materials(m)) lift(mat);
  if (options.onVolumes) {
    const volumes = new Map<string, number>();
    for (const m of meshes) if (m.name) volumes.set(m.name, (volumes.get(m.name) ?? 0) + volumeOf(m));
    options.onVolumes(volumes);
  }
  const keyed = (keys: ReadonlySet<string>) => parts.filter((p) => keys.has(p.key)).map((p) => p.mesh);
  let focused: ReadonlySet<string> | null = null;
  let hidden: ReadonlySet<string> = new Set();
  let move: { from: Vector3; fromTarget: Vector3; to: Vector3; toTarget: Vector3; fromZoom: number; start: number | null } | null = null;
  const syncOrthographic = () => {
    const h = orthographic.position.distanceTo(controls.target) * Math.tan(vertical);
    Object.assign(orthographic, { top: h, bottom: -h, left: -h * perspective.aspect, right: h * perspective.aspect });
    orthographic.updateProjectionMatrix();
  };

  const boxOf = (list: readonly Mesh[]) => {
    const b = new Box3();
    for (const m of list) b.expandByObject(m, true);
    return b;
  };
  const framed = () => (focused ? keyed(focused) : meshes);
  const size = (): Size => {
    const b = boxOf(meshes.filter((m) => m.visible));
    if (b.isEmpty()) return { x: 0, y: 0, z: 0 };
    const s = b.getSize(new Vector3()).multiplyScalar(facts.unit);
    // The scene is the file turned Y-up: its y is the file's z (height), its z the file's y (depth).
    return { x: s.x, y: s.z, z: s.y };
  };
  /** The camera to `dir` (a unit vector from the target), standing off from what is framed; glides unless motion is off. */
  const look = (dir: Vector3) => {
    const b = boxOf(framed());
    if (b.isEmpty()) return;
    const s = b.getBoundingSphere(new Sphere());
    const radius = Math.max(s.radius, 1e-3);
    const to = s.center.clone().add(dir.clone().multiplyScalar(standOff(b, dir)));
    for (const c of [perspective, orthographic]) {
      c.near = Math.min(radius, r) / 100;
      c.updateProjectionMatrix();
    }
    controls.minDistance = radius * 1.2;
    const fromZoom = orthographic.zoom;
    if (animate) move = { from: camera.position.clone(), fromTarget: controls.target.clone(), to, toTarget: s.center, fromZoom, start: null };
    else {
      move = null;
      orthographic.zoom = 1;
      camera.position.copy(to);
      controls.target.copy(s.center);
      controls.update();
    }
    dirty = true;
  };
  const currentDirection = () => camera.position.clone().sub(controls.target).normalize();
  const shown = () => {
    for (const m of meshes) m.visible = !hidden.has(m.name) && (focused === null || focused.has(m.name));
    renderer.shadowMap.needsUpdate = true;
    dirty = true;
    options.onSize?.(size());
  };
  const accent = new Color(options.accent ?? "#888888");
  let lit: string | null = null;

  // Drawn only when something moved: a still view costs the phone nothing but the frame callback. The turntable goes by the clock, not
  // by frames, so a slow phone turns as far in the same time.
  renderer.setAnimationLoop((time) => {
    try {
      const dt = last === undefined ? 0 : (time - last) / 1000;
      last = time;
      if (move) {
        move.start ??= time;
        const k = Math.min((time - move.start) / MOVE_MS, 1);
        const e = k * k * (3 - 2 * k);
        camera.position.lerpVectors(move.from, move.to, e);
        controls.target.lerpVectors(move.fromTarget, move.toTarget, e);
        orthographic.zoom = move.fromZoom + (1 - move.fromZoom) * e;
        if (k === 1) move = null;
        dirty = true;
      }
      if (controls.autoRotate) {
        spun += dt;
        if (spun >= TURNTABLE_SECONDS) rotate(false);
      }
      controls.update(dt);
      if (!dirty) return;
      dirty = false;
      if (camera === orthographic) syncOrthographic();
      camera.updateMatrixWorld();
      options.onOrient?.(cubeTransform(camera.matrixWorldInverse.elements));
      renderer.render(scene, camera);
      if (first) {
        first = false;
        options.onFirstFrame();
      }
    } catch (e) {
      renderer.setAnimationLoop(null);
      options.onError(e);
    }
  });
  if (controls.autoRotate) options.onRotating(true);
  options.onSize?.(size());

  /** Damping would carry the last drag on past a move: settle it first. */
  const settle = () => {
    controls.enableDamping = false;
    controls.update();
    controls.enableDamping = true;
  };

  return {
    fit() {
      takeOver();
      settle();
      look(ISO);
    },
    setCamera(dir) {
      takeOver();
      settle();
      look(new Vector3(...dir).normalize());
    },
    setOrthographic(on) {
      if ((camera === orthographic) === on) return;
      settle();
      const offset = camera.position.clone().sub(controls.target);
      if (on) {
        orthographic.position.copy(camera.position);
        orthographic.zoom = 1;
        camera = orthographic;
      } else {
        // The perspective camera stands where it sees the model as large as the zoomed orthographic one did.
        perspective.position.copy(controls.target).add(offset.divideScalar(orthographic.zoom));
        camera = perspective;
      }
      camera.up.set(0, 1, 0);
      (controls as { object: PerspectiveCamera | OrthographicCamera }).object = camera;
      if (on) syncOrthographic();
      controls.update();
      dirty = true;
    },
    focus(keys) {
      focused = keys && keys.size > 0 ? keys : null;
      takeOver();
      settle();
      shown();
      look(currentDirection());
    },
    setHidden(keys) {
      hidden = keys;
      shown();
    },
    setColour(key, hex) {
      for (const m of meshes) {
        if (m.name !== key) continue;
        for (const mat of [m.material].flat() as MeshStandardMaterial[]) {
          // The file's own look, kept the first time the part is painted.
          const own = (mat.userData.own ??= { color: mat.color.getHex(), map: mat.map, vertexColors: mat.vertexColors }) as {
            color: number;
            map: Texture | null;
            vertexColors: boolean;
          };
          if (hex === null) {
            delete mat.userData.pick;
            mat.color.setHex(own.color);
            mat.map = own.map;
            mat.vertexColors = own.vertexColors;
          } else {
            mat.userData.pick = hex;
            mat.map = null;
            mat.vertexColors = false;
          }
          lift(mat);
          mat.needsUpdate = true;
        }
      }
      dirty = true;
    },
    setLook(look) {
      if (look.minLightness !== undefined && look.minLightness !== min) {
        min = look.minLightness;
        for (const m of meshes) for (const mat of materials(m)) lift(mat);
      }
      if (look.accent) {
        accent.set(look.accent);
        this.highlight(lit);
      }
      dirty = true;
    },
    highlight(key) {
      lit = key;
      for (const m of meshes)
        for (const mat of [m.material].flat() as MeshStandardMaterial[]) {
          if (!mat.emissive) continue;
          mat.emissive.copy(key !== null && m.name === key ? accent : BLACK);
          mat.emissiveIntensity = 0.35;
        }
      dirty = true;
    },
    size,
    meshes: () => meshes,
    setAutoRotate(on) {
      rotate(on && !moved && spun < TURNTABLE_SECONDS);
    },
    key(key) {
      const turn = { ArrowLeft: [-KEY_TURN, 0, 1], ArrowRight: [KEY_TURN, 0, 1], ArrowUp: [0, -KEY_TURN, 1], ArrowDown: [0, KEY_TURN, 1] } as const;
      const zoom: Record<string, number> = { "+": 0.85, "=": 0.85, "-": 1 / 0.85, "−": 1 / 0.85 };
      const [dTheta, dPhi, scale] = key in turn ? turn[key as keyof typeof turn] : key in zoom ? [0, 0, zoom[key]!] : [];
      if (scale === undefined) return false;
      const s = new Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      s.theta += dTheta;
      s.phi = Math.min(Math.max(s.phi + dPhi, 0.05), Math.PI - 0.05);
      s.radius = Math.min(Math.max(s.radius * scale, controls.minDistance), controls.maxDistance);
      camera.position.copy(controls.target).add(new Vector3().setFromSpherical(s));
      takeOver();
      options.onUserMove?.();
      controls.update();
      dirty = true;
      return true;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      controls.dispose();
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat() as Material[]) {
          (m as Material & { map?: Texture | null }).map?.dispose();
          m.dispose();
        }
      });
      renderer.dispose();
      // Browsers keep only a few WebGL contexts: give this one back now, not when it is collected.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

const a = new Vector3();
const b = new Vector3();
const c = new Vector3();
/** A closed mesh's volume in the file's units cubed, in world space (its scale and its parents' count): the sum of the signed tetrahedra
 * from the origin to each triangle. An open or inside-out mesh gives a rough figure, which is all a share of grams needs. */
export function volumeOf(mesh: Mesh): number {
  const pos = mesh.geometry.getAttribute("position");
  if (!pos) return 0;
  const index = mesh.geometry.getIndex();
  const n = index ? index.count : pos.count;
  const at = (i: number) => (index ? index.getX(i) : i);
  let sum = 0;
  for (let i = 0; i + 2 < n; i += 3) {
    a.fromBufferAttribute(pos, at(i)).applyMatrix4(mesh.matrixWorld);
    b.fromBufferAttribute(pos, at(i + 1)).applyMatrix4(mesh.matrixWorld);
    c.fromBufferAttribute(pos, at(i + 2)).applyMatrix4(mesh.matrixWorld);
    sum += a.dot(b.cross(c));
  }
  return Math.abs(sum / 6);
}

/**
 * A picture of the whole model as the view first shows it (from the front, a little from the right and above), as a PNG with a clear
 * background: the upload form's preview for a 3MF that brings no picture of its own. Drawn off screen at `width` × `height`.
 */
export function pictureOf(data: ArrayBuffer, facts: Facts, width = 960, height = 720): Promise<Blob> {
  const mount = document.createElement("div");
  Object.assign(mount.style, { position: "fixed", left: "-10000px", top: "0", width: `${width}px`, height: `${height}px` });
  document.body.appendChild(mount);
  return new Promise<Blob>((resolve, reject) => {
    let view: View | undefined;
    const done = (fn: () => void) => {
      queueMicrotask(() => {
        view?.dispose();
        mount.remove();
      });
      fn();
    };
    try {
      view = openView(mount, data, facts, {
        autoRotate: false,
        animate: false,
        onRotating: () => {},
        onError: (e) => done(() => reject(e instanceof Error ? e : new Error(String(e)))),
        // Read in the frame it was drawn in: the drawing buffer is cleared once the browser has shown it.
        onFirstFrame: () => {
          const canvas = mount.querySelector("canvas")!;
          canvas.toBlob((blob) => done(() => (blob ? resolve(blob) : reject(new Error("no picture")))), "image/png");
        },
      });
    } catch (e) {
      done(() => reject(e instanceof Error ? e : new Error(String(e))));
    }
  });
}
