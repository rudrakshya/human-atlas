// Draws a molecule from the compact binary the pipeline writes: every atom as
// a sphere, or each chain as a tube through its backbone.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export type MoleculeStyle = 'atoms' | 'backbone';

export interface MoleculePart {
  id: string;
  /** First atom and how many. */
  atoms: [number, number];
  /** Unbroken stretches of backbone: first trace point and how many. */
  traces: [number, number][];
  kind: 'protein' | 'nucleic' | 'bound';
}

export interface MoleculeInfo {
  atoms: number;
  tracePoints: number;
  /** Distance from the centre to the furthest atom, in ångströms. */
  radius: number;
  parts: MoleculePart[];
}

export interface BuiltMolecule {
  group: THREE.Group;
  /** For each style, the object that draws each part. */
  objects: Record<MoleculeStyle, Map<string, THREE.Mesh>>;
  box: THREE.Box3;
}

/** How large the molecule is drawn: its furthest atom sits this far from the centre, in scene units. */
export const MOLECULE_RADIUS = 0.25;

// Atom sizes in ångströms, in the order of ELEMENTS in pipeline/sources/pdb.mjs
// (C N O S P Fe Zn Mg Ca Na K Se); the last is any other element.
const ATOM_RADIUS = [1.7, 1.55, 1.52, 1.8, 1.8, 1.6, 1.4, 1.6, 1.9, 1.9, 2.2, 1.9, 1.7];
const TUBE_RADIUS = { protein: 1.25, nucleic: 2.1 };

const placeholder = new THREE.MeshBasicMaterial();

/**
 * `cut` returns the cutting plane in world space, or null when nothing is cut;
 * a click must not land on an atom that the cut has removed.
 */
export function buildMolecule(buffer: ArrayBuffer, info: MoleculeInfo, cut: () => THREE.Plane | null): BuiltMolecule {
  const floats = (info.atoms + info.tracePoints) * 3;
  if (buffer.byteLength !== floats * 4 + info.atoms) throw new Error('Molecule file does not match its description');
  const xyz = new Float32Array(buffer, 0, info.atoms * 3);
  const trace = new Float32Array(buffer, info.atoms * 12, info.tracePoints * 3);
  const element = new Uint8Array(buffer, floats * 4, info.atoms);

  const group = new THREE.Group();
  group.scale.setScalar(MOLECULE_RADIUS / info.radius);
  group.updateMatrixWorld(true);

  // Fewer triangles per sphere when there are tens of thousands of them.
  const ball = new THREE.IcosahedronGeometry(1, info.atoms > 9000 ? 1 : 2);
  const objects: BuiltMolecule['objects'] = { atoms: new Map(), backbone: new Map() };
  const m = new THREE.Matrix4();
  const box = new THREE.Box3();

  for (const part of info.parts) {
    const [first, count] = part.atoms;
    const spheres = new THREE.InstancedMesh(ball, placeholder, count);
    for (let i = 0; i < count; i++) {
      const a = (first + i) * 3;
      const r = ATOM_RADIUS[Math.min(element[first + i], ATOM_RADIUS.length - 1)];
      m.makeScale(r, r, r).setPosition(xyz[a], xyz[a + 1], xyz[a + 2]);
      spheres.setMatrixAt(i, m);
    }
    spheres.instanceMatrix.needsUpdate = true;
    spheres.computeBoundingSphere();
    spheres.userData.sphere = spheres.boundingSphere;
    spheres.raycast = atomPicker(spheres, xyz, element, first, count, cut);
    group.add(spheres);
    objects.atoms.set(part.id, spheres);
    box.union(new THREE.Box3().setFromBufferAttribute(new THREE.BufferAttribute(xyz.subarray(first * 3, (first + count) * 3), 3)));

    const tube = part.kind === 'bound' ? null : backbone(trace, part.traces, TUBE_RADIUS[part.kind]);
    if (tube) {
      const mesh = new THREE.Mesh(tube, placeholder);
      mesh.visible = false;
      group.add(mesh);
      objects.backbone.set(part.id, mesh);
    } else {
      // A bound molecule, or a chain too short to trace, stays as atoms.
      objects.backbone.set(part.id, spheres);
    }
  }

  box.expandByScalar(2.2).applyMatrix4(group.matrixWorld);
  return { group, objects, box };
}

function backbone(trace: Float32Array, runs: [number, number][], radius: number): THREE.BufferGeometry | null {
  const pieces: THREE.BufferGeometry[] = [];
  for (const [first, count] of runs) {
    if (count < 2) continue;
    const points: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) points.push(new THREE.Vector3().fromArray(trace, (first + i) * 3));
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    pieces.push(new THREE.TubeGeometry(curve, (count - 1) * 4, radius, 7, false));
    for (const end of [points[0], points[count - 1]]) pieces.push(new THREE.SphereGeometry(radius, 7, 5).translate(end.x, end.y, end.z));
  }
  if (!pieces.length) return null;
  const merged = mergeGeometries(pieces);
  for (const p of pieces) p.dispose();
  merged.computeBoundingSphere();
  return merged;
}

/**
 * A ray test against the atoms themselves. The built-in one tries every
 * triangle of every sphere, which is far too slow for a large molecule.
 */
function atomPicker(mesh: THREE.InstancedMesh, xyz: Float32Array, element: Uint8Array, first: number, count: number, cut: () => THREE.Plane | null) {
  const inverse = new THREE.Matrix4();
  const ray = new THREE.Ray();
  const world = new THREE.Vector3();
  return (raycaster: THREE.Raycaster, hits: THREE.Intersection[]) => {
    if (!mesh.visible) return;
    inverse.copy(mesh.matrixWorld).invert();
    ray.copy(raycaster.ray).applyMatrix4(inverse);
    if (!ray.intersectsSphere(mesh.boundingSphere!)) return;
    const plane = cut();
    const o = ray.origin, d = ray.direction;
    const kept = (t: number) => !plane || plane.distanceToPoint(world.copy(d).multiplyScalar(t).add(o).applyMatrix4(mesh.matrixWorld)) >= 0;
    let best = Infinity;
    for (let i = 0; i < count; i++) {
      const a = (first + i) * 3;
      const x = xyz[a] - o.x, y = xyz[a + 1] - o.y, z = xyz[a + 2] - o.z;
      const along = x * d.x + y * d.y + z * d.z;
      if (along < 0 || along - 2.3 > best) continue;
      const r = ATOM_RADIUS[Math.min(element[first + i], ATOM_RADIUS.length - 1)];
      const off2 = x * x + y * y + z * z - along * along;
      if (off2 > r * r) continue;
      const half = Math.sqrt(r * r - off2);
      // Where the ray enters the atom; if the cut removed that side, where it leaves.
      let t = along - half;
      if (t < 0 || !kept(t)) {
        t = along + half;
        if (!kept(t)) continue;
      }
      if (t < best) best = t;
    }
    if (best === Infinity) return;
    const point = new THREE.Vector3().copy(d).multiplyScalar(best).add(o).applyMatrix4(mesh.matrixWorld);
    const distance = raycaster.ray.origin.distanceTo(point);
    if (distance < raycaster.near || distance > raycaster.far) return;
    hits.push({ distance, point, object: mesh });
  };
}
