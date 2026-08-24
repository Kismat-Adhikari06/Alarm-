// Client-side math mission problem generator.
// Problems are generated without repeats within a single mission attempt.

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

/**
 * Generate a random arithmetic problem for the given difficulty.
 * Returns { text, answer }. Never division, never negative answers,
 * never the same problem twice within one mission (checked via `used`).
 */
export function generateMathProblem(difficulty, usedTexts = new Set()) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const p = build(difficulty);
    if (!usedTexts.has(p.text)) return p;
  }
  return build(difficulty); // practically unreachable
}

function build(difficulty) {
  if (difficulty === 'easy') return buildEasy();
  if (difficulty === 'medium') return buildMedium();
  return buildHard();
}

function buildEasy() {
  // Single digits, addition/subtraction only.
  let a = rand(1, 9);
  let b = rand(1, 9);
  if (Math.random() < 0.5) return { text: `${a} + ${b}`, answer: a + b };
  if (b > a) [a, b] = [b, a]; // keep answers non-negative
  return { text: `${a} − ${b}`, answer: a - b };
}

function buildMedium() {
  // Two digits, + − ×.
  const r = Math.random();
  if (r < 0.35) {
    const a = rand(10, 99);
    const b = rand(10, 99);
    return { text: `${a} + ${b}`, answer: a + b };
  }
  if (r < 0.7) {
    let a = rand(10, 99);
    let b = rand(10, 99);
    if (b > a) [a, b] = [b, a];
    return { text: `${a} − ${b}`, answer: a - b };
  }
  const a = rand(3, 12);
  const b = rand(3, 12);
  return { text: `${a} × ${b}`, answer: a * b };
}

function buildHard() {
  // Two-to-three digit numbers, all operations, occasional two-step problems
  // (operator precedence applies: × before + −).
  if (Math.random() < 0.4) {
    const a = rand(11, 99);
    const b = rand(2, 9);
    const c = rand(2, 9);
    const variant = Math.random();
    if (variant < 0.4) return { text: `${a} + ${b} × ${c}`, answer: a + b * c };
    if (variant < 0.8) {
      const base = rand(b * c + 1, b * c + 90); // keeps the result non-negative
      return { text: `${base} − ${b} × ${c}`, answer: base - b * c };
    }
    return { text: `${b} × ${c} + ${a}`, answer: b * c + a };
  }
  const r = Math.random();
  if (r < 0.3) {
    const a = rand(100, 999);
    const b = rand(100, 999);
    return { text: `${a} + ${b}`, answer: a + b };
  }
  if (r < 0.6) {
    let a = rand(100, 999);
    let b = rand(100, 999);
    if (b > a) [a, b] = [b, a];
    return { text: `${a} − ${b}`, answer: a - b };
  }
  const a = rand(12, 49);
  const b = rand(3, 9);
  return { text: `${a} × ${b}`, answer: a * b };
}
