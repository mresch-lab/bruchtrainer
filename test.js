// Selbsttest: node test.js
// Rechnet Aufgaben mit einem eigenen, unabhängigen Rechenwerk (BigInt) aus der Angabe nach.
const B = require('./bruch.js');

const g = (a, b) => { a = a < 0n ? -a : a; while (b) [a, b] = [b, a % b]; return a; };
const R = (n, d = 1n) => { if (d === 0n) throw new Error('div0'); if (d < 0n) { n = -n; d = -d; } const k = g(n, d) || 1n; return [n / k, d / k]; };
const op = (x, o, y) => o === '+' ? R(x[0] * y[1] + y[0] * x[1], x[1] * y[1]) : o === '-' ? R(x[0] * y[1] - y[0] * x[1], x[1] * y[1])
  : o === '*' ? R(x[0] * y[0], x[1] * y[1]) : R(x[0] * y[1], x[1] * y[0]);

// TeX-Ausdruck aus der Angabe parsen (Klammer vor Punkt vor Strich)
function evalTex(s) {
  const re = /(\d+)\\frac\{(\d+)\}\{(\d+)\}|\\frac\{(\d+)\}\{(\d+)\}|(\d+)|\\cdot|:|\+|-|\\left[\(\[]|\\right[\)\]]/g;
  const t = []; let m;
  while ((m = re.exec(s))) {
    if (m[1]) t.push(R(BigInt(m[1]) * BigInt(m[3]) + BigInt(m[2]), BigInt(m[3])));
    else if (m[4]) t.push(R(BigInt(m[4]), BigInt(m[5])));
    else if (m[6]) t.push(R(BigInt(m[6])));
    else t.push(m[0].startsWith('\\left') ? '(' : m[0].startsWith('\\right') ? ')' : { '\\cdot': '*', ':': ':', '+': '+', '-': '-' }[m[0]]);
  }
  let i = 0;
  const atom = () => { const x = t[i++]; if (x === '(') { const v = sum(); i++; return v; } return x; };
  const prod = () => { let v = atom(); while (t[i] === '*' || t[i] === ':') { const o = t[i++]; v = op(v, o, atom()); } return v; };
  const sum = () => { let v = prod(); while (t[i] === '+' || t[i] === '-') { const o = t[i++]; v = op(v, o, prod()); } return v; };
  const v = sum(); if (i !== t.length) throw new Error('Parser: Rest in ' + s);
  return v;
}

function correctInput(task) {
  const a = task.answer;
  if (a.kind === 'frac') {
    const v = a.v;
    if (v.d === 1) return { w: String(v.n) };
    if (a.form === 'mixed' && v.n > v.d) return { w: String(Math.floor(v.n / v.d)), n: String(v.n % v.d), d: String(v.d) };
    return { n: String(v.n), d: String(v.d) };
  }
  if (a.kind === 'fracExact') return { n: String(a.n), d: String(a.d) };
  if (a.kind === 'int') return { v: String(a.v) };
  if (a.kind === 'dec') return { v: B.toDec(a.v).str };
  return { v: a.v };
}

let n = 0, errors = 0;
const fail = (task, msg) => { errors++; if (errors < 20) console.log('FEHLER', task.topic, task.level, msg, '\n  ', task.prompt); };
const stats = {};
for (const topic of B.TOPICS) {
  for (const L of [1, 2, 3]) {
    for (let s = 0; s < 3000; s++) {
      const task = B.generate(topic.id, L, s * 7919 + L);
      n++;
      const all = JSON.stringify(task);
      if (/NaN|undefined|Infinity/.test(all)) fail(task, 'NaN/undefined');
      if (!task.steps.length) fail(task, 'kein Lösungsweg');
      const c = B.check(task, correctInput(task));
      if (c.status !== 'correct') fail(task, 'richtige Antwort nicht akzeptiert: ' + c.status + ' ' + c.msg);
      for (const t of task.traps || []) {
        const same = t.v instanceof B.Fr ? (task.answer.v instanceof B.Fr && t.v.eq(task.answer.v)) : t.v === task.answer.v;
        if (same) fail(task, 'Falle = richtige Antwort');
      }
      // Unabhängig nachrechnen
      const m = /^Berechne: \$(.*)\$$/.exec(task.prompt);
      if (m && task.answer.kind === 'frac') {
        const [p, q] = evalTex(m[1]);
        if (BigInt(task.answer.v.n) !== p || BigInt(task.answer.v.d) !== q) fail(task, `Ergebnis falsch: ${task.answer.v.n}/${task.answer.v.d} statt ${p}/${q}`);
        // Ungekürzte Eingabe muss „fast“ ergeben
        if (task.answer.v.d > 1) {
          const k = 2, v = task.answer.v;
          const r = B.check(task, { n: String(v.n * k), d: String(v.d * k) });
          if (r.status !== 'almost') fail(task, 'ungekürzt nicht als „fast“ erkannt');
        }
        // letzte Zeile des Lösungswegs endet mit dem Ergebnis
        const last = task.steps.filter(s => s.tex).pop().tex;
        const v = task.answer.v, endings = [B.T(v), B.T(v, true)];
        if (!endings.some(e => last.endsWith(e))) fail(task, 'Lösungsweg endet nicht mit Ergebnis: ' + last);
      }
      const k = /^Kürze vollständig: \$\\frac\{(\d+)\}\{(\d+)\}\$$/.exec(task.prompt);
      if (k) { const [p, q] = R(BigInt(k[1]), BigInt(k[2])); if (BigInt(task.answer.v.n) !== p || BigInt(task.answer.v.d) !== q) fail(task, 'Kürzen falsch'); }
      const d = /^Schreibe als Dezimalzahl: \$\\frac\{(\d+)\}\{(\d+)\}\$$/.exec(task.prompt);
      if (d) { const dec = B.toDec(task.answer.v).str; if (Math.abs(parseFloat(dec.replace(',', '.')) - (+d[1]) / (+d[2])) > 1e-9) fail(task, 'Dezimal falsch'); }
      const key = topic.id + L;
      stats[key] = stats[key] || new Set(); stats[key].add(task.prompt);
    }
  }
}
console.log(`${n} Aufgaben geprüft, ${errors} Fehler`);
console.log('verschiedene Angaben je Thema/Stufe (von 3000):', Object.entries(stats).map(([k, v]) => k + ':' + v.size).join('  '));
process.exit(errors ? 1 : 0);
