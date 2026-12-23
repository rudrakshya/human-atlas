// Tissue plates: HuBMAP Human Reference Atlas "functional tissue unit"
// illustrations. Each is an SVG drawing in which every cell shape carries an
// id, and a table says which cell type each id stands for.
// Pure functions, no file access.

/**
 * Removes anything that could run or fetch when the drawing is put on a page,
 * and trims the size. Shape ids and classes are kept.
 */
export function cleanSvg(svg) {
  let s = svg
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<script\b[^>]*\/>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject\s*>/gi, '')
    .replace(/<(iframe|object|embed|audio|video|animate|set)\b[\s\S]*?(<\/\1\s*>|\/>)/gi, '')
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    // Links may only point inside the drawing or carry an embedded picture.
    .replace(/\s(?:xlink:)?href\s*=\s*"(?!#|data:image\/(?:png|jpe?g|gif|webp);base64,)[^"]*"/gi, '')
    .replace(/\s(?:xlink:)?href\s*=\s*'(?!#|data:image\/(?:png|jpe?g|gif|webp);base64,)[^']*'/gi, '')
    .replace(/@import[^;]*;/gi, '')
    .replace(/url\(\s*["']?(?!#)[^)]*\)/gi, 'none')
    .replace(/javascript:/gi, '');
  // Path coordinates carry more decimals than a screen can show.
  s = s.replace(/\s(d|points)="([^"]*)"/g, (_, name, value) => ` ${name}="${value.replace(/(\d+\.\d{2})\d+/g, '$1').replace(/\s+/g, ' ').trim()}"`);
  return s.replace(/>\s+</g, '><').trim();
}

const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const attr = (tag, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1] ?? null;
// HuBMAP's table and its drawings do not always agree on capitals or plurals.
const loose = (id) => id.toLowerCase().replace(/s$/, '');

/**
 * Splits a cleaned drawing in two: the picture, and the layer of invisible
 * outlines ("Crosswalk") that says which shape is which cell. The picture can
 * then be shown as an image, and only the small outline layer has to live in
 * the page. Returns { art, cells, size: [width, height] }; in `cells` every
 * element keeps its id.
 */
export function splitPlate(svg) {
  const root = /<svg\b[^>]*>/.exec(svg);
  const box = root && attr(root[0], 'viewBox');
  if (!box) throw new Error('drawing has no viewBox');
  const [x0, y0, width, height] = box.trim().split(/[\s,]+/).map(Number);

  // Walk the tags to the outline layer, remembering which groups it sits inside.
  const tags = /<(\/?)([A-Za-z][\w:-]*)\b([^>]*?)(\/?)>/g;
  const open = [];
  let start = -1, end = -1, depthAtStart = 0, wrappers = [];
  for (let m; (m = tags.exec(svg)); ) {
    const [whole, closing, name, attrs, selfClosing] = m;
    if (closing) {
      open.pop();
      if (start >= 0 && open.length === depthAtStart) { end = m.index + whole.length; break; }
      continue;
    }
    if (start < 0 && name === 'g' && /\sid="Crosswalk"/.test(attrs)) {
      if (selfClosing) throw new Error('outline layer is empty');
      start = m.index;
      depthAtStart = open.length;
      for (const o of open.slice(1)) {
        if (o.name === 'svg') throw new Error('outline layer sits inside a nested drawing');
        const t = attr(o.tag, 'transform');
        if (t) wrappers.push(t);
      }
    }
    if (!selfClosing) open.push({ name, tag: whole });
  }
  if (start < 0 || end < 0) throw new Error('drawing has no outline layer');

  let layer = svg.slice(start, end).replace(/\s(class|style|data-name)="[^"]*"/g, '');
  for (const t of wrappers.reverse()) layer = `<g transform="${t}">${layer}</g>`;
  return {
    art: svg.slice(0, start) + svg.slice(end),
    cells: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x0} ${y0} ${width} ${height}">${layer}</svg>`,
    size: [width, height],
  };
}

/**
 * The cell types drawn on a plate, from the table that comes with it.
 * `mapping` is the plate's list of { svg_id, svg_group_id, label, representation_of };
 * `cells` is the outline layer from splitPlate. A type is returned only if its
 * group is really in the drawing; `id` is the id as the drawing spells it.
 */
export function plateParts(mapping, cells) {
  const drawn = new Map();
  for (const m of cells.matchAll(/<g\b[^>]*\sid="([^"]*)"/g)) if (!drawn.has(loose(m[1]))) drawn.set(loose(m[1]), m[1]);
  const groups = new Map();
  for (const m of mapping) {
    if (!m.svg_group_id) continue;
    let g = groups.get(m.svg_group_id);
    if (!g) { g = { key: m.svg_group_id, label: m.label ?? m.svg_group_id, ontology: m.representation_of ?? '', shapes: 0 }; groups.set(m.svg_group_id, g); }
    g.shapes++;
  }
  const out = [];
  for (const g of groups.values()) {
    const id = drawn.get(loose(g.key));
    if (!id) continue;
    // "a; b" lists alternative names; the first is the specific one.
    const name = sentence(g.label.split(';')[0].trim().replace(/_/g, ' '));
    const cl = /CL_(\d+)/.exec(g.ontology);
    out.push({ id, name, shapes: g.shapes, ...(cl ? { ref: `Cell Ontology CL:${cl[1]}` } : {}) });
  }
  // Two types that share a name (HuBMAP's labels sometimes do) are told apart by the drawing's own ids.
  const seen = new Map();
  for (const p of out) seen.set(p.name, (seen.get(p.name) ?? 0) + 1);
  for (const p of out) if (seen.get(p.name) > 1) p.name = sentence(p.id.replace(/_/g, ' ').toLowerCase());
  return out.sort((a, b) => a.name.localeCompare(b.name));
}
