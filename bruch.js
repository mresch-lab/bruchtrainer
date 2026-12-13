/* Bruchtrainer – Aufgabengeneratoren, Lösungswege und Kontrolle.
   Keine Abhängigkeiten. Läuft im Browser (window.Bruch) und in Node (require). */
(function (root) {
  'use strict';

  // ------------------------------------------------------------------ Zufall
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  let rnd = Math.random;
  const ri = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const chance = p => rnd() < p;
  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // ------------------------------------------------------------------ Zahlen
  const gcd = (a, b) => { a = Math.abs(a); b = Math.abs(b); while (b) [a, b] = [b, a % b]; return a; };
  const lcm = (a, b) => a / gcd(a, b) * b;

  class Fr {
    constructor(n, d = 1) {
      if (!Number.isInteger(n) || !Number.isInteger(d) || d === 0) throw new Error('Bruch ' + n + '/' + d);
      if (d < 0) { n = -n; d = -d; }
      this.n = n; this.d = d;
    }
    red() { const g = gcd(this.n, this.d) || 1; return new Fr(this.n / g, this.d / g); }
    add(o) { return new Fr(this.n * o.d + o.n * this.d, this.d * o.d).red(); }
    sub(o) { return new Fr(this.n * o.d - o.n * this.d, this.d * o.d).red(); }
    mul(o) { return new Fr(this.n * o.n, this.d * o.d).red(); }
    div(o) { if (o.n === 0) throw new Error('Division durch 0'); return new Fr(this.n * o.d, this.d * o.n).red(); }
    inv() { return new Fr(this.d, this.n); }
    eq(o) { return this.n * o.d === o.n * this.d; }
    cmp(o) { const x = this.n * o.d - o.n * this.d; return x < 0 ? -1 : x > 0 ? 1 : 0; }
    isInt() { return this.n % this.d === 0; }
  }
  const apply = (a, op, b) => op === '+' ? a.add(b) : op === '-' ? a.sub(b) : op === '*' ? a.mul(b) : a.div(b);

  function properFr(maxD, minD = 2) {
    for (;;) { const d = ri(minD, maxD), n = ri(1, d - 1); if (gcd(n, d) === 1) return new Fr(n, d); }
  }
  function coprimeTo(d, lo = 1, hi = d - 1) {
    for (;;) { const n = ri(lo, hi); if (gcd(n, d) === 1) return n; }
  }

  // ------------------------------------------------------------------ TeX
  const F = (n, d) => `\\frac{${n}}{${d}}`;
  function T(x, mixed) {
    if (x.d === 1) return String(x.n);
    if (mixed && x.n > x.d) return `${Math.floor(x.n / x.d)}${F(x.n % x.d, x.d)}`;
    return F(x.n, x.d);
  }
  const OPT = { '+': '+', '-': '-', '*': '\\cdot', ':': ':' };
  const decTex = s => s.replace(',', '{,}');
  function toDec(v) { // nur abbrechende Dezimalzahlen
    let p = 1, len = 0; while (p % v.d) { p *= 10; len++; }
    const num = v.n * (p / v.d);
    if (len === 0) return { str: String(num), p, k: p / v.d, len };
    const s = String(num).padStart(len + 1, '0');
    return { str: s.slice(0, -len) + ',' + s.slice(-len), p, k: p / v.d, len };
  }
  function parseDec(s) {
    s = String(s).trim().replace(/\s/g, '').replace('.', ',');
    const m = /^(\d*),?(\d*)$/.exec(s);
    if (!m || (m[1] === '' && m[2] === '')) return null;
    const p = 10 ** m[2].length;
    return new Fr(parseInt((m[1] || '0') + m[2], 10), p).red();
  }
  const cancelFrac = (n, d) => { const g = gcd(n, d); return F(`\\cancel{${n}}^{${n / g}}`, `\\cancel{${d}}_{${d / g}}`); };

  // ------------------------------------------------------------------ Rechenbäume
  // Blatt: { v: Fr }   Knoten: { op, l, r }
  const prec = op => (op === '+' || op === '-') ? 1 : 2;
  function needsBr(c, p, side) {
    if (!c.op || !p) return false;
    if (prec(c.op) < prec(p.op)) return true;
    return side === 'r' && prec(c.op) === prec(p.op);
  }
  // Wie viele Klammerebenen stecken in einem Knoten (für die Klammergröße)?
  function innerLevels(nd) {
    if (!nd.op) return 0;
    return Math.max(...[['l', nd.l], ['r', nd.r]].map(([s, c]) => innerLevels(c) + (needsBr(c, nd, s) ? 1 : 0)));
  }
  // Runde Klammern; äußere größer als innere
  const BR = [null, ['\\biggl(', '\\biggr)'], ['\\Biggl(', '\\Biggr)'], ['\\Biggl(', '\\Biggr)']];

  function render(nd, p, side, ctx) {
    const u = ctx.units && ctx.units.get(nd);
    let s;
    if (u) s = u.tex;
    else if (!nd.op) s = (ctx.raw && nd.raw) ? cancelFrac(nd.raw.n, nd.raw.d) : T(nd.v);
    else s = `${render(nd.l, nd, 'l', ctx)} ${OPT[nd.op]} ${render(nd.r, nd, 'r', ctx)}`;
    if (nd.op && needsBr(nd, p, side)) { const b = BR[Math.min(3, innerLevels(nd) + 1)]; s = `${b[0]}${s}${b[1]}`; }
    if (u && ctx.brace && p) s = `\\underbrace{${s}}_{}`;
    return s;
  }
  const texTree = tree => render(tree, null, null, {});
  const clone = o => JSON.parse(JSON.stringify(o), (k, v) => (v && typeof v === 'object' && Object.keys(v).length === 2 && 'n' in v && 'd' in v) ? new Fr(v.n, v.d) : v);
  function walkLeaves(nd, f) { if (!nd.op) f(nd); else { walkLeaves(nd.l, f); walkLeaves(nd.r, f); } }
  function leftAssoc(vals, ops) { let t = { v: vals[0] }; ops.forEach((o, i) => { t = { op: o, l: t, r: { v: vals[i + 1] } }; }); return t; }

  function evalTree(nd) {
    if (!nd.op) return nd.v;
    const a = evalTree(nd.l), b = evalTree(nd.r);
    if (nd.op === '-' && a.cmp(b) < 0) throw new Error('negativ');
    if (nd.op === ':' && b.n === 0) throw new Error('div0');
    return apply(a, nd.op, b);
  }
  // Typischer Fehler: stur von links nach rechts (Punkt vor Strich ignoriert)
  function evalLeftToRight(tree) {
    const t = [];
    (function tok(nd, p, side) {
      if (!nd.op) { t.push(nd.v); return; }
      const br = needsBr(nd, p, side);
      if (br) t.push('(');
      tok(nd.l, nd, 'l'); t.push(nd.op); tok(nd.r, nd, 'r');
      if (br) t.push(')');
    })(tree, null, null);
    let i = 0;
    const atom = () => { const x = t[i++]; if (x === '(') { const v = ex(); i++; return v; } return x; };
    function ex() { let v = atom(); while (i < t.length && t[i] !== ')') { const op = t[i++]; v = apply(v, op, atom()); } return v; }
    try { const v = ex(); return v.n >= 0 ? v : null; } catch (e) { return null; }
  }

  // ------------------------------------------------------------------ Lösungsweg im Heft-Stil
  // Eine „Einheit“ ist eine Kette gleichrangiger Rechenzeichen (z. B. a + b − c oder a · b : c),
  // deren Glieder schon fertige Zahlen sind. Alle solchen Einheiten werden in einer Zeile
  // vorbereitet (unterklammert) und in der nächsten Zeile ausgerechnet – wie im Heft.
  function chainOf(nd) {
    const cls = prec(nd.op), stack = [];
    let x = nd;
    while (x.op && prec(x.op) === cls) { stack.push(x); x = x.l; }
    const operands = [x], ops = [], parents = [[stack[stack.length - 1], 'l']];
    for (let i = stack.length - 1; i >= 0; i--) { ops.push(stack[i].op); operands.push(stack[i].r); parents.push([stack[i], 'r']); }
    return { operands, ops, parents };
  }
  function readyUnits(tree) {
    const out = [];
    (function walk(nd, p) {
      if (!nd.op) return;
      const isRoot = !(p && prec(p.op) === prec(nd.op) && p.l === nd);
      if (isRoot) { const c = chainOf(nd); if (c.operands.every(o => !o.op)) { out.push(Object.assign({ nd }, c)); return; } }
      walk(nd.l, nd); walk(nd.r, nd);
    })(tree, null);
    return out;
  }
  function prepStrich(u) {
    const vs = u.operands.map(o => o.v), ds = vs.map(v => v.d);
    const same = ds.every(d => d === ds[0]);
    const L = ds.reduce(lcm, 1);
    const ex = vs.map(v => v.n * (L / v.d));
    let n0 = ex[0]; u.ops.forEach((o, i) => { n0 += (o === '+' ? 1 : -1) * ex[i + 1]; });
    const join = arr => arr.map((x, i) => (i ? ` ${u.ops[i - 1]} ` : '') + x).join('');
    const cellsOf = arr => arr.flatMap((x, i) => i ? [u.ops[i - 1], x] : [x]);
    const fracDens = [...new Set(ds.filter(d => d > 1))];
    return {
      needs: !same, tex: same ? join(vs.map(v => T(v))) : join(ex.map(e => F(e, L))),
      cells: same ? cellsOf(vs.map(v => T(v))) : cellsOf(ex.map(e => F(e, L))),
      value: new Fr(n0, L), raw: { n: n0, d: L }, cancels: 0,
      note: !same && fracDens.length > 1 ? `gemeinsamer Nenner: kgV(${fracDens.join(', ')}) = ${L}` : null,
      nums: [...ex, L, n0],
    };
  }
  function prepPunkt(u) {
    const fresh = u.operands.some(o => o.fresh);
    const hasDiv = u.ops.includes(':');
    const fs = u.operands.map((o, i) => (i > 0 && u.ops[i - 1] === ':') ? o.v.inv() : o.v);
    const N = fs.map(f => f.n), D = fs.map(f => f.d);
    let cancels = 0, changed = true;
    while (changed) {
      changed = false;
      for (let i = 0; i < N.length; i++) for (let j = 0; j < D.length; j++) {
        const g = gcd(N[i], D[j]);
        if (g > 1) { N[i] /= g; D[j] /= g; cancels++; changed = true; }
      }
    }
    const num = (o, now) => o === now ? String(o) : `\\cancel{${o}}^{${now}}`;
    const den = (o, now) => o === now ? String(o) : `\\cancel{${o}}_{${now}}`;
    let tex, cells;
    // Ist ein Faktor gerade erst ausgerechnet worden, bleibt er sichtbar stehen (kein gemeinsamer Bruchstrich)
    if (cancels || hasDiv || fresh) {
      const fac = fs.map((f, i) => f.d === 1 ? num(f.n, N[i]) : F(num(f.n, N[i]), den(f.d, D[i])));
      tex = fac.join(' \\cdot '); cells = fac.flatMap((x, i) => i ? ['\\cdot', x] : [x]);
    }
    else {
      const dd = fs.filter(f => f.d !== 1).map(f => f.d);
      tex = F(fs.map(f => f.n).join(' \\cdot '), dd.join(' \\cdot '));
      cells = [tex];
    }
    const pn = N.reduce((a, b) => a * b, 1), pd = D.reduce((a, b) => a * b, 1);
    return {
      needs: true, tex, cells, value: new Fr(pn, pd).red(), raw: null, cancels,
      note: hasDiv ? 'Dividieren heißt: mit dem Kehrwert multiplizieren' : null,
      nums: [...fs.map(f => f.n), ...fs.map(f => f.d), pn, pd],
    };
  }
  function solve(tree0) {
    const tree = clone(tree0);
    // Spalten = Glieder und Rechenzeichen der obersten Ebene, damit alles schön untereinander steht
    function row(ctx) {
      const E = ctx.units;
      if (!tree.op) return [ctx.raw && tree.raw ? cancelFrac(tree.raw.n, tree.raw.d) : T(tree.v)];
      if (E && E.has(tree)) return E.get(tree).cells;
      const c = chainOf(tree);
      return c.operands.flatMap((o, i) => {
        const cell = render(o, c.parents[i][0], c.parents[i][1], ctx);
        return i ? [OPT[c.ops[i - 1]], cell] : [cell];
      });
    }
    const first = row({});
    const lines = [{ plain: first.join('|'), cells: first }];
    const notes = []; let cancels = 0; const nums = [];
    for (let guard = 0; tree.op; guard++) {
      if (guard > 40) throw new Error('Lösungsweg-Schleife');
      const E = new Map();
      for (const u of readyUnits(tree)) {
        const strich = prec(u.nd.op) === 1;
        const pr = strich ? prepStrich(u) : prepPunkt(u);
        const fresh = u.operands.some(o => o.fresh), rawFresh = u.operands.some(o => o.fresh && o.raw);
        const freshDivisor = u.operands.some((o, i) => o.fresh && i > 0 && u.ops[i - 1] === ':');
        // erst das Zwischenergebnis sauber hinschreiben, bevor man damit weiterarbeitet
        if (rawFresh || freshDivisor || (strich && pr.needs && fresh)) continue;
        E.set(u.nd, Object.assign(u, pr));
      }
      const plain = row({ units: E, raw: true, brace: false }).join('|');
      const cells = row({ units: E, raw: true, brace: true });
      const last = lines[lines.length - 1];
      if (plain === last.plain) last.cells = cells; else lines.push({ plain, cells });
      walkLeaves(tree, l => { delete l.fresh; delete l.raw; });
      for (const [nd, u] of E) {
        if (u.note && !notes.includes(u.note)) notes.push(u.note);
        cancels += u.cancels; nums.push(...u.nums);
        const v = u.value.red();
        const raw = (u.raw && u.raw.d > 1 && gcd(u.raw.n, u.raw.d) > 1) ? u.raw : null;
        Object.keys(nd).forEach(k => delete nd[k]);
        nd.v = v; nd.fresh = true; if (raw) nd.raw = raw;
      }
    }
    const fin = tree.raw ? `${cancelFrac(tree.raw.n, tree.raw.d)} = ${T(tree.v)}` : T(tree.v);
    lines.push({ plain: fin, cells: [fin] });
    const ncol = Math.max(...lines.map(l => l.cells.length));
    const tex = `\\begin{array}{r${'c'.repeat(ncol)}}` +
      lines.map((l, i) => (i ? '=' : '') + l.cells.map(c => ` & \\displaystyle ${c}`).join('')).join(' \\\\[10pt] ') + '\\end{array}';
    walkLeaves(tree0, l => nums.push(l.v.n, l.v.d));
    return { value: tree.v, tex, lines: lines.map(l => l.plain), notes, cancels, maxNum: Math.max(...nums) };
  }
  function solveSteps(S) {
    const steps = [];
    if (S.notes.length) steps.push({ note: S.notes.join(' · ') });
    steps.push({ tex: S.tex });
    if (S.lines.length > 3) steps.push({ note: 'Unterklammert ist, was in der nächsten Zeile ausgerechnet wird.' });
    return steps;
  }

  const HINT_RESULT = 'Ergebnis vollständig gekürzt als Bruch angeben – keine gemischte Zahl.';
  const ans = v => ({ kind: 'frac', v, form: 'improper', reduced: true });
  function calcTask(tree, traps, hint) {
    const S = solve(tree);
    return { S, prompt: `Berechne: $${texTree(tree)}$`, answer: ans(S.value), hint: hint || HINT_RESULT, steps: solveSteps(S), traps: traps || [] };
  }
  // Wiederholen, bis eine Aufgabe die Bedingungen erfüllt
  function retry(f, n = 4000) { for (let i = 0; i < n; i++) { const r = f(); if (r) return r; } throw new Error('Keine passende Aufgabe gefunden'); }
  const smallEnough = (S, lim = 99) => S.maxNum <= lim || (S.maxNum <= 150 && chance(0.05));

  // ================================================================== Generatoren
  // gen(level, sub) liefert { prompt, answer, steps, hint, traps }
  // prompt/note: Text mit $…$ für Mathematik.  tex: reines TeX.

  function genKuerzen(L, sub) {
    let b = properFr(L === 1 ? 6 : L === 2 ? 10 : 12);
    if (sub === 'kuerzen') {
      if (L === 3 && chance(0.3)) b = new Fr(b.n + b.d, b.d);
      const k = L === 1 ? pick([2, 3, 4, 5]) : L === 2 ? pick([4, 6, 7, 8, 9, 10, 12]) : pick([12, 14, 15, 16, 18, 20, 24, 25]);
      const n = b.n * k, d = b.d * k;
      return {
        prompt: `Kürze vollständig: $${F(n, d)}$`,
        answer: ans(b), hint: 'Gib den vollständig gekürzten Bruch an.',
        steps: [
          { note: `Größter gemeinsamer Teiler: ggT(${n}, ${d}) = ${k}`, tex: `${F(n, d)} = ${F(`${n} : ${k}`, `${d} : ${k}`)} = ${F(b.n, b.d)}` },
          ...(L > 1 ? [{ note: 'Du kannst auch in mehreren kleinen Schritten kürzen – Hauptsache, am Ende geht es nicht weiter.' }] : []),
        ],
        traps: [{ v: new Fr(b.n, d), msg: 'Zähler <b>und</b> Nenner müssen durch dieselbe Zahl dividiert werden.' },
                { v: new Fr(n, b.d), msg: 'Zähler <b>und</b> Nenner müssen durch dieselbe Zahl dividiert werden.' }],
      };
    }
    const k = ri(2, L === 1 ? 5 : 9);
    if (sub === 'erweitern') {
      return {
        prompt: `Erweitere $${F(b.n, b.d)}$ mit ${k}.`,
        answer: { kind: 'fracExact', n: b.n * k, d: b.d * k },
        hint: 'Gib den erweiterten Bruch an (nicht kürzen!).',
        steps: [{ note: 'Zähler und Nenner mit derselben Zahl multiplizieren', tex: `${F(b.n, b.d)} = ${F(`${b.n} \\cdot ${k}`, `${b.d} \\cdot ${k}`)} = ${F(b.n * k, b.d * k)}` }],
        traps: [{ v: new Fr(b.n * k, b.d), msg: 'Auch der Nenner muss mit ' + k + ' multipliziert werden.' },
                { v: new Fr(b.n, b.d * k), msg: 'Auch der Zähler muss mit ' + k + ' multipliziert werden.' }],
      };
    }
    const v = pick(L === 1 ? ['zaehler'] : ['zaehler', 'nenner', 'kuerz']);
    if (v === 'zaehler') return {
      prompt: `Ergänze die fehlende Zahl: $${F(b.n, b.d)} = ${F('\\square', b.d * k)}$`,
      answer: { kind: 'int', v: b.n * k }, hint: 'Gib nur die fehlende Zahl ein.',
      steps: [{ note: `Der Nenner wurde mit ${k} multipliziert (${b.d} · ${k} = ${b.d * k}) – also auch der Zähler`, tex: `${F(b.n, b.d)} = ${F(`${b.n} \\cdot ${k}`, `${b.d} \\cdot ${k}`)} = ${F(b.n * k, b.d * k)}` }],
      traps: [{ v: b.n + (b.d * k - b.d), msg: 'Beim Erweitern wird <b>multipliziert</b>, nicht addiert.' }],
    };
    if (v === 'nenner') return {
      prompt: `Ergänze die fehlende Zahl: $${F(b.n, b.d)} = ${F(b.n * k, '\\square')}$`,
      answer: { kind: 'int', v: b.d * k }, hint: 'Gib nur die fehlende Zahl ein.',
      steps: [{ note: `Der Zähler wurde mit ${k} multipliziert (${b.n} · ${k} = ${b.n * k}) – also auch der Nenner`, tex: `${F(b.n, b.d)} = ${F(`${b.n} \\cdot ${k}`, `${b.d} \\cdot ${k}`)} = ${F(b.n * k, b.d * k)}` }],
      traps: [{ v: b.d + (b.n * k - b.n), msg: 'Beim Erweitern wird <b>multipliziert</b>, nicht addiert.' }],
    };
    return {
      prompt: `Ergänze die fehlende Zahl: $${F(b.n * k, b.d * k)} = ${F('\\square', b.d)}$`,
      answer: { kind: 'int', v: b.n }, hint: 'Gib nur die fehlende Zahl ein.',
      steps: [{ note: `Der Nenner wurde durch ${k} dividiert (${b.d * k} : ${k} = ${b.d}) – also auch der Zähler`, tex: `${F(b.n * k, b.d * k)} = ${F(`${b.n * k} : ${k}`, `${b.d * k} : ${k}`)} = ${F(b.n, b.d)}` }],
      traps: [],
    };
  }

  function genGemischt(L, sub) {
    const d = ri(2, L === 1 ? 6 : L === 2 ? 10 : 12), n = coprimeTo(d), w = ri(1, L === 1 ? 3 : L === 2 ? 6 : 12);
    const imp = new Fr(w * d + n, d);
    if (sub === 'zuUnecht') {
      return {
        prompt: `Schreibe als unechten Bruch: $${w}${F(n, d)}$`,
        answer: ans(imp), hint: 'Gib einen Bruch ohne Ganze an.',
        steps: [{ note: 'Ganze mal Nenner, dann den Zähler dazuzählen', tex: `${w}${F(n, d)} = ${F(`${w} \\cdot ${d} + ${n}`, d)} = ${F(imp.n, d)}` }],
        traps: [{ v: new Fr(w + n, d), msg: 'Die Ganzen müssen zuerst mit dem Nenner multipliziert werden: ' + w + (w === 1 ? ' Ganzes sind ' : ' Ganze sind ') + (w * d) + ' ' + (d === 2 ? 'Halbe' : 'Teile') + '.' },
                { v: new Fr(w * n + d, d), msg: 'Ganze mal <b>Nenner</b>, dann plus Zähler.' }],
      };
    }
    let shown = { n: imp.n, d };
    const steps = [];
    if (L === 3 && chance(0.35)) {
      const k = pick([2, 3]); shown = { n: imp.n * k, d: d * k };
      steps.push({ note: `zuerst kürzen (durch ${k})`, tex: `${F(shown.n, shown.d)} = ${F(imp.n, d)}` });
    }
    steps.push({ note: `${imp.n} : ${d} = ${w} Rest ${n}`, tex: `${F(imp.n, d)} = ${w}${F(n, d)}` });
    return {
      prompt: `Schreibe als gemischte Zahl: $${F(shown.n, shown.d)}$`,
      answer: { kind: 'frac', v: imp, form: 'mixed', reduced: true },
      hint: 'Trage die Ganzen in das linke Kästchen ein. Bruchteil vollständig gekürzt.',
      steps, traps: [],
    };
  }

  function genDezimal(L, sub) {
    const dens = L === 1 ? [2, 4, 5, 10] : L === 2 ? [2, 4, 5, 8, 10, 20, 25, 100] : [8, 20, 25, 40, 50, 100, 125, 200, 1000];
    const d0 = pick(dens);
    let v = new Fr(coprimeTo(d0), d0);
    if (L === 3 && chance(0.35)) v = new Fr(v.n + d0 * ri(1, 3), d0);
    const D = toDec(v);
    const expand = D.k === 1 ? `${F(v.n, v.d)} = ${decTex(D.str)}` : `${F(v.n, v.d)} = ${F(`${v.n} \\cdot ${D.k}`, `${v.d} \\cdot ${D.k}`)} = ${F(v.n * D.k, D.p)} = ${decTex(D.str)}`;
    if (sub === 'zuDezimal') {
      const traps = [{ v: parseDec(`${v.n},${v.d}`), msg: 'Der Bruchstrich ist kein Komma! Ein Bruch bedeutet „geteilt durch“: ' + `$${F(v.n, v.d)} = ${v.n} : ${v.d}$.` }];
      if (v.n < v.d) traps.push({ v: parseDec(`0,${v.n}${v.d}`), msg: 'Ein Bruch bedeutet „Zähler geteilt durch Nenner“: ' + `$${F(v.n, v.d)} = ${v.n} : ${v.d}$.` });
      return {
        prompt: `Schreibe als Dezimalzahl: $${F(v.n, v.d)}$`,
        answer: { kind: 'dec', v }, hint: 'Dezimalzahl mit Komma eingeben, z. B. 0,25.',
        steps: [
          { note: D.k === 1 ? '' : `Erweitere auf den Nenner ${D.p}`, tex: expand },
          { note: `oder dividieren: $${v.n} : ${v.d} = ${decTex(D.str)}$` },
        ],
        traps,
      };
    }
    const g = gcd(v.n * D.k, D.p);
    return {
      prompt: `Schreibe als Bruch: $${decTex(D.str)}$`,
      answer: Object.assign(ans(v), { reduced: false }), hint: 'Gib den Bruch an – kürzen ist hier freiwillig.',
      steps: [
        { note: `${D.len} ${D.len === 1 ? 'Nachkommastelle' : 'Nachkommastellen'} → Nenner ${D.p}`, tex: `${decTex(D.str)} = ${F(v.n * D.k, D.p)}` },
        ...(g > 1 ? [{ note: `kürzen durch ${g}`, tex: `= ${F(v.n, v.d)}` }] : []),
      ],
      traps: [],
    };
  }

  function genVergleich(L, sub) {
    if (sub === 'vergleichen') {
      const maxD = L === 1 ? 9 : L === 2 ? 12 : 15;
      let a, b;
      for (;;) {
        const mode = L === 1 ? pick(['sameD', 'sameD', 'sameN', 'diff']) : pick(['diff', 'diff', 'diff', 'eq', 'sameN']);
        if (mode === 'sameD') { const d = ri(3, maxD); a = { n: ri(1, d - 1), d }; b = { n: ri(1, d - 1), d }; }
        else if (mode === 'sameN') { const n = ri(1, 7); a = { n, d: ri(n + 1, maxD) }; b = { n, d: ri(n + 1, maxD) }; }
        else if (mode === 'eq') { const f = properFr(8); const k = ri(2, 4); a = { n: f.n, d: f.d }; b = { n: f.n * k, d: f.d * k }; if (chance(0.5)) [a, b] = [b, a]; }
        else {
          const fa = properFr(maxD), fb = properFr(maxD);
          a = { n: fa.n, d: fa.d }; b = { n: fb.n, d: fb.d };
          if (L === 3 && chance(0.3)) { a.n += a.d; b.n += b.d; }
        }
        if (a.n === b.n && a.d === b.d) continue;
        if (lcm(a.d, b.d) > 60) continue;
        break;
      }
      const va = new Fr(a.n, a.d), vb = new Fr(b.n, b.d), c = va.cmp(vb), rel = c < 0 ? '<' : c > 0 ? '>' : '=';
      const A = F(a.n, a.d), B = F(b.n, b.d);
      let steps;
      if (a.d === b.d) steps = [{ note: 'Gleicher Nenner: Der Bruch mit dem größeren Zähler ist größer.', tex: `${A} ${rel} ${B}` }];
      else if (a.n === b.n) steps = [{ note: 'Gleicher Zähler: Der Bruch mit dem kleineren Nenner ist größer – die Teile sind größer.', tex: `${A} ${rel} ${B}` }];
      else {
        const Lc = lcm(a.d, b.d), an = a.n * Lc / a.d, bn = b.n * Lc / b.d;
        steps = [
          { note: `Auf einen gemeinsamen Nenner bringen: kgV(${a.d}, ${b.d}) = ${Lc}`, tex: `${A} = ${F(an, Lc)}, \\qquad ${B} = ${F(bn, Lc)}` },
          { note: 'Jetzt die Zähler vergleichen', tex: `${F(an, Lc)} ${rel} ${F(bn, Lc)} \\quad\\Rightarrow\\quad ${A} ${rel} ${B}` },
        ];
      }
      const traps = [];
      if (a.d !== b.d && a.n === b.n) traps.push({ v: a.d > b.d ? '>' : '<', msg: 'Achtung: Ein größerer Nenner bedeutet <b>kleinere</b> Teile.' });
      return { prompt: `Setze $<$, $>$ oder $=$ ein: $${A} \\;\\square\\; ${B}$`, answer: { kind: 'cmp', v: rel }, hint: '', steps, traps };
    }
    const k = L === 1 ? 3 : L === 2 ? 4 : 5, maxD = L === 1 ? 6 : L === 2 ? 10 : 12;
    let items;
    for (;;) {
      items = [];
      while (items.length < k) {
        let f = properFr(maxD);
        if (L === 3 && chance(0.25)) f = new Fr(f.n + f.d, f.d);
        if (!items.some(x => x.eq(f))) items.push(f);
      }
      if (items.reduce((a, f) => lcm(a, f.d), 1) <= 60) break;
    }
    const Lc = items.reduce((a, f) => lcm(a, f.d), 1);
    const order = items.map((f, i) => i).sort((i, j) => items[i].cmp(items[j]));
    return {
      prompt: `Ordne der Größe nach. Tippe die Brüche an – beginne mit dem <b>kleinsten</b>.`,
      answer: { kind: 'order', items, v: order }, hint: '',
      steps: [
        { note: `Alle auf den gemeinsamen Nenner ${Lc} bringen`, tex: items.map(f => `${T(f)} = ${F(f.n * Lc / f.d, Lc)}`).join(', \\quad ') },
        { note: 'Nach den Zählern ordnen', tex: order.map(i => T(items[i])).join(' < ') },
      ],
      traps: [],
    };
  }

  const CTX = [
    { W: 60, unit: 'min', q: f => `Wie viele Minuten sind $${f}$ einer Stunde?` },
    { W: 24, unit: 'h', q: f => `Wie viele Stunden sind $${f}$ eines Tages?` },
    { W: 1000, unit: 'g', q: f => `Wie viele Gramm sind $${f}$ kg?` },
    { W: 100, unit: 'cm', q: f => `Wie viele Zentimeter sind $${f}$ m?` },
    { W: 1000, unit: 'm', q: f => `Wie viele Meter sind $${f}$ km?` },
    { W: 100, unit: 'Cent', q: f => `Wie viele Cent sind $${f}$ €?` },
    { W: 1000, unit: 'ml', q: f => `Wie viele Milliliter sind $${f}$ Liter?` },
    { Ws: [24, 28, 30], unit: 'Kinder', q: (f, W) => `In einer Klasse sind ${W} Kinder. $${f}$ davon kommen mit dem Rad zur Schule. Wie viele Kinder sind das?` },
    { Ws: [120, 150, 180, 240, 360], unit: '€', q: (f, W) => `Ein Fahrrad kostet ${W} €. Im Abverkauf bekommt man $${f}$ des Preises als Rabatt. Wie viele Euro spart man?` },
    { Ws: [36, 48, 72, 90, 120], unit: 'Seiten', q: (f, W) => `Ein Buch hat ${W} Seiten. Lea hat schon $${f}$ davon gelesen. Wie viele Seiten sind das?` },
    { Ws: [24, 36, 40, 48], unit: 'Stück', q: (f, W) => `In einer Packung sind ${W} Kekse. Tim isst $${f}$ davon. Wie viele Kekse sind das?` },
  ];
  function genBruchteil(L, sub) {
    if (sub === 'bruchVonBruch') {
      return retry(() => {
        const a = properFr(L === 1 ? 5 : 8), b = properFr(L === 1 ? 6 : L === 2 ? 9 : 12);
        const tree = { op: '*', l: { v: a }, r: { v: b } }, S = solve(tree);
        if (L > 1 && S.cancels === 0 && chance(0.6)) return null;
        return {
          prompt: `Berechne $${T(a)}$ von $${T(b)}$.`, answer: ans(S.value), hint: HINT_RESULT,
          steps: [{ note: '„von“ bedeutet „mal“', tex: `${T(a)} \\text{ von } ${T(b)} = ${T(a)} \\cdot ${T(b)}` }, { tex: S.tex }],
          traps: [],
        };
      });
    }
    for (;;) {
      const c = pick(CTX), W = c.W || pick(c.Ws);
      const divs = []; for (let d = 2; d <= 12; d++) if (W % d === 0) divs.push(d);
      const d = pick(divs), n = L === 1 ? (chance(0.5) ? 1 : coprimeTo(d)) : coprimeTo(d);
      if (L >= 2 && n === 1 && chance(0.7)) continue;
      const part = W / d, R = part * n;
      return {
        prompt: c.q(F(n, d), W), answer: { kind: 'int', v: R, unit: c.unit }, hint: 'Gib nur die Zahl ein.',
        steps: [n === 1
          ? { note: 'durch den Nenner dividieren', tex: `${F(n, d)} \\text{ von } ${W} = ${W} : ${d} = ${R}` }
          : { note: 'Zuerst durch den Nenner dividieren (1 Teil), dann mit dem Zähler multiplizieren', tex: `${F(n, d)} \\text{ von } ${W} = ${W} : ${d} \\cdot ${n} = ${part} \\cdot ${n} = ${R}` }],
        traps: [{ v: W * d / n, msg: 'Umgekehrt: durch den <b>Nenner</b> dividieren und mit dem <b>Zähler</b> multiplizieren.' }].filter(t => Number.isInteger(t.v) && t.v !== R),
      };
    }
  }

  function genAddSub(L, sub) {
    // sub: 'addieren' | 'subtrahieren' | 'beides' (gemischt in einer Rechnung)
    const opPool = sub === 'addieren' ? ['+'] : sub === 'subtrahieren' ? ['-'] : ['+', '-'];
    return retry(() => {
      let vals, ops;
      if (L === 1) {
        if (chance(0.5)) { const d = ri(3, 12); vals = [new Fr(coprimeTo(d), d), new Fr(coprimeTo(d), d)]; }
        else { const d1 = ri(2, 6), d2 = d1 * pick([2, 3]); if (d2 > 12) return null; vals = shuffle([new Fr(coprimeTo(d1), d1), new Fr(coprimeTo(d2), d2)]); }
        ops = [pick(opPool)];
      } else if (L === 2) {
        vals = [properFr(12), properFr(12)];
        if (chance(0.2)) vals[0] = new Fr(ri(1, 4));
        ops = [pick(opPool)];
      } else {
        vals = [properFr(10), properFr(10), properFr(10)];
        if (chance(0.2)) vals[0] = new Fr(ri(1, 3));
        ops = sub === 'beides' ? shuffle(['+', '-']) : [pick(opPool), pick(opPool)];
      }
      if (sub === 'beides' && L < 3 && chance(0.5)) ops = [ops[0] === '+' ? '-' : '+'];
      const tree = leftAssoc(vals, ops);
      let v; try { v = evalTree(tree); } catch (e) { return null; }
      if (v.n === 0) return null;
      const S = solve(tree);
      if (!smallEnough(S, L === 1 ? 60 : 99)) return null;
      const traps = [];
      if (vals.length === 2 && vals.every(x => x.d > 1)) {
        const [x, y] = vals, s = ops[0] === '+' ? 1 : -1, Lc = lcm(x.d, y.d);
        if (x.d + s * y.d > 0 && x.n + s * y.n >= 0) traps.push({ v: new Fr(x.n + s * y.n, x.d + s * y.d), msg: 'Nenner werden nicht addiert bzw. subtrahiert! Zuerst auf einen gemeinsamen Nenner bringen.' });
        if (x.d !== y.d && x.n + s * y.n >= 0) traps.push({ v: new Fr(x.n + s * y.n, Lc), msg: 'Der gemeinsame Nenner stimmt – aber beim Erweitern müssen auch die <b>Zähler</b> multipliziert werden.' });
      }
      return calcTask(tree, traps);
    });
  }

  function genMult(L, sub) {
    return retry(() => {
      let vals;
      if (sub === 'zahlMalBruch') {
        const f = properFr(L === 1 ? 10 : 12), n = ri(2, L === 1 ? 9 : 15);
        vals = chance(0.5) ? [new Fr(n), f] : [f, new Fr(n)];
      } else if (L === 3 && chance(0.35)) {
        vals = [properFr(9), properFr(9), properFr(9)];
      } else {
        vals = [properFr(L === 1 ? 8 : L === 2 ? 10 : 15), properFr(L === 1 ? 8 : L === 2 ? 10 : 15)];
        if (L === 3) vals = vals.map(v => chance(0.3) ? new Fr(v.n + v.d, v.d) : v); // auch unechte Brüche
      }
      const tree = leftAssoc(vals, vals.map(() => '*').slice(1));
      const S = solve(tree);
      if (S.value.n === 0 || !smallEnough(S)) return null;
      if (L === 1 && S.cancels > 0 && chance(0.3)) return null;     // Einstieg: meist ohne Kürzen
      if (L >= 2 && S.cancels === 0 && chance(L === 2 ? 0.5 : 0.85)) return null; // sonst meist mit Kreuzkürzen
      const traps = [];
      if (vals.length === 2) {
        const [x, y] = vals;
        if (sub === 'zahlMalBruch') {
          const nat = x.d === 1 ? x.n : y.n, f = x.d === 1 ? y : x;
          traps.push({ v: new Fr(nat * f.n, nat * f.d), msg: 'Bei „Zahl mal Bruch“ wird nur der <b>Zähler</b> mit der Zahl multipliziert.' });
          traps.push({ v: new Fr(f.n, nat * f.d), msg: 'Bei „Zahl mal Bruch“ wird der <b>Zähler</b> multipliziert, nicht der Nenner.' });
        } else {
          traps.push({ v: new Fr(x.n * y.d, x.d * y.n), msg: 'Beim Multiplizieren wird kein Kehrwert gebildet: Zähler mal Zähler, Nenner mal Nenner.' });
          if (x.d === y.d) traps.push({ v: new Fr(x.n * y.n, x.d), msg: 'Beim Multiplizieren braucht man keinen gemeinsamen Nenner – auch die Nenner werden multipliziert.' });
        }
      }
      return calcTask(tree, traps);
    });
  }

  function genDiv(L, sub) {
    if (sub === 'kehrwert') {
      let x, xt, steps;
      if (chance(0.35)) { const n = ri(2, 12); x = new Fr(n); xt = String(n); steps = [{ note: 'Eine ganze Zahl als Bruch schreiben, dann Zähler und Nenner vertauschen', tex: `${n} = ${F(n, 1)} \\;\\rightarrow\\; ${F(1, n)}` }]; }
      else { x = properFr(12); if (L > 1 && chance(0.3)) x = new Fr(x.n + x.d, x.d); xt = T(x); steps = [{ note: 'Zähler und Nenner vertauschen', tex: `${xt} \\;\\rightarrow\\; ${F(x.d, x.n)}` }]; }
      return { prompt: `Bestimme den Kehrwert von $${xt}$.`, answer: ans(x.inv()), hint: HINT_RESULT, steps, traps: [{ v: x, msg: 'Das ist die Zahl selbst – beim Kehrwert werden Zähler und Nenner <b>vertauscht</b>.' }] };
    }
    // Nur kurze Rechnungen mit zwei Zahlen – längere Ketten gibt es bei der Vorrangregel
    return retry(() => {
      const maxD = L === 1 ? 8 : L === 2 ? 10 : 15;
      let x, y;
      if (sub === 'bruchDurchZahl') { x = properFr(maxD); y = new Fr(ri(2, L === 1 ? 6 : 12)); }
      else if (sub === 'zahlDurchBruch') { x = new Fr(ri(2, L === 1 ? 6 : 15)); y = properFr(maxD); }
      else { x = properFr(maxD); y = properFr(maxD); if (L === 3) [x, y] = [x, y].map(v => chance(0.3) ? new Fr(v.n + v.d, v.d) : v); }
      if (x.eq(y)) return null;
      const tree = { op: ':', l: { v: x }, r: { v: y } };
      const S = solve(tree);
      if (!smallEnough(S)) return null;
      if (L === 1 && S.cancels > 0 && chance(0.3)) return null;
      if (L >= 2 && S.cancels === 0 && chance(L === 2 ? 0.5 : 0.85)) return null;
      const traps = [];
      if (y.d === 1) traps.push({ v: new Fr(x.n * y.n, x.d), msg: 'Bei „Bruch durch Zahl“ wird der <b>Nenner</b> mit der Zahl multipliziert (Kehrwert von ' + y.n + ' ist ' + `$${F(1, y.n)}$` + ').' });
      else {
        traps.push({ v: new Fr(x.n * y.n, x.d * y.d), msg: 'Beim Dividieren musst du mit dem <b>Kehrwert</b> des zweiten Bruchs multiplizieren.' });
        if (x.d !== 1) traps.push({ v: new Fr(x.d * y.n, x.n * y.d), msg: 'Fast: Es wird der Kehrwert des <b>zweiten</b> Bruchs genommen, nicht des ersten.' });
      }
      return calcTask(tree, traps);
    });
  }

  function genKlapustri(L) {
    return retry(() => {
      const k = L === 1 ? 3 : L === 2 ? ri(3, 4) : ri(4, 5);
      const leaf = () => chance(0.25) ? { v: new Fr(ri(2, L === 1 ? 6 : 9)) } : { v: properFr(L === 1 ? 6 : L === 2 ? 8 : 10) };
      const tree = (function mk(n) { if (n === 1) return leaf(); const kl = ri(1, n - 1); return { op: pick(['+', '-', '*', ':']), l: mk(kl), r: mk(n - kl) }; })(k);
      let br = 0, bad = false; const ops = [];
      (function scan(nd, p, side) {
        if (!nd.op) return;
        if (needsBr(nd, p, side)) br++;
        ops.push(nd.op);
        if (!nd.l.op && !nd.r.op && nd.l.v.d === 1 && nd.r.v.d === 1) bad = true; // nicht zwei ganze Zahlen
        scan(nd.l, nd, 'l'); scan(nd.r, nd, 'r');
      })(tree, null, null);
      if (bad) return null;
      if (L === 1 && br > 0) return null;
      if (L === 2 && br !== 1) return null;
      if (L === 3 && (br < 1 || innerLevels(tree) > 2)) return null;
      if (!ops.some(o => prec(o) === 1) || !ops.some(o => prec(o) === 2)) return null;
      let val; try { val = evalTree(tree); } catch (e) { return null; }
      if (val.n === 0 || val.d > (L === 1 ? 24 : L === 2 ? 30 : 48) || val.n / val.d > 10) return null;
      const ltr = evalLeftToRight(tree);
      if (L === 1 && (!ltr || ltr.eq(val))) return null;
      const S = solve(tree);
      if (!S.value.eq(val)) throw new Error('Lösungsweg inkonsistent');
      if (!smallEnough(S)) return null;
      if (S.cancels === 0 && chance(L === 1 ? 0.5 : 0.8)) return null; // meist mit Kreuzkürzen
      const traps = ltr && !ltr.eq(val) ? [{ v: ltr, msg: 'Du hast von links nach rechts gerechnet – denk an die Vorrangregel: <b>Kla</b>mmer vor <b>Pu</b>nkt vor <b>Stri</b>ch!' }] : [];
      return calcTask(tree, traps, 'Klammer vor Punkt vor Strich. ' + HINT_RESULT);
    }, 40000);
  }

  // ================================================================== Textaufgaben
  // Zahlen werden so gewählt, dass alles glatt aufgeht. Keine Umkehraufgaben (Teil gegeben → Ganzes gesucht).
  const NAMES = [['Lena', 'sie'], ['Ben', 'er'], ['Emma', 'sie'], ['David', 'er'], ['Mia', 'sie'], ['Noah', 'er'], ['Sara', 'sie'], ['Elias', 'er'],
    ['Amira', 'sie'], ['Luka', 'er'], ['Zeynep', 'sie'], ['Jonas', 'er'], ['Anna', 'sie'], ['Mateo', 'er'], ['Fatima', 'sie'], ['Paul', 'er'],
    ['Hannah', 'sie'], ['Leon', 'er'], ['Nina', 'sie'], ['Ivan', 'er'], ['Ayla', 'sie'], ['Felix', 'er']];
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const Fs = f => `$${F(f.n, f.d)}$`;                  // Bruch im Fließtext
  const partOf = (W, f) => f.n === 1 ? `${W} : ${f.d}` : `${W} : ${f.d} \\cdot ${f.n}`;
  const LETTERS = 'abcdefgh';
  // einfache Brüche für den Einstieg, etwas mehr Auswahl danach
  const EASY = [[1, 2], [1, 3], [2, 3], [1, 4], [3, 4], [1, 5], [2, 5], [3, 5], [1, 8], [3, 8], [5, 8], [1, 10], [3, 10]];
  const MORE = EASY.concat([[1, 6], [5, 6], [1, 12], [5, 12], [7, 12], [4, 5], [7, 10]]);

  const SPLIT = [
    { Ws: [360, 480, 540, 600, 720], intro: W => `In eine Schule gehen ${W} Schüler:innen.`, who: 'Kinder', whole: 'der Kinder',
      parts: ['kommen mit dem Bus', 'kommen zu Fuß', 'fahren mit dem Rad', 'fahren mit der U-Bahn'], rest: 'werden mit dem Auto gebracht', restSg: 'wird mit dem Auto gebracht', restLead: 'Die übrigen' },
    { Ws: [24, 28, 30, 32], intro: W => `In der 2a sind ${W} Kinder.`, who: 'Kinder', whole: 'der Klasse',
      parts: ['spielen in ihrer Freizeit Fußball', 'gehen schwimmen', 'tanzen', 'spielen ein Instrument'], rest: 'machen etwas anderes', restSg: 'macht etwas anderes', restLead: 'Die übrigen' },
    { Ws: [120, 240, 360, 480], intro: W => `Die Schulbibliothek bekommt ${W} neue Bücher.`, who: 'Bücher', whole: 'der neuen Bücher',
      parts: ['sind Romane', 'sind Sachbücher', 'sind Comics', 'sind Lexika'], rest: 'sind Hörbücher', restSg: 'sind Hörbücher', restLead: 'Der Rest' },
    { Ws: [60, 120, 180, 240], intro: W => `Ein Sportverein hat ${W} Mitglieder.`, who: 'Mitglieder', whole: 'der Mitglieder',
      parts: ['spielen Fußball', 'spielen Basketball', 'spielen Tennis', 'machen Leichtathletik'], rest: 'gehen schwimmen', restSg: 'geht schwimmen', restLead: 'Die übrigen' },
    { Ws: [48, 72, 96, 120], intro: W => `Ein Schulgarten ist ${W} m² groß.`, who: 'm²', whole: 'des Gartens',
      parts: ['werden mit Gemüse bepflanzt', 'werden mit Kräutern bepflanzt', 'werden mit Erdbeeren bepflanzt', 'werden mit Sonnenblumen bepflanzt'], rest: 'bleiben Wiese', restSg: 'bleibt Wiese', restLead: 'Der Rest', restLeadVerb: 'bleibt Wiese' },
  ];
  const fracFrom = (pool, L) => { const p = pick(pool); return new Fr(p[0], p[1]); };

  // k verschiedene Brüche, deren Summe < 1 ist, und bei denen W immer glatt aufgeht
  function splitFracs(k, W, L) {
    for (let t = 0; t < 3000; t++) {
      const fs = [];
      while (fs.length < k) { const f = fracFrom(L === 1 ? EASY : MORE, L); if (!fs.some(g => g.eq(f))) fs.push(f); }
      const rest = new Fr(1).sub(fs.reduce((a, f) => a.add(f), new Fr(0)));
      if (rest.n <= 0 || rest.n / rest.d < 0.1) continue;
      if (!fs.every(f => W % f.d === 0) || W % rest.d) continue;
      if (fs.reduce((a, f) => lcm(a, f.d), 1) > 24) continue;
      return { fs, rest };
    }
    return null;
  }
  // „1 − a − b“ im Heft-Stil
  function restSolve(fs) { return solve(leftAssoc([new Fr(1), ...fs], fs.map(() => '-'))); }

  function multiTask(text, qs, steps, answerSentence) {
    return {
      prompt: text,
      answer: { kind: 'multi', parts: qs.map((q, i) => Object.assign({ label: `${LETTERS[i]}) ${q.q}` }, q.a)) },
      hint: 'Bei „Wie viele …“ die Anzahl eingeben, bei „Welcher Bruchteil …“ einen vollständig gekürzten Bruch.',
      steps: [...steps, { note: `Antwort: ${answerSentence}` }],
      traps: [],
    };
  }
  const intAns = (v, unit, traps) => ({ kind: 'int', v, unit, traps: traps || [] });
  const fracAns = (v, traps) => ({ kind: 'frac', v, form: 'improper', reduced: true, traps: traps || [] });
  const COUNT_NOT_FRAC = 'Gefragt ist die <b>Anzahl</b>, nicht der Bruchteil.';
  const FRAC_NOT_COUNT = 'Gefragt ist der <b>Bruchteil</b> (ein Bruch), nicht die Anzahl.';

  function genTextAufteilen(L) {
    for (;;) {
      const c = pick(SPLIT), W = pick(c.Ws), k = L;               // Einstieg 1, Standard 2, Profi 3 Bruchteile
      const r = splitFracs(k, W, L); if (!r) continue;
      const idx = shuffle([0, 1, 2, 3]).slice(0, k).sort();
      const counts = r.fs.map(f => W / f.d * f.n);
      const restCount = W - counts.reduce((a, b) => a + b, 0);
      if (restCount !== W / r.rest.d * r.rest.n) throw new Error('Textaufgabe inkonsistent');
      const list = r.fs.map((f, i) => `${Fs(f)} ${c.parts[idx[i]]}`);
      const restSentence = c.restLead === 'Der Rest' ? `Der Rest ${c.restSg}.` : `Die übrigen ${c.rest}.`;
      const text = `${c.intro(W)} ${list.length > 1 ? list.slice(0, -1).join(', ') + ' und ' + list[list.length - 1] : list[0]}. ${restSentence}`;
      // Anzahl und/oder Bruchteil des Rests – manchmal beides
      const ask = pick(['beides', 'beides', 'anzahl', 'bruchteil']);
      const qs = r.fs.map((f, i) => ({ q: `Wie viele ${c.who === 'm²' ? 'm²' : c.who} ${c.parts[idx[i]]}?`,
        a: intAns(counts[i], c.who, [{ v: f.n, msg: COUNT_NOT_FRAC }, { v: f.d, msg: COUNT_NOT_FRAC }]) }));
      if (ask !== 'bruchteil') qs.push({ q: `Wie viele ${c.who} ${c.rest}?`, a: intAns(restCount, c.who, [{ v: r.rest.n, msg: COUNT_NOT_FRAC }]) });
      if (ask !== 'anzahl') qs.push({ q: `Welcher Bruchteil ${c.whole} ${c.restSg}?`,
        a: fracAns(r.rest, [{ v: new Fr(restCount), msg: FRAC_NOT_COUNT }, ...r.fs.map(f => ({ v: f, msg: 'Das ist ein Bruchteil aus der Angabe – gefragt ist der <b>Rest</b>.' }))]) });
      const S = restSolve(r.fs);
      const steps = [
        { note: 'Bruchteil von der Gesamtmenge: durch den Nenner dividieren, mit dem Zähler multiplizieren', tex: r.fs.map((f, i) => `${partOf(W, f)} = ${counts[i]}`).join(' \\qquad ') },
        { note: 'Rest: Gesamtmenge minus alle Teile', tex: `${W} - ${counts.join(' - ')} = ${restCount}` },
        { note: 'Bruchteil des Rests: das Ganze (1) minus alle Bruchteile', tex: S.tex },
        { note: `Probe: $${F(restCount, W)} = ${F(r.rest.n, r.rest.d)}$` },
      ];
      const ans = r.fs.map((f, i) => `${counts[i]} ${c.who} ${c.parts[idx[i]]}`).join(', ') +
        `, ${restCount} ${c.who} ${c.rest}. Das ist $${F(r.rest.n, r.rest.d)}$ ${c.whole}.`;
      return multiTask(text, qs, steps, cap(ans));
    }
  }

  const SPEND = [
    { head: (n, W) => `${n} bekommt ${W} € Taschengeld.`, Ws: [12, 16, 18, 20, 24, 30, 36, 40, 48, 60], items: ['für das Kino', 'für ein Buch', 'für Süßigkeiten', 'für ein Geschenk', 'für eine Zeitschrift'] },
    { head: (n, W) => `${n} hat zum Geburtstag ${W} € geschenkt bekommen.`, Ws: [40, 48, 60, 72, 80, 90, 120], items: ['für ein Videospiel', 'für Kleidung', 'für ein Konzertticket', 'für einen Ausflug', 'für Bücher'] },
  ];
  function genTextAusgeben(L) {
    for (;;) {
      const [name, pr] = pick(NAMES), c = pick(SPEND), W = pick(c.Ws), items = shuffle(c.items);
      const dat = pr === 'sie' ? 'ihr' : 'ihm';
      if (L === 3) { // „vom Rest“
        const a = fracFrom(EASY), b = fracFrom(EASY);
        if (W % a.d) continue;
        const s1 = W / a.d * a.n, rest1 = W - s1;
        if (rest1 <= 0 || rest1 % b.d) continue;
        const s2 = rest1 / b.d * b.n, rest2 = rest1 - s2;
        if (rest2 <= 0) continue;
        const left = new Fr(rest2, W).red();
        const text = `${c.head(name, W)} ${cap(pr)} gibt ${Fs(a)} davon ${items[0]} aus. Vom Rest gibt ${pr} ${Fs(b)} ${items[1]} aus.`;
        const qs = [
          { q: `Wie viel Euro gibt ${name} ${items[0]} aus?`, a: intAns(s1, '€') },
          { q: `Wie viel Euro gibt ${name} ${items[1]} aus?`, a: intAns(s2, '€', W % b.d === 0 && W / b.d * b.n !== s2 ? [{ v: W / b.d * b.n, msg: `Achtung: ${Fs(b)} <b>vom Rest</b>, nicht vom ganzen Geld!` }] : []) },
          { q: `Wie viel Geld bleibt ${dat}?`, a: intAns(rest2, '€') },
        ];
        if (chance(0.5)) qs.push({ q: `Welcher Bruchteil des ganzen Geldes bleibt ${dat}?`, a: fracAns(left, [{ v: new Fr(rest2), msg: FRAC_NOT_COUNT }, { v: new Fr(1).sub(b), msg: 'Das ist der Bruchteil vom <b>Rest</b> – gefragt ist der Bruchteil vom <b>ganzen</b> Geld.' }]) });
        const steps = [
          { note: `${cap(items[0])}`, tex: `${partOf(W, a)} = ${s1}` },
          { note: 'Was danach übrig ist', tex: `${W} - ${s1} = ${rest1}` },
          { note: `${cap(items[1])} – Achtung: vom Rest, nicht von ${W} €!`, tex: `${partOf(rest1, b)} = ${s2}` },
          { note: 'Was am Ende bleibt', tex: `${rest1} - ${s2} = ${rest2}` },
          ...(qs.length > 3 ? [{ note: 'Bruchteil vom ganzen Geld', tex: `${F(rest2, W)}${gcd(rest2, W) > 1 ? ' = ' + F(left.n, left.d) : ''}` }] : []),
        ];
        return multiTask(text, qs, steps, `${name} gibt ${s1} € ${items[0]} und ${s2} € ${items[1]} aus. Es bleiben ${dat} ${rest2} €.`);
      }
      const k = L === 1 ? 1 : 2;
      const r = splitFracs(k, W, L); if (!r) continue;
      const sp = r.fs.map(f => W / f.d * f.n), left = W - sp.reduce((a, b) => a + b, 0);
      const text = `${c.head(name, W)} ${cap(pr)} gibt ${r.fs.map((f, i) => `${Fs(f)} davon ${items[i]}`).join(' und ')} aus.`;
      const qs = r.fs.map((f, i) => ({ q: `Wie viel Euro gibt ${name} ${items[i]} aus?`, a: intAns(sp[i], '€', [{ v: f.n, msg: COUNT_NOT_FRAC }]) }));
      const ask = L === 1 ? pick(['anzahl', 'anzahl', 'beides']) : pick(['beides', 'beides', 'anzahl', 'bruchteil']);
      if (ask !== 'bruchteil') qs.push({ q: `Wie viel Geld bleibt ${dat}?`, a: intAns(left, '€') });
      if (ask !== 'anzahl') qs.push({ q: `Welcher Bruchteil des Geldes bleibt ${dat}?`, a: fracAns(r.rest, [{ v: new Fr(left), msg: FRAC_NOT_COUNT }, ...r.fs.map(f => ({ v: f, msg: 'Das ist der Bruchteil, den ' + pr + ' ausgibt – gefragt ist, was <b>bleibt</b>.' }))]) });
      const S = restSolve(r.fs);
      const steps = [
        { note: 'Ausgaben: durch den Nenner dividieren, mit dem Zähler multiplizieren', tex: r.fs.map((f, i) => `${partOf(W, f)} = ${sp[i]}`).join(' \\qquad ') },
        { note: 'Was bleibt', tex: `${W} - ${sp.join(' - ')} = ${left}` },
        ...(ask !== 'anzahl' ? [{ note: 'Bruchteil, der bleibt: das Ganze (1) minus alle Bruchteile', tex: S.tex }, { note: `Probe: $${F(left, W)} = ${F(r.rest.n, r.rest.d)}$` }] : []),
      ];
      return multiTask(text, qs, steps, `${name} gibt ${r.fs.map((f, i) => `${sp[i]} € ${items[i]}`).join(' und ')} aus. Es bleiben ${dat} ${left} €.`);
    }
  }

  const DAVON = [
    { Ws: [24, 28, 30, 32], a: W => `Die 2b hat ${W} Kinder.`, g1: 'der Klasse fahren auf Skikurs', g2: 'davon leihen sich Ski aus', q2: 'leihen sich Ski aus', whole: 'der ganzen Klasse', who: 'Kinder' },
    { Ws: [60, 120, 180, 240], a: W => `Bei einem Schulfest werden ${W} Waffeln verkauft.`, g1: 'davon sind mit Schokolade', g2: 'der Schokowaffeln haben zusätzlich Streusel', q2: 'haben Schokolade und Streusel', whole: 'aller Waffeln', who: 'Waffeln' },
    { Ws: [120, 180, 240, 360], a: W => `Ein Kino hat ${W} Plätze.`, g1: 'der Plätze sind am Samstag besetzt', g2: 'davon sind Kinder', q2: 'sind Kinder', whole: 'aller Plätze', who: 'Besucher:innen', q2who: 'Besucher:innen' },
  ];
  function genTextDavon(L) {
    for (;;) {
      const c = pick(DAVON), W = pick(c.Ws);
      const a = fracFrom(L === 1 ? EASY : MORE), b = fracFrom(EASY);
      if (a.eq(b) || a.n === a.d || W % a.d) continue;
      const g1 = W / a.d * a.n;
      if (g1 % b.d) continue;
      const g2 = g1 / b.d * b.n, ab = a.mul(b);
      const text = `${c.a(W)} ${Fs(a)} ${c.g1}. ${Fs(b)} ${c.g2}.`;
      const qs = [
        { q: `Wie viele ${c.q2who || c.who} ${c.q2}?`, a: intAns(g2, c.who, W % b.d === 0 && W / b.d * b.n !== g2 ? [{ v: W / b.d * b.n, msg: `Achtung: ${Fs(b)} <b>davon</b> – also vom Teil, nicht von allen ${W}!` }] : []) },
        { q: `Welcher Bruchteil ${c.whole} ist das?`, a: fracAns(ab, [{ v: b, msg: `Das ist der Bruchteil vom Teil – gefragt ist der Bruchteil ${c.whole}.` }, { v: new Fr(g2), msg: FRAC_NOT_COUNT }]) },
      ];
      const S = solve({ op: '*', l: { v: b }, r: { v: a } });
      const steps = [
        { note: 'Zuerst der erste Teil', tex: `${partOf(W, a)} = ${g1}` },
        { note: '„davon“: vom ersten Teil', tex: `${partOf(g1, b)} = ${g2}` },
        { note: `Bruchteil ${c.whole}: ${'„'}davon“ heißt „mal“`, tex: S.tex },
        { note: `Probe: $${F(g2, W)} = ${F(ab.n, ab.d)}$` },
      ];
      return multiTask(text, qs, steps, `${g2} ${c.q2who || c.who} ${c.q2}. Das ist $${F(ab.n, ab.d)}$ ${c.whole}.`);
    }
  }
  function genText(L, sub) {
    return sub === 'ausgeben' ? genTextAusgeben(L) : sub === 'davon' ? genTextDavon(L) : genTextAufteilen(L);
  }

  // Themen mit ihren Aufgabenarten (subs). Gewicht = wie oft die Art im Mix/bei allen Häkchen vorkommt.
  const TOPICS = [
    { id: 'kuerzen', name: 'Kürzen & Erweitern', gen: genKuerzen, subs: [
      { id: 'kuerzen', name: 'Kürzen' }, { id: 'erweitern', name: 'Erweitern' }, { id: 'ergaenzen', name: 'Fehlende Zahl ergänzen' }] },
    { id: 'gemischt', name: 'Gemischte Zahlen', gen: genGemischt, subs: [
      { id: 'zuUnecht', name: 'gemischt → unecht', w: 3 }, { id: 'zuGemischt', name: 'unecht → gemischt', w: 2 }] },
    { id: 'dezimal', name: 'Bruch ↔ Dezimalzahl', gen: genDezimal, subs: [
      { id: 'zuDezimal', name: 'Bruch → Dezimalzahl' }, { id: 'zuBruch', name: 'Dezimalzahl → Bruch' }] },
    { id: 'vergleich', name: 'Vergleichen & Ordnen', gen: genVergleich, subs: [
      { id: 'vergleichen', name: 'Vergleichen (<, >, =)', w: 3 }, { id: 'ordnen', name: 'Ordnen (Ungleichungskette)', w: 2 }] },
    { id: 'bruchteil', name: 'Bruchteile', gen: genBruchteil, subs: [
      { id: 'groessen', name: 'Bruchteile von Größen', w: 3 }, { id: 'bruchVonBruch', name: 'Bruch von Bruch', w: 1 }] },
    { id: 'addsub', name: 'Addieren & Subtrahieren', gen: genAddSub, subs: [
      { id: 'addieren', name: 'Addieren' }, { id: 'subtrahieren', name: 'Subtrahieren' }, { id: 'beides', name: '+ und − gemischt' }] },
    { id: 'mult', name: 'Multiplizieren', gen: genMult, subs: [
      { id: 'zahlMalBruch', name: 'Zahl · Bruch' }, { id: 'bruchMalBruch', name: 'Bruch · Bruch', w: 2 }] },
    { id: 'div', name: 'Dividieren & Kehrwert', gen: genDiv, subs: [
      { id: 'kehrwert', name: 'Kehrwert' }, { id: 'bruchDurchZahl', name: 'Bruch : Zahl' },
      { id: 'zahlDurchBruch', name: 'Zahl : Bruch' }, { id: 'bruchDurchBruch', name: 'Bruch : Bruch', w: 2 }] },
    { id: 'klapustri', name: 'Vorrangregel (KlaPuStri)', gen: genKlapustri, subs: [] },
    { id: 'text', name: 'Textaufgaben', gen: genText, subs: [
      { id: 'aufteilen', name: 'Aufteilen (Rest)', w: 2 }, { id: 'ausgeben', name: 'Geld ausgeben', w: 2 }, { id: 'davon', name: 'Bruchteil „davon“' }] },
  ];

  function pickWeighted(list) {
    const tot = list.reduce((a, s) => a + (s.w || 1), 0);
    let r = rnd() * tot;
    for (const s of list) { r -= (s.w || 1); if (r < 0) return s; }
    return list[list.length - 1];
  }

  // subs: Liste der eingeschalteten Aufgabenarten (leer/undefined = alle)
  function generate(topicId, level, opts) {
    opts = opts || {};
    if (opts.seed !== undefined) rnd = mulberry32(opts.seed);
    let topic = TOPICS.find(t => t.id === topicId);
    if (!topic) topic = pick(TOPICS); // „Mix“
    let sub = null;
    if (topic.subs.length) {
      let allowed = topic.subs.filter(s => !opts.subs || !opts.subs.length || opts.subs.includes(s.id));
      if (!allowed.length) allowed = topic.subs;
      sub = pickWeighted(allowed);
    }
    const task = topic.gen(level, sub && sub.id);
    task.topic = topic.id; task.topicName = topic.name; task.level = level;
    task.sub = sub && sub.id; task.subName = sub && sub.name;
    const av = task.answer.kind === 'fracExact' ? new Fr(task.answer.n, task.answer.d) : task.answer.v;
    task.traps = (task.traps || []).filter(t => !(t.v instanceof Fr ? (av instanceof Fr && t.v.eq(av)) : t.v === av));
    if (opts.seed !== undefined) rnd = Math.random;
    return task;
  }

  // ================================================================== Kontrolle
  function parseFrac(inp) {
    const t = s => (s === undefined || s === null ? '' : String(s)).trim();
    const w = t(inp.w), n = t(inp.n), d = t(inp.d);
    if (![w, n, d].every(s => /^\d*$/.test(s))) return { err: 'Bitte nur ganze Zahlen (ohne Komma oder Minus) eintippen.' };
    if (n === '' && d === '') {
      if (w === '') return { err: 'Bitte gib zuerst eine Antwort ein.' };
      return { w: +w, n: 0, d: 1, hasW: true, hasFrac: false, v: new Fr(+w) };
    }
    if (w === '' && d === '') return { w: 0, n: +n, d: 1, hasW: false, hasFrac: false, v: new Fr(+n) }; // ganze Zahl nur im Zähler
    if (n === '' || d === '') return { err: 'Bitte Zähler <b>und</b> Nenner ausfüllen.' };
    if (+d === 0) return { err: 'Der Nenner darf nicht 0 sein.' };
    const W = w === '' ? 0 : +w;
    return { w: W, n: +n, d: +d, hasW: W > 0, hasFrac: true, v: new Fr(W * +d + +n, +d) };
  }
  function trapMsg(task, val) {
    for (const t of task.traps || []) {
      if (t.v instanceof Fr ? (val instanceof Fr && t.v.eq(val)) : (t.v === val || (val instanceof Fr && val.d === 1 && val.n === t.v))) return t.msg;
    }
    return null;
  }
  const WRONG = 'Leider nicht richtig. Versuch es noch einmal – oder schau dir den Lösungsweg an.';

  function check(task, input) {
    const a = task.answer;
    const res = (status, msg, code) => ({ status, msg: msg || '', code: code || null });
    if (a.kind === 'frac') {
      const p = parseFrac(input);
      if (p.err) return res('invalid', p.err);
      if (!p.v.eq(a.v)) return res('wrong', trapMsg(task, p.v) || WRONG);
      if (p.hasW && p.hasFrac && p.n >= p.d) return res('almost', 'Der Wert stimmt – aber bei einer gemischten Zahl muss der Bruchteil kleiner als 1 sein.');
      if (p.hasW && p.hasFrac && p.n === 0) return res('almost', 'Der Wert stimmt – lass Zähler und Nenner leer, wenn das Ergebnis eine ganze Zahl ist.');
      if (a.form === 'improper' && p.hasW && p.hasFrac) return res('almost', 'Der Wert stimmt – gib das Ergebnis aber als Bruch <b>ohne Ganze</b> an.');
      if (a.form === 'mixed' && !a.v.isInt() && a.v.n > a.v.d && !p.hasW) return res('almost', 'Der Wert stimmt – schreibe das Ergebnis aber als <b>gemischte Zahl</b> (Ganze ins linke Kästchen).');
      if (a.reduced && p.hasFrac && gcd(p.n, p.d) !== 1) {
        // Tipp nur auf Nachfrage: kleinster gemeinsamer Primfaktor, nicht gleich der ggT
        let q = 2; while (p.n % q || p.d % q) q++;
        return Object.assign(res('almost', 'Richtig gerechnet! Jetzt noch vollständig kürzen.', 'notReduced'),
          { tip: `${p.n} und ${p.d} sind beide durch ${q} teilbar.` });
      }
      if (!a.reduced && p.hasFrac && gcd(p.n, p.d) !== 1) return res('correct', `Gekürzt wäre das $${T(a.v)}$.`);
      return res('correct');
    }
    if (a.kind === 'fracExact') {
      const p = parseFrac(input);
      if (p.err) return res('invalid', p.err);
      if (p.hasW) return res('wrong', 'Hier ist ein Bruch ohne Ganze gefragt.');
      if (p.n === a.n && p.d === a.d) return res('correct');
      if (p.v.eq(new Fr(a.n, a.d))) return res('almost', 'Der Bruch hat den richtigen Wert – aber er ist nicht mit der angegebenen Zahl erweitert.');
      return res('wrong', trapMsg(task, p.v) || WRONG);
    }
    if (a.kind === 'int') {
      const s = String(input.v === undefined ? '' : input.v).trim().replace(/\s/g, '');
      if (s === '') return res('invalid', 'Bitte gib zuerst eine Antwort ein.');
      if (!/^\d+$/.test(s)) return res('invalid', 'Bitte eine ganze Zahl eingeben.');
      if (+s === a.v) return res('correct');
      return res('wrong', trapMsg(task, +s) || WRONG);
    }
    if (a.kind === 'dec') {
      const v = parseDec(input.v === undefined ? '' : input.v);
      if (!v) return res('invalid', 'Bitte eine Dezimalzahl eingeben, z. B. 0,75.');
      if (v.eq(a.v)) return res('correct');
      return res('wrong', trapMsg(task, v) || WRONG);
    }
    if (a.kind === 'cmp') {
      if (input.v === a.v) return res('correct');
      return res('wrong', trapMsg(task, input.v) || 'Leider nicht. Tipp: Bring die Brüche auf einen gemeinsamen Nenner.');
    }
    if (a.kind === 'multi') {
      const parts = a.parts.map((p, i) => check({ answer: p, traps: p.traps }, (input.parts || [])[i] || {}));
      if (parts.every(r => r.status === 'invalid')) return res('invalid', 'Bitte gib zuerst deine Antworten ein.');
      const ok = parts.filter(r => r.status === 'correct').length;
      const status = ok === parts.length ? 'correct' : 'wrong';
      return Object.assign(res(status, status === 'correct' ? '' : `${ok} von ${parts.length} Antworten stimmen schon.`), { parts });
    }
    if (a.kind === 'order') {
      const v = input.v || [];
      if (v.length !== a.v.length) return res('invalid', 'Tippe zuerst alle Brüche an.');
      if (v.every((x, i) => a.v[i] === x)) return res('correct');
      if (v.every((x, i) => a.v[a.v.length - 1 - i] === x)) return res('almost', 'Genau umgekehrt! Beginne mit dem <b>kleinsten</b> Bruch.');
      return res('wrong', 'Die Reihenfolge stimmt noch nicht. Tipp: Bring alle Brüche auf einen gemeinsamen Nenner.');
    }
    return res('invalid', 'Unbekannter Aufgabentyp');
  }

  const api = { TOPICS, generate, check, Fr, gcd, lcm, texTree, toDec, parseDec, parseFrac, T, solve };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Bruch = api;
})(typeof window !== 'undefined' ? window : this);
