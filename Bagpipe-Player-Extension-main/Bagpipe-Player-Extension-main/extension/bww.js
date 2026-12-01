/*!
 * bww.js — parse, render and play Bagpipe Music Writer files (.bww / .bmw)
 * in the browser, in the spirit of abcjs.
 *
 *   BWW.parse(text)                      -> tune object
 *   BWW.renderSvg(tune, opts)            -> { svg, width, height }
 *   BWW.buildTimeline(tune, opts)        -> { events, duration }
 *   new BWW.Player(opts)                 -> Web Audio chanter + drones
 *   BWW.createWidget(element, text, opts) -> score + controls in one call
 *
 * No dependencies. Works as a plain <script>, in a Chrome extension
 * content script, or under Node (parse / timeline / renderSvg only).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BWW = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ *
   * 1. Pitch tables
   * ------------------------------------------------------------------ */

  const PITCHES = ['LG', 'LA', 'B', 'C', 'D', 'E', 'F', 'HG', 'HA'];
  const NAME = { lg: 'LG', la: 'LA', b: 'B', c: 'C', d: 'D', e: 'E', f: 'F', hg: 'HG', ha: 'HA' };

  // Just-intonation chanter scale relative to Low A. Override with opts.scale.
  const DEFAULT_SCALE = { LG: 7 / 8, LA: 1, B: 9 / 8, C: 5 / 4, D: 4 / 3, E: 3 / 2, F: 5 / 3, HG: 7 / 4, HA: 2 };

  // Staff step counted up from the bottom line (E4 = 0).
  const STEP = { LG: 2, LA: 3, B: 4, C: 5, D: 6, E: 7, F: 8, HG: 9, HA: 10 };

  const UP = { LG: 'D', LA: 'D', B: 'D', C: 'D', D: 'E', E: 'F', F: 'HG', HG: 'HA', HA: 'HA' };
  const DOWN = { LA: 'LG', B: 'LG', C: 'LG', D: 'LG', E: 'LA', F: 'E', HG: 'F', HA: 'HG' };

  /* ------------------------------------------------------------------ *
   * 2. Embellishment table (token -> gracenote pitches, in order)
   * ------------------------------------------------------------------ */

  function buildEmbellishments() {
    const E = {
      // single gracenotes
      ag: ['LA'], bg: ['B'], cg: ['C'], dg: ['D'], eg: ['E'], fg: ['F'], gg: ['HG'], tg: ['HA'],
      // grips, taorluaths, crunluaths
      grp: ['LG', 'D', 'LG'], hgrp: ['D', 'LG'], grpb: ['LG', 'B', 'LG'],
      tar: ['LG', 'D', 'LG', 'E'], tarb: ['LG', 'B', 'LG', 'E'], htar: ['D', 'LG', 'E'],
      crunl: ['LG', 'D', 'LG', 'E', 'LA', 'F', 'LA'], crunlb: ['LG', 'B', 'LG', 'E', 'LA', 'F', 'LA'],
      // birls
      brl: ['LG', 'LA', 'LG'], abr: ['LA', 'LG', 'LA', 'LG'],
      gbr: ['HG', 'LA', 'LG', 'LA', 'LG'], tbr: ['HA', 'LA', 'LG', 'LA', 'LG'],
      // throws on D
      thrd: ['LG', 'D', 'C'], hvthrd: ['LG', 'D', 'LG', 'C'],
      hthrd: ['D', 'C'], hhvthrd: ['D', 'LG', 'C'],
      // bubbly notes
      bubly: ['LG', 'D', 'LG', 'C', 'LG'], hbubly: ['D', 'LG', 'C', 'LG'],
      // light (C-gracenote) strikes and peles on D
      lstd: ['C'], lgstd: ['HG', 'D', 'C'], ltstd: ['HA', 'D', 'C'], lhstd: ['D', 'C'],
      lpeld: ['HG', 'D', 'E', 'D', 'C'], ltpeld: ['HA', 'D', 'E', 'D', 'C'], lhpeld: ['D', 'E', 'D', 'C'],
    };

    for (const [n, P] of Object.entries(NAME)) {
      // doublings: plain (G gracenote), thumb, half
      if (P === 'HA') {
        E.dbha = ['HA', 'HG']; E.hdbha = ['HA', 'HG'];
      } else if (P === 'HG') {
        E.dbhg = ['HG', 'F']; E.tdbhg = ['HA', 'HG', 'F']; E.hdbhg = ['HG', 'F'];
      } else if (P === 'F') {
        E.dbf = ['HG', 'F', 'HG']; E.tdbf = ['HA', 'F', 'HG']; E.hdbf = ['F', 'HG'];
      } else {
        E['db' + n] = ['HG', P, UP[P]];
        E['tdb' + n] = ['HA', P, UP[P]];
        E['hdb' + n] = [P, UP[P]];
      }

      if (P === 'LG') continue;
      const lo = DOWN[P];

      // strikes: single, double, triple, each plain / G-grace / thumb / half
      E['str' + n] = [lo];
      E['st2' + n] = [lo, P, lo];
      E['st3' + n] = [lo, P, lo, P, lo];
      E['hst' + n] = [P, lo];
      E['hst2' + n] = [P, lo, P, lo];
      E['hst3' + n] = [P, lo, P, lo, P, lo];
      if (P !== 'HA') {
        E['tst' + n] = ['HA', P, lo];
        E['tst2' + n] = ['HA', P, lo, P, lo];
        E['tst3' + n] = ['HA', P, lo, P, lo, P, lo];
      }
      if (P !== 'HA' && P !== 'HG') {
        E['gst' + n] = ['HG', P, lo];
        E['gst2' + n] = ['HG', P, lo, P, lo];
        E['gst3' + n] = ['HG', P, lo, P, lo, P, lo];
      }

      // peles on LA..F
      if (['LA', 'B', 'C', 'D', 'E', 'F'].includes(P)) {
        const up = P === 'F' ? 'HG' : UP[P];
        E['pel' + n] = ['HG', P, up, P, lo];
        E['tpel' + n] = ['HA', P, up, P, lo];
        E['hpel' + n] = [P, up, P, lo];
      }
    }
    // single strikes are named by the strike gracenote itself: strlg LA_4
    for (const [n, P] of Object.entries(NAME)) if (P !== 'HA') E['str' + n] = [P];

    // double gracenotes: d/e/f/g/t followed by the lower gracenote (dlg, ec, gb, thg)
    const firsts = { d: 'D', e: 'E', f: 'F', g: 'HG', t: 'HA' };
    for (const [k, first] of Object.entries(firsts)) {
      for (const [n, P] of Object.entries(NAME)) {
        if (PITCHES.indexOf(P) < PITCHES.indexOf(first) && !E[k + n]) E[k + n] = [first, P];
      }
    }

    // grips with a leading G gracenote, thumb, or half
    for (const [n, P] of Object.entries(NAME)) {
      if (P === 'LG') continue;
      if (P !== 'HG' && P !== 'HA') E['ggrp' + n] = ['HG', P, 'LG', 'D', 'LG'];
      if (P !== 'HA') E['tgrp' + n] = ['HA', P, 'LG', 'D', 'LG'];
      E['hgrp' + n] = [P, 'LG', 'D', 'LG'];
    }
    E.ggrpdb = ['HG', 'D', 'LG', 'B', 'LG'];
    E.tgrpdb = ['HA', 'D', 'LG', 'B', 'LG'];
    E.hgrpdb = ['D', 'LG', 'B', 'LG'];

    // cadences (f-prefixed versions carry a fermata in print)
    const cad = {
      cadged: ['HG', 'E', 'D'], cadge: ['HG', 'E'], caded: ['E', 'D'], cade: ['E'],
      cadaed: ['HA', 'E', 'D'], cadae: ['HA', 'E'], cadgf: ['HG', 'F'], cadaf: ['HA', 'F'],
    };
    for (const [k, v] of Object.entries(cad)) { E[k] = v; E['f' + k] = v; }

    // piobaireachd movements (approximate gracenote sequences)
    const tarm = ['LG', 'D', 'LG', 'E'], tarbm = ['LG', 'B', 'LG', 'E'], htarm = ['D', 'LG', 'E'];
    const lem = ['LG', 'D', 'LG'], lemb = ['LG', 'B', 'LG'], hlem = ['D', 'LG'];
    const cr = ['LG', 'D', 'LG', 'E', 'LA', 'F', 'LA'], crb = ['LG', 'B', 'LG', 'E', 'LA', 'F', 'LA'], hcr = ['D', 'LG', 'E', 'LA', 'F', 'LA'];
    Object.assign(E, {
      hgrp: ['LG', 'D', 'LG'],
      tarbrea: tarm, tarbbrea: tarbm, htarla: htarm, htarlg: htarm, htarlabrea: htarm,
      pt: tarm, ptb: tarbm, phtla: htarm, ptbrea: tarm, ptbbrea: tarbm, phtlabrea: htarm,
      ptmb: ['LG', 'B', 'LG', 'E'], ptmc: ['LG', 'C', 'LG', 'E'], ptmd: ['LG', 'D', 'LG', 'E'],
      lem, lemb, hlemla: hlem, hlemlg: hlem, lembrea: lem, lembbrea: lemb, hlemlabrea: hlem,
      pl: lem, plb: lemb, phlla: hlem, plbrea: lem, plbbrea: lemb, phllabrea: hlem,
      crunlbrea: cr, crunlbbrea: crb, hcrunlla: hcr, hcrunllg: hcr, hcrunllgla: hcr, hcrunllabrea: hcr,
      pc: cr, pcb: crb, phcla: hcr, pcbrea: cr, pcbbrea: crb, phclabrea: hcr,
      pcmb: ['LG', 'B', 'LG', 'E', 'LA', 'F', 'LA'], pcmc: ['LG', 'C', 'LG', 'E', 'LA', 'F', 'LA'], pcmd: ['LG', 'D', 'LG', 'E', 'LA', 'F', 'LA'],
      darodo: ['LG', 'D', 'LG', 'C', 'LG'], darodo16: ['LG', 'D', 'LG', 'C', 'LG'], hdarodo: ['D', 'LG', 'C', 'LG'],
      pdarodo: ['LG', 'D', 'LG', 'C', 'LG'], pdarodo16: ['LG', 'D', 'LG', 'C', 'LG'], phdarodo: ['D', 'LG', 'C', 'LG'],
      edre: ['E', 'LA', 'F', 'LA'], edreb: ['E', 'B', 'F', 'B'], edrec: ['E', 'C', 'F', 'C'], edred: ['E', 'D', 'F', 'D'],
      pedre: ['E', 'LA', 'F', 'LA'], pedreb: ['E', 'B', 'F', 'B'], pedrec: ['E', 'C', 'F', 'C'], pedred: ['E', 'D', 'F', 'D'],
      gedre: ['HG', 'E', 'LA', 'F', 'LA'], tedre: ['HA', 'E', 'LA', 'F', 'LA'], dre: ['LA', 'F', 'LA'],
    });
    Object.assign(E, {
      lst2d: ['C', 'D', 'C'], lgst2d: ['HG', 'D', 'C', 'D', 'C'], ltst2d: ['HA', 'D', 'C', 'D', 'C'], lhst2d: ['D', 'C', 'D', 'C'],
      lst3d: ['C', 'D', 'C', 'D', 'C'], lgst3d: ['HG', 'D', 'C', 'D', 'C', 'D', 'C'], ltst3d: ['HA', 'D', 'C', 'D', 'C', 'D', 'C'], lhst3d: ['D', 'C', 'D', 'C', 'D', 'C'],
      tpelhg: ['HA', 'HG', 'HA', 'HG', 'F'], hpelhg: ['HG', 'HA', 'HG', 'F'],
    });
    for (const [n, P] of Object.entries(NAME)) E['echo' + n] = [P === 'LG' ? 'D' : DOWN[P]];
    return E;
  }

  const EMBELLISHMENTS = buildEmbellishments();

  /* ------------------------------------------------------------------ *
   * 3. Parser
   * ------------------------------------------------------------------ */

  const HEADER_KEYS = /^(Bagpipe (Reader|Music Writer)[^:]*:|MIDINoteMappings|FrequencyMappings|InstrumentMappings|GracenoteDurations|FontSizes|TuneFormat|VersionInfo)/i;

  const BARS = {
    '!': 'single', '!!': 'double', '!t': 'single', '!!t': 'double',
    "I!''": 'repStart', "''!I": 'repEnd', 'I!': 'partStart', '!I': 'partEnd',
  };

  const IGNORED = new Set(['space', 'segno', 'dalsegno', 'fine', 'coda', 'codasection', 'dacapoalfine', 'dacapoalcoda', 'dalsegnoalcoda', 'dalsegnoalfine']);

  function newTune() {
    return { title: '', type: '', composer: '', footer: '', tempo: null, staves: [], notes: [], warnings: [] };
  }

  // A file may hold several tunes. Returns an array of tunes.
  function parseAll(text) {
    const tunes = [];
    let tune = newTune();
    let staff = null;
    let noteId = 0;
    let pendingGraces = [];
    let pendingEmb = [];
    let pendingAccidental = null;
    let tieOpen = -1;
    let tuplet = null;
    let tupletSeq = 0;
    let lastNote = null;
    let seenNoteInStaff = false;

    const ensureStaff = () => {
      if (!staff) { staff = { items: [] }; tune.staves.push(staff); }
      return staff;
    };
    const finishTune = () => {
      tune.warnings = [...new Set(tune.warnings)];
      if (tune.staves.length || tune.title) tunes.push(tune);
    };

    const TOKEN = /"([^"]*)"(\s*,\s*\(([^)]*)\)?)?|\S+/g;
    const lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (HEADER_KEYS.test(line)) continue;

      let m;
      TOKEN.lastIndex = 0;
      while ((m = TOKEN.exec(line))) {
        const tok = m[0];

        // quoted text: "Title",(T,...) header fields, (I,...) inline text, bare "..." comments
        if (m[1] !== undefined) {
          if (!m[2]) continue; // comment
          const code = (m[3] || '').trim().charAt(0).toUpperCase();
          const str = m[1];
          if ('TYMF'.includes(code) && code) {
            if (code === 'T' && tune.staves.length) {
              finishTune(); tune = newTune(); staff = null; noteId = 0; lastNote = null;
              pendingGraces = []; pendingEmb = []; pendingAccidental = null;
              tieOpen = -1; tuplet = null; seenNoteInStaff = false;
            }
            if (code === 'T') tune.title = str;
            else if (code === 'Y') tune.type = str;
            else if (code === 'M') tune.composer = str;
            else if (code === 'F') tune.footer = str;
          } else if (str) {
            ensureStaff().items.push({ type: 'text', text: str });
          }
          continue;
        }

        const tm = tok.match(/^TuneTempo\s*,\s*(\d+)/i);
        if (tm) { tune.tempo = parseInt(tm[1], 10); continue; }

        if (tok === '&') {
          staff = { items: [{ type: 'clef' }] };
          tune.staves.push(staff);
          seenNoteInStaff = false;
          continue;
        }
        const s = ensureStaff();
        const items = s.items;

        // notes: LA_8, Br_16, HGl_32
        m = tok.match(/^(LG|LA|B|C|D|E|F|HG|HA)([lr])?_(\d+)$/);
        if (m) {
          const note = {
            type: 'note', id: noteId++, pitch: m[1], beam: m[2] || null,
            denom: parseInt(m[3], 10), dots: 0,
            graces: pendingGraces, emb: pendingEmb,
            accidental: pendingAccidental, tieStart: false,
            tuplet: tuplet, fermata: false,
          };
          if (tuplet) tuplet.notes.push(note);
          pendingGraces = []; pendingEmb = []; pendingAccidental = null;
          items.push(note); tune.notes.push(note); lastNote = note; seenNoteInStaff = true;
          continue;
        }

        m = tok.match(/^REST_(\d+)$/);
        if (m) {
          const rest = { type: 'rest', id: noteId++, denom: parseInt(m[1], 10), dots: 0, tuplet };
          if (tuplet) tuplet.notes.push(rest);
          items.push(rest); tune.notes.push(rest); lastNote = rest; seenNoteInStaff = true;
          continue;
        }

        // dots after a note: 'la  or double dot ''la
        m = tok.match(/^('{1,2})(lg|la|b|c|d|e|f|hg|ha)$/);
        if (m) { if (lastNote) lastNote.dots = m[1].length; continue; }

        if (EMBELLISHMENTS[tok]) {
          pendingGraces = pendingGraces.concat(EMBELLISHMENTS[tok]);
          pendingEmb.push(tok);
          continue;
        }

        if (BARS[tok]) { items.push({ type: 'bar', style: BARS[tok], token: tok }); continue; }

        m = tok.match(/^(\d+)_(\d+)$/);
        if (m) { items.push({ type: 'time', num: +m[1], den: +m[2] }); continue; }
        if (tok === 'C' || tok === 'C_') { items.push({ type: 'time', symbol: tok === 'C' ? 'common' : 'cut', num: tok === 'C' ? 4 : 2, den: tok === 'C' ? 4 : 2 }); continue; }

        m = tok.match(/^(sharp|flat|natural)(lg|la|b|c|d|e|f|hg|ha)$/);
        if (m) {
          if (!seenNoteInStaff) {
            const last = items[items.length - 1];
            if (last && last.type === 'key') last.signs.push({ acc: m[1], pitch: NAME[m[2]] });
            else items.push({ type: 'key', signs: [{ acc: m[1], pitch: NAME[m[2]] }] });
          } else {
            pendingAccidental = m[1];
          }
          continue;
        }

        // first / second time endings
        m = tok.match(/^'(\d+|intro|bis)$/);
        if (m) {
          const label = m[1];
          const numbers = /^\d+$/.test(label) ? [...new Set(label.split('').map(Number))] : [];
          items.push({ type: 'volta', label, numbers });
          continue;
        }
        if (tok === "_'" || tok === "bis_'") { items.push({ type: 'voltaEnd' }); continue; }

        // ties
        if (tok === '^ts') { tieOpen = tune.notes.length; continue; }
        if (tok === '^te') {
          if (tieOpen >= 0) {
            const inside = tune.notes.slice(tieOpen);
            if (inside.length >= 2) inside.slice(0, -1).forEach(nn => { nn.tieStart = true; });
            else if (inside.length === 1 && tieOpen > 0) tune.notes[tieOpen - 1].tieStart = true;
          }
          tieOpen = -1;
          continue;
        }
        m = tok.match(/^\^t(lg|la|b|c|d|e|f|hg|ha)$/);
        if (m) { if (lastNote && lastNote.type === 'note') lastNote.tieStart = true; continue; }

        // tuplets: ^3s ... ^3e, ^2s ... ^2e
        // irregular groups: ^3s ... ^3e (3 in the time of 2), ^2s, ^43s (4 in 3), ^76s ...
        m = tok.match(/^\^(\d)(\d)?(s|e)$/);
        if (m) {
          if (m[3] === 's') {
            const n = +m[1];
            const inTimeOf = m[2] ? +m[2] : (n === 3 ? 2 : n === 2 ? 3 : n - 1);
            tuplet = { id: tupletSeq++, n, ratio: inTimeOf / n, notes: [] };
          } else tuplet = null;
          continue;
        }
        // old-style triplet marker after the third note: ^3la
        m = tok.match(/^\^3(lg|la|b|c|d|e|f|hg|ha)$/);
        if (m) {
          const recent = tune.notes.slice(-3);
          if (recent.length === 3) {
            const t = { id: tupletSeq++, n: 3, ratio: 2 / 3, notes: recent };
            recent.forEach(nn => { nn.tuplet = t; });
          }
          continue;
        }

        m = tok.match(/^fermat(lg|la|b|c|d|e|f|hg|ha)$/);
        if (m) { if (lastNote) lastNote.fermata = true; continue; }

        if (IGNORED.has(tok)) { if (tok !== 'space') items.push({ type: 'marker', text: tok }); continue; }

        tune.warnings.push(tok);
      }
    }

    finishTune();
    if (!tunes.length) tunes.push(tune);
    return tunes;
  }

  function parse(text) { return parseAll(text)[0]; }

  /* ------------------------------------------------------------------ *
   * 4. Timeline (repeat expansion + timing)
   * ------------------------------------------------------------------ */

  function noteBeats(n) {
    let beats = 4 / n.denom; // quarter-note beats
    if (n.dots === 1) beats *= 1.5;
    else if (n.dots === 2) beats *= 1.75;
    if (n.tuplet) beats *= n.tuplet.ratio;
    if (n.fermata) beats *= 2;
    return beats;
  }

  // Walk the score in performance order, honouring repeats and endings.
  function performanceOrder(tune) {
    const items = [];
    for (const st of tune.staves) for (const it of st.items) items.push(it);

    const out = [];
    let start = -1;
    let pass = 1;
    let skipping = false;
    let justSkipped = false;
    let currentVolta = null;
    let guard = 0;

    for (let i = 0; i < items.length; i++) {
      if (++guard > 200000) break;
      const it = items[i];

      if (it.type === 'volta') {
        currentVolta = it;
        skipping = it.numbers.length > 0 && !it.numbers.includes(pass);
        continue;
      }
      if (it.type === 'voltaEnd') {
        if (skipping) justSkipped = true;
        else if (currentVolta && pass > 1 && Math.max(...currentVolta.numbers, 0) === pass) {
          pass = 1; start = i;
        }
        skipping = false; currentVolta = null;
        continue;
      }
      if (skipping) continue;

      if (it.type === 'bar' && it.style === 'repStart') { start = i; pass = 1; }

      if (it.type === 'note' || it.type === 'rest') { out.push(it); justSkipped = false; }

      if (it.type === 'bar' && it.style === 'repEnd') {
        if (justSkipped) { justSkipped = false; continue; }
        if (pass < 2) { pass++; i = start; continue; }
        pass = 1; start = i;
      }
    }
    return out;
  }

  function buildTimeline(tune, opts = {}) {
    const tempo = opts.tempo || tune.tempo || 80;
    const graceSec = (opts.graceMs != null ? opts.graceMs : 40) / 1000;
    const beatSec = 60 / tempo;
    const order = performanceOrder(tune);

    const events = [];
    let t = 0;
    for (const n of order) {
      const dur = noteBeats(n) * beatSec;
      events.push({ note: n, id: n.id, pitch: n.type === 'note' ? n.pitch : null, accidental: n.accidental || null, t, dur, graces: [], tied: false });
      t += dur;
    }

    // A note tied from the previous one of the same pitch is held, not struck again.
    for (let i = 1; i < events.length; i++) {
      const prev = events[i - 1], ev = events[i];
      if (prev.note.tieStart && ev.pitch && ev.pitch === prev.pitch && !(ev.note.graces || []).length) ev.tied = true;
    }

    // Gracenotes take their time from the end of the previous note, so each
    // melody note still lands on the beat.
    let lead = 0;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      const g = ev.note.type === 'note' ? ev.note.graces : [];
      if (!g.length) continue;
      let gd = graceSec;
      if (i > 0) {
        const room = events[i - 1].dur * 0.6;
        if (gd * g.length > room) gd = room / g.length;
      } else {
        lead = gd * g.length;
      }
      const gStart = ev.t - gd * g.length;
      ev.graces = g.map((p, k) => ({ pitch: p, t: gStart + k * gd, dur: gd }));
    }
    if (lead) for (const ev of events) {
      ev.t += lead;
      for (const g of ev.graces) g.t += lead;
    }
    return { events, duration: t + lead, tempo };
  }

  /* ------------------------------------------------------------------ *
   * 5. SVG renderer
   * ------------------------------------------------------------------ */

  // Glyph outlines from the Bravura font (SIL Open Font License 1.1, Steinberg Media Technologies).
  // Units: 250 per staff space, y axis up, origin on the reference staff line.
  const GLYPHS = {"gClef":["M376 415C374 427 376 428 382 434C398 449 419 470 438 491C522 583 572 702 572 815C572 902 548 988 507 1048C492 1070 466 1098 455 1098C441 1098 410 1072 390 1050C316 968 292 843 292 739C292 681 299 616 306 575C308 563 309 561 297 551C233 498 164 437 112 373C43 287 0 194 0 87C0 -87 119 -252 364 -252C387 -252 413 -250 433 -246C444 -244 446 -243 448 -255C460 -322 475 -409 475 -456C475 -604 375 -622 316 -622C262 -622 236 -606 236 -593C236 -586 245 -583 268 -576C299 -567 335 -540 335 -482C335 -427 300 -380 239 -380C172 -380 132 -433 132 -495C132 -560 171 -658 322 -658C389 -658 519 -628 519 -458C519 -401 501 -306 490 -244C488 -232 489 -233 503 -227C604 -187 671 -102 671 11C671 139 577 252 430 252C404 252 404 252 401 270ZM470 943C503 943 530 916 530 861C530 792 497 728 419 650C403 634 379 611 356 591C349 585 345 586 343 599C339 625 337 659 337 691C337 847 409 943 470 943ZM361 262C364 243 364 244 346 238C258 208 201 129 201 44C201 -46 248 -110 316 -133C324 -136 336 -139 343 -139C351 -139 355 -134 355 -128C355 -121 347 -118 340 -115C298 -97 268 -54 268 -8C268 49 307 92 368 109C384 113 386 112 388 101L438 -197C440 -208 439 -208 424 -211C408 -214 388 -216 368 -216C193 -216 80 -119 80 20C80 79 90 158 173 252C233 319 279 356 326 394C336 402 338 401 340 390ZM430 103C428 115 429 118 441 117C522 110 589 42 589 -46C589 -109 551 -160 495 -188C483 -194 481 -194 479 -182Z",671],"sharp":["M237 118C244 121 249 129 249 135V206C249 211 246 214 242 214C240 214 239 214 237 213C237 213 217 205 212 204C205 204 198 209 198 217V339C198 345 192 350 184 350C174 350 168 345 168 339V209C167 199 164 186 155 180C143 173 109 159 92 155C83 155 80 167 80 175V295C80 301 73 306 66 306C56 306 50 301 50 295V160C50 146 44 136 38 133C32 130 12 122 12 122C5 120 0 112 0 106V35C0 29 3 26 8 26C9 26 11 27 12 27C12 27 27 33 34 37C35 37 36 38 37 38C44 38 50 28 50 20V-79C50 -90 45 -99 39 -102C33 -104 12 -113 12 -113C5 -115 0 -123 0 -129V-200C0 -206 3 -209 8 -209C9 -209 11 -208 12 -208C12 -208 26 -202 35 -199C36 -198 37 -198 38 -198C45 -198 50 -209 50 -214V-337C50 -343 56 -348 63 -348C73 -348 80 -343 80 -337V-198C80 -185 85 -178 90 -176L151 -151C152 -151 154 -150 155 -150C163 -150 168 -162 168 -168V-293C168 -299 174 -304 181 -304C192 -304 198 -299 198 -293V-151C198 -143 202 -131 209 -128C216 -125 237 -117 237 -117C244 -114 249 -106 249 -100V-29C249 -24 246 -21 242 -21C240 -21 239 -21 237 -22L211 -32C205 -32 198 -26 198 -14V79C198 86 203 105 211 108ZM168 -45C162 -65 115 -85 92 -85C86 -85 81 -83 80 -80C78 -76 77 -54 77 -30C77 1 78 36 80 44C82 61 128 82 153 82C160 82 166 80 168 76C170 71 172 46 172 19C172 -8 170 -36 168 -45Z",249],"flat":["M12 -170C15 -174 18 -175 21 -175C24 -175 27 -173 27 -173C57 -156 81 -129 106 -112C195 -50 226 11 226 57C226 114 182 150 136 153C129 153 122 152 115 150C104 147 92 143 81 136C75 131 64 122 59 122C57 122 56 122 54 123C47 126 43 133 43 140C44 162 50 402 50 422C50 433 41 439 31 439C17 439 1 429 0 411C0 411 4 -160 12 -170ZM47 -81C47 -81 44 -21 44 19C44 35 45 47 46 51C50 63 76 85 90 93C99 98 108 100 116 100C126 100 135 96 141 89C151 78 157 61 157 42C157 24 152 3 140 -18C127 -42 98 -74 68 -93C64 -95 61 -96 58 -96C49 -96 47 -86 47 -81Z",226],"natural":["M141 181C139 181 138 180 137 180C137 180 73 157 47 157C41 157 37 158 37 162V329C37 336 31 341 25 341H12C5 341 0 336 0 329V-186C0 -192 3 -195 8 -195C9 -195 11 -194 12 -194C12 -194 14 -194 15 -193C29 -187 85 -163 114 -163C124 -163 131 -166 131 -174V-323C131 -330 136 -335 143 -335H156C162 -335 168 -330 168 -323V179C168 184 164 187 160 187C159 187 157 187 156 186ZM37 39C37 53 98 79 122 79C128 79 131 78 131 74V-29C131 -47 74 -70 49 -70C42 -70 37 -68 37 -64Z",168],"common":["M233 251C203 251 168 243 141 231C52 192 5 85 5 -10C5 -19 5 -28 6 -37C11 -91 37 -142 70 -182C108 -228 163 -249 223 -249C398 -249 424 -90 424 -61C424 -39 413 -39 409 -39C401 -39 394 -40 394 -57C394 -186 284 -216 252 -216C171 -216 128 -137 128 28C128 193 204 227 258 227C310 227 331 203 331 193C331 184 328 171 313 171C273 171 250 128 250 97C250 40 299 22 327 22C327 22 403 25 403 108C403 239 252 251 233 251Z",424],"cut":["M398 -40C394 -40 388 -42 388 -57C388 -185 278 -215 246 -215C236 -215 228 -214 220 -212C216 -211 210 -205 210 -197V199C210 206 228 223 235 224C241 225 247 225 252 225C303 225 325 201 325 191C325 183 322 169 307 169C267 169 244 126 244 95C244 39 293 21 321 21C321 21 397 24 397 107C397 237 246 249 227 249C225 249 228 248 221 248C215 249 210 266 210 271V344C210 352 203 361 192 361C184 361 175 352 175 344V256C175 249 165 240 163 240L136 230C46 191 0 85 0 -10C0 -19 0 -29 1 -38C6 -91 31 -141 66 -182C90 -211 121 -231 156 -240C163 -243 175 -256 175 -265V-342C175 -351 184 -359 192 -359C203 -359 210 -351 210 -342V-263C210 -257 214 -252 221 -249C391 -246 418 -90 418 -59C417 -40 407 -40 402 -40ZM175 -163C175 -172 172 -175 169 -175C167 -175 165 -174 164 -172C137 -134 123 -67 123 26C123 102 139 149 161 180C162 182 163 182 164 182C169 182 175 174 175 166Z",417],"t0":["M450 0C450 139 354 251 235 251C116 251 20 139 20 0C20 -138 116 -250 235 -250C354 -250 450 -138 450 0ZM235 220C276 220 310 125 310 7C310 -110 276 -205 235 -205C193 -205 160 -110 160 7C160 125 193 220 235 220Z",470],"t1":["M24 13C24 13 20 7 20 0C20 -5 23 -11 31 -14C35 -15 39 -16 40 -16C50 -16 54 -7 54 -7C54 -7 97 62 108 81C112 88 116 91 118 91C122 91 124 83 124 77V-181C124 -204 101 -219 80 -219C73 -219 63 -222 63 -234C63 -245 72 -250 85 -250H298C314 -250 314 -234 314 -234C314 -234 314 -219 299 -219C285 -219 267 -201 267 -184V228C267 244 261 250 247 251C233 251 208 247 195 247C176 247 158 248 143 250C141 250 139 251 138 251C128 251 124 241 120 232Z",334],"t2":["M421 -91C421 -79 416 -77 409 -77C401 -77 398 -81 396 -87C396 -88 395 -89 395 -90C385 -114 377 -133 356 -133C351 -133 346 -132 339 -130C326 -125 319 -124 309 -119C289 -111 242 -95 201 -95C188 -95 175 -97 164 -101C186 -65 271 -35 293 -29C308 -25 350 -17 383 10C407 29 426 58 426 102C426 149 406 183 380 205C329 248 251 254 229 254C202 254 168 253 142 247C107 240 72 219 48 191C31 170 20 145 20 118C20 104 23 90 29 75C44 44 75 20 111 20C172 20 181 83 181 108C181 168 112 171 112 191C114 205 132 229 191 229C280 229 281 162 281 133C281 95 269 60 247 31C211 -17 183 -41 134 -71C79 -106 40 -155 23 -218C23 -220 22 -222 22 -224C22 -235 29 -248 40 -255C43 -257 46 -257 48 -257C70 -257 82 -196 141 -196C181 -196 196 -250 285 -250C328 -250 405 -246 421 -91Z",446],"t3":["M213 248C208 248 203 249 198 249C112 249 26 192 26 139C26 106 45 62 107 58H112C156 58 178 90 178 123V131C175 168 150 170 145 172C140 174 125 172 125 186V190C127 207 158 215 167 215C252 215 260 162 260 138V131C260 57 201 28 138 25C128 24 114 19 114 8C114 -4 131 -4 139 -4C254 -4 263 -82 263 -95C263 -201 209 -213 187 -213C183 -213 179 -212 178 -212C170 -211 151 -211 150 -196V-191C150 -169 172 -154 173 -125C173 -115 172 -104 168 -94C157 -69 128 -53 101 -53C97 -53 94 -53 90 -54C73 -57 54 -67 42 -80C25 -95 20 -119 20 -141C22 -219 93 -249 191 -251H200C299 -251 401 -200 401 -112V-105C400 -91 398 -77 392 -64C388 -54 381 -44 373 -35C367 -27 359 -20 349 -14L328 -2L295 7C290 8 287 8 285 12C284 14 284 15 284 17C284 21 285 25 288 26C299 29 310 30 319 35C334 42 347 49 358 62C374 80 380 103 380 126C380 218 255 245 213 248Z",421],"t4":["M362 -74V140C362 148 361 157 350 157C341 157 336 155 330 148L235 33C231 28 226 22 226 10V-74H91C171 -6 331 221 334 232C334 234 335 235 335 237C335 245 328 251 320 251C311 251 270 249 252 249C234 249 189 251 181 251C172 251 158 248 158 232C158 108 60 -31 30 -73L24 -81C24 -82 23 -83 23 -84C21 -88 20 -92 20 -95C20 -105 28 -112 40 -112H226V-175C226 -202 204 -210 186 -210C170 -210 163 -219 163 -229C163 -239 167 -250 182 -250H395C405 -250 415 -243 415 -229C415 -215 403 -209 393 -209C383 -209 362 -203 362 -171V-112H435C445 -112 450 -105 450 -93C450 -81 446 -74 435 -74Z",470],"t5":["M76 59C76 59 80 115 81 124C82 132 87 137 96 137H100C110 135 157 128 198 128C337 128 342 208 342 224C342 237 339 245 328 245C315 245 237 236 205 236C173 236 87 244 70 246C52 246 47 237 46 229L35 7V5C35 -8 45 -10 55 -10C65 -10 66 -1 77 10C87 20 111 43 145 43C179 43 248 24 248 -87C248 -197 189 -211 163 -211C155 -211 147 -211 140 -208C135 -205 129 -201 128 -194C128 -187 135 -183 140 -180C163 -166 178 -141 178 -113C178 -69 143 -35 100 -35C46 -35 24 -74 21 -109C20 -115 20 -121 20 -127C20 -210 74 -251 197 -251C317 -251 383 -177 383 -87C383 4 309 78 218 78C160 78 117 68 85 49C83 48 81 48 80 48C76 48 76 52 76 55Z",403],"t6":["M260 100C272 88 289 83 305 83C313 83 322 85 330 87C361 95 385 127 385 159C385 163 385 166 384 170C379 203 351 227 321 238C297 248 268 251 242 251C166 250 95 213 59 145C37 103 20 50 20 3V-1C21 -47 29 -99 51 -139C72 -177 106 -218 145 -235C170 -246 200 -249 225 -249C270 -249 320 -242 356 -213C391 -185 414 -140 414 -95C414 -39 384 -5 352 19C325 39 294 50 263 50C231 50 198 38 172 15C170 13 168 13 166 13C160 13 157 21 157 37C160 222 219 227 240 227C260 227 273 222 273 212C273 198 254 186 248 174C243 165 241 155 241 145C241 130 246 115 256 104C257 102 259 101 260 100ZM222 2C254 2 281 -48 281 -110C281 -172 254 -222 222 -222C190 -222 164 -172 164 -110C164 -48 190 2 222 2Z",434],"t7":["M421 204C421 231 421 244 404 244C403 244 387 240 383 233C376 221 362 164 337 164C312 164 265 249 182 249C124 249 109 226 95 213C81 200 75 196 68 195C60 195 47 209 42 219C40 223 35 226 30 226C25 226 20 223 20 214V49C20 49 21 33 31 33C39 33 42 42 46 53C56 78 69 136 114 136C154 136 202 61 260 61C288 61 302 76 310 82C313 84 317 86 319 86C323 86 325 83 326 77C326 49 249 -7 189 -78C151 -122 120 -180 120 -219C120 -240 120 -250 139 -250C157 -250 179 -241 204 -241C229 -241 276 -250 286 -250C296 -250 302 -242 302 -213C302 -46 421 97 421 200Z",441],"t8":["M334 36C370 59 394 92 394 142C394 244 247 259 220 259C104 259 25 206 25 122C25 53 64 16 112 -11C60 -36 20 -69 20 -132C20 -219 110 -259 209 -259C309 -259 416 -216 416 -81C416 -21 381 12 334 36ZM282 59C202 87 117 104 117 167C117 209 174 230 218 230C250 230 335 214 335 144C335 104 315 78 282 59ZM205 -226C138 -226 77 -192 77 -127C77 -87 112 -50 156 -33C229 -65 303 -86 303 -152C303 -192 272 -226 205 -226Z",436],"t9":["M174 -98C162 -86 145 -81 129 -81C121 -81 112 -83 104 -85C73 -93 49 -125 49 -157C49 -161 49 -164 50 -168C55 -201 83 -225 113 -236C137 -246 166 -249 192 -249C268 -248 339 -211 375 -143C397 -101 414 -48 414 -1V3C413 49 405 101 383 141C362 179 328 220 289 237C264 248 234 251 209 251C164 251 114 244 78 215C43 187 20 142 20 97C20 41 50 7 82 -17C109 -37 140 -48 171 -48C203 -48 236 -36 262 -13C264 -11 266 -11 268 -11C274 -11 277 -19 277 -35C274 -220 215 -225 194 -225C174 -225 161 -220 161 -210C161 -196 180 -184 186 -172C191 -163 193 -153 193 -143C193 -128 188 -113 178 -102C177 -100 175 -99 174 -98ZM212 0C180 0 153 50 153 112C153 174 180 224 212 224C244 224 270 174 270 112C270 50 244 0 212 0Z",434]};

  // Draw a Bravura glyph with its origin at (x, y) for a staff space of sp px.
  function glyph(name, x, y, sp, color, anchor) {
    const g = GLYPHS[name];
    if (!g) return '';
    const k = sp / 250;
    const dx = anchor === 'middle' ? -g[1] * k / 2 : 0;
    return `<path d="${g[0]}" transform="translate(${Math.round((x + dx) * 10) / 10} ${Math.round(y * 10) / 10}) scale(${k.toFixed(4)} ${(-k).toFixed(4)})" fill="${color}"/>`;
  }

  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const f1 = v => Math.round(v * 10) / 10;

  function renderSvg(tune, opts = {}) {
    const W = opts.width || 900;
    const s = opts.scale || 8;               // staff space in px
    const margin = s * 2;
    const color = opts.color || '#111';
    const out = [];
    let y = margin;

    out.push(`<style>
      .bww-note ellipse.head{fill:${color}}
      .bww-note ellipse.hollow{fill:none;stroke:${color}}
      .bww-note{cursor:pointer}
      .bww-playing ellipse.head{fill:${opts.highlight || '#d0342c'}}
      .bww-playing ellipse.hollow{stroke:${opts.highlight || '#d0342c'}}
      .bww-playing .stem{stroke:${opts.highlight || '#d0342c'}}
      .bww-grace ellipse{fill:${color}}
      text{font-family:Georgia,'Times New Roman',serif;fill:${color}}
    </style>`);

    // header
    if (opts.header !== false) {
      if (tune.title) { y += s * 2.6; out.push(`<text x="${W / 2}" y="${f1(y)}" text-anchor="middle" font-size="${s * 2.6}" font-weight="bold">${esc(tune.title)}</text>`); }
      if (tune.type || tune.composer) {
        y += s * 2.4;
        if (tune.type) out.push(`<text x="${margin}" y="${f1(y)}" font-size="${s * 1.6}" font-style="italic">${esc(tune.type)}</text>`);
        if (tune.composer) out.push(`<text x="${W - margin}" y="${f1(y)}" text-anchor="end" font-size="${s * 1.6}">${esc(tune.composer)}</text>`);
      }
      y += s;
    }

    let lastKey = null;
    const rowTop = s * 6;     // room above staff for gracenotes and endings
    const staffH = s * 4;
    const rowBottom = s * 6;  // room below for stems and beams

    for (const staff of tune.staves) {
      if (!staff.items.some(it => it.type !== 'text' && it.type !== 'marker')) {
        for (const it of staff.items) if (it.type === 'text') { y += s * 2; out.push(`<text x="${margin}" y="${f1(y)}" font-size="${s * 1.5}">${esc(it.text)}</text>`); }
        continue;
      }
      const top = y + rowTop;
      const bottom = top + staffH;
      drawStaffRow(staff, top, bottom);
      y = bottom + rowBottom;
    }

    if (opts.header !== false && tune.footer) {
      y += s * 1.5;
      out.push(`<text x="${W / 2}" y="${f1(y)}" text-anchor="middle" font-size="${s * 1.3}" font-style="italic">${esc(tune.footer)}</text>`);
    }
    y += margin;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" class="bww-score" width="${W}" height="${f1(y)}" viewBox="0 0 ${W} ${f1(y)}">${out.join('')}</svg>`;
    return { svg, width: W, height: y };

    /* --- one staff row --- */
    function drawStaffRow(staff, top, bottom) {
      const yOf = p => bottom - STEP[p] * s / 2;
      const left = margin, right = W - margin;
      for (let i = 0; i < 5; i++) out.push(`<line x1="${left}" y1="${f1(top + i * s)}" x2="${right}" y2="${f1(top + i * s)}" stroke="${color}" stroke-width="${f1(s / 10)}"/>`);

      // columns with natural widths
      const cols = [];
      // pipe music repeats the key signature on every line
      let items = staff.items;
      const keyItem = items.find(it => it.type === 'key');
      if (keyItem) lastKey = keyItem;
      else if (lastKey && items[0] && items[0].type === 'clef') items = [items[0], lastKey, ...items.slice(1)];
      for (const it of items) {
        switch (it.type) {
          case 'clef': cols.push({ it, w: s * 4.2, flex: 0 }); break;
          case 'key': cols.push({ it, w: s * (0.9 + 1.25 * it.signs.length), flex: 0 }); break;
          case 'time': cols.push({ it, w: s * 3.2, flex: 0 }); break;
          case 'bar': cols.push({ it, w: s * (it.style === 'repStart' || it.style === 'repEnd' ? 2.6 : 1.6), flex: 0.2 }); break;
          case 'note': case 'rest': {
            const base = { 1: 6, 2: 5, 4: 4, 8: 3.2, 16: 2.6, 32: 2.2 }[it.denom] || 3;
            const gw = it.type === 'note' ? it.graces.length * s * 1.15 + (it.graces.length ? s * 0.5 : 0) : 0;
            const nw = s * (base + (it.dots ? 0.7 : 0) + (it.accidental ? 1 : 0));
            cols.push({ it, w: gw + nw, gw, flex: nw });
            break;
          }
          case 'volta': case 'voltaEnd': cols.push({ it, w: 0, flex: 0 }); break;
          case 'text': case 'marker': cols.push({ it, w: 0, flex: 0 }); break;
        }
      }
      const natural = cols.reduce((a, c) => a + c.w, 0);
      const avail = right - left - s;
      const totalFlex = cols.reduce((a, c) => a + c.flex, 0) || 1;
      const extra = natural > avail * 0.55 ? (avail - natural) : 0;
      let x = left + s * 0.5;

      const pos = new Map();     // note -> {x, y, stemX, stemEnd}
      const beamQueue = [];
      let beamGroup = null;
      const voltas = [];
      let openVolta = null;
      const flushBeam = () => {
        if (beamGroup) { if (beamGroup.length > 1) beamQueue.push(beamGroup); else beamGroup[0]._solo = true; }
        beamGroup = null;
      };

      for (const c of cols) {
        const w = c.w + (extra ? extra * c.flex / totalFlex : 0);
        const it = c.it;
        if (it.type === 'clef') out.push(glyph('gClef', x + s * 0.5, bottom - s, s, color));
        else if (it.type === 'key') {
          it.signs.forEach((sg, k) => {
            out.push(glyph(sg.acc, x + s * 0.3 + k * s * 1.25, yOf(sg.pitch), s, color));
          });
        } else if (it.type === 'time') {
          const cx = x + s * 1.3;
          const digits = (n, yy) => {
            const str = String(n);
            const w = str.split('').reduce((a, d) => a + GLYPHS['t' + d][1], 0) * s / 250;
            let xx = cx - w / 2, g = '';
            for (const d of str) { g += glyph('t' + d, xx, yy, s, color); xx += GLYPHS['t' + d][1] * s / 250; }
            return g;
          };
          if (it.symbol) out.push(glyph(it.symbol, cx, top + s * 2, s, color, 'middle'));
          else out.push(digits(it.num, top + s) + digits(it.den, top + s * 3));
        } else if (it.type === 'bar') {
          flushBeam();
          drawBar(it.style, x + w / 2, top, bottom);
          if (openVolta && (it.style === 'repEnd' || it.style === 'partEnd')) openVolta.endX = x + w / 2;
        } else if (it.type === 'volta') {
          if (openVolta && openVolta.endX == null) openVolta.endX = x;
          openVolta = { label: it.label, startX: x, endX: null };
          voltas.push(openVolta);
        } else if (it.type === 'voltaEnd') {
          if (openVolta) { if (openVolta.endX == null) openVolta.endX = x; openVolta = null; }
        } else if (it.type === 'marker') {
          out.push(`<text x="${f1(x)}" y="${f1(top - s * 4.2)}" font-size="${s * 1.3}" font-style="italic">${esc(it.text)}</text>`);
        } else if (it.type === 'text') {
          out.push(`<text x="${f1(x)}" y="${f1(bottom + s * 5.2)}" font-size="${s * 1.3}">${esc(it.text)}</text>`);
        } else if (it.type === 'rest') {
          flushBeam();
          drawRest(it, x + c.gw + s * 1.2, top);
        } else if (it.type === 'note') {
          if (it.graces.length) drawGraces(it.graces, x + s * 0.4, yOf, top);
          const hx = x + c.gw + s * (it.accidental ? 2.2 : 1.2);
          const hy = yOf(it.pitch);
          const p = { x: hx, y: hy, stemX: hx - s * 0.62, stemEnd: hy + s * 3.5 };
          pos.set(it, p);
          if (it.denom >= 8) {
            if (it.beam === 'r') { if (!beamGroup) beamGroup = []; beamGroup.push(it); }
            else if (it.beam === 'l') { if (beamGroup) { beamGroup.push(it); flushBeam(); } else it._solo = true; }
            else { flushBeam(); it._solo = true; }
          } else flushBeam();
        }
        x += w;
      }
      flushBeam();
      if (openVolta && openVolta.endX == null) openVolta.endX = right;

      // beams: extend stems to a common baseline
      for (const g of beamQueue) {
        const by = Math.max(...g.map(n => pos.get(n).stemEnd));
        g.forEach(n => { pos.get(n).stemEnd = by; });
      }

      // draw notes (heads, stems, dots, flags) now that stem lengths are known
      for (const [n, p] of pos) {
        const hollow = n.denom <= 2;
        let g = `<g class="bww-note" id="bww-n-${n.id}" data-id="${n.id}">`;
        g += `<rect x="${f1(p.x - s * 1.2)}" y="${f1(top - s)}" width="${f1(s * 2.4)}" height="${f1(s * 6)}" fill="transparent"/>`;
        if (n.pitch === 'HA') g += `<line x1="${f1(p.x - s * 1.1)}" y1="${f1(top - s)}" x2="${f1(p.x + s * 1.1)}" y2="${f1(top - s)}" stroke="${color}" stroke-width="${f1(s / 10)}"/>`;
        g += `<ellipse class="${hollow ? 'hollow' : 'head'}" cx="${f1(p.x)}" cy="${f1(p.y)}" rx="${f1(s * 0.66)}" ry="${f1(s * 0.46)}" stroke-width="${f1(s / 6)}" transform="rotate(-20 ${f1(p.x)} ${f1(p.y)})"/>`;
        if (n.denom > 1) g += `<line class="stem" x1="${f1(p.stemX)}" y1="${f1(p.y)}" x2="${f1(p.stemX)}" y2="${f1(p.stemEnd)}" stroke="${color}" stroke-width="${f1(s / 9)}"/>`;
        if (n.accidental) g += glyph(n.accidental, p.x - s * 2.1, p.y, s, color);
        if (n.dots) {
          const dy = STEP[n.pitch] % 2 === 0 ? -s / 2 : 0;
          for (let k = 0; k < n.dots; k++) g += `<circle cx="${f1(p.x + s * (1.15 + k * 0.6))}" cy="${f1(p.y + dy)}" r="${f1(s * 0.2)}" fill="${color}"/>`;
        }
        if (n._solo) {
          const flags = Math.max(0, Math.log2(n.denom) - 2);
          for (let k = 0; k < flags; k++) {
            const fy = p.stemEnd - k * s * 0.8;
            g += `<path d="M${f1(p.stemX)} ${f1(fy)} q ${f1(s * 0.4)} ${f1(-s * 0.6)} ${f1(s * 1.1)} ${f1(-s * 1.6)}" fill="none" stroke="${color}" stroke-width="${f1(s / 5)}"/>`;
          }
        }
        if (n.fermata) g += `<path d="M${f1(p.x - s)} ${f1(top - s * 1.2)} a ${s} ${s} 0 0 1 ${2 * s} 0" fill="none" stroke="${color}" stroke-width="${f1(s / 7)}"/><circle cx="${f1(p.x)}" cy="${f1(top - s * 1.5)}" r="${f1(s * 0.18)}" fill="${color}"/>`;
        g += '</g>';
        out.push(g);
      }

      // beams
      for (const grp of beamQueue) {
        const levels = grp.map(n => Math.max(1, Math.log2(n.denom) - 2));
        const maxL = Math.max(...levels);
        for (let L = 1; L <= maxL; L++) {
          const by = pos.get(grp[0]).stemEnd - (L - 1) * s * 0.8;
          for (let i = 0; i < grp.length; i++) {
            if (levels[i] < L) continue;
            const a = pos.get(grp[i]);
            if (i + 1 < grp.length && levels[i + 1] >= L) {
              const b = pos.get(grp[i + 1]);
              out.push(beamRect(a.stemX, b.stemX, by));
            } else if (!(i > 0 && levels[i - 1] >= L)) {
              // isolated at this level: stub towards a neighbour
              const dir = i + 1 < grp.length ? 1 : -1;
              out.push(beamRect(a.stemX, a.stemX + dir * s * 1.1, by));
            }
          }
        }
      }

      // ties
      const notesHere = [...pos.keys()];
      notesHere.forEach((n, i) => {
        if (!n.tieStart) return;
        const a = pos.get(n), nb = notesHere[i + 1];
        const x2 = nb ? pos.get(nb).x : right;
        const yy = a.y - s * 0.8;
        out.push(`<path d="M${f1(a.x + s * 0.4)} ${f1(yy)} Q ${f1((a.x + x2) / 2)} ${f1(yy - s * 1.4)} ${f1(x2 - s * 0.4)} ${f1(yy)}" fill="none" stroke="${color}" stroke-width="${f1(s / 7)}"/>`);
      });

      // tuplets
      const tuplets = new Map();
      for (const n of notesHere) if (n.tuplet) { if (!tuplets.has(n.tuplet)) tuplets.set(n.tuplet, []); tuplets.get(n.tuplet).push(pos.get(n)); }
      for (const [t, ps] of tuplets) {
        const x1 = Math.min(...ps.map(p => p.stemX)), x2 = Math.max(...ps.map(p => p.stemX));
        const yy = Math.max(...ps.map(p => p.stemEnd)) + s * 1.8;
        out.push(`<text x="${f1((x1 + x2) / 2)}" y="${f1(yy)}" text-anchor="middle" font-size="${s * 1.5}" font-style="italic">${t.n}</text>`);
      }

      // first / second time endings
      for (const v of voltas) {
        const vy = top - s * 4.6;
        out.push(`<path d="M${f1(v.startX + s * 0.3)} ${f1(top - s * 2.6)} V ${f1(vy)} H ${f1(v.endX - s * 0.3)}" fill="none" stroke="${color}" stroke-width="${f1(s / 8)}"/><text x="${f1(v.startX + s * 0.8)}" y="${f1(vy + s * 1.6)}" font-size="${s * 1.4}">${esc(/^\d+$/.test(v.label) ? v.label.split('').join(',') + '.' : v.label)}</text>`);
      }

      function beamRect(x1, x2, by) {
        const h = s * 0.5;
        return `<rect x="${f1(Math.min(x1, x2) - s / 18)}" y="${f1(by - h)}" width="${f1(Math.abs(x2 - x1) + s / 9)}" height="${f1(h)}" fill="${color}"/>`;
      }

      function drawGraces(graces, gx, yOf, top) {
        // Stems are a fixed length above the highest gracenote of the group,
        // so a low G gracenote is not stretched up to the top of the staff.
        const stemTop = Math.min(...graces.map(p => yOf(p))) - s * 3;
        const xs = [];
        let g = '<g class="bww-grace">';
        graces.forEach((p, k) => {
          const cx = gx + k * s * 1.15 + s * 0.45;
          const cy = yOf(p);
          const sx = cx + s * 0.38;
          xs.push(sx);
          if (p === 'HA') g += `<line x1="${f1(cx - s * 0.7)}" y1="${f1(top - s)}" x2="${f1(cx + s * 0.7)}" y2="${f1(top - s)}" stroke="${color}" stroke-width="${f1(s / 12)}"/>`;
          g += `<ellipse cx="${f1(cx)}" cy="${f1(cy)}" rx="${f1(s * 0.42)}" ry="${f1(s * 0.3)}" transform="rotate(-20 ${f1(cx)} ${f1(cy)})"/>`;
          g += `<line x1="${f1(sx)}" y1="${f1(cy)}" x2="${f1(sx)}" y2="${f1(stemTop)}" stroke="${color}" stroke-width="${f1(s / 12)}"/>`;
        });
        if (xs.length > 1) {
          for (let k = 0; k < 3; k++) g += `<rect x="${f1(xs[0])}" y="${f1(stemTop + k * s * 0.45)}" width="${f1(xs[xs.length - 1] - xs[0] + s / 12)}" height="${f1(s * 0.22)}" fill="${color}"/>`;
        } else {
          for (let k = 0; k < 3; k++) g += `<path d="M${f1(xs[0])} ${f1(stemTop + k * s * 0.45)} l ${f1(s * 0.7)} ${f1(s * 0.6)}" stroke="${color}" stroke-width="${f1(s / 9)}"/>`;
        }
        out.push(g + '</g>');
      }

      function drawBar(style, bx, top, bottom) {
        const thin = (xx) => `<line x1="${f1(xx)}" y1="${f1(top)}" x2="${f1(xx)}" y2="${f1(bottom)}" stroke="${color}" stroke-width="${f1(s / 7)}"/>`;
        const thick = (xx) => `<rect x="${f1(xx - s * 0.25)}" y="${f1(top)}" width="${f1(s * 0.5)}" height="${f1(s * 4)}" fill="${color}"/>`;
        const dots = (xx) => `<circle cx="${f1(xx)}" cy="${f1(top + s * 1.5)}" r="${f1(s * 0.25)}" fill="${color}"/><circle cx="${f1(xx)}" cy="${f1(top + s * 2.5)}" r="${f1(s * 0.25)}" fill="${color}"/>`;
        let g = '';
        if (style === 'single') g = thin(bx);
        else if (style === 'double') g = thin(bx - s * 0.3) + thin(bx + s * 0.3);
        else if (style === 'partStart') g = thick(bx - s * 0.3) + thin(bx + s * 0.4);
        else if (style === 'partEnd') g = thin(bx - s * 0.4) + thick(bx + s * 0.3);
        else if (style === 'repStart') g = thick(bx - s * 0.6) + thin(bx) + dots(bx + s * 0.6);
        else if (style === 'repEnd') g = dots(bx - s * 0.6) + thin(bx) + thick(bx + s * 0.6);
        out.push(g);
      }

      function drawRest(r, rx, top) {
        const mid = top + s * 2;
        let g = `<g class="bww-note" id="bww-n-${r.id}" data-id="${r.id}">`;
        if (r.denom === 1) g += `<rect x="${f1(rx - s * 0.6)}" y="${f1(top + s)}" width="${f1(s * 1.2)}" height="${f1(s * 0.5)}" fill="${color}"/>`;
        else if (r.denom === 2) g += `<rect x="${f1(rx - s * 0.6)}" y="${f1(mid - s * 0.5)}" width="${f1(s * 1.2)}" height="${f1(s * 0.5)}" fill="${color}"/>`;
        else if (r.denom === 4) g += `<path d="M${f1(rx - s * 0.3)} ${f1(top + s * 0.5)} l ${f1(s * 0.7)} ${f1(s * 0.9)} l ${f1(-s * 0.7)} ${f1(s * 0.9)} l ${f1(s * 0.7)} ${f1(s * 0.9)} q ${f1(-s)} ${f1(-s * 0.2)} ${f1(-s * 0.2)} ${f1(s)}" fill="none" stroke="${color}" stroke-width="${f1(s / 4)}"/>`;
        else {
          const flags = Math.max(1, Math.log2(r.denom) - 2);
          g += `<line x1="${f1(rx + s * 0.5)}" y1="${f1(top + s)}" x2="${f1(rx - s * 0.2)}" y2="${f1(top + s * (2.6 + flags * 0.7))}" stroke="${color}" stroke-width="${f1(s / 6)}"/>`;
          for (let k = 0; k < flags; k++) g += `<circle cx="${f1(rx - s * 0.2 - k * s * 0.25)}" cy="${f1(top + s * (1.2 + k * 0.9))}" r="${f1(s * 0.3)}" fill="${color}"/>`;
        }
        if (r.dots) g += `<circle cx="${f1(rx + s)}" cy="${f1(mid - s / 2)}" r="${f1(s * 0.2)}" fill="${color}"/>`;
        out.push(g + '</g>');
      }

    }
  }

  /* ------------------------------------------------------------------ *
   * 6. Web Audio player: instrument presets, synthesis and samples
   * ------------------------------------------------------------------ */

  // Written notes are always the nine pipe notes. Each instrument maps
  // written Low A to its own key note ("tonic") and tunes its drones to it.
  const JUST_GHB = { LG: 7 / 8, LA: 1, B: 9 / 8, C: 5 / 4, D: 4 / 3, E: 3 / 2, F: 5 / 3, HG: 7 / 4, HA: 2 };
  const JUST_SMALL = Object.assign({}, JUST_GHB, { LG: 8 / 9, HG: 16 / 9 });

  /*
   * chanter.duty    reed opening fraction (0.5 = square, odd harmonics only)
   * chanter.cyl     0 conical bore, 1 cylindrical bore (weakens even harmonics)
   * chanter.hp      radiation high-pass (Hz)
   * chanter.cutoff  tone-hole lattice cut-off (Hz), above which partials fall away
   * chanter.formants [Hz, gain dB, Q] body resonances
   * drones[].r      ratio to the tonic, .g gain, .pan stereo position, .cents detune
   */
  const INSTRUMENTS = {
    ghb: {
      name: 'Great Highland bagpipe', tonic: 480, scale: JUST_GHB, staccato: false,
      chanter: { duty: 0.30, cyl: 0, hp: 320, cutoff: 4300, formants: [[1200, 4, 1.2], [2900, 5, 1.6]], breath: 0.010, jitter: 2, level: 0.24 },
      drones: [{ r: 0.5, g: 0.32, pan: -0.35 }, { r: 0.5, g: 0.32, pan: 0.35, cents: 0.6 }, { r: 0.25, g: 0.5, pan: 0 }],
      droneTone: { even: 0.35, cutoff: 3200 }, droneLevel: 0.12, room: 0.18,
      about: 'Conical chanter around B flat. Two tenor drones an octave below Low A and a bass drone two octaves below.',
    },
    smallpipes: {
      name: 'Scottish smallpipes (A)', tonic: 440, scale: JUST_SMALL, staccato: false,
      chanter: { duty: 0.5, cyl: 0.8, hp: 220, cutoff: 2300, formants: [[900, 3, 1.0], [1800, 2, 1.4]], breath: 0.014, jitter: 2, level: 0.20 },
      drones: [{ r: 0.25, g: 0.45, pan: 0 }, { r: 0.5, g: 0.32, pan: -0.25 }, { r: 0.75, g: 0.22, pan: 0.25 }],
      droneTone: { even: 0.22, cutoff: 1700 }, droneLevel: 0.11, room: 0.22,
      about: 'Bellows-blown, cylindrical chanter in A. Bass A, tenor A and alto E drones in one stock.',
    },
    border: {
      name: 'Border pipes (B flat)', tonic: 466, scale: JUST_GHB, staccato: false,
      chanter: { duty: 0.33, cyl: 0.1, hp: 280, cutoff: 3200, formants: [[1050, 3, 1.1], [2400, 4, 1.4]], breath: 0.012, jitter: 2, level: 0.21 },
      drones: [{ r: 0.25, g: 0.45, pan: 0 }, { r: 0.5, g: 0.30, pan: -0.3 }, { r: 0.5, g: 0.30, pan: 0.3, cents: 0.5 }],
      droneTone: { even: 0.3, cutoff: 2400 }, droneLevel: 0.11, room: 0.20,
      about: 'Bellows-blown with a conical chanter, softer than the Highland pipe. Bass and two tenor drones in one stock.',
    },
    reel: {
      name: 'Reel pipes', tonic: 466, scale: JUST_GHB, staccato: false,
      chanter: { duty: 0.32, cyl: 0.05, hp: 300, cutoff: 3600, formants: [[1150, 3, 1.2], [2700, 4, 1.5]], breath: 0.016, jitter: 3, level: 0.21 },
      drones: [{ r: 0.25, g: 0.45, pan: -0.15 }, { r: 0.5, g: 0.35, pan: 0.15 }],
      droneTone: { even: 0.32, cutoff: 2600 }, droneLevel: 0.10, room: 0.16,
      about: 'Small mouth-blown pipe with Highland fingering. Bass and tenor drones in a common stock.',
    },
    northumbrian: {
      name: 'Northumbrian smallpipes', tonic: 357, scale: JUST_SMALL, staccato: true,
      chanter: { duty: 0.5, cyl: 0.9, hp: 300, cutoff: 2700, formants: [[1600, 3, 1.2]], breath: 0.008, jitter: 1.5, level: 0.20 },
      drones: [{ r: 0.25, g: 0.4, pan: 0 }, { r: 0.375, g: 0.25, pan: -0.25 }, { r: 0.5, g: 0.28, pan: 0.25 }],
      droneTone: { even: 0.2, cutoff: 1800 }, droneLevel: 0.08, room: 0.20,
      about: 'Closed-end chanter played staccato, at the traditional F+ pitch. G, d and g drones. Written A sounds as the chanter G.',
    },
    uilleann: {
      name: 'Uilleann pipes (concert D)', tonic: 293.66, scale: JUST_SMALL, staccato: false,
      chanter: { duty: 0.36, cyl: 0, hp: 250, cutoff: 3800, formants: [[1100, 3, 1.1], [2600, 5, 1.5]], breath: 0.012, jitter: 2.5, level: 0.22 },
      drones: [{ r: 0.5, g: 0.32, pan: 0.25 }, { r: 0.25, g: 0.36, pan: -0.25 }, { r: 0.125, g: 0.5, pan: 0 }],
      droneTone: { even: 0.4, cutoff: 2200 }, droneLevel: 0.09, room: 0.25,
      about: 'Bellows-blown, conical chanter in D. Tenor, baritone and bass D drones. Written A sounds as the chanter D.',
    },
  };

  const NOTE_NAMES = { LG: 'LG', LA: 'LA', B: 'B', C: 'C', D: 'D', E: 'E', F: 'F', HG: 'HG', HA: 'HA' };

  function chanterSpectrum(ctx, c) {
    const N = 64;
    const real = new Float32Array(N), imag = new Float32Array(N);
    for (let h = 1; h < N; h++) {
      // pulse train from a reed that is open for a fraction `duty` of each cycle
      let a = Math.abs(Math.sin(Math.PI * h * c.duty)) / (Math.PI * h);
      if (h % 2 === 0) a *= 1 - 0.85 * c.cyl;
      imag[h] = a;
    }
    return ctx.createPeriodicWave(real, imag);
  }

  function droneSpectrum(ctx, t) {
    // single-reed cylindrical drone: strong odd partials, weaker even ones
    const N = 64;
    const real = new Float32Array(N), imag = new Float32Array(N);
    for (let h = 1; h < N; h++) imag[h] = (h % 2 ? 1 : t.even) / Math.pow(h, 0.95);
    return ctx.createPeriodicWave(real, imag);
  }

  // Slowly wandering control signal (about +-1) for natural pitch movement.
  function wanderBuffer(ctx, seconds, rate) {
    const sr = ctx.sampleRate, n = Math.floor(sr * seconds);
    const buf = ctx.createBuffer(1, n, sr);
    const d = buf.getChannelData(0);
    const a = Math.exp(-2 * Math.PI * rate / sr);
    let y = 0, peak = 1e-9;
    for (let i = 0; i < n; i++) { y = a * y + (1 - a) * (Math.random() * 2 - 1); d[i] = y; }
    let y2 = 0;
    for (let i = 0; i < n; i++) { y2 = a * y2 + (1 - a) * d[i]; d[i] = y2; peak = Math.max(peak, Math.abs(y2)); }
    const fade = Math.floor(sr * 0.5);
    for (let i = 0; i < fade; i++) d[n - fade + i] = d[n - fade + i] * (1 - i / fade) + d[i] * (i / fade);
    for (let i = 0; i < n; i++) d[i] /= peak;
    return buf;
  }

  function noiseBuffer(ctx, seconds) {
    const n = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // A soft room: decaying stereo noise, darker as it fades.
  function roomImpulse(ctx, seconds) {
    const sr = ctx.sampleRate, n = Math.floor(sr * seconds), pre = Math.floor(sr * 0.012);
    const buf = ctx.createBuffer(2, n, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = pre; i < n; i++) {
        const t = (i - pre) / sr;
        const k = Math.min(0.95, 0.35 + t * 0.5);
        lp = k * lp + (1 - k) * (Math.random() * 2 - 1);
        d[i] = lp * Math.exp(-t * 4.2);
      }
    }
    return buf;
  }

  // Turn a recorded note into a buffer that loops without a click.
  function makeLoop(ctx, buf) {
    const sr = buf.sampleRate, len = buf.length;
    const start = Math.floor(len * 0.2), end = Math.floor(len * 0.9);
    const F = Math.min(Math.floor(sr * 0.08), Math.floor((end - start) / 3));
    const outLen = end - start - F;
    if (outLen < sr * 0.05) return { buffer: buf, attack: null };
    const out = ctx.createBuffer(buf.numberOfChannels, outLen, sr);
    for (let ch = 0; ch < buf.numberOfChannels; ch++) {
      const x = buf.getChannelData(ch), y = out.getChannelData(ch);
      for (let i = 0; i < outLen; i++) {
        y[i] = i < F ? x[start + i] * (i / F) + x[end - F + i] * (1 - i / F) : x[start + i];
      }
    }
    return { buffer: out };
  }

  function sampleKey(filename) {
    const base = filename.replace(/\.[^.]+$/, '').toUpperCase().replace(/[\s_-]+/g, ' ').trim();
    if (/DRONE/.test(base)) return 'drones';
    const aliases = { 'LOW G': 'LG', 'LOWG': 'LG', 'G': 'LG', 'LOW A': 'LA', 'LOWA': 'LA', 'A': 'LA', 'HIGH G': 'HG', 'HIGHG': 'HG', 'HIGH A': 'HA', 'HIGHA': 'HA' };
    const first = base.split(' ')[0];
    if (aliases[base]) return aliases[base];
    if (NOTE_NAMES[first]) return first;
    if (aliases[first]) return aliases[first];
    const m = base.match(/(^|[^A-Z])(LG|LA|HG|HA|B|C|D|E|F)([^A-Z]|$)/);
    return m ? m[2] : null;
  }

  class Player {
    constructor(opts = {}) {
      this.opts = Object.assign({
        instrument: 'ghb', pitchA: null, tempo: null, graceMs: 40, drones: true,
        reverb: true, staccato: null, volume: 1, scale: null,
      }, opts);
      this.ctx = null;
      this.playing = false;
      this.position = null; // index in the performance order of the note now sounding
      this.onNote = null;   // (id | null) => void
      this.onEnd = null;
      this.samples = { notes: {}, drones: null };
      this._nodes = [];
      this._raf = null;
    }

    get instrument() { return INSTRUMENTS[this.opts.instrument] || INSTRUMENTS.ghb; }
    get tonic() { return this.opts.pitchA || this.instrument.tonic; }
    get scale() { return this.opts.scale || this.instrument.scale; }
    get staccato() { return this.opts.staccato == null ? this.instrument.staccato : this.opts.staccato; }

    setTune(tune) { this.tune = tune; this.timeline = null; }

    _ensureContext() {
      if (this.ctx) return this.ctx;
      const AC = (typeof window !== 'undefined') && (window.AudioContext || window.webkitAudioContext);
      if (!AC) throw new Error('Web Audio is not available');
      this.ctx = new AC();
      return this.ctx;
    }

    freq(pitch, accidental) {
      let f = this.tonic * (this.scale[pitch] || 1);
      if (accidental === 'sharp') f *= Math.pow(2, 1 / 12);
      else if (accidental === 'flat') f /= Math.pow(2, 1 / 12);
      return f;
    }

    /* --- samples ------------------------------------------------------ */

    // files: File objects named by note (LA.wav, high g.mp3, drones.wav ...)
    async loadSampleFiles(files) {
      const ctx = this._ensureContext();
      const loaded = [], skipped = [];
      for (const file of files) {
        const key = sampleKey(file.name);
        if (!key) { skipped.push(file.name); continue; }
        try {
          const buf = await ctx.decodeAudioData(await file.arrayBuffer());
          const loop = makeLoop(ctx, buf).buffer;
          if (key === 'drones') this.samples.drones = loop;
          else this.samples.notes[key] = loop;
          loaded.push(key);
        } catch (e) { skipped.push(file.name); }
      }
      return { loaded, skipped };
    }

    // buffers: { LA: AudioBuffer, ..., drones: AudioBuffer }
    setSampleBuffers(buffers) {
      const ctx = this._ensureContext();
      for (const [k, b] of Object.entries(buffers)) {
        const loop = makeLoop(ctx, b).buffer;
        if (k === 'drones') this.samples.drones = loop; else this.samples.notes[k] = loop;
      }
    }

    clearSamples() { this.samples = { notes: {}, drones: null }; }
    get hasNoteSamples() { return Object.keys(this.samples.notes).length > 0; }

    _sampleFor(pitch, accidental) {
      const notes = this.samples.notes;
      let src = notes[pitch] ? pitch : null;
      if (!src) {
        const idx = PITCHES.indexOf(pitch);
        let best = Infinity;
        for (const k of Object.keys(notes)) {
          const d = Math.abs(PITCHES.indexOf(k) - idx);
          if (d < best) { best = d; src = k; }
        }
      }
      if (!src) return null;
      let rate = (this.scale[pitch] || 1) / (this.scale[src] || 1);
      if (accidental === 'sharp') rate *= Math.pow(2, 1 / 12);
      else if (accidental === 'flat') rate /= Math.pow(2, 1 / 12);
      return { buffer: notes[src], rate };
    }

    /* --- playback ----------------------------------------------------- */

    // fromId: note id to start from (its first time through).
    // fromIndex: position in the performance order, which tells repeats apart.
    async play(fromId = null, fromIndex = null) {
      if (!this.tune) return;
      this.stop();
      const ctx = this._ensureContext();
      const token = this._token = (this._token || 0) + 1;
      if (ctx.state === 'suspended') await ctx.resume();
      if (token !== this._token) return; // stopped or restarted while resuming

      const tl = this.timeline = buildTimeline(this.tune, { tempo: this.opts.tempo, graceMs: this.opts.graceMs });
      let startIdx = 0;
      if (fromIndex != null && fromIndex >= 0 && fromIndex < tl.events.length) startIdx = fromIndex;
      else if (fromId != null) {
        const k = tl.events.findIndex(e => e.id === fromId);
        if (k >= 0) startIdx = k;
      }
      this.position = startIdx;
      const events = tl.events.slice(startIdx);
      if (!events.length) return;
      const first = events[0];
      const offset = first.graces.length ? first.graces[0].t : first.t;

      const inst = this.instrument;
      const now = ctx.currentTime;
      const lead = this.opts.drones ? 0.8 : 0.05;
      const t0 = now + lead;
      const at = t => t0 + (t - offset);
      const end = at(tl.duration) + 0.05;
      const keep = n => { this._nodes.push(n); return n; };

      // output: dry + room, gentle limiter
      const master = keep(ctx.createGain());
      master.gain.value = this.opts.volume;
      const limiter = keep(ctx.createDynamicsCompressor());
      limiter.threshold.value = -10; limiter.ratio.value = 6; limiter.attack.value = 0.003; limiter.release.value = 0.2;
      master.connect(limiter).connect(ctx.destination);
      const bus = keep(ctx.createGain());
      bus.connect(master);
      if (this.opts.reverb && inst.room > 0) {
        const conv = keep(ctx.createConvolver());
        conv.buffer = this._room || (this._room = roomImpulse(ctx, 2.2));
        const wet = keep(ctx.createGain()); wet.gain.value = inst.room;
        bus.connect(conv).connect(wet).connect(master);
      }

      const wander = this._wander || (this._wander = wanderBuffer(ctx, 6, 5));
      const addWander = (param, cents, rateMul) => {
        if (!cents) return;
        const src = keep(ctx.createBufferSource());
        src.buffer = wander; src.loop = true; src.playbackRate.value = rateMul || 1;
        const g = keep(ctx.createGain()); g.gain.value = cents;
        src.connect(g).connect(param);
        src.start(now, Math.random() * 5); src.stop(end + 0.5);
      };

      // drones
      if (this.opts.drones) {
        const dbus = keep(ctx.createGain());
        dbus.gain.setValueAtTime(0, now);
        dbus.gain.linearRampToValueAtTime(inst.droneLevel, now + 0.5);
        dbus.gain.setValueAtTime(inst.droneLevel, end);
        dbus.gain.linearRampToValueAtTime(0, end + 0.35);
        dbus.connect(bus);
        if (this.samples.drones) {
          const src = keep(ctx.createBufferSource());
          src.buffer = this.samples.drones; src.loop = true;
          const g = keep(ctx.createGain()); g.gain.value = 2.5;
          src.connect(g).connect(dbus);
          src.start(now); src.stop(end + 0.5);
        } else {
          const lp = keep(ctx.createBiquadFilter());
          lp.type = 'lowpass'; lp.frequency.value = inst.droneTone.cutoff; lp.Q.value = 0.5;
          const hp = keep(ctx.createBiquadFilter());
          hp.type = 'highpass'; hp.frequency.value = 30;
          lp.connect(hp).connect(dbus);
          const wave = droneSpectrum(ctx, inst.droneTone);
          for (const d of inst.drones) {
            const o = keep(ctx.createOscillator());
            o.setPeriodicWave(wave);
            o.frequency.value = this.tonic * d.r;
            o.detune.value = d.cents || 0;
            addWander(o.detune, 0.5, 0.3);
            const g = keep(ctx.createGain()); g.gain.value = d.g;
            const pan = ctx.createStereoPanner ? keep(ctx.createStereoPanner()) : null;
            if (pan) { pan.pan.value = d.pan || 0; o.connect(g).connect(pan).connect(lp); } else o.connect(g).connect(lp);
            o.start(now); o.stop(end + 0.5);
          }
        }
      }

      // chanter segments in time order: gracenotes then the melody note
      const segs = [];
      for (const ev of events) {
        for (const g of ev.graces) segs.push({ t: at(g.t), pitch: g.pitch, acc: null, grace: true });
        if (ev.tied && segs.length && segs[segs.length - 1].pitch === ev.pitch) continue; // held through
        segs.push({ t: at(ev.t), pitch: ev.pitch, acc: ev.accidental, grace: false, dur: ev.dur });
      }
      for (let i = 0; i < segs.length; i++) segs[i].end = i + 1 < segs.length ? segs[i + 1].t : end;

      const c = inst.chanter;
      const level = c.level;
      const staccato = this.staccato;
      const cbus = keep(ctx.createGain());
      cbus.connect(bus);

      if (this.hasNoteSamples) {
        this._scheduleSamples(segs, cbus, level * 3, staccato, keep);
      } else {
        this._scheduleSynth(segs, cbus, c, level, staccato, keep, addWander, now, end);
      }

      this.playing = true;
      let cursor = -1;
      const tick = () => {
        if (!this.playing) return;
        const tNow = ctx.currentTime;
        if (tNow >= end) { this._finish(); return; }
        const songT = tNow - t0 + offset;
        while (cursor + 1 < events.length && events[cursor + 1].t <= songT) {
          cursor++;
          this.position = startIdx + cursor;
          if (this.onNote) this.onNote(events[cursor].id);
        }
        this._raf = requestAnimationFrame(tick);
      };
      this._raf = requestAnimationFrame(tick);
    }

    // Gap before the next segment for closed-chanter (staccato) playing.
    _gap(seg, next) {
      if (!next || seg.pitch == null || next.grace && seg.grace) return 0;
      if (seg.grace) return 0;
      const len = seg.end - seg.t;
      return Math.min(0.07, len * 0.28);
    }

    _scheduleSynth(segs, out, c, level, staccato, keep, addWander, now, end) {
      const ctx = this.ctx;
      const osc = keep(ctx.createOscillator());
      osc.setPeriodicWave(chanterSpectrum(ctx, c));
      addWander(osc.detune, c.jitter, 1);

      // reed noise, shaped like breath through the reed
      const nz = keep(ctx.createBufferSource());
      nz.buffer = this._noise || (this._noise = noiseBuffer(ctx, 2)); nz.loop = true;
      const nbp = keep(ctx.createBiquadFilter()); nbp.type = 'bandpass'; nbp.frequency.value = 2500; nbp.Q.value = 0.7;
      const ng = keep(ctx.createGain()); ng.gain.value = c.breath * 6;

      const amp = keep(ctx.createGain());
      amp.gain.setValueAtTime(0, now);
      osc.connect(amp);
      nz.connect(nbp).connect(ng).connect(amp);

      // body: radiation high-pass, resonances, tone-hole cut-off
      let node = amp;
      const hp = keep(ctx.createBiquadFilter()); hp.type = 'highpass'; hp.frequency.value = c.hp; hp.Q.value = 0.6;
      node = node.connect(hp);
      for (const [f, gdb, q] of c.formants) {
        const pk = keep(ctx.createBiquadFilter()); pk.type = 'peaking'; pk.frequency.value = f; pk.gain.value = gdb; pk.Q.value = q;
        node = node.connect(pk);
      }
      for (const q of [0.55, 0.8]) {
        const lp = keep(ctx.createBiquadFilter()); lp.type = 'lowpass'; lp.frequency.value = c.cutoff; lp.Q.value = q;
        node = node.connect(lp);
      }
      node.connect(out);

      const g = amp.gain;
      let sounding = false;
      const first = segs.find(s => s.pitch);
      if (first) osc.frequency.setValueAtTime(this.freq(first.pitch, first.acc), now);

      for (let i = 0; i < segs.length; i++) {
        const s = segs[i], next = segs[i + 1];
        if (!s.pitch) {
          if (sounding) { g.setValueAtTime(level, s.t); g.linearRampToValueAtTime(0, s.t + 0.015); sounding = false; }
          continue;
        }
        osc.frequency.setValueAtTime(this.freq(s.pitch, s.acc), s.t);
        if (!sounding) {
          g.setValueAtTime(0, s.t);
          g.linearRampToValueAtTime(level, s.t + (staccato ? 0.006 : 0.012));
          sounding = true;
        } else {
          // a slight dip as the fingers change the note
          g.setValueAtTime(level, s.t);
          g.linearRampToValueAtTime(level * 0.8, s.t + 0.002);
          g.linearRampToValueAtTime(level, s.t + 0.008);
        }
        const gap = staccato ? this._gap(s, next) : 0;
        if (gap > 0.01) {
          const gs = s.end - gap;
          g.setValueAtTime(level, gs);
          g.linearRampToValueAtTime(0, gs + 0.008);
          sounding = false;
        }
      }
      g.setValueAtTime(sounding ? level : 0, end);
      g.linearRampToValueAtTime(0, end + 0.06);
      osc.start(now); osc.stop(end + 0.5);
      nz.start(now); nz.stop(end + 0.5);
    }

    _scheduleSamples(segs, out, level, staccato, keep) {
      const ctx = this.ctx;
      const xf = 0.006;
      for (let i = 0; i < segs.length; i++) {
        const s = segs[i];
        if (!s.pitch) continue;
        const smp = this._sampleFor(s.pitch, s.acc);
        if (!smp) continue;
        const gap = staccato ? this._gap(s, segs[i + 1]) : 0;
        const stop = s.end - gap;
        const src = keep(ctx.createBufferSource());
        src.buffer = smp.buffer; src.loop = true; src.playbackRate.value = smp.rate;
        const g = keep(ctx.createGain());
        g.gain.setValueAtTime(0, s.t - xf);
        g.gain.linearRampToValueAtTime(level, s.t + xf);
        g.gain.setValueAtTime(level, stop - xf);
        g.gain.linearRampToValueAtTime(0, stop + xf);
        src.connect(g).connect(out);
        src.start(Math.max(ctx.currentTime, s.t - xf), Math.random() * smp.buffer.duration * 0.5);
        src.stop(stop + xf * 2);
      }
    }

    _finish() {
      this.playing = false;
      if (this.onNote) this.onNote(null);
      if (this.onEnd) this.onEnd();
    }

    stop() {
      this._token = (this._token || 0) + 1;
      if (this._raf) cancelAnimationFrame(this._raf);
      this._raf = null;
      const ctx = this.ctx;
      if (ctx) {
        const now = ctx.currentTime;
        for (const n of this._nodes) {
          try {
            if (n.gain && n.gain.cancelScheduledValues && n instanceof GainNode) { n.gain.cancelScheduledValues(now); n.gain.setTargetAtTime(0, now, 0.03); }
            if (n.stop) n.stop(now + 0.2);
          } catch (e) { /* already stopped */ }
        }
      }
      const old = this._nodes;
      this._nodes = [];
      setTimeout(() => old.forEach(n => { try { n.disconnect(); } catch (e) { /* ignore */ } }), 400);
      if (this.playing) { this.playing = false; if (this.onNote) this.onNote(null); }
    }
  }

  /* ------------------------------------------------------------------ *
   * 7. Widget: score + controls in one call
   * ------------------------------------------------------------------ */

  const WIDGET_CSS = `
  .bww-widget{font:14px system-ui,-apple-system,Segoe UI,sans-serif;color:#111}
  .bww-controls{display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:8px 0 12px;position:sticky;top:0;background:inherit;z-index:1}
  .bww-controls button{font:inherit;padding:6px 14px;border:1px solid #888;border-radius:6px;background:#fff;cursor:pointer}
  .bww-controls button.primary{background:#1f4e79;color:#fff;border-color:#1f4e79}
  .bww-controls label{display:flex;gap:6px;align-items:center}
  .bww-controls input[type=number]{width:64px}
  .bww-warn{color:#8a5a00;font-size:12px;margin:4px 0 8px}
  .bww-about{color:#555;font-size:12px;margin:0 0 6px}
  .bww-controls select{font:inherit;padding:4px}
  .bww-filebtn{padding:6px 12px;border:1px solid #888;border-radius:6px;background:#fff;cursor:pointer}
  .bww-score{max-width:100%;height:auto;background:#fff}`;

  function createWidget(el, text, opts = {}) {
    const tunes = typeof text === 'string' ? parseAll(text) : [text];
    let tune = tunes[0];
    const player = new Player(opts);
    player.setTune(tune);

    if (typeof document !== 'undefined' && !document.getElementById('bww-widget-css')) {
      const st = document.createElement('style');
      st.id = 'bww-widget-css'; st.textContent = WIDGET_CSS;
      (document.head || document.documentElement).appendChild(st);
    }

    el.classList.add('bww-widget');
    el.innerHTML = `
      <div class="bww-controls">
        ${tunes.length > 1 ? `<select data-act="tune">${tunes.map((t, i) => `<option value="${i}">${esc(t.title || 'Tune ' + (i + 1))}</option>`).join('')}</select>` : ''}
        <button class="primary" data-act="play">▶ Play</button>
        <button data-act="stop">■ Stop</button>
        <label>Tempo <input type="number" data-opt="tempo" min="20" max="240" step="2" value="${tune.tempo || 80}"></label>
        <label>Pipes <select data-act="instrument">${Object.entries(INSTRUMENTS).map(([k, v]) => `<option value="${k}" ${k === player.opts.instrument ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select></label>
        <label title="The pitch that written Low A sounds at">Low A <input type="number" data-opt="pitchA" min="200" max="600" step="1" value="${Math.round(player.tonic * 10) / 10}"> Hz</label>
        <label>Grace <input type="number" data-opt="graceMs" min="10" max="120" step="5" value="${player.opts.graceMs}"> ms</label>
        <label><input type="checkbox" data-opt="drones" ${player.opts.drones ? 'checked' : ''}> Drones</label>
        <label title="Closed fingering, a short silence between notes"><input type="checkbox" data-opt="staccato" ${player.staccato ? 'checked' : ''}> Staccato</label>
        <label><input type="checkbox" data-opt="reverb" ${player.opts.reverb ? 'checked' : ''}> Room</label>
        <label class="bww-filebtn" title="Recordings of single notes named LG, LA, B, C, D, E, F, HG, HA, plus an optional drones file">Samples…<input type="file" data-act="samples" accept="audio/*" multiple hidden></label>
        <button data-act="synth" hidden>Use synth</button>
      </div>
      <div class="bww-about"></div>
      <div class="bww-warn" hidden></div>
      <div class="bww-sheet"></div>`;

    const sheet = el.querySelector('.bww-sheet');
    const warn = el.querySelector('.bww-warn');
    const about = el.querySelector('.bww-about');
    const sampleNote = () => {
      const n = Object.keys(player.samples.notes);
      const parts = [];
      if (n.length) parts.push('chanter samples ' + PITCHES.filter(p => n.includes(p)).join(' '));
      if (player.samples.drones) parts.push('drone sample');
      return parts.length ? ' Using ' + parts.join(' and ') + '.' : '';
    };
    const showAbout = () => {
      about.textContent = player.instrument.about + sampleNote();
      el.querySelector('[data-act=synth]').hidden = !player.hasNoteSamples && !player.samples.drones;
    };
    showAbout();
    const draw = () => {
      const width = opts.width || Math.max(600, Math.min(1100, el.clientWidth || 900));
      sheet.innerHTML = renderSvg(tune, Object.assign({}, opts, { width })).svg;
      warn.hidden = !tune.warnings.length;
      warn.textContent = tune.warnings.length ? 'Played without these unrecognised symbols: ' + tune.warnings.slice(0, 20).join(' ') + (tune.warnings.length > 20 ? ' …' : '') : '';
      const tempoInput = el.querySelector('[data-opt=tempo]');
      if (tempoInput) tempoInput.value = tune.tempo || 80;
    };
    draw();
    const sel = el.querySelector('[data-act=tune]');
    if (sel) sel.addEventListener('change', () => {
      player.stop(); resumeAt = null; setBtn(false);
      tune = tunes[Number(sel.value)]; player.setTune(tune); draw();
    });

    let lit = null;
    player.onNote = id => {
      if (lit) lit.classList.remove('bww-playing');
      lit = id == null ? null : sheet.querySelector(`#bww-n-${id}`);
      if (lit) {
        lit.classList.add('bww-playing');
        if (opts.follow !== false && lit.scrollIntoView) {
          const r = lit.getBoundingClientRect();
          if (r.top < 60 || r.bottom > window.innerHeight - 20) lit.scrollIntoView({ block: 'center', behavior: 'smooth' });
        }
      }
    };
    const playBtn = el.querySelector('[data-act=play]');
    let resumeAt = null;   // performance position where Pause left off
    const setBtn = playing => { playBtn.textContent = playing ? '❚❚ Pause' : (resumeAt != null ? '▶ Resume' : '▶ Play'); };
    player.onEnd = () => { resumeAt = null; setBtn(false); };

    const readOpts = () => {
      el.querySelectorAll('[data-opt]').forEach(inp => {
        const k = inp.dataset.opt;
        player.opts[k] = inp.type === 'checkbox' ? inp.checked : Number(inp.value);
      });
    };
    // id: a clicked note. index: a position in the performance order (pause, live changes).
    const start = (id, index) => { readOpts(); resumeAt = null; player.play(id, index); setBtn(true); };
    playBtn.addEventListener('click', () => {
      if (player.playing) {
        resumeAt = player.position;
        player.stop(); setBtn(false);
      } else start(null, resumeAt);
    });
    el.querySelector('[data-act=stop]').addEventListener('click', () => { player.stop(); resumeAt = null; setBtn(false); });
    el.querySelectorAll('[data-opt]').forEach(inp => inp.addEventListener('change', () => {
      const at = player.playing ? player.position : null;
      readOpts();
      if (at != null) start(null, at);
    }));
    el.querySelector('[data-act=instrument]').addEventListener('change', e => {
      const at = player.playing ? player.position : null;
      player.opts.instrument = e.target.value;
      player.opts.pitchA = null; player.opts.staccato = null;
      el.querySelector('[data-opt=pitchA]').value = Math.round(player.tonic * 10) / 10;
      el.querySelector('[data-opt=staccato]').checked = player.staccato;
      showAbout();
      if (at != null) start(null, at);
    });
    el.querySelector('[data-act=samples]').addEventListener('change', async e => {
      const files = [...e.target.files];
      e.target.value = '';
      if (!files.length) return;
      const r = await player.loadSampleFiles(files);
      showAbout();
      if (r.skipped.length) about.textContent += ' Could not use ' + r.skipped.join(', ') + ' (name files LG, LA, B, C, D, E, F, HG, HA or drones).';
    });
    el.querySelector('[data-act=synth]').addEventListener('click', () => { player.clearSamples(); showAbout(); });

    sheet.addEventListener('click', e => {
      const g = e.target.closest && e.target.closest('.bww-note');
      if (!g) return;
      start(Number(g.dataset.id));
    });

    return { tunes, get tune() { return tune; }, player, redraw: draw, destroy: () => { player.stop(); el.innerHTML = ''; } };
  }

  /* ------------------------------------------------------------------ */

  function decode(buffer) {
    const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) { return new TextDecoder('windows-1252').decode(bytes); }
  }

  function looksLikeBww(text) {
    return /Bagpipe (Reader|Music Writer)/i.test(text) || /(^|\s)&\s/.test(text) && /\b(LA|LG|HA|HG)_\d+/.test(text);
  }

  return {
    version: '0.2.1',
    parse, parseAll, buildTimeline, performanceOrder, renderSvg, Player, createWidget,
    decode, looksLikeBww,
    EMBELLISHMENTS, DEFAULT_SCALE, PITCHES, INSTRUMENTS,
  };
});
