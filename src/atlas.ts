import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { ScrollReader, ease, fitBox, keepInside, scaleAbout, type Vec } from './gestures';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { TONES, SELECT_COLOR } from './tones';
import { buildMolecule, type MoleculeInfo, type MoleculeStyle } from './molecule';

export interface PartInfo {
  id: string;
  name: string;
  system: string;
  tone: string;
  trail: string[];
  /** Where the part comes from, when it is not a Foundational Model of Anatomy concept. */
  ref?: string;
  /** Kept out of the whole body, because its pose does not match; shown only in its own view. */
  detached?: boolean;
  /** Drawn as a see-through shell, so what it encloses shows. */
  shell?: boolean;
}

export interface SystemInfo {
  id: string;
  title: string;
  blurb: string;
  file: string;
  parts: number;
  triangles: number;
  bytes: number;
}

export interface OrganInfo {
  id: string;
  title: string;
  parts: string[];
  groups: { title: string; parts: string[] }[];
  file: string;
  triangles: number;
  bytes: number;
}

/** A journey through the body, as the manifest lists it. Its steps are in its own file. */
export interface JourneyInfo {
  id: string;
  title: string;
  blurb: string;
  steps: number;
  data: string;
  file: string;
  bytes: number;
  /** Why the other body cannot play this journey, where that is known. */
  lacks?: string | null;
}

export interface Manifest {
  body: string;
  title: string;
  source: string;
  note?: string;
  bounds: { min: number[]; max: number[] };
  systems: SystemInfo[];
  parts: PartInfo[];
  organs: OrganInfo[];
  journeys?: JourneyInfo[];
}

/**
 * Something shown on its own in place of the body: an organ at full detail,
 * a cell, or a molecule.
 */
export interface Specimen {
  /** A name that is unique among specimens. */
  key: string;
  /** Address of its file. */
  file: string;
  /** Its own parts. Without them its parts are the body's, as in an organ view. */
  parts?: PartInfo[];
  /** How many metres one scene unit stands for. 1 for an organ. */
  unit?: number;
  /** The direction the camera first looks from. */
  view?: number[];
  /** Given when the file holds atoms, not meshes. */
  molecule?: MoleculeInfo;
  /** Parts of the body drawn as a see-through outline round the rest. */
  outline?: string[];
  /** Parts shown among the body's in this specimen, though the body itself does not have them. */
  extras?: PartInfo[];
}

export type CutAxis = 'front' | 'side' | 'top';

interface Part {
  info: PartInfo;
  mesh: THREE.Mesh | null;
  hidden: boolean;
}

/** A specimen that has been loaded: its meshes replace the body. */
interface Scope {
  key: string;
  group: THREE.Object3D;
  /** Its own parts, or null when it shows parts of the body. */
  parts: Map<string, Part> | null;
  meshes: Map<string, THREE.Mesh>;
  off: Set<string>;
  box: THREE.Box3;
  unit: number;
  view: THREE.Vector3;
  /** For a molecule: the meshes of each drawing style. */
  styles: Record<MoleculeStyle, Map<string, THREE.Mesh>> | null;
  style: MoleculeStyle;
  /** Parts drawn as a see-through outline. */
  outline: Set<string>;
  /** The parts picked out, with the rest faded; null when nothing is picked out. */
  spot: Set<string> | null;
}

/** Pixels at each edge of the canvas that panels cover. */
export interface Insets { left: number; top: number; right: number; bottom: number }

export interface AtlasEvents {
  /** Pointer is over a part (or left it). x and y are viewport pixels. */
  hover(part: PartInfo | null, x: number, y: number): void;
  /** The selected part changed, from a click on the model or from code. */
  select(part: PartInfo | null): void;
  /** Called after every drawn frame, so overlays can follow the camera. */
  frame(): void;
}

const SKIN = 'integumentary';
const FRONT = new THREE.Vector3(0, 0.02, 1).normalize();
const THREE_QUARTER = new THREE.Vector3(0.42, 0.2, 1).normalize();
const CUT_NORMAL: Record<CutAxis, THREE.Vector3> = {
  front: new THREE.Vector3(0, 0, -1),
  side: new THREE.Vector3(-1, 0, 0),
  top: new THREE.Vector3(0, -1, 0),
};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** A see-through shell that is brightest where the surface turns away from the eye. */
function shellMaterial(color: number, alpha: number, power: number) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uAlpha: { value: alpha }, uPower: { value: power } },
    vertexShader: /* glsl */ `
      #include <clipping_planes_pars_vertex>
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        #ifdef USE_INSTANCING
          vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        #else
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
        #endif
        vView = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <clipping_planes_pars_fragment>
      uniform vec3 uColor;
      uniform float uAlpha;
      uniform float uPower;
      varying vec3 vNormal;
      varying vec3 vView;
      void main() {
        #include <clipping_planes_fragment>
        float rim = pow(1.0 - abs(dot(normalize(vNormal), normalize(vView))), uPower);
        gl_FragColor = vec4(uColor, rim * uAlpha + 0.015);
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    clipping: true,
  });
}

/** The sphere round a mesh, in its own space. Instanced meshes carry theirs separately. */
const sphereOf = (mesh: THREE.Mesh) => (mesh.userData.sphere as THREE.Sphere | undefined) ?? mesh.geometry.boundingSphere!;

/** Darkens the inside of a surface, so a cut-open part reads as hollow. */
function shadeInside(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <opaque_fragment>',
    '#include <opaque_fragment>\n  if (!gl_FrontFacing) gl_FragColor.rgb *= 0.42;',
  );
}

// A mesh with a search tree is asked for the part under the pointer far faster; one without is searched as before.
THREE.Mesh.prototype.raycast = acceleratedRaycast;

export class Atlas {
  readonly parts = new Map<string, Part>();

  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(28, 1, 0.005, 30);
  private controls: OrbitControls;
  private root = new THREE.Group();
  private organRoot = new THREE.Group();
  private loader = new GLTFLoader();
  private raycaster = new THREE.Raycaster();

  private manifest: Manifest | null = null;
  private base = '';
  /** Goes up on every body change, so a late download for the old body is dropped. */
  private generation = 0;
  private bodyBox = new THREE.Box3(new THREE.Vector3(-0.4, 0, -0.2), new THREE.Vector3(0.4, 1.7, 0.2));

  private toneMats = new Map<string, THREE.MeshStandardMaterial>();
  private hoverMats = new Map<string, THREE.MeshStandardMaterial>();
  private selectMats = new Map<string, THREE.MeshStandardMaterial>();
  private skinShell = shellMaterial(0xcfe9e2, 0.42, 2.8);
  private ghost = shellMaterial(0xbfded7, 0.16, 1.6);
  /** What is not picked out in a journey: fainter than a part, plainer than the outline of the body. */
  private faded = shellMaterial(0xc4dcd6, 0.3, 1.3);
  /**
   * Things drawn over the model whatever is in front of them, such as the
   * food on its way through an organ. They have a scene and lights of their own.
   */
  readonly overlay = new THREE.Group();
  private overlayScene = new THREE.Scene();
  /** Called before each frame with the time in milliseconds. Returning true asks for the frame to be drawn. */
  onTick: ((now: number) => boolean) | null = null;
  /** A faint copy of the selected part drawn over everything, so a buried part still shows. */
  private xray = new THREE.Mesh(
    new THREE.BufferGeometry(),
    new THREE.MeshBasicMaterial({ color: SELECT_COLOR, transparent: true, opacity: 0.26, depthTest: false, depthWrite: false }),
  );

  private loading = new Map<string, Promise<void>>();
  private organLoads = new Map<string, Promise<Scope>>();
  private visible = new Map<string, boolean>();
  private soloId: string | null = null;
  private scope: Scope | null = null;
  /** The specimen most recently asked for, so an older download cannot replace it. */
  private wanted: string | null = null;
  private hovered: Part | null = null;
  private selected: Part | null = null;
  private isolated = false;
  private anchor = new THREE.Vector3();

  private cutPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
  /** Shared by every material: empty, or holding the one cutting plane. */
  private clip: THREE.Plane[] = [];
  private cutAxis: CutAxis = 'front';
  private cutAmount = 0;

  private pickables: THREE.Mesh[] = [];
  private pickablesStale = true;
  /** Shapes that still have no search tree. They are built a few at a time while nothing else is going on. */
  private treeless: THREE.BufferGeometry[] = [];
  private dirty = true;
  private tween: { t0: number; ms: number; fromT: THREE.Vector3; toT: THREE.Vector3; fromD: number; toD: number } | null = null;
  private swing: { from: THREE.Vector3; to: THREE.Vector3 } | null = null;
  private down: { x: number; y: number; t: number } | null = null;
  private dragging = false;
  private pendingHover: { x: number; y: number } | null = null;
  /** Pixels at the edges of the canvas that panels cover. */
  private inset: Insets = { left: 0, top: 0, right: 0, bottom: 0 };
  /** How far the middle of the picture is moved to clear the panels, on its way to where `inset` puts it. */
  private shift = { x: 0, y: 0 };
  private drawn = false;

  private scrolls = new ScrollReader();
  /** A zoom still on its way: how much is left, and the point that stays still on screen. */
  private glide: { left: number; anchor: THREE.Vector3; time: number } | null = null;
  /** Where on screen the current zoom was aimed, so one gesture looks the point up once. */
  private aim = { x: 0, y: 0, at: -Infinity };
  private slidAt = -Infinity;
  /** True once the user has moved the view, until the app next flies it somewhere. */
  private steered = false;
  /** Fingers on the canvas, and whether more than one has been down since the first. */
  private touches = new Set<number>();
  private several = false;
  private lastTap: { x: number; y: number; at: number; hit: THREE.Vector3 | null } = { x: 0, y: 0, at: -Infinity, hit: null };
  private steppedAt = 0;
  /** How much of full sharpness this device can draw while moving: 1, or less once frames have been slow. */
  private brisk = 1;
  private sharpness = 1;
  /** The running average time between frames while moving, in seconds, and over how many. */
  private beat = { mean: 0, frames: 0 };
  private movedAt = -Infinity;

  constructor(
    private canvas: HTMLCanvasElement,
    private events: AtlasEvents,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.localClippingEnabled = true;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    const key = new THREE.DirectionalLight(0xfff4e6, 2.4);
    key.position.set(1.6, 2.6, 3.2);
    const fill = new THREE.DirectionalLight(0xbfe3dc, 0.7);
    fill.position.set(-2.4, 0.6, 1.2);
    const back = new THREE.DirectionalLight(0xffffff, 0.9);
    back.position.set(0.4, 1.8, -3);
    this.xray.visible = false;
    this.xray.renderOrder = 10;
    this.xray.matrixAutoUpdate = false;
    this.scene.add(key, fill, back, this.root, this.organRoot, this.xray);
    this.overlayScene.environment = this.scene.environment;
    this.overlayScene.environmentIntensity = 0.7;
    this.overlayScene.add(key.clone(), fill.clone(), this.overlay);

    for (const m of [this.skinShell, this.ghost, this.faded, this.xray.material as THREE.Material]) m.clippingPlanes = this.clip;

    this.loader.setMeshoptDecoder(MeshoptDecoder);

    // Scrolling is read here. This listener comes before the one OrbitControls adds, and stops it.
    canvas.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    this.watchSafariPinch();

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 0.02;
    this.controls.maxDistance = 9;
    this.controls.zoomToCursor = true;
    this.controls.zoomSpeed = 1.15;
    this.controls.addEventListener('start', () => { this.steer(); this.settlePivot(); });
    // OrbitControls also updates inside its own event handlers, where the draw
    // loop does not see it, so the next frame is asked for here.
    this.controls.addEventListener('change', () => { this.dirty = true; this.movedAt = performance.now(); });

    new ResizeObserver(() => this.resize()).observe(canvas);
    this.resize();
    this.jumpHome();

    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') {
        this.touches.add(e.pointerId);
        if (this.touches.size > 1) this.several = true;
      }
      this.down = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    canvas.addEventListener('pointermove', (e) => this.onMove(e));
    canvas.addEventListener('pointerup', (e) => this.onUp(e));
    canvas.addEventListener('pointercancel', (e) => this.onUp(e));
    canvas.addEventListener('pointerleave', () => this.setHover(null, 0, 0));
    canvas.addEventListener('keydown', (e) => this.onKey(e));

    // The first frame waits a tick, so the caller holds this object before `frame` fires.
    const loop = () => {
      requestAnimationFrame(loop);
      this.step();
    };
    requestAnimationFrame(loop);
  }

  // ---------- bodies ----------

  /** Replaces whatever body is shown with another one. Nothing is drawn until its systems load. */
  setBody(manifest: Manifest, base: string) {
    this.generation++;
    this.select(null);
    this.setHover(null, 0, 0);
    this.treeless = [];
    for (const group of [this.root, this.organRoot]) {
      group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
      group.clear();
    }
    this.root.visible = true;
    this.xray.geometry = new THREE.BufferGeometry();
    this.parts.clear();
    this.loading.clear();
    this.organLoads.clear();
    this.visible.clear();
    this.soloId = null;
    this.scope = null;
    this.wanted = null;
    this.isolated = false;
    this.setCut(this.cutAxis, 0);

    this.manifest = manifest;
    this.base = base;
    for (const info of manifest.parts) this.parts.set(info.id, { info, mesh: null, hidden: false });
    for (const s of manifest.systems) this.visible.set(s.id, false);
    this.bodyBox.set(new THREE.Vector3().fromArray(manifest.bounds.min), new THREE.Vector3().fromArray(manifest.bounds.max));
    this.tween = null;
    this.swing = null;
    this.jumpHome();
    this.pickablesStale = true;
    this.dirty = true;
  }

  isLoaded(system: string) {
    return this.loading.has(system);
  }

  loadSystem(system: string): Promise<void> {
    let p = this.loading.get(system);
    if (p) return p;
    const info = this.manifest?.systems.find((s) => s.id === system);
    if (!info) return Promise.reject(new Error(`Unknown system ${system}`));
    const generation = this.generation;
    const loading = this.loading;
    p = this.loader.loadAsync(this.base + info.file).then((gltf) => {
      if (generation !== this.generation) return;
      this.adopt(gltf.scene, (id, mesh) => {
        const part = this.parts.get(id);
        if (part) part.mesh = mesh;
        return part;
      });
      this.root.add(gltf.scene);
      this.refresh();
    });
    p.catch(() => loading.delete(system));
    loading.set(system, p);
    return p;
  }

  /** Prepares the meshes of a loaded file and ties each to its part. */
  private adopt(scene: THREE.Object3D, claim: (id: string, mesh: THREE.Mesh) => Part | undefined) {
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const part = claim(mesh.name, mesh);
      if (!part) { mesh.visible = false; return; }
      mesh.userData.part = part;
      mesh.matrixAutoUpdate = false;
      mesh.geometry.computeBoundingSphere();
      this.treeless.push(mesh.geometry);
    });
  }

  // ---------- what is shown ----------

  isVisible(system: string) {
    return this.visible.get(system) === true;
  }

  setVisible(system: string, on: boolean) {
    this.visible.set(system, on);
    this.refresh();
  }

  get solo() {
    return this.soloId;
  }

  setSolo(system: string | null) {
    this.soloId = system;
    this.refresh();
  }

  /** The parts on show: the open specimen's own, or the body's. */
  private get live(): Map<string, Part> {
    return this.scope?.parts ?? this.parts;
  }

  get hiddenCount() {
    let n = 0;
    for (const p of this.live.values()) if (p.hidden && (!this.scope || this.scope.meshes.has(p.info.id))) n++;
    return n;
  }

  hidePart(id: string) {
    const part = this.live.get(id);
    if (!part) return;
    part.hidden = true;
    if (this.selected === part) this.select(null);
    this.refresh();
  }

  restoreHidden() {
    for (const p of this.live.values()) p.hidden = false;
    this.refresh();
  }

  get isolating() {
    return this.isolated;
  }

  setIsolated(on: boolean) {
    this.isolated = on && this.selected !== null;
    this.refresh();
  }

  // ---------- specimens: organs, cells, molecules ----------

  /** The key of the specimen shown on its own, if any. */
  get specimen(): string | null {
    return this.scope?.key ?? null;
  }

  private loadSpecimen(spec: Specimen): Promise<Scope> {
    for (const info of spec.extras ?? []) if (!this.parts.has(info.id)) this.parts.set(info.id, { info, mesh: null, hidden: false });
    const own = spec.parts ? new Map(spec.parts.map((info) => [info.id, { info, mesh: null, hidden: false } as Part])) : null;
    const start = {
      key: spec.key,
      parts: own,
      off: new Set<string>(),
      unit: spec.unit ?? 1,
      view: spec.view ? new THREE.Vector3().fromArray(spec.view).normalize() : THREE_QUARTER,
      outline: new Set(spec.outline ?? []),
      spot: null,
    };
    if (spec.molecule) {
      const info = spec.molecule;
      return fetch(spec.file)
        .then((res) => {
          if (!res.ok) throw new Error(String(res.status));
          return res.arrayBuffer();
        })
        .then((buffer) => {
          const built = buildMolecule(buffer, info, () => (this.clip.length ? this.cutPlane : null));
          for (const set of Object.values(built.objects)) {
            for (const [id, mesh] of set) {
              mesh.userData.part = own?.get(id);
              mesh.matrixAutoUpdate = false;
            }
          }
          return { ...start, group: built.group, meshes: built.objects.atoms, box: built.box, styles: built.objects, style: 'atoms' as MoleculeStyle };
        });
    }
    return this.loader.loadAsync(spec.file).then((gltf) => {
      const meshes = new Map<string, THREE.Mesh>();
      const box = new THREE.Box3();
      const from = own ?? this.parts;
      this.adopt(gltf.scene, (id, mesh) => {
        const part = from.get(id);
        if (part) {
          meshes.set(id, mesh);
          mesh.geometry.computeBoundingBox();
          box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
        }
        return part;
      });
      return { ...start, group: gltf.scene, meshes, box, styles: null, style: 'atoms' as MoleculeStyle };
    });
  }

  /** Downloads a specimen, then shows it in place of the body. */
  async openSpecimen(spec: Specimen): Promise<void> {
    const generation = this.generation;
    this.wanted = spec.key;
    let load = this.organLoads.get(spec.key);
    if (!load) {
      const loads = this.organLoads;
      load = this.loadSpecimen(spec);
      load.catch(() => loads.delete(spec.key));
      loads.set(spec.key, load);
    }
    const scope = await load;
    // Dropped if the body changed, or something else was asked for, while this one downloaded.
    if (generation !== this.generation || this.wanted !== spec.key) return;
    if (this.scope === scope) return;
    // A selection only carries over between the body and one of its organs.
    if (this.selected && (this.scope?.parts || scope.parts || !scope.meshes.has(this.selected.info.id))) this.select(null);
    this.setHover(null, 0, 0);
    this.organRoot.clear();
    this.organRoot.add(scope.group);
    scope.off.clear();
    scope.spot = null;
    if (scope.parts) for (const p of scope.parts.values()) p.hidden = false;
    this.scope = scope;
    this.root.visible = false;
    this.isolated = false;
    this.setCut(this.cutAxis, 0);
    this.refresh();
    if (this.selected) this.centre(this.meshOf(this.selected)!, this.anchor);
    this.reset();
  }

  closeSpecimen() {
    this.wanted = null;
    if (!this.scope) return;
    // A part that only this specimen has cannot stay selected in the body.
    const { selected } = this;
    if (this.scope.parts || (selected && !this.manifest?.parts.some((p) => p.id === selected.info.id))) this.select(null);
    this.setHover(null, 0, 0);
    this.organRoot.clear();
    this.scope = null;
    this.root.visible = true;
    this.isolated = false;
    this.setCut(this.cutAxis, 0);
    this.refresh();
    if (this.selected) {
      const mesh = this.meshOf(this.selected);
      if (mesh) this.centre(mesh, this.anchor);
    }
    this.reset();
  }

  /** How an open molecule is drawn, or null when what is open is not a molecule. */
  get style(): MoleculeStyle | null {
    return this.scope?.styles ? this.scope.style : null;
  }

  setStyle(style: MoleculeStyle) {
    const scope = this.scope;
    if (!scope?.styles || scope.style === style) return;
    for (const mesh of scope.meshes.values()) mesh.visible = false;
    scope.style = style;
    scope.meshes = scope.styles[style];
    this.setHover(null, 0, 0);
    this.refresh();
    if (this.selected) {
      const mesh = this.meshOf(this.selected);
      if (mesh) this.centre(mesh, this.anchor);
    }
  }

  /** Shows or hides some of the open specimen's parts. */
  setPartsShown(ids: string[], on: boolean) {
    if (!this.scope) return;
    for (const id of ids) {
      if (on) this.scope.off.delete(id);
      else this.scope.off.add(id);
    }
    if (this.selected && this.scope.off.has(this.selected.info.id)) this.select(null);
    this.refresh();
  }

  /** Picks out some of the open specimen's parts and fades the rest. Null shows them all alike again. */
  setSpotlight(ids: string[] | null) {
    if (!this.scope) return;
    this.scope.spot = ids ? new Set(ids) : null;
    if (this.selected && ids && !this.scope.spot!.has(this.selected.info.id)) this.select(null);
    this.setHover(null, 0, 0);
    this.refresh();
  }

  /** The mesh a part is drawn with in what is open, for code that moves it. */
  meshFor(id: string): THREE.Mesh | null {
    const part = this.live.get(id);
    return part ? this.meshOf(part) : null;
  }

  /** Asks for the next frame to be drawn. */
  redraw() {
    this.dirty = true;
  }

  /** Cuts the open specimen with a flat plane. `amount` runs from 0 (whole) to 1 (all cut away). */
  setCut(axis: CutAxis, amount: number) {
    this.cutAxis = axis;
    this.cutAmount = this.scope ? THREE.MathUtils.clamp(amount, 0, 1) : 0;
    const cutting = this.cutAmount > 0 && this.scope !== null;
    if (cutting) {
      const box = this.scope!.box;
      const normal = CUT_NORMAL[axis];
      const k = axis === 'front' ? 'z' : axis === 'side' ? 'x' : 'y';
      // A little past each face, so 0 leaves everything and 1 removes everything.
      const pad = (box.max[k] - box.min[k]) * 0.01;
      const at = THREE.MathUtils.lerp(box.max[k] + pad, box.min[k] - pad, this.cutAmount);
      this.cutPlane.set(normal, at);
    }
    if (cutting !== this.clip.length > 0) {
      this.clip.length = 0;
      if (cutting) this.clip.push(this.cutPlane);
      // Cut surfaces show their insides, so both faces must be drawn.
      const side = cutting ? THREE.DoubleSide : THREE.FrontSide;
      for (const mats of [this.toneMats, this.hoverMats, this.selectMats]) {
        for (const m of mats.values()) { m.side = side; m.needsUpdate = true; }
      }
    }
    this.pickablesStale = true;
    this.dirty = true;
  }

  get cut() {
    return { axis: this.cutAxis, amount: this.cutAmount };
  }

  // ---------- materials ----------

  private meshOf(part: Part): THREE.Mesh | null {
    return this.scope ? this.scope.meshes.get(part.info.id) ?? null : part.mesh;
  }

  private systemShown(system: string) {
    if (this.soloId) return system === this.soloId || (system === SKIN && this.isVisible(SKIN));
    return this.isVisible(system);
  }

  /** Re-applies visibility and materials to every loaded part. */
  private refresh() {
    for (const part of this.live.values()) this.look(part);
    this.syncXray();
    this.pickablesStale = true;
    // There may now be less to draw, so full sharpness gets another try.
    this.brisk = 1;
    this.dirty = true;
  }

  private look(part: Part) {
    const mesh = this.meshOf(part);
    if (!mesh) return;
    const sys = part.info.system;

    if (this.scope) {
      mesh.visible = !part.hidden && !this.scope.off.has(part.info.id);
      if (!mesh.visible) return;
      // An enclosing surface stays see-through unless it is the one thing being looked at.
      if ((part.info.shell || this.scope.outline.has(part.info.id)) && !(this.isolated && part === this.selected)) {
        mesh.material = this.skinShell;
        mesh.renderOrder = 3;
        mesh.userData.pick = false;
        return;
      }
      if (this.scope.spot && !this.scope.spot.has(part.info.id)) {
        mesh.material = this.faded;
        mesh.renderOrder = 2;
        mesh.userData.pick = false;
        return;
      }
    } else {
      mesh.visible = !part.hidden && this.systemShown(sys);
      if (!mesh.visible) return;
      if (sys === SKIN && this.soloId !== SKIN) {
        mesh.material = this.skinShell;
        mesh.renderOrder = 3;
        mesh.userData.pick = false;
        mesh.visible = part.info.tone === 'skin';
        return;
      }
    }
    if (this.isolated && this.selected && part !== this.selected) {
      mesh.material = this.ghost;
      mesh.renderOrder = 2;
      mesh.userData.pick = false;
      return;
    }
    mesh.renderOrder = 0;
    mesh.userData.pick = true;
    const tone = part.info.tone;
    mesh.material = part === this.selected ? this.selectMat(tone) : part === this.hovered ? this.hoverMat(tone) : this.toneMat(tone);
  }

  private prepare(m: THREE.MeshStandardMaterial) {
    m.clippingPlanes = this.clip;
    m.onBeforeCompile = shadeInside;
    m.side = this.clip.length ? THREE.DoubleSide : THREE.FrontSide;
    return m;
  }

  private toneMat(tone: string) {
    let m = this.toneMats.get(tone);
    if (!m) {
      const t = TONES[tone] ?? TONES.default;
      m = this.prepare(new THREE.MeshStandardMaterial({ color: t.color, roughness: t.rough, metalness: 0 }));
      this.toneMats.set(tone, m);
    }
    return m;
  }

  private hoverMat(tone: string) {
    let m = this.hoverMats.get(tone);
    if (!m) {
      m = this.prepare(this.toneMat(tone).clone());
      m.emissive = new THREE.Color(SELECT_COLOR);
      m.emissiveIntensity = 0.22;
      this.hoverMats.set(tone, m);
    }
    return m;
  }

  private selectMat(tone: string) {
    let m = this.selectMats.get(tone);
    if (!m) {
      m = this.prepare(this.toneMat(tone).clone());
      m.color.lerp(new THREE.Color(SELECT_COLOR), 0.55);
      m.emissive = new THREE.Color(SELECT_COLOR);
      m.emissiveIntensity = 0.5;
      m.roughness = 0.4;
      this.selectMats.set(tone, m);
    }
    return m;
  }

  // ---------- selection ----------

  get selection(): PartInfo | null {
    return this.selected?.info ?? null;
  }

  /** Selects a part. With `at`, the label line points there instead of at the part's centre. */
  select(id: string | null, at?: THREE.Vector3) {
    const next = id ? this.live.get(id) ?? null : null;
    const prev = this.selected;
    this.selected = next;
    if (!next) this.isolated = false;
    const mesh = next ? this.meshOf(next) : null;
    if (mesh) {
      if (at) this.anchor.copy(at);
      else this.centre(mesh, this.anchor);
    }
    if (this.isolated || (prev && !next)) this.refresh();
    else {
      if (prev) this.look(prev);
      if (next) this.look(next);
      this.dirty = true;
    }
    this.syncXray();
    if (prev !== next) this.events.select(next?.info ?? null);
  }

  private syncXray() {
    const mesh = this.selected ? this.meshOf(this.selected) : null;
    // Spheres drawn many times over from one shape have no single mesh to copy.
    const copyable = !!mesh && !(mesh as THREE.InstancedMesh).isInstancedMesh;
    this.xray.visible = copyable && mesh.visible && !this.isolated;
    if (!mesh || !copyable) return;
    this.xray.geometry = mesh.geometry;
    this.xray.matrix.copy(mesh.matrixWorld);
    this.xray.matrixWorldNeedsUpdate = true;
  }

  private centre(mesh: THREE.Mesh, out: THREE.Vector3) {
    return out.copy(sphereOf(mesh).center).applyMatrix4(mesh.matrixWorld);
  }

  /** Where the selected part's anchor falls on screen, in canvas CSS pixels. */
  anchorOnScreen(): { x: number; y: number } | null {
    if (!this.selected || !this.meshOf(this.selected)?.visible) return null;
    const v = this.anchor.clone().project(this.camera);
    if (v.z > 1) return null;
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  // ---------- camera ----------

  /** The point to look at and the distance that fits what is shown: the specimen, or the body. */
  private home(): { target: THREE.Vector3; distance: number; dir: THREE.Vector3 } {
    const aspect = this.camera.aspect || 1;
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2);
    if (this.scope) {
      const { box, view } = this.scope;
      const [tanX, tanY] = this.freeTangents();
      const distance = fitBox(box.min.toArray(), box.max.toArray(), view.toArray(), tanX, tanY) * 1.16;
      return { target: box.getCenter(new THREE.Vector3()), distance, dir: view };
    }
    const size = this.bodyBox.getSize(new THREE.Vector3());
    const target = this.bodyBox.getCenter(new THREE.Vector3());
    const h = this.canvas.clientHeight || 1, w = this.canvas.clientWidth || 1;
    const free = (h - this.inset.top - this.inset.bottom) / h;
    // With nothing in the way the body leaves room above for the title bar.
    if (free === 1) target.y += size.y * 0.02;
    const fitHeight = (size.y * (free === 1 ? 0.62 : 0.56)) / (Math.tan(half) * free);
    const fitWidth = (size.x * 0.6) / (Math.tan(half) * aspect * ((w - this.inset.left - this.inset.right) / w));
    return { target, distance: Math.max(fitHeight, fitWidth), dir: FRONT };
  }

  /** The tangents of half the angles spanned by the part of the canvas no panel covers. */
  private freeTangents(): [number, number] {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    return [(tan * Math.max(w - this.inset.left - this.inset.right, 60)) / h, (tan * Math.max(h - this.inset.top - this.inset.bottom, 60)) / h];
  }

  private jumpHome() {
    this.settled();
    const { target, distance, dir } = this.home();
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(dir, distance);
    this.dirty = true;
  }

  private flyTo(target: THREE.Vector3, distance: number) {
    this.settled();
    // Only the user asks for these flights, so where they end is the user's own view.
    this.steered = true;
    const fromD = this.camera.position.distanceTo(this.controls.target);
    if (reducedMotion.matches) {
      const dir = this.camera.position.clone().sub(this.controls.target).normalize();
      this.controls.target.copy(target);
      this.camera.position.copy(target).addScaledVector(dir, distance);
      this.dirty = true;
      return;
    }
    this.swing = null;
    this.tween = { t0: performance.now(), ms: 650, fromT: this.controls.target.clone(), toT: target.clone(), fromD, toD: distance };
  }

  focus(id: string) {
    const part = this.live.get(id);
    const mesh = part ? this.meshOf(part) : null;
    if (!mesh) return;
    const s = sphereOf(mesh);
    const scale = mesh.matrixWorld.getMaxScaleOnAxis();
    const centre = this.centre(mesh, new THREE.Vector3());
    const radius = Math.max(s.radius * scale, 0.006);
    const half = Math.atan(Math.min(...this.freeTangents()));
    this.flyTo(centre, Math.min((radius / Math.sin(half)) * 1.9, this.home().distance));
  }

  /**
   * Flies to where some parts fill the view. With `from`, the camera also
   * swings round to look from that side. `room` above 1 leaves space round them.
   */
  frame(ids: string[], from: number[] | null = null, room = 1.25) {
    const box = new THREE.Box3();
    for (const id of ids) {
      const mesh = this.meshFor(id);
      if (!mesh) continue;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      mesh.updateWorldMatrix(true, false);
      box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
    }
    if (box.isEmpty()) return;
    this.settled();
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    // The narrower of the two angles the free part of the canvas spans.
    const fit = Math.atan(Math.min(...this.freeTangents()));
    const distance = (Math.max(sphere.radius, 0.01) / Math.sin(fit)) * room;
    const dir = from ? new THREE.Vector3().fromArray(from).normalize() : null;
    if (reducedMotion.matches) {
      const along = dir ?? this.camera.position.clone().sub(this.controls.target).normalize();
      this.tween = null;
      this.controls.target.copy(sphere.center);
      this.camera.position.copy(sphere.center).addScaledVector(along, distance);
      this.dirty = true;
      return;
    }
    this.tween = { t0: performance.now(), ms: 900, fromT: this.controls.target.clone(), toT: sphere.center, fromD: this.camera.position.distanceTo(this.controls.target), toD: distance };
    this.swing = dir ? { from: this.camera.position.clone().sub(this.controls.target).normalize(), to: dir } : null;
  }

  /**
   * Tells the camera that panels cover part of the canvas, so that what it
   * looks at sits in the middle of the part left free. Returns whether that changed.
   */
  setInsets(next: Insets): boolean {
    const old = this.inset;
    if (next.left === old.left && next.right === old.right && next.bottom === old.bottom && next.top === old.top) return false;
    this.inset = { ...next };
    // The first time, and without motion, the view is simply there; otherwise it slides over.
    if (reducedMotion.matches || !this.drawn) this.shift = { x: (next.left - next.right) / 2, y: (next.top - next.bottom) / 2 };
    this.dirty = true;
    return true;
  }

  /** Whether the user has moved the view since the app last placed it. */
  get moved() {
    return this.steered;
  }

  /** How many scene units one CSS pixel covers at a point in the scene. */
  unitsPerPixel(at: THREE.Vector3) {
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2);
    return (2 * this.camera.position.distanceTo(at) * Math.tan(half)) / (this.canvas.clientHeight || 1);
  }

  /** The point the camera turns about. */
  get lookingAt(): THREE.Vector3 {
    return this.controls.target;
  }

  /** Which way the camera is looking from, as a direction out of the point it turns about. */
  get viewFrom(): THREE.Vector3 {
    return this.camera.position.clone().sub(this.controls.target).normalize();
  }

  /** Flies back to the view that fits the specimen, or the whole body, from the front. */
  reset() {
    this.settled();
    const { target, distance, dir } = this.home();
    if (reducedMotion.matches) {
      this.tween = null;
      this.jumpHome();
      return;
    }
    const from = this.camera.position.clone().sub(this.controls.target).normalize();
    this.tween = { t0: performance.now(), ms: 700, fromT: this.controls.target.clone(), toT: target, fromD: this.camera.position.distanceTo(this.controls.target), toD: distance };
    this.swing = { from, to: dir };
  }

  /** Zooms about the middle of the view. `factor` is what is left of the distance. */
  zoom(factor: number) {
    this.steer();
    this.zoomBy(-Math.log(factor), this.controls.target, 0.07);
  }

  /** Takes the view over from whatever flight it was on. */
  private steer() {
    this.tween = null;
    this.swing = null;
    this.steered = true;
    this.controls.maxDistance = Math.max(this.home().distance * 1.6, this.camera.position.distanceTo(this.controls.target));
  }

  /** The app is about to place the view itself. */
  private settled() {
    this.glide = null;
    this.steered = false;
    this.controls.maxDistance = 9;
  }

  /** Adds to the zoom under way. `anchor` is the point that stays where it is on screen. */
  private zoomBy(amount: number, anchor: THREE.Vector3, time: number) {
    const d = this.camera.position.distanceTo(this.controls.target);
    const { minDistance, maxDistance } = this.controls;
    const left = (this.glide?.left ?? 0) + amount;
    this.glide = {
      left: THREE.MathUtils.clamp(left, Math.log(d / maxDistance), Math.log(d / minDistance)),
      anchor: anchor.clone(),
      time,
    };
  }

  /** Zooms on what lies under a place on screen. */
  private zoomAt(amount: number, x: number, y: number, time: number) {
    const now = performance.now();
    this.steer();
    const same = now - this.aim.at < 250 && Math.hypot(x - this.aim.x, y - this.aim.y) < 6;
    const anchor = same && this.glide ? this.glide.anchor : this.pointUnder(x, y);
    this.aim = { x, y, at: now };
    this.zoomBy(amount, anchor, time);
  }

  /** The point of the model under a place on screen, or, off the model, level with what the camera turns about. */
  private pointUnder(x: number, y: number): THREE.Vector3 {
    const hit = this.pick(x, y);
    if (hit) return hit.point;
    const facing = this.camera.getWorldDirection(new THREE.Vector3());
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(facing, this.controls.target);
    return this.raycaster.ray.intersectPlane(plane, new THREE.Vector3()) ?? this.controls.target.clone();
  }

  /** Moves the view by some pixels, as if the model were held under the pointer. */
  private slide(dx: number, dy: number) {
    const now = performance.now();
    this.steer();
    if (now - this.slidAt > 200) this.settlePivot();
    this.slidAt = now;
    const per = this.unitsPerPixel(this.controls.target);
    const move = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0).multiplyScalar(dx * per)
      .addScaledVector(new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 1), -dy * per);
    this.camera.position.add(move);
    this.controls.target.add(move);
    this.dirty = true;
    this.movedAt = now;
  }

  /**
   * Puts the point the camera turns about on what is in the middle of the
   * view, without moving the picture. Far out that is level with the middle of
   * the model; close in it is the surface being looked at.
   */
  private settlePivot() {
    const eye = this.camera.position, target = this.controls.target;
    const along = target.clone().sub(eye);
    const d = along.length();
    if (d < 1e-6) return;
    along.divideScalar(d);
    const home = this.home();
    let depth = d;
    if (d > home.distance * 0.5) depth = home.target.clone().sub(eye).dot(along);
    else {
      this.raycaster.set(eye, along);
      const hit = this.cast();
      if (hit) depth = hit.point.distanceTo(eye);
    }
    if (depth > this.controls.minDistance) target.copy(eye).addScaledVector(along, depth);
  }

  /** Zooming out again brings the model back to the middle by the time all of it is in view. */
  private driftHome(d: number, factor: number) {
    const home = this.home();
    const near = THREE.MathUtils.clamp((d / home.distance - 0.4) / 0.5, 0, 1);
    if (!near) return;
    const back = home.target.clone().sub(this.controls.target).multiplyScalar(Math.min(near * (1 - 1 / factor) * 3, 1));
    this.controls.target.add(back);
    this.camera.position.add(back);
  }

  /** Stops the view from leaving the model behind. */
  private keepInView() {
    const box = this.scope?.box ?? this.bodyBox;
    const target = this.controls.target;
    const held = keepInside(target.toArray(), box.min.toArray(), box.max.toArray(), 0.05);
    const back = new THREE.Vector3(...held).sub(target);
    if (back.lengthSq() < 1e-12) return;
    target.add(back);
    this.camera.position.add(back);
    this.dirty = true;
  }

  /** How many metres one CSS pixel covers at the point the camera turns about. */
  metresPerPixel() {
    const d = this.camera.position.distanceTo(this.controls.target);
    const half = THREE.MathUtils.degToRad(this.camera.fov / 2);
    return ((2 * d * Math.tan(half)) / (this.canvas.clientHeight || 1)) * (this.scope?.unit ?? 1);
  }

  private orbit(dx: number, dy: number) {
    this.steer();
    this.settlePivot();
    const offset = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(offset);
    sph.theta += dx;
    sph.phi = THREE.MathUtils.clamp(sph.phi + dy, 0.05, Math.PI - 0.05);
    this.camera.position.copy(this.controls.target).add(offset.setFromSpherical(sph));
    this.dirty = true;
  }

  // ---------- input ----------

  private pick(x: number, y: number): { part: Part; point: THREE.Vector3 } | null {
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.cast();
  }

  /** The first part the raycaster's ray meets. */
  private cast(): { part: Part; point: THREE.Vector3 } | null {
    if (this.pickablesStale) {
      this.pickables = [];
      for (const p of this.live.values()) {
        const mesh = this.meshOf(p);
        if (mesh?.visible && mesh.userData.pick) this.pickables.push(mesh);
      }
      this.pickablesStale = false;
    }
    // A point on the removed side of the cut is not there to be clicked.
    const cutting = this.clip.length > 0;
    this.raycaster.firstHitOnly = !cutting;
    const hit = this.raycaster.intersectObjects(this.pickables, false).find((h) => !cutting || this.cutPlane.distanceToPoint(h.point) >= 0);
    return hit ? { part: hit.object.userData.part as Part, point: hit.point } : null;
  }

  private setHover(part: Part | null, x: number, y: number) {
    if (part !== this.hovered) {
      const prev = this.hovered;
      this.hovered = part;
      if (prev) this.look(prev);
      if (part) this.look(part);
      this.dirty = true;
      this.canvas.classList.toggle('over-part', part !== null);
    }
    this.events.hover(part?.info ?? null, x, y);
  }

  private onMove(e: PointerEvent) {
    if (this.down && Math.hypot(e.clientX - this.down.x, e.clientY - this.down.y) > 5) {
      if (!this.dragging) {
        this.dragging = true;
        this.canvas.classList.add('dragging');
        this.setHover(null, 0, 0);
      }
      return;
    }
    if (this.dragging || e.pointerType !== 'mouse') return;
    this.pendingHover = { x: e.clientX, y: e.clientY };
  }

  private onUp(e: PointerEvent) {
    this.touches.delete(e.pointerId);
    // Letting go after a pinch is not a tap.
    const pinched = this.several;
    if (!this.touches.size) this.several = false;
    const wasClick = e.type === 'pointerup' && e.button === 0 && !pinched && this.down && !this.dragging && performance.now() - this.down.t < 600;
    this.down = null;
    this.dragging = false;
    this.canvas.classList.remove('dragging');
    if (!wasClick) return;
    const now = performance.now(), last = this.lastTap;
    const twice = now - last.at < 350 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 24;
    // The first click of the two has already selected the part, and may have moved the view to show it.
    if (twice) {
      this.lastTap.at = -Infinity;
      if (last.hit) this.approach(last.hit);
      return;
    }
    const hit = this.pick(e.clientX, e.clientY);
    this.lastTap = { x: e.clientX, y: e.clientY, at: now, hit: hit?.point ?? null };
    this.select(hit?.part.info.id ?? null, hit?.point);
  }

  /** Flies closer to a point and turns about it from then on. */
  private approach(point: THREE.Vector3) {
    const d = this.camera.position.distanceTo(point);
    this.flyTo(point.clone(), Math.max(d * 0.4, this.controls.minDistance * 1.5));
  }

  private onWheel(e: WheelEvent) {
    e.preventDefault();
    e.stopImmediatePropagation();
    const now = performance.now();
    const asks = this.scrolls.read(e as WheelEvent & { wheelDeltaY?: number }, now);
    // A wheel moves in jumps, which are smoothed out; fingers are followed closely.
    if ('zoom' in asks) this.zoomAt(asks.zoom, e.clientX, e.clientY, e.ctrlKey || e.metaKey ? 0.025 : 0.05);
    else this.slide(asks.dx, asks.dy);
  }

  /** Safari on a Mac reports a trackpad pinch with events of its own. */
  private watchSafariPinch() {
    type Pinch = UIEvent & { scale: number; clientX: number; clientY: number };
    let scale = 1;
    const on = (name: string, run: (e: Pinch) => void) =>
      this.canvas.addEventListener(name, (e) => { e.preventDefault(); if (!this.touches.size) run(e as Pinch); }, { passive: false });
    on('gesturestart', () => { scale = 1; });
    on('gesturechange', (e) => {
      if (!(e.scale > 0)) return;
      this.zoomAt(Math.log(e.scale / scale) * 1.3, e.clientX, e.clientY, 0.025);
      scale = e.scale;
    });
    on('gestureend', () => {});
  }

  private onKey(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const step = 0.12, far = 60;
    const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrow && e.shiftKey) this.slide(arrow[0] * far, arrow[1] * far);
    else if (arrow) this.orbit(arrow[0] * step, arrow[1] * step);
    else if (e.key === '+' || e.key === '=') this.zoom(0.75);
    else if (e.key === '-') this.zoom(1 / 0.75);
    else return;
    e.preventDefault();
  }

  // ---------- frame ----------

  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.offset();
    this.dirty = true;
  }

  /** Points the camera so that what it looks at sits `shift` away from the middle of the canvas. */
  private offset() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const { x, y } = this.shift;
    if (x || y) this.camera.setViewOffset(w, h, -x, -y, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  private slideOver(seconds: number) {
    const goal = { x: (this.inset.left - this.inset.right) / 2, y: (this.inset.top - this.inset.bottom) / 2 };
    const dx = goal.x - this.shift.x, dy = goal.y - this.shift.y;
    if (!dx && !dy) return;
    const k = Math.hypot(dx, dy) < 0.5 ? 1 : ease(seconds, 0.07);
    this.shift = k === 1 ? goal : { x: this.shift.x + dx * k, y: this.shift.y + dy * k };
    this.offset();
    this.dirty = true;
    this.movedAt = performance.now();
  }

  /** Moves the view just enough to bring the selected point out from under a panel. */
  reveal(covered: Insets) {
    if (!this.selected || this.tween || this.glide) return;
    const at = this.anchorOnScreen();
    const r = this.canvas.getBoundingClientRect();
    if (!at) return;
    const edge = 36;
    const into = (v: number, lo: number, hi: number) => (lo > hi ? 0 : v < lo ? v - lo : v > hi ? v - hi : 0);
    const dx = into(at.x, r.left + covered.left + edge, r.right - covered.right - edge);
    const dy = into(at.y, r.top + covered.top + edge, r.bottom - covered.bottom - edge);
    if (!dx && !dy) return;
    const per = this.unitsPerPixel(this.anchor);
    const target = this.controls.target.clone()
      .addScaledVector(new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0), dx * per)
      .addScaledVector(new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 1), -dy * per);
    this.flyTo(target, this.camera.position.distanceTo(this.controls.target));
  }

  /** Uses a moment when the view is still to prepare shapes for `pick`. */
  private growTrees() {
    const until = performance.now() + 5;
    while (this.treeless.length && performance.now() < until) {
      const shape = this.treeless.pop()!;
      if (!shape.boundsTree) shape.boundsTree = new MeshBVH(shape);
    }
  }

  /**
   * On a device that cannot keep up, draws with fewer pixels while the view
   * moves and with all of them again once it is still.
   */
  private pace(now: number, seconds: number) {
    const moving = now - this.movedAt < 120;
    if (moving) {
      const b = this.beat;
      // A gap this long is a page in the background, not a slow drawing.
      if (seconds > 0.09) { b.frames = 0; return; }
      b.frames++;
      b.mean = b.frames === 1 ? seconds : b.mean * 0.85 + seconds * 0.15;
      if (b.frames > 12 && b.mean > 0.024 && this.brisk > 0.55) {
        this.brisk *= 0.75;
        b.frames = 0;
      }
    } else this.beat.frames = 0;
    const want = moving || now - this.movedAt < 260 ? this.brisk : 1;
    // Going down waits for a movement; coming back up waits for it to end.
    if (want === this.sharpness || (!moving && want < this.sharpness)) return;
    this.sharpness = want;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * want);
    this.dirty = true;
  }

  private step() {
    const now = performance.now();
    const seconds = Math.min((now - this.steppedAt) / 1000, 0.1);
    this.steppedAt = now;
    this.pace(now, seconds);
    this.slideOver(seconds);

    // What is under the pointer is only looked up once the view is still.
    if (this.pendingHover && now - this.movedAt > 90) {
      const { x, y } = this.pendingHover;
      this.pendingHover = null;
      this.setHover(this.pick(x, y)?.part ?? null, x, y);
    }

    if (this.tween) {
      const tw = this.tween;
      const k = Math.min((performance.now() - tw.t0) / tw.ms, 1);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      let dir = this.camera.position.clone().sub(this.controls.target).normalize();
      if (this.swing) dir = this.swing.from.clone().lerp(this.swing.to, e).normalize();
      this.controls.target.lerpVectors(tw.fromT, tw.toT, e);
      const d = THREE.MathUtils.lerp(tw.fromD, tw.toD, e);
      this.camera.position.copy(this.controls.target).addScaledVector(dir, d);
      if (k >= 1) { this.tween = null; this.swing = null; }
      this.dirty = true;
      this.movedAt = now;
    }

    if (this.glide) {
      const { left, anchor, time } = this.glide;
      const part = reducedMotion.matches || Math.abs(left) < 0.004 ? left : left * ease(seconds, time);
      const d = this.camera.position.distanceTo(this.controls.target);
      const factor = THREE.MathUtils.clamp(d * Math.exp(-part), this.controls.minDistance, this.controls.maxDistance) / d;
      const fixed = anchor.toArray() as Vec;
      this.camera.position.set(...scaleAbout(this.camera.position.toArray(), fixed, factor));
      this.controls.target.set(...scaleAbout(this.controls.target.toArray(), fixed, factor));
      if (factor > 1) this.driftHome(d * factor, factor);
      this.glide = part === left ? null : { left: left - part, anchor, time };
      this.dirty = true;
      this.movedAt = now;
    }
    if (this.steered && !this.tween) this.keepInView();

    if (this.controls.update()) this.dirty = true;
    if (this.onTick?.(now)) this.dirty = true;
    if (!this.dirty) {
      if (now - this.movedAt > 400) this.growTrees();
      return;
    }
    this.dirty = false;
    this.drawn = true;
    this.renderer.render(this.scene, this.camera);
    if (this.overlay.children.length) {
      // Drawn after the model with a fresh depth, so it shows through whatever holds it.
      this.renderer.autoClear = false;
      this.renderer.clearDepth();
      this.renderer.render(this.overlayScene, this.camera);
      this.renderer.autoClear = true;
    }
    this.events.frame();
  }
}
