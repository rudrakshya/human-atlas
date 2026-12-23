// A red blood cell, computed from the shape measured by Evans and Fung
// (Microvascular Research 4, 335-347, 1972): the half-thickness at distance r
// from the axis of an average resting human red cell is
//   z(r) = (R/2) * sqrt(1 - (r/R)^2) * (C0 + C1 (r/R)^2 + C2 (r/R)^4)
// with R = 3.91 micrometres. No file is involved.

export const RADIUS = 3.91; // micrometres
const C0 = 0.207161, C1 = 2.002558, C2 = -1.122762;

/** Half-thickness in micrometres at distance `r` micrometres from the axis. */
export function halfThickness(r) {
  const q = Math.min(1, Math.abs(r) / RADIUS) ** 2;
  return (RADIUS / 2) * Math.sqrt(Math.max(0, 1 - q)) * (C0 + C1 * q + C2 * q * q);
}

/** The cell surface as a mesh in micrometres, lying flat with its axis along y. */
export function redCellSurface(rings = 72, spokes = 128) {
  const positions = [], indices = [];
  // Rings are packed towards the rim, where the surface turns over.
  const radii = Array.from({ length: rings + 1 }, (_, i) => RADIUS * Math.sin((i / rings) * (Math.PI / 2)));
  for (const sign of [1, -1]) {
    const base = positions.length / 3;
    positions.push(0, sign * halfThickness(0), 0);
    for (let i = 1; i <= rings; i++) {
      for (let j = 0; j < spokes; j++) {
        const a = (j / spokes) * Math.PI * 2;
        positions.push(radii[i] * Math.cos(a), sign * halfThickness(radii[i]), radii[i] * Math.sin(a));
      }
    }
    const at = (i, j) => base + 1 + (i - 1) * spokes + (j % spokes);
    for (let j = 0; j < spokes; j++) {
      const tri = [base, at(1, j + 1), at(1, j)];
      indices.push(...(sign > 0 ? tri : [tri[0], tri[2], tri[1]]));
      for (let i = 1; i < rings; i++) {
        const quad = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i, j), at(i + 1, j + 1), at(i + 1, j)];
        indices.push(...(sign > 0 ? quad : [quad[0], quad[2], quad[1], quad[3], quad[5], quad[4]]));
      }
    }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}
