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
    if (len === 0) return { str: String(num), p, k: p / v.d };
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

  // Ausführliche Rechnung x op y  →  { parts, r, note }
  function detail(x, op, y) {
    const parts = [`${T(x)} ${OPT[op]} ${T(y)}`];
    let n0, d0, note = '';
    if (op === '+' || op === '-') {
      const s = op === '+' ? 1 : -1;
      if (x.d === y.d) {
        if (x.d !== 1) parts.push(F(`${x.n} ${op} ${y.n}`, x.d));
        n0 = x.n + s * y.n; d0 = x.d;
      } else {
        const L = lcm(x.d, y.d), xn = x.n * (L / x.d), yn = y.n * (L / y.d);
        if (x.d !== 1 && y.d !== 1) note = `gemeinsamer Nenner: kgV(${x.d}, ${y.d}) = ${L}`;
        parts.push(`${F(xn, L)} ${op} ${F(yn, L)}`);
        parts.push(F(`${xn} ${op} ${yn}`, L));
        n0 = xn + s * yn; d0 = L;
      }
    } else if (op === '*') {
      n0 = x.n * y.n; d0 = x.d * y.d;
      if (d0 !== 1) parts.push(F(`${x.n} \\cdot ${y.n}`, x.d === 1 ? y.d : y.d === 1 ? x.d : `${x.d} \\cdot ${y.d}`));
    } else {
      if (x.d === 1 && y.d === 1) { n0 = x.n; d0 = y.n; }
      else if (y.d === 1) { parts.push(F(x.n, `${x.d} \\cdot ${y.n}`)); n0 = x.n; d0 = x.d * y.n; note = 'Bruch durch Zahl: Nenner mal Zahl'; }
      else {
        const k = y.inv();
        parts.push(`${T(x)} \\cdot ${T(k)}`);
        note = 'mit dem Kehrwert multiplizieren';
        n0 = x.n * k.n; d0 = x.d * k.d;
        if (d0 !== 1) parts.push(F(`${x.n} \\cdot ${k.n}`, x.d === 1 ? k.d : k.d === 1 ? x.d : `${x.d} \\cdot ${k.d}`));
      }
    }
    const raw = d0 === 1 ? String(n0) : F(n0, d0);
    if (parts[parts.length - 1] !== raw) parts.push(raw);
    const r = new Fr(n0, d0).red();
    const g = gcd(n0, d0);
    if (g > 1) { parts.push(T(r)); note = note ? `${note}; gekürzt durch ${g}` : `gekürzt durch ${g}`; }
    return { parts, r, note };
  }

  // ------------------------------------------------------------------ Rechenbäume (Vorrangregel)
  const prec = op => (op === '+' || op === '-') ? 1 : 2;
  function needsBr(c, p, side) {
    if (!c.op || !p) return false;
    if (prec(c.op) < prec(p.op)) return true;
    return side === 'r' && prec(c.op) === prec(p.op);
  }
  const leafTex = l => l.disp === 'mixed' ? T(l.v, true) : T(l.v);
  function texTree(nd, p, side) {
    if (!nd.op) return leafTex(nd);
    const s = `${texTree(nd.l, nd, 'l')} ${OPT[nd.op]} ${texTree(nd.r, nd, 'r')}`;
    if (!needsBr(nd, p, side)) return s;
    // innen runde, außen eckige Klammern
    return innerBr(nd) ? `\\left[${s}\\right]` : `\\left(${s}\\right)`;
  }
  function innerBr(nd) { return !!nd.op && [['l', nd.l], ['r', nd.r]].some(([sd, c]) => needsBr(c, nd, sd) || innerBr(c)); }
  const clone = o => JSON.parse(JSON.stringify(o), (k, v) => v && v.n !== undefined && v.d !== undefined && Object.keys(v).length === 2 ? new Fr(v.n, v.d) : v);
  function walkLeaves(nd, f) { if (!nd.op) f(nd); else { walkLeaves(nd.l, f); walkLeaves(nd.r, f); } }
  const countOps = nd => nd.op ? 1 + countOps(nd.l) + countOps(nd.r) : 0;
  const hasStrich = nd => !!nd.op && (prec(nd.op) === 1 || hasStrich(nd.l) || hasStrich(nd.r));
  function countBr(nd, p, side) { return nd.op ? (needsBr(nd, p, side) ? 1 : 0) + countBr(nd.l, nd, 'l') + countBr(nd.r, nd, 'r') : 0; }
  function evalTree(nd, lim) {
    if (!nd.op) return nd.v;
    const a = evalTree(nd.l, lim), b = evalTree(nd.r, lim);
    if (nd.op === '-' && a.cmp(b) < 0) throw new Error('negativ');
    if (nd.op === ':' && b.n === 0) throw new Error('div0');
    const r = apply(a, nd.op, b);
    if (lim && (r.n > lim.n || r.d > lim.d)) throw new Error('zu groß');
    return r;
  }
  function tokens(nd, p, side, out) {
    if (!nd.op) { out.push(nd.v); return out; }
    const br = needsBr(nd, p, side);
    if (br) out.push('(');
    tokens(nd.l, nd, 'l', out); out.push(nd.op); tokens(nd.r, nd, 'r', out);
    if (br) out.push(')');
    return out;
  }
  // Typischer Fehler: alles stur von links nach rechts (Punkt vor Strich ignoriert)
  function evalLeftToRight(tree) {
    const t = tokens(tree, null, null, []); let i = 0;
    const atom = () => { const x = t[i++]; if (x === '(') { const v = ex(); i++; return v; } return x; };
    function ex() { let v = atom(); while (i < t.length && t[i] !== ')') { const op = t[i++]; v = apply(v, op, atom()); } return v; }
    try { const v = ex(); return v.n >= 0 ? v : null; } catch (e) { return null; }
  }

  // Schrittweise ausrechnen, so wie man es im Heft macht
  function evalSteps(tree0) {
    const tree = clone(tree0), steps = [];
    let mixed = false; walkLeaves(tree, l => { if (l.disp === 'mixed') mixed = true; });
    if (mixed) {
      const before = texTree(tree);
      walkLeaves(tree, l => { if (l.disp === 'mixed') l.disp = 'frac'; });
      steps.push({ note: 'Gemischte Zahlen in unechte Brüche umwandeln', tex: `${before} = ${texTree(tree)}` });
    }
    while (tree.op) {
      const ready = []; let pos = 0;
      (function walk(nd, depth, p, side) {
        if (!nd.op) { pos++; return; }
        const dp = depth + (needsBr(nd, p, side) ? 1 : 0);
        walk(nd.l, dp, nd, 'l'); const my = pos; walk(nd.r, dp, nd, 'r');
        if (!nd.l.op && !nd.r.op) ready.push({ nd, dp, my, punkt: prec(nd.op) === 2 });
      })(tree, 0, null, null);
      ready.sort((a, b) => b.dp - a.dp || (b.punkt - a.punkt) || a.my - b.my);
      const t = ready[0], nOps = countOps(tree);
      let rule = '';
      if (nOps > 1) rule = t.dp > 0 ? 'Klammer zuerst' : (t.punkt && hasStrich(tree)) ? 'Punkt vor Strich' : 'von links nach rechts';
      const d = detail(t.nd.l.v, t.nd.op, t.nd.r.v);
      const nd = t.nd; nd.v = d.r; nd.disp = 'frac'; delete nd.op; delete nd.l; delete nd.r;
      const note = [rule, d.note].filter(Boolean).join(' · ');
      if (nOps > 1) steps.push({ note, sub: d.parts.join(' = '), tex: `= ${texTree(tree)}` });
      else steps.push({ note, tex: steps.length ? '= ' + d.parts.slice(1).join(' = ') : d.parts.join(' = ') });
    }
    return { steps, value: tree.v };
  }
  function mixedStep(v) {
    return (!v.isInt() && v.n > v.d) ? [{ note: 'als gemischte Zahl', tex: `= ${T(v, true)}` }] : [];
  }

  const HINT_RESULT = 'Ergebnis vollständig gekürzt angeben – als unechter Bruch oder gemischte Zahl.';
  const ans = (v, extra) => Object.assign({ kind: 'frac', v, form: 'any', reduced: true }, extra || {});

  // ================================================================== Generatoren
  // Jeder Generator liefert { prompt, answer, steps, hint, traps }
  // prompt/note: Text mit $…$ für Mathematik.  tex/sub: reines TeX.

  function genKuerzen(L) {
    const t = pick(L === 1 ? ['k', 'k', 'e', 'z'] : ['k', 'k', 'e', 'z', 'z']);
    let b = properFr(L === 1 ? 6 : L === 2 ? 10 : 12);
    if (t === 'k') {
      if (L === 3 && chance(0.3)) b = new Fr(b.n + b.d, b.d);
      const k = L === 1 ? pick([2, 3, 4, 5]) : L === 2 ? pick([4, 6, 7, 8, 9, 10, 12]) : pick([12, 14, 15, 16, 18, 20, 24, 25]);
      const n = b.n * k, d = b.d * k;
      return {
        prompt: `Kürze vollständig: $${F(n, d)}$`,
        answer: ans(b, { form: 'improper' }),
        hint: 'Gib den vollständig gekürzten Bruch an.',
        steps: [
          { note: `Größter gemeinsamer Teiler: ggT(${n}, ${d}) = ${k}`, tex: `${F(n, d)} = ${F(`${n} : ${k}`, `${d} : ${k}`)} = ${F(b.n, b.d)}` },
          ...(L > 1 ? [{ note: 'Du kannst auch in mehreren kleinen Schritten kürzen – Hauptsache, am Ende geht es nicht weiter.' }] : []),
        ],
        traps: [{ v: new Fr(b.n, d), msg: 'Zähler <b>und</b> Nenner müssen durch dieselbe Zahl dividiert werden.' },
                { v: new Fr(n, b.d), msg: 'Zähler <b>und</b> Nenner müssen durch dieselbe Zahl dividiert werden.' }],
      };
    }
    const k = ri(2, L === 1 ? 5 : 9);
    if (t === 'e') {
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
      answer: { kind: 'int', v: b.n * k },
      hint: 'Gib nur die fehlende Zahl ein.',
      steps: [{ note: `Der Nenner wurde mit ${k} multipliziert (${b.d} · ${k} = ${b.d * k}) – also auch der Zähler`, tex: `${F(b.n, b.d)} = ${F(`${b.n} \\cdot ${k}`, `${b.d} \\cdot ${k}`)} = ${F(b.n * k, b.d * k)}` }],
      traps: [{ v: b.n + (b.d * k - b.d), msg: 'Beim Erweitern wird <b>multipliziert</b>, nicht addiert.' }],
    };
    if (v === 'nenner') return {
      prompt: `Ergänze die fehlende Zahl: $${F(b.n, b.d)} = ${F(b.n * k, '\\square')}$`,
      answer: { kind: 'int', v: b.d * k },
      hint: 'Gib nur die fehlende Zahl ein.',
      steps: [{ note: `Der Zähler wurde mit ${k} multipliziert (${b.n} · ${k} = ${b.n * k}) – also auch der Nenner`, tex: `${F(b.n, b.d)} = ${F(`${b.n} \\cdot ${k}`, `${b.d} \\cdot ${k}`)} = ${F(b.n * k, b.d * k)}` }],
      traps: [{ v: b.d + (b.n * k - b.n), msg: 'Beim Erweitern wird <b>multipliziert</b>, nicht addiert.' }],
    };
    return {
      prompt: `Ergänze die fehlende Zahl: $${F(b.n * k, b.d * k)} = ${F('\\square', b.d)}$`,
      answer: { kind: 'int', v: b.n },
      hint: 'Gib nur die fehlende Zahl ein.',
      steps: [{ note: `Der Nenner wurde durch ${k} dividiert (${b.d * k} : ${k} = ${b.d}) – also auch der Zähler`, tex: `${F(b.n * k, b.d * k)} = ${F(`${b.n * k} : ${k}`, `${b.d * k} : ${k}`)} = ${F(b.n, b.d)}` }],
      traps: [],
    };
  }

  function genGemischt(L) {
    const d = ri(2, L === 1 ? 6 : L === 2 ? 10 : 12), n = coprimeTo(d), w = ri(1, L === 1 ? 3 : L === 2 ? 6 : 12);
    const imp = new Fr(w * d + n, d);
    if (chance(0.5)) {
      return {
        prompt: `Schreibe als unechten Bruch: $${w}${F(n, d)}$`,
        answer: ans(imp, { form: 'improper' }),
        hint: 'Gib einen Bruch ohne Ganze an.',
        steps: [{ note: 'Ganze mal Nenner, dann den Zähler dazuzählen', tex: `${w}${F(n, d)} = ${F(`${w} \\cdot ${d} + ${n}`, d)} = ${F(imp.n, d)}` }],
        traps: [{ v: new Fr(w + n, d), msg: 'Die Ganzen müssen zuerst mit dem Nenner multipliziert werden: ' + w + ' Ganze sind ' + (w * d) + ' ' + (d === 2 ? 'Halbe' : 'Teile') + '.' },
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
      answer: ans(imp, { form: 'mixed' }),
      hint: 'Trage die Ganzen in das linke Kästchen ein. Bruchteil vollständig gekürzt.',
      steps, traps: [],
    };
  }

  function genDezimal(L) {
    const dens = L === 1 ? [2, 4, 5, 10] : L === 2 ? [2, 4, 5, 8, 10, 20, 25, 100] : [8, 16, 20, 25, 40, 50, 100, 125, 200, 1000];
    const d0 = pick(dens);
    let v = new Fr(coprimeTo(d0), d0);
    if (L === 3 && chance(0.35)) v = new Fr(v.n + d0 * ri(1, 3), d0);
    const D = toDec(v);
    const expand = D.k === 1 ? `${F(v.n, v.d)} = ${decTex(D.str)}` : `${F(v.n, v.d)} = ${F(`${v.n} \\cdot ${D.k}`, `${v.d} \\cdot ${D.k}`)} = ${F(v.n * D.k, D.p)} = ${decTex(D.str)}`;
    if (chance(0.5)) {
      const traps = [{ v: parseDec(`${v.n},${v.d}`), msg: 'Der Bruchstrich ist kein Komma! Ein Bruch bedeutet „geteilt durch“: ' + `$${F(v.n, v.d)} = ${v.n} : ${v.d}$.` }];
      if (v.n < v.d) traps.push({ v: parseDec(`0,${v.n}${v.d}`), msg: 'Ein Bruch bedeutet „Zähler geteilt durch Nenner“: ' + `$${F(v.n, v.d)} = ${v.n} : ${v.d}$.` });
      return {
        prompt: `Schreibe als Dezimalzahl: $${F(v.n, v.d)}$`,
        answer: { kind: 'dec', v },
        hint: 'Dezimalzahl mit Komma eingeben, z. B. 0,25.',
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
      answer: ans(v),
      hint: HINT_RESULT,
      steps: [
        { note: `${D.len} ${D.len === 1 ? 'Nachkommastelle' : 'Nachkommastellen'} → Nenner ${D.p}`, tex: `${decTex(D.str)} = ${F(v.n * D.k, D.p)}` },
        ...(g > 1 ? [{ note: `kürzen durch ${g}`, tex: `= ${F(v.n, v.d)}` }] : []),
        ...mixedStep(v),
      ],
      traps: [],
    };
  }

  function genVergleich(L) {
    if (chance(L === 1 ? 0.7 : 0.55)) {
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
    // Ordnen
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
      answer: { kind: 'order', items, v: order },
      hint: '',
      steps: [
        { note: `Alle auf den gemeinsamen Nenner ${Lc} bringen`, tex: items.map(f => `${T(f)} = ${F(f.n * Lc / f.d, Lc)}`).join(', \\quad ') },
        { note: 'Nach den Zählern ordnen', tex: order.map(i => T(items[i])).join(' < ') },
      ],
      traps: [],
    };
  }

  function genAddSub(L) {
    for (let tries = 0; tries < 500; tries++) {
      let leaves = [], ops = [];
      if (L === 1) {
        if (chance(0.5)) { const d = ri(3, 12); leaves = [new Fr(coprimeTo(d), d), new Fr(coprimeTo(d), d)]; }
        else { const d1 = ri(2, 6), d2 = d1 * pick([2, 3]); if (d2 > 12) continue; leaves = shuffle([new Fr(coprimeTo(d1), d1), new Fr(coprimeTo(d2), d2)]); }
        leaves = leaves.map(v => ({ v, disp: 'frac' }));
        ops = [pick(['+', '-'])];
      } else if (L === 2) {
        leaves = [properFr(12), properFr(12)].map(v => ({ v, disp: 'frac' }));
        if (chance(0.2)) leaves[0] = { v: new Fr(ri(1, 4)), disp: 'nat' };
        ops = [pick(['+', '-'])];
      } else {
        if (chance(0.5)) {
          const m = () => { const f = properFr(8); return { v: new Fr(f.n + f.d * ri(1, 4), f.d), disp: 'mixed' }; };
          leaves = [m(), chance(0.5) ? m() : { v: properFr(10), disp: 'frac' }];
          ops = [pick(['+', '-'])];
        } else {
          leaves = [properFr(10), properFr(10), properFr(10)].map(v => ({ v, disp: 'frac' }));
          ops = [pick(['+', '-']), pick(['+', '-'])];
        }
      }
      const vals = leaves.map(l => l.v);
      // Ergebnis von links nach rechts, nichts Negatives
      let acc = vals[0], ok = true;
      ops.forEach((o, i) => { acc = apply(acc, o, vals[i + 1]); if (acc.n <= 0 && !(acc.n === 0 && i < ops.length - 1)) ok = false; });
      if (!ok || acc.n === 0) continue;
      const Lc = vals.reduce((a, v) => lcm(a, v.d), 1);
      if (Lc > (L === 1 ? 24 : L === 2 ? 60 : 72) || Lc === 1) continue;
      if (vals.some((v, i) => vals.some((w, j) => i < j && v.eq(w))) && ops.includes('-')) continue;

      // Lösungsweg
      const steps = [];
      let expr = leafTex(leaves[0]); ops.forEach((o, i) => { expr += ` ${o} ${leafTex(leaves[i + 1])}`; });
      let exprI = T(vals[0]); ops.forEach((o, i) => { exprI += ` ${o} ${T(vals[i + 1])}`; });
      if (leaves.some(l => l.disp === 'mixed')) steps.push({ note: 'Gemischte Zahlen in unechte Brüche umwandeln', tex: `${expr} = ${exprI}` });
      const ex = vals.map(v => v.n * (Lc / v.d));
      let n0 = ex[0]; ops.forEach((o, i) => { n0 += (o === '+' ? 1 : -1) * ex[i + 1]; });
      const same = vals.every(v => v.d === vals[0].d);
      const parts = [steps.length ? '' : exprI];
      if (!same) parts.push(ex.map((e, i) => (i ? ` ${ops[i - 1]} ` : '') + F(e, Lc)).join(''));
      parts.push(F(ex.map((e, i) => (i ? ` ${ops[i - 1]} ` : '') + e).join(''), Lc));
      parts.push(F(n0, Lc));
      const r = new Fr(n0, Lc).red(), g = gcd(n0, Lc);
      if (g > 1) parts.push(T(r));
      const dens = [...new Set(vals.filter(v => v.d > 1).map(v => v.d))];
      const notes = [];
      if (same) notes.push(`gleiche Nenner: Zähler ${ops.every(o => o === '+') ? 'addieren' : ops.every(o => o === '-') ? 'subtrahieren' : 'zusammenrechnen'}, der Nenner bleibt`);
      else notes.push(dens.length > 1 ? `gemeinsamer Nenner: kgV(${dens.join(', ')}) = ${Lc}` : `gemeinsamer Nenner ${Lc}`);
      if (g > 1) notes.push(`gekürzt durch ${g}`);
      steps.push({ note: notes.join(' · '), tex: (steps.length ? '= ' : '') + parts.filter(Boolean).join(' = ') });
      steps.push(...mixedStep(r));

      const traps = [];
      if (vals.length === 2 && leaves.every(l => l.disp === 'frac')) {
        const [x, y] = vals, s = ops[0] === '+' ? 1 : -1;
        if (x.d + s * y.d > 0 && x.n + s * y.n >= 0) traps.push({ v: new Fr(x.n + s * y.n, x.d + s * y.d), msg: 'Nenner werden nicht addiert bzw. subtrahiert! Zuerst auf einen gemeinsamen Nenner bringen.' });
        if (!same && x.n + s * y.n >= 0) traps.push({ v: new Fr(x.n + s * y.n, Lc), msg: 'Der gemeinsame Nenner stimmt – aber beim Erweitern müssen auch die <b>Zähler</b> multipliziert werden.' });
      }
      return { prompt: `Berechne: $${expr}$`, answer: ans(r), hint: HINT_RESULT, steps, traps };
    }
    return genAddSub(L);
  }

  function calcTask(leaves, ops, extraTraps) {
    let tree = leaves[0];
    ops.forEach((o, i) => { tree = { op: o, l: tree, r: leaves[i + 1] }; });
    const E = evalSteps(tree);
    return { tree, prompt: `Berechne: $${texTree(tree)}$`, answer: ans(E.value), hint: HINT_RESULT, steps: [...E.steps, ...mixedStep(E.value)], traps: extraTraps || [] };
  }

  function genMult(L) {
    for (;;) {
      let leaves, ops = ['*'];
      if (L === 1) {
        const f = properFr(10), n = ri(2, 9);
        leaves = chance(0.5) ? [{ v: new Fr(n), disp: 'nat' }, { v: f, disp: 'frac' }] : [{ v: f, disp: 'frac' }, { v: new Fr(n), disp: 'nat' }];
      } else if (L === 2) {
        leaves = [properFr(10), properFr(10)].map(v => ({ v, disp: 'frac' }));
      } else {
        const r = rnd();
        if (r < 0.35) { const m = properFr(6); leaves = [{ v: new Fr(m.n + m.d * ri(1, 3), m.d), disp: 'mixed' }, { v: properFr(9), disp: 'frac' }]; }
        else if (r < 0.65) { leaves = [properFr(9), properFr(9), properFr(9)].map(v => ({ v, disp: 'frac' })); ops = ['*', '*']; }
        else {
          const a = properFr(12), c = properFr(12);
          if (gcd(a.n, c.d) === 1 && gcd(c.n, a.d) === 1) continue;
          leaves = [{ v: a, disp: 'frac' }, { v: c, disp: 'frac' }];
        }
      }
      const val = leaves.reduce((acc, l) => acc.mul(l.v), new Fr(1));
      if (val.d > 100 || val.n > 200) continue;
      const traps = [];
      const [x, y] = leaves.map(l => l.v);
      if (ops.length === 1 && leaves.every(l => l.disp !== 'mixed')) {
        if (leaves.some(l => l.disp === 'nat')) {
          const nat = leaves.find(l => l.disp === 'nat').v.n, f = leaves.find(l => l.disp === 'frac').v;
          traps.push({ v: new Fr(nat * f.n, nat * f.d), msg: 'Bei „Zahl mal Bruch“ wird nur der <b>Zähler</b> mit der Zahl multipliziert.' });
          traps.push({ v: new Fr(f.n, nat * f.d), msg: 'Bei „Zahl mal Bruch“ wird der <b>Zähler</b> multipliziert, nicht der Nenner.' });
        } else {
          traps.push({ v: new Fr(x.n * y.d, x.d * y.n), msg: 'Beim Multiplizieren wird kein Kehrwert gebildet: Zähler mal Zähler, Nenner mal Nenner.' });
          if (x.d === y.d) traps.push({ v: new Fr(x.n * y.n, x.d), msg: 'Beim Multiplizieren braucht man keinen gemeinsamen Nenner – auch die Nenner werden multipliziert.' });
        }
      }
      const t = calcTask(leaves, ops, traps);
      if (L === 3 && ops.length === 1 && leaves.every(l => l.disp === 'frac') && (gcd(x.n, y.d) > 1 || gcd(y.n, x.d) > 1))
        t.steps.push({ note: 'Tipp: Du kannst auch schon <b>vor</b> dem Multiplizieren kürzen (Zähler mit Nenner) – dann werden die Zahlen kleiner.' });
      return t;
    }
  }

  function genDiv(L) {
    if (L === 1 && chance(0.4) || L === 2 && chance(0.15)) {
      const r = rnd();
      let x, xt, steps;
      if (r < 0.35) { const n = ri(2, 12); x = new Fr(n); xt = String(n); steps = [{ note: 'Eine ganze Zahl als Bruch schreiben, dann Zähler und Nenner vertauschen', tex: `${n} = ${F(n, 1)} \\;\\rightarrow\\; ${F(1, n)}` }]; }
      else if (r < 0.85 || L === 1) { x = properFr(12); if (chance(0.3)) x = new Fr(x.n + x.d, x.d); xt = T(x); steps = [{ note: 'Zähler und Nenner vertauschen', tex: `${xt} \\;\\rightarrow\\; ${F(x.d, x.n)}` }]; }
      else { const f = properFr(8); x = new Fr(f.n + f.d * ri(1, 3), f.d); xt = T(x, true); steps = [{ note: 'Zuerst in einen unechten Bruch umwandeln, dann Zähler und Nenner vertauschen', tex: `${xt} = ${T(x)} \\;\\rightarrow\\; ${F(x.d, x.n)}` }]; }
      return { prompt: `Bestimme den Kehrwert von $${xt}$.`, answer: ans(x.inv()), hint: HINT_RESULT, steps, traps: [{ v: x, msg: 'Das ist die Zahl selbst – beim Kehrwert werden Zähler und Nenner <b>vertauscht</b>.' }] };
    }
    for (;;) {
      let leaves, ops = [':'];
      if (L === 1) { leaves = [{ v: properFr(10), disp: 'frac' }, { v: new Fr(ri(2, 9)), disp: 'nat' }]; }
      else if (L === 2) { leaves = chance(0.8) ? [properFr(10), properFr(10)].map(v => ({ v, disp: 'frac' })) : [{ v: new Fr(ri(2, 9)), disp: 'nat' }, { v: properFr(10), disp: 'frac' }]; }
      else {
        const r = rnd();
        if (r < 0.35) { const m = properFr(6); leaves = [{ v: new Fr(m.n + m.d * ri(1, 3), m.d), disp: 'mixed' }, { v: properFr(9), disp: 'frac' }]; }
        else if (r < 0.6) { leaves = [{ v: new Fr(ri(2, 12)), disp: 'nat' }, { v: properFr(12), disp: 'frac' }]; }
        else if (r < 0.8) { leaves = [{ v: properFr(10), disp: 'frac' }, { v: properFr(10), disp: 'frac' }, { v: new Fr(ri(2, 5)), disp: 'nat' }]; ops = [':', '*']; }
        else { const m = properFr(5); leaves = [{ v: properFr(12), disp: 'frac' }, { v: new Fr(m.n + m.d * ri(1, 2), m.d), disp: 'mixed' }]; }
      }
      const vals = leaves.map(l => l.v);
      let val = vals[0]; ops.forEach((o, i) => { val = apply(val, o, vals[i + 1]); });
      if (val.d > 100 || val.n > 200) continue;
      if (leaves[0].disp === 'frac' && leaves[1].disp === 'frac' && vals[0].eq(vals[1])) continue;
      const traps = [];
      if (ops.length === 1 && leaves.every(l => l.disp !== 'mixed')) {
        const [x, y] = vals;
        if (y.d === 1) traps.push({ v: new Fr(x.n * y.n, x.d), msg: 'Bei „Bruch durch Zahl“ wird der <b>Nenner</b> mit der Zahl multipliziert.' });
        else {
          traps.push({ v: new Fr(x.n * y.n, x.d * y.d), msg: 'Beim Dividieren musst du mit dem <b>Kehrwert</b> des zweiten Bruchs multiplizieren.' });
          if (x.d !== 1) traps.push({ v: new Fr(x.d * y.n, x.n * y.d), msg: 'Fast: Es wird der Kehrwert des <b>zweiten</b> Bruchs genommen, nicht des ersten.' });
        }
      }
      return calcTask(leaves, ops, traps);
    }
  }

  function genKlapustri(L) {
    const lim = { n: 300, d: 144 };
    for (let tries = 0; tries < 20000; tries++) {
      const k = L === 1 ? 3 : L === 2 ? ri(3, 4) : ri(4, 5);
      const leaf = () => {
        if (chance(0.28)) return { v: new Fr(ri(2, L === 1 ? 6 : 9)), disp: 'nat' };
        if (L === 3 && chance(0.12)) { const f = properFr(5); return { v: new Fr(f.n + f.d * ri(1, 2), f.d), disp: 'mixed' }; }
        return { v: properFr(L === 1 ? 6 : L === 2 ? 8 : 10), disp: 'frac' };
      };
      const tree = (function mk(n) { if (n === 1) return leaf(); const kl = ri(1, n - 1); return { op: pick(['+', '-', '*', ':']), l: mk(kl), r: mk(n - kl) }; })(k);
      const br = countBr(tree, null, null);
      if (L === 1 && br > 0) continue;
      if (L > 1 && br < 1) continue;
      if (L === 2 && br > 1) continue;
      let ops = [], bad = false;
      (function scan(nd) { if (!nd.op) return; ops.push(nd.op); if (!nd.l.op && !nd.r.op && nd.l.disp === 'nat' && nd.r.disp === 'nat') bad = true; scan(nd.l); scan(nd.r); })(tree);
      if (bad || !ops.some(o => prec(o) === 1) || !ops.some(o => prec(o) === 2)) continue;
      let val;
      try { val = evalTree(tree, lim); } catch (e) { continue; }
      if (val.n === 0 || val.d > (L === 1 ? 24 : L === 2 ? 36 : 60) || val.n / val.d > 12) continue;
      const ltr = evalLeftToRight(tree);
      if (L === 1 && (!ltr || ltr.eq(val))) continue;
      const E = evalSteps(tree);
      if (!E.value.eq(val)) throw new Error('Lösungsweg inkonsistent');
      const traps = ltr && !ltr.eq(val) ? [{ v: ltr, msg: 'Du hast von links nach rechts gerechnet – denk an die Vorrangregel: <b>Kla</b>mmer vor <b>Pu</b>nkt vor <b>Stri</b>ch!' }] : [];
      return { tree, prompt: `Berechne: $${texTree(tree)}$`, answer: ans(val), hint: 'Klammer vor Punkt vor Strich. ' + HINT_RESULT, steps: [...E.steps, ...mixedStep(val)], traps };
    }
    throw new Error('keine Klapustri-Aufgabe gefunden');
  }

  const CTX = [
    { W: 60, unit: 'min', q: f => `Wie viele Minuten sind $${f}$ einer Stunde?`, whole: '60 min' },
    { W: 24, unit: 'h', q: f => `Wie viele Stunden sind $${f}$ eines Tages?`, whole: '24 h' },
    { W: 1000, unit: 'g', q: f => `Wie viele Gramm sind $${f}$ kg?`, whole: '1000 g' },
    { W: 100, unit: 'cm', q: f => `Wie viele Zentimeter sind $${f}$ m?`, whole: '100 cm' },
    { W: 1000, unit: 'm', q: f => `Wie viele Meter sind $${f}$ km?`, whole: '1000 m' },
    { W: 100, unit: 'Cent', q: f => `Wie viele Cent sind $${f}$ €?`, whole: '100 Cent' },
    { W: 1000, unit: 'ml', q: f => `Wie viele Milliliter sind $${f}$ Liter?`, whole: '1000 ml' },
    { Ws: [24, 28, 30], unit: 'Kinder', q: (f, W) => `In einer Klasse sind ${W} Kinder. $${f}$ davon kommen mit dem Rad zur Schule. Wie viele Kinder sind das?` },
    { Ws: [120, 150, 180, 240, 360], unit: '€', q: (f, W) => `Ein Fahrrad kostet ${W} €. Im Abverkauf bekommt man $${f}$ des Preises als Rabatt. Wie viele Euro spart man?` },
    { Ws: [36, 48, 72, 90, 120], unit: 'Seiten', q: (f, W) => `Ein Buch hat ${W} Seiten. Lea hat schon $${f}$ davon gelesen. Wie viele Seiten sind das?` },
    { Ws: [24, 36, 40, 48], unit: 'Stück', q: (f, W) => `In einer Packung sind ${W} Kekse. Tim isst $${f}$ davon. Wie viele Kekse sind das?` },
  ];
  function genBruchteil(L) {
    if (L === 3 && chance(0.3)) {
      const a = properFr(6), b = properFr(8), r = a.mul(b);
      return {
        prompt: `Berechne $${T(a)}$ von $${T(b)}$.`, answer: ans(r), hint: HINT_RESULT,
        steps: [{ note: '„von“ bedeutet „mal“', tex: `${T(a)} \\text{ von } ${T(b)} = ${detail(a, '*', b).parts.join(' = ')}` }],
        traps: [],
      };
    }
    for (;;) {
      const c = pick(CTX), W = c.W || pick(c.Ws);
      const divs = []; for (let d = 2; d <= 12; d++) if (W % d === 0) divs.push(d);
      const d = pick(divs), n = L === 1 ? (chance(0.5) ? 1 : coprimeTo(d)) : coprimeTo(d);
      if (L >= 2 && n === 1 && chance(0.7)) continue;
      const part = W / d, R = part * n;
      if (L === 3 && chance(0.35)) {
        // Rückwärts: Teil gegeben, Ganzes gesucht
        return {
          prompt: `$${F(n, d)}$ einer Strecke sind ${R} m lang. Wie lang ist die ganze Strecke?`,
          answer: { kind: 'int', v: W, unit: 'm' }, hint: 'Gib nur die Zahl ein.',
          steps: [{ note: `${n} Teile sind ${R} m, also ist 1 Teil ${R} : ${n} = ${part} m lang. Das Ganze hat ${d} Teile.`, tex: `${R} : ${n} \\cdot ${d} = ${part} \\cdot ${d} = ${W}` }],
          traps: [{ v: R / d * n, msg: 'Hier ist der <b>Teil</b> gegeben und das Ganze gesucht: durch den Zähler dividieren, mit dem Nenner multiplizieren.' }].filter(t => Number.isInteger(t.v)),
        };
      }
      const prompt = c.q(F(n, d), W);
      return {
        prompt, answer: { kind: 'int', v: R, unit: c.unit }, hint: 'Gib nur die Zahl ein.',
        steps: [n === 1
          ? { note: `durch den Nenner dividieren`, tex: `${F(n, d)} \\text{ von } ${W} = ${W} : ${d} = ${R}` }
          : { note: `Zuerst durch den Nenner dividieren (1 Teil), dann mit dem Zähler multiplizieren`, tex: `${F(n, d)} \\text{ von } ${W} = ${W} : ${d} \\cdot ${n} = ${part} \\cdot ${n} = ${R}` }],
        traps: [{ v: W * d / n, msg: 'Umgekehrt: durch den <b>Nenner</b> dividieren und mit dem <b>Zähler</b> multiplizieren.' }].filter(t => Number.isInteger(t.v) && t.v !== R),
      };
    }
  }

  const TOPICS = [
    { id: 'kuerzen', name: 'Kürzen & Erweitern', gen: genKuerzen },
    { id: 'gemischt', name: 'Gemischte Zahlen', gen: genGemischt },
    { id: 'dezimal', name: 'Bruch ↔ Dezimalzahl', gen: genDezimal },
    { id: 'vergleich', name: 'Vergleichen & Ordnen', gen: genVergleich },
    { id: 'bruchteil', name: 'Bruchteile von Größen', gen: genBruchteil },
    { id: 'addsub', name: 'Addieren & Subtrahieren', gen: genAddSub },
    { id: 'mult', name: 'Multiplizieren', gen: genMult },
    { id: 'div', name: 'Dividieren & Kehrwert', gen: genDiv },
    { id: 'klapustri', name: 'Vorrangregel (KlaPuStri)', gen: genKlapustri },
  ];

  function generate(topicId, level, seed) {
    if (seed !== undefined) rnd = mulberry32(seed);
    let topic = TOPICS.find(t => t.id === topicId);
    if (!topic) topic = pick(TOPICS); // „Mix“
    const task = topic.gen(level);
    task.topic = topic.id; task.topicName = topic.name; task.level = level;
    // Fallen, die zufällig mit der richtigen Antwort übereinstimmen, entfernen
    const av = task.answer.kind === 'fracExact' ? new Fr(task.answer.n, task.answer.d) : task.answer.v;
    task.traps = (task.traps || []).filter(t => !(t.v instanceof Fr ? (av instanceof Fr && t.v.eq(av)) : t.v === av));
    if (seed !== undefined) rnd = Math.random;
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
    const res = (status, msg) => ({ status, msg: msg || '' });
    if (a.kind === 'frac') {
      const p = parseFrac(input);
      if (p.err) return res('invalid', p.err);
      if (!p.v.eq(a.v)) return res('wrong', trapMsg(task, p.v) || WRONG);
      if (p.hasW && p.hasFrac && p.n >= p.d) return res('almost', 'Der Wert stimmt – aber bei einer gemischten Zahl muss der Bruchteil kleiner als 1 sein.');
      if (p.hasW && p.hasFrac && p.n === 0) return res('almost', 'Der Wert stimmt – lass Zähler und Nenner leer, wenn das Ergebnis eine ganze Zahl ist.');
      if (a.form === 'improper' && p.hasW && p.hasFrac) return res('almost', 'Der Wert stimmt – gib das Ergebnis aber als Bruch <b>ohne Ganze</b> an.');
      if (a.form === 'mixed' && !a.v.isInt() && a.v.n > a.v.d && !p.hasW) return res('almost', 'Der Wert stimmt – schreibe das Ergebnis aber als <b>gemischte Zahl</b> (Ganze ins linke Kästchen).');
      if (a.reduced && p.hasFrac && gcd(p.n, p.d) !== 1) return res('almost', `Richtig gerechnet – aber noch nicht vollständig gekürzt (${p.n} und ${p.d} sind beide durch ${gcd(p.n, p.d)} teilbar).`);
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
    if (a.kind === 'order') {
      const v = input.v || [];
      if (v.length !== a.v.length) return res('invalid', 'Tippe zuerst alle Brüche an.');
      if (v.every((x, i) => a.v[i] === x)) return res('correct');
      if (v.every((x, i) => a.v[a.v.length - 1 - i] === x)) return res('almost', 'Genau umgekehrt! Beginne mit dem <b>kleinsten</b> Bruch.');
      return res('wrong', 'Die Reihenfolge stimmt noch nicht. Tipp: Bring alle Brüche auf einen gemeinsamen Nenner.');
    }
    return res('invalid', 'Unbekannter Aufgabentyp');
  }

  const api = { TOPICS, generate, check, Fr, gcd, lcm, texTree, toDec, parseDec, parseFrac, T };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Bruch = api;
})(typeof window !== 'undefined' ? window : this);
