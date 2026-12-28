// Tells a journey again on another body. The words, sources, meters and
// questions come from the first telling, so a correction there reaches both.
// What depends on the body's own parts does not: every step must say afresh
// what lights up, where the marker goes, what moves and what to add about it.

/** Replaces one passage of a text. Fails if the passage is no longer there, so an edit to the first telling cannot slip by. */
export function swap(text, passage, by) {
  if (text.split(passage).length !== 2) throw new Error(`The text no longer has, just once: “${passage.slice(0, 60)}…”`);
  return text.replace(passage, () => by);
}

/**
 * `steps` gives, by step id, what is different. `lit` and `tracks` are always
 * needed. `modelHolds: true` says that a sentence about “this model” in the
 * first telling was read and is true of this body too.
 */
export function retell(base, { steps, quiz = [], ...own }) {
  const unknown = Object.keys(steps).filter((id) => !base.steps.some((s) => s.id === id));
  if (unknown.length) throw new Error(`Journey “${base.id}” has no step called ${unknown.join(', ')}`);
  return {
    id: base.id, title: base.title, blurb: base.blurb, drawn: base.drawn, meter: base.meter,
    ...own,
    quiz: [...base.quiz, ...quiz],
    steps: base.steps.map((s) => {
      const mine = steps[s.id];
      if (!mine?.lit || !mine.tracks) throw new Error(`Journey “${base.id}”, step “${s.id}”: what lights up and where the marker goes must be given for this body`);
      const { modelHolds, ...change } = mine;
      const step = { id: s.id, title: s.title, real: s.real, sped: s.sped, sources: s.sources, simple: s.simple, detail: s.detail, meter: s.meter, look: s.look, from: s.from, ...change };
      for (const key of ['simple', 'detail']) {
        if (step[key] === s[key] && /\b(this|the) model\b/i.test(s[key]) && !modelHolds) throw new Error(`Journey “${base.id}”, step “${s.id}”: a sentence about the model was written for another body; read it, then reword it or set modelHolds`);
      }
      return step;
    }),
  };
}
