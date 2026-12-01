/* Ludo 6 — cliente: tabuleiro, animações, som, partidas locais e online */
(() => {
  'use strict';
  const C = window.LudoCore, { HOME, LAST } = C;
  const { PI, cos, sin, min, max, random } = Math;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];

  const COLORS = [
    { c: '#f04a5d', d: '#a81f36', l: '#ffd0d6' },
    { c: '#ffab1f', d: '#bd7200', l: '#ffe7b8' },
    { c: '#2ecc71', d: '#178a49', l: '#c9f5db' },
    { c: '#17c3ce', d: '#0b858d', l: '#c2f2f5' },
    { c: '#4c7dff', d: '#2a4cc0', l: '#d3deff' },
    { c: '#9b5cf6', d: '#6a2fc2', l: '#e6d6ff' },
  ];
  const GRAY = { c: '#c9c3b4', d: '#a39c8a', l: '#ece7da' };
  const EMOTES = ['😂', '😡', '👏', '😭', '🔥', '👋'];
  const BOT_NAMES = ['Bia', 'Zeca', 'Luna', 'Tico', 'Nina', 'Duda'];
  const MEDALS = ['🥇', '🥈', '🥉', '4º', '5º', '6º'];

  // ---------- preferências ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sem storage */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* */ } },
  };
  let soundOn = store.get('ludo.sound', '1') === '1';
  let vibOn = store.get('ludo.vib', '1') === '1';
  const vibrate = (p) => { if (vibOn && navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) { try { navigator.vibrate(p); } catch (e) { /* */ } } };

  // ---------- som sintetizado (WebAudio, sem arquivos) ----------
  const sfx = (() => {
    let ctx = null, out = null, nbuf = null;
    function ensure() {
      if (!soundOn) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        out = ctx.createGain(); out.gain.value = 0.55;
        out.connect(comp); comp.connect(ctx.destination);
        nbuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = nbuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = random() * 2 - 1;
      }
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    function tone(f, dur, o = {}) {
      if (!ensure()) return;
      const t = ctx.currentTime + (o.at || 0), osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(f, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(o.vol || 0.25, t + (o.attack || 0.006));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(g); g.connect(out); osc.start(t); osc.stop(t + dur + 0.03);
    }
    function noise(dur, o = {}) {
      if (!ensure()) return;
      const t = ctx.currentTime + (o.at || 0), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = nbuf; src.loop = true;
      f.type = o.type || 'bandpass'; f.frequency.setValueAtTime(o.f || 1800, t); f.Q.value = o.q || 1.2;
      if (o.fto) f.frequency.exponentialRampToValueAtTime(o.fto, t + dur);
      g.gain.setValueAtTime(o.vol || 0.25, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(out); src.start(t, random()); src.stop(t + dur + 0.03);
    }
    const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
    const note = (n) => 392 * Math.pow(2, n / 12);
    return {
      unlock: ensure,
      click() { tone(700, 0.05, { type: 'triangle', vol: 0.12 }); },
      dice() {
        let t = 0;
        for (let i = 0; i < 9; i++) { noise(0.045, { at: t, f: 1400 + random() * 2600, q: 3, vol: 0.2 + random() * 0.12 }); tone(180 + random() * 90, 0.04, { at: t, type: 'square', vol: 0.03 }); t += 0.05 + i * 0.012; }
      },
      diceLand() { noise(0.09, { f: 500, type: 'lowpass', vol: 0.4 }); tone(150, 0.12, { to: 70, vol: 0.3 }); },
      step(i) { tone(note(PENTA[min(i, PENTA.length - 1)]), 0.09, { type: 'triangle', vol: 0.2 }); noise(0.025, { f: 3200, vol: 0.06 }); },
      exit() { tone(300, 0.26, { to: 880, type: 'triangle', vol: 0.24 }); tone(880, 0.18, { at: 0.24, vol: 0.14 }); },
      six() { tone(1320, 0.22, { vol: 0.16 }); tone(1760, 0.3, { at: 0.09, vol: 0.16 }); tone(2640, 0.35, { at: 0.18, vol: 0.08 }); },
      capture() { noise(0.28, { f: 2400, fto: 200, type: 'lowpass', vol: 0.5 }); tone(520, 0.34, { to: 60, type: 'sawtooth', vol: 0.2 }); tone(90, 0.3, { to: 40, vol: 0.4 }); },
      whoosh() { noise(0.4, { f: 400, fto: 2600, q: 2, vol: 0.14 }); },
      home() { [0, 4, 7, 12, 16].forEach((n, i) => tone(note(n + 5), 0.3, { at: i * 0.075, type: 'triangle', vol: 0.2 })); },
      turn() { tone(520, 0.07, { vol: 0.07 }); },
      myTurn() { tone(660, 0.1, { type: 'triangle', vol: 0.18 }); tone(990, 0.16, { at: 0.09, type: 'triangle', vol: 0.18 }); },
      nomove() { tone(220, 0.22, { to: 140, type: 'triangle', vol: 0.2 }); },
      tick() { tone(1100, 0.04, { type: 'square', vol: 0.06 }); },
      emote() { tone(900, 0.08, { to: 1500, vol: 0.12 }); },
      win() { [0, 4, 7, 12, 7, 12, 16, 19, 24].forEach((n, i) => tone(note(n), i === 8 ? 0.7 : 0.2, { at: i * 0.11, type: 'triangle', vol: 0.22 })); },
      join() { tone(600, 0.08, { vol: 0.12 }); tone(900, 0.1, { at: 0.07, vol: 0.12 }); },
    };
  })();

  // ---------- telas ----------
  function show(id) {
    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    if (id === 'game') requestAnimationFrame(resize);
  }
  let toastT = 0;
  function toast(msg, ms = 1600) {
    const el = $('#toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms);
  }

  // ---------- geometria do tabuleiro (unidades: 1 = uma casa) ----------
  const A = 3 * Math.sqrt(3) / 2, YARD_D = 7.1, YARD_R = 1.95;
  let rot = 0;
  const armA = (k) => rot + k * PI / 3;
  function cellPos(k, row, col) {
    const a = armA(k), r = A + row + 0.5;
    return { x: cos(a) * r - sin(a) * col, y: sin(a) * r + cos(a) * col };
  }
  function trackPos(gi) {
    const k = Math.floor(gi / 13), i = gi % 13;
    if (i < 6) return cellPos(k, i, -1);
    if (i === 6) return cellPos(k, 5, 0);
    return cellPos(k, 12 - i, 1);
  }
  const yardC = (k) => { const a = armA(k) + PI / 6; return { x: cos(a) * YARD_D, y: sin(a) * YARD_D, a }; };
  const SLOT = [[-0.74, -0.74], [0.74, -0.74], [-0.74, 0.74], [0.74, 0.74]];
  function posOf(seat, step, idx) {
    if (step < 0) { const c = yardC(seat), s = SLOT[idx]; return { x: c.x + s[0], y: c.y + s[1] }; }
    if (step <= LAST) return trackPos(C.gidx(seat, step));
    if (step < HOME) return cellPos(seat, 81 - step, 0);
    const a = armA(seat), o = (idx - (S.n - 1) / 2) * 0.5, r = 1.75;
    return { x: cos(a) * r - sin(a) * o, y: sin(a) * r + cos(a) * o };
  }

  // ---------- estado ----------
  let S = null;        // estado visível da partida
  let vis = null;      // peças na tela
  let driver = null;   // local ou online
  let lastLocal = null;
  const cv = $('#cv'), g = cv.getContext('2d'), stat = document.createElement('canvas');
  let W = 0, H = 0, U = 20, CX = 0, CY = 0, DPR = 1;
  const tweens = [], parts = [], floats = [];
  let shake = 0, lastT = 0, lastTick = 0;

  function resize() {
    const r = $('#stage').getBoundingClientRect();
    if (!r.width || !r.height) return;
    W = r.width; H = r.height; DPR = min(2.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    U = min(W / 18.8, H / 21.6); CX = W / 2; CY = H / 2;
    if (S) renderStatic();
  }
  window.addEventListener('resize', resize);

  // ---------- desenho estático ----------
  function hexPath(s, R, a0, rad) {
    const v = [];
    for (let i = 0; i < 6; i++) v.push([cos(a0 + i * PI / 3) * R, sin(a0 + i * PI / 3) * R]);
    s.beginPath();
    s.moveTo((v[5][0] + v[0][0]) / 2, (v[5][1] + v[0][1]) / 2);
    for (let i = 0; i < 6; i++) { const a = v[i], b = v[(i + 1) % 6]; s.arcTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, rad); }
    s.closePath();
  }
  function rr(s, x, y, w, h, r) { s.beginPath(); s.roundRect ? s.roundRect(x, y, w, h, r) : s.rect(x, y, w, h); }
  function star(s, x, y, R, col) {
    s.beginPath();
    for (let i = 0; i < 10; i++) { const a = -PI / 2 + i * PI / 5, r = i % 2 ? R * 0.45 : R; s.lineTo(x + cos(a) * r, y + sin(a) * r); }
    s.closePath(); s.fillStyle = col; s.fill();
  }
  const colOf = (seat) => (S && S.seats.includes(seat) ? COLORS[seat] : GRAY);

  function renderStatic() {
    stat.width = cv.width; stat.height = cv.height;
    const s = stat.getContext('2d');
    s.setTransform(DPR * U, 0, 0, DPR * U, DPR * CX, DPR * CY);
    // base do tabuleiro
    s.save();
    s.shadowColor = 'rgba(0,0,0,.55)'; s.shadowBlur = 36 * DPR; s.shadowOffsetY = 10 * DPR;
    hexPath(s, 10.4, rot + PI / 6, 1.4);
    const gr = s.createRadialGradient(0, -2, 1, 0, 0, 11);
    gr.addColorStop(0, '#fffdf7'); gr.addColorStop(1, '#f0e5cd');
    s.fillStyle = gr; s.fill();
    s.restore();
    hexPath(s, 10.05, rot + PI / 6, 1.2);
    s.strokeStyle = 'rgba(130,100,50,.2)'; s.lineWidth = 0.07; s.stroke();

    // bases
    for (let k = 0; k < 6; k++) {
      const c = yardC(k), col = colOf(k), on = S.seats.includes(k);
      const yg = s.createRadialGradient(c.x - 0.6, c.y - 0.7, 0.2, c.x, c.y, YARD_R);
      yg.addColorStop(0, col.c); yg.addColorStop(1, col.d);
      s.beginPath(); s.arc(c.x, c.y, YARD_R, 0, 7); s.fillStyle = yg; s.fill();
      s.beginPath(); s.arc(c.x, c.y, YARD_R - 0.3, 0, 7); s.fillStyle = on ? '#fffdf7' : '#f3eee2'; s.fill();
      for (let i = 0; i < (on ? S.n : 4); i++) {
        const p = SLOT[i];
        s.beginPath(); s.arc(c.x + p[0], c.y + p[1], 0.44, 0, 7); s.fillStyle = col.l; s.fill();
        s.lineWidth = 0.06; s.strokeStyle = col.c; s.stroke();
      }
    }

    // braços
    for (let k = 0; k < 6; k++) {
      const col = colOf(k);
      s.save(); s.rotate(armA(k));
      for (let row = 0; row < 6; row++) for (let c = -1; c <= 1; c++) {
        const x = A + row, y = c - 0.5;
        const homeCol = c === 0 && row < 5, startC = c === 1 && row === 4, safe = c === -1 && row === 3;
        rr(s, x + 0.045, y + 0.045, 0.91, 0.91, 0.16);
        s.fillStyle = homeCol || startC ? col.c : '#ffffff'; s.fill();
        s.lineWidth = 0.035; s.strokeStyle = homeCol || startC ? col.d : 'rgba(110,90,50,.28)'; s.stroke();
        if (startC) star(s, x + 0.5, y + 0.5, 0.3, 'rgba(255,255,255,.92)');
        if (safe) star(s, x + 0.5, y + 0.5, 0.3, '#d2c8ae');
        if (c === 0 && row === 5) { // seta de entrada na reta final
          s.beginPath(); s.moveTo(x + 0.28, y + 0.5); s.lineTo(x + 0.66, y + 0.26); s.lineTo(x + 0.66, y + 0.74); s.closePath();
          s.fillStyle = col.c; s.fill();
        }
      }
      s.restore();
    }

    // centro
    for (let k = 0; k < 6; k++) {
      const a = armA(k), col = colOf(k);
      s.beginPath(); s.moveTo(0, 0);
      s.lineTo(cos(a - PI / 6) * 3, sin(a - PI / 6) * 3); s.lineTo(cos(a + PI / 6) * 3, sin(a + PI / 6) * 3); s.closePath();
      const tg = s.createLinearGradient(0, 0, cos(a) * A, sin(a) * A);
      tg.addColorStop(0, col.d); tg.addColorStop(1, col.c);
      s.fillStyle = tg; s.fill();
      s.lineWidth = 0.05; s.strokeStyle = 'rgba(255,255,255,.75)'; s.stroke();
    }
    s.beginPath(); s.arc(0, 0, 0.62, 0, 7); s.fillStyle = '#fffdf7'; s.fill();
    star(s, 0, 0, 0.42, '#ffb629');
  }

  // ---------- partículas e textos flutuantes ----------
  function burst(x, y, col, n = 14, sp = 6) {
    for (let i = 0; i < n; i++) {
      const a = random() * PI * 2, v = sp * (0.35 + random() * 0.75);
      parts.push({ x, y, vx: cos(a) * v, vy: sin(a) * v, life: 0, max: 0.35 + random() * 0.4, col, size: 0.1 + random() * 0.16, grav: 0, drag: 4 });
    }
  }
  function puff(x, y) {
    for (let i = 0; i < 5; i++) { const a = random() * PI * 2; parts.push({ x, y: y + 0.15, vx: cos(a) * 1.6, vy: sin(a) * 0.6 - 0.3, life: 0, max: 0.3, col: 'rgba(150,130,90,.5)', size: 0.12, grav: 0, drag: 5 }); }
  }
  function confetti(x, y, n = 50, sp = 11) {
    for (let i = 0; i < n; i++) {
      const a = -PI / 2 + (random() - 0.5) * PI * 1.5, v = sp * (0.4 + random() * 0.7);
      parts.push({ x, y, vx: cos(a) * v, vy: sin(a) * v, life: 0, max: 1.1 + random() * 0.9, col: COLORS[(random() * 6) | 0].c, size: 0.16 + random() * 0.14, grav: 14, drag: 1.6, rect: true, spin: random() * 6, vr: (random() - 0.5) * 20 });
    }
  }
  function floater(x, y, text, col, size = 1) { floats.push({ x, y, text, col, size, life: 0, max: 1.3 }); }

  const ease = { out: (t) => 1 - (1 - t) ** 3, inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), lin: (t) => t };
  function tween(ms, fn, ez = ease.lin) {
    return new Promise((res) => { tweens.push({ t0: performance.now(), ms, fn, ez, res }); });
  }
  const wait = (ms) => tween(ms, () => {});

  // ---------- desenho por quadro ----------
  function drawPiece(P, seat, hot, now) {
    const col = COLORS[seat], sq = P.sq, sc = P.sc * (hot ? 1 + 0.07 * sin(now / 130) : 1);
    const lift = P.lift + (hot ? Math.abs(sin(now / 260)) * 0.16 : 0);
    g.save(); g.translate(P.x, P.y);
    g.beginPath(); g.ellipse(0, 0.14, 0.36 * sc * (1 - lift * 0.25), 0.2 * sc * (1 - lift * 0.25), 0, 0, 7);
    g.fillStyle = `rgba(40,25,10,${0.3 - min(0.2, lift * 0.12)})`; g.fill();
    g.translate(0, -lift); g.scale(sc * (1 + sq), sc * (1 - sq));
    if (hot) { g.beginPath(); g.arc(0, 0, 0.5, 0, 7); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill(); }
    g.beginPath(); g.arc(0, 0.09, 0.36, 0, 7); g.fillStyle = col.d; g.fill();
    g.beginPath(); g.arc(0, 0, 0.36, 0, 7); g.fillStyle = col.c; g.fill();
    g.lineWidth = 0.07; g.strokeStyle = '#fff'; g.stroke();
    g.beginPath(); g.arc(0, 0, 0.17, 0, 7); g.fillStyle = col.d; g.fill();
    g.beginPath(); g.ellipse(-0.12, -0.15, 0.13, 0.07, -0.6, 0, 7); g.fillStyle = 'rgba(255,255,255,.6)'; g.fill();
    g.restore();
  }
  function txt(str, ux, uy, px, col, o = {}) {
    g.save(); g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.font = `${o.w || 700} ${px}px Fredoka, system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = o.a === undefined ? 1 : o.a;
    const x = CX + ux * U, y = CY + uy * U;
    if (o.stroke) { g.lineWidth = px * 0.24; g.lineJoin = 'round'; g.strokeStyle = o.stroke; g.strokeText(str, x, y); }
    g.fillStyle = col; g.fillText(str, x, y);
    g.restore();
  }
  function pill(seat, now) {
    const pl = S.bySeat[seat], c = yardC(seat), col = COLORS[seat];
    const d = YARD_D + YARD_R - 0.12, x = CX + cos(c.a) * d * U, y = CY + sin(c.a) * d * U;
    const place = S.ranking.indexOf(seat);
    const label = (place >= 0 ? MEDALS[place] + ' ' : '') + pl.name + (pl.bot ? ' 🤖' : '');
    const px = max(10, min(15, U * 0.56)), active = S.turnSeat === seat && S.phase !== 'over';
    g.save(); g.setTransform(DPR, 0, 0, DPR, 0, 0);
    g.font = `600 ${px}px Fredoka, system-ui, sans-serif`;
    const w = g.measureText(label).width + px * 1.3, h = px * 1.75;
    if (active) { g.shadowColor = col.c; g.shadowBlur = 10 + 5 * sin(now / 200); }
    rr(g, x - w / 2, y - h / 2, w, h, h / 2); g.fillStyle = active ? col.c : '#2a2259'; g.fill();
    g.shadowBlur = 0; g.lineWidth = 2; g.strokeStyle = active ? '#fff' : col.c; g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, x, y + 1);
    g.restore();
  }

  function layoutTargets() {
    const groups = {};
    for (const seat of S.seats) S.pos[seat].forEach((st, i) => {
      const P = vis[seat][i];
      P.tsc = st === HOME ? 0.72 : 1;
      const p = posOf(seat, st, i); P.tx = p.x; P.ty = p.y;
      if (st >= 0 && st < HOME && !P.anim) {
        const key = st <= LAST ? 'g' + C.gidx(seat, st) : 'h' + seat + '_' + st;
        (groups[key] = groups[key] || []).push(P);
      }
    });
    for (const k in groups) {
      const gr = groups[k], m = gr.length;
      if (m < 2) continue;
      gr.forEach((P, j) => { const a = -PI / 2 + j * 2 * PI / m; P.tx += cos(a) * 0.22; P.ty += sin(a) * 0.22; P.tsc = m > 2 ? 0.66 : 0.76; });
    }
  }

  function draw(now, dt) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    let sx = 0, sy = 0;
    if (shake > 0.004) { sx = (random() * 2 - 1) * shake; sy = (random() * 2 - 1) * shake; shake *= Math.pow(0.002, dt); }
    g.drawImage(stat, sx * U * DPR, sy * U * DPR);
    g.setTransform(DPR * U, 0, 0, DPR * U, DPR * (CX + sx * U), DPR * (CY + sy * U));

    // anel do jogador da vez + tempo
    if (S.phase !== 'over') {
      const c = yardC(S.turnSeat), col = COLORS[S.turnSeat], pulse = 0.5 + 0.5 * sin(now / 220);
      g.beginPath(); g.arc(c.x, c.y, YARD_R + 0.2 + pulse * 0.08, 0, 7);
      g.lineWidth = 0.16; g.strokeStyle = `rgba(255,255,255,${0.55 + pulse * 0.4})`; g.stroke();
      if (S.deadline) {
        const left = max(0, (S.deadline - now) / S.turnMs);
        g.beginPath(); g.arc(c.x, c.y, YARD_R + 0.2, -PI / 2, -PI / 2 + left * 2 * PI);
        g.lineWidth = 0.2; g.lineCap = 'round'; g.strokeStyle = left < 0.25 ? '#ff3b4f' : col.d; g.stroke(); g.lineCap = 'butt';
        const secs = Math.ceil((S.deadline - now) / 1000);
        if (left < 0.26 && secs !== lastTick && secs > 0 && driver.controls(S.turnSeat) && (S.phase === 'roll' || S.phase === 'move')) { lastTick = secs; sfx.tick(); }
      }
    }

    // destinos possíveis
    const hotSeat = S.phase === 'move' ? S.turnSeat : -1;
    if (hotSeat >= 0) {
      const col = COLORS[hotSeat], pulse = 0.5 + 0.5 * sin(now / 160);
      for (const i of S.movable) {
        const st = S.pos[hotSeat][i], p = posOf(hotSeat, st < 0 ? 0 : st + S.dice, i);
        g.beginPath(); g.arc(p.x, p.y, 0.3 + pulse * 0.12, 0, 7);
        g.lineWidth = 0.09; g.strokeStyle = col.d; g.setLineDash([0.16, 0.12]); g.lineDashOffset = -now / 300; g.stroke(); g.setLineDash([]);
        g.beginPath(); g.arc(p.x, p.y, 0.12, 0, 7); g.fillStyle = col.d; g.fill();
      }
    }

    // peças
    layoutTargets();
    const list = [];
    const k = 1 - Math.pow(0.0001, dt);
    for (const seat of S.seats) vis[seat].forEach((P, i) => {
      if (!P.anim) { P.x += (P.tx - P.x) * k; P.y += (P.ty - P.y) * k; }
      P.sc += (P.tsc - P.sc) * k;
      P.sq *= Math.pow(0.0005, dt);
      list.push({ P, seat, hot: seat === hotSeat && S.movable.includes(i) });
    });
    list.sort((a, b) => (a.P.anim - b.P.anim) || (a.hot - b.hot) || (a.P.y - b.P.y));
    for (const o of list) drawPiece(o.P, o.seat, o.hot, now);

    // partículas
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life += dt;
      if (p.life >= p.max) { parts.splice(i, 1); continue; }
      const dr = Math.exp(-p.drag * dt);
      p.vx *= dr; p.vy = p.vy * dr + p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      const a = 1 - p.life / p.max;
      g.globalAlpha = min(1, a * 1.6); g.fillStyle = p.col;
      if (p.rect) { p.spin += p.vr * dt; g.save(); g.translate(p.x, p.y); g.rotate(p.spin); g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2 * (0.4 + Math.abs(cos(p.spin * 1.3)))); g.restore(); }
      else { g.beginPath(); g.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, 7); g.fill(); }
    }
    g.globalAlpha = 1;

    // nomes e textos
    for (const seat of S.seats) pill(seat, now);
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i]; f.life += dt;
      if (f.life >= f.max) { floats.splice(i, 1); continue; }
      const t = f.life / f.max, popIn = min(1, t * 7), sc = (0.4 + 0.6 * popIn) * (1 + 0.25 * max(0, 1 - t * 5));
      txt(f.text, f.x, f.y - ease.out(t) * 1.5, max(13, U * 0.95) * f.size * sc, f.col, { stroke: f.col === '#fff' ? 'rgba(30,20,70,.9)' : '#fff', a: t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1 });
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    for (let i = tweens.length - 1; i >= 0; i--) {
      const t = tweens[i], p = min(1, (now - t.t0) / t.ms);
      t.fn(t.ez(max(0, p)));
      if (p >= 1) { tweens.splice(i, 1); t.res(); }
    }
    const dt = min(0.05, (now - lastT) / 1000); lastT = now;
    if (S && W) draw(now, dt);
  }
  requestAnimationFrame(frame);

  // ---------- dado 3D ----------
  const cube = $('#cube'), diceEl = $('#dice');
  const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const FACE_ROT = { 1: [0, 0], 6: [0, 180], 2: [0, -90], 5: [0, 90], 3: [-90, 0], 4: [90, 0] };
  for (let v = 1; v <= 6; v++) {
    const f = document.createElement('div'); f.className = `face f${v}${v === 1 ? ' one' : ''}`;
    for (let i = 0; i < 9; i++) { const d = document.createElement('i'); if (PIPS[v].includes(i)) d.className = 'p'; f.appendChild(d); }
    cube.appendChild(f);
  }
  let spinX = 0, spinY = 0;
  function cubeTo(v, spin) {
    if (spin) { spinX += 360 * (1 + ((random() * 2) | 0)); spinY += 360 * (1 + ((random() * 2) | 0)); }
    const r = FACE_ROT[v];
    cube.style.transform = `rotateX(${spinX + r[0]}deg) rotateY(${spinY + r[1]}deg)`;
  }
  cubeTo(1, false);

  // ---------- HUD ----------
  function setStatus() {
    const st = $('#status'), seat = S.turnSeat, pl = S.bySeat[seat], mine = driver.controls(seat);
    document.documentElement.style.setProperty('--pc', COLORS[seat].c);
    const many = S.players.filter((p) => !p.bot && driver.controls(p.seat)).length > 1;
    let t = '';
    if (S.phase === 'over') t = 'Fim de jogo';
    else if (mine && S.phase === 'roll') t = many ? `${pl.name}: toque no dado` : 'Sua vez! Toque no dado';
    else if (mine && S.phase === 'move') t = 'Escolha uma peça';
    else if (mine) t = many ? `Vez de ${pl.name}` : 'Sua vez';
    else t = `Vez de ${pl.name}`;
    if (st.textContent !== t) { st.textContent = t; st.classList.remove('me'); if (mine) { void st.offsetWidth; st.classList.add('me'); } }
    else st.classList.toggle('me', mine);
    diceEl.classList.toggle('ready', mine && S.phase === 'roll');
  }

  // ---------- reprodução dos eventos da partida ----------
  let queue = [], pumping = false, gen = 0;
  const STALE = {};
  function enqueue(ev) { queue.push(ev); if (!pumping) pump(); }
  async function pump() {
    pumping = true;
    const my = gen;
    const ok = async (p) => { await p; if (my !== gen) throw STALE; };
    try {
      while (queue.length && my === gen) await play(queue.shift(), ok);
    } catch (e) { if (e !== STALE) console.error(e); }
    if (my === gen) pumping = false;
  }
  function resetQueue() { gen++; queue = []; pumping = false; }

  async function hop(P, to, ms, h, ok) {
    const x0 = P.x, y0 = P.y;
    await ok(tween(ms, (t) => { P.x = x0 + (to.x - x0) * t; P.y = y0 + (to.y - y0) * t; P.lift = sin(PI * t) * h; }));
    P.lift = 0; P.sq = 0.28;
  }

  async function play(ev, ok) {
    const col = ev.seat !== undefined ? COLORS[ev.seat] : null;
    switch (ev.t) {
      case 'turn': {
        const changed = S.turnSeat !== ev.seat;
        S.turnSeat = ev.seat; S.phase = 'roll'; S.movable = []; S.sent = false;
        S.turnMs = ev.turnMs || 0; S.deadline = S.turnMs ? performance.now() + S.turnMs : 0; lastTick = 0;
        diceEl.classList.remove('six');
        setStatus();
        const mine = driver.controls(ev.seat), y = yardC(ev.seat);
        if (ev.extra) floater(y.x, y.y - 1.2, ev.retry ? 'Tente de novo!' : 'Joga de novo!', col.d, 0.8);
        if (mine && (changed || ev.first)) { sfx.myTurn(); vibrate(35); } else if (changed) sfx.turn();
        await ok(wait(ev.first ? 500 : 220));
        break;
      }
      case 'roll': {
        S.phase = 'rolling'; S.sent = false; setStatus();
        sfx.dice(); cubeTo(ev.value, true);
        diceEl.classList.remove('land', 'six');
        await ok(wait(700));
        diceEl.classList.add('land'); sfx.diceLand(); vibrate(18);
        const y = yardC(ev.seat);
        floater(y.x, y.y - 0.2, String(ev.value), col.d, ev.value === 6 ? 1.9 : 1.4);
        if (ev.value === 6) { sfx.six(); diceEl.classList.add('six'); burst(y.x, y.y, col.c, 16, 7); }
        await ok(wait(220));
        if (ev.three) { sfx.nomove(); toast('Três 6 seguidos — perdeu a vez!', 1400); await ok(wait(850)); }
        else if (ev.none) { sfx.nomove(); if (driver.controls(ev.seat)) toast('Sem jogadas possíveis', 900); await ok(wait(600)); }
        else {
          S.dice = ev.value; S.movable = ev.movable;
          S.phase = driver.controls(ev.seat) && !C.isForced(S.pos[ev.seat], ev.movable) ? 'move' : 'wait';
          setStatus();
        }
        break;
      }
      case 'move': {
        S.phase = 'anim'; S.movable = []; S.sent = false; S.deadline = 0; setStatus();
        const P = vis[ev.seat][ev.piece];
        P.anim = true;
        if (ev.from === -1) {
          sfx.exit();
          await ok(hop(P, posOf(ev.seat, 0, ev.piece), 400, 1.1, ok));
          puff(P.x, P.y); burst(P.x, P.y, col.c, 8, 4);
        } else {
          for (let s = ev.from + 1; s <= ev.to; s++) {
            await ok(hop(P, posOf(ev.seat, s, ev.piece), 112, 0.5, ok));
            sfx.step(s - ev.from - 1);
            if (s < ev.to) puff(P.x, P.y);
          }
        }
        S.pos[ev.seat][ev.piece] = ev.to;
        if (ev.captures.length) {
          await ok(wait(80)); // hit-stop: a pausa que dá peso ao golpe
          shake = 0.4; sfx.capture(); vibrate([40, 30, 90]);
          floater(P.x, P.y - 0.6, 'CAPTUROU!', col.d, 1.05);
          const fly = ev.captures.map((c) => {
            const V = vis[c.seat][c.piece];
            burst(V.x, V.y, COLORS[c.seat].c, 22, 9); burst(V.x, V.y, '#fff', 8, 5);
            V.anim = true; S.pos[c.seat][c.piece] = -1;
            const to = posOf(c.seat, -1, c.piece), x0 = V.x, y0 = V.y;
            return tween(560, (t) => { V.x = x0 + (to.x - x0) * t; V.y = y0 + (to.y - y0) * t; V.lift = sin(PI * t) * 2.2; }, ease.inOut)
              .then(() => { V.lift = 0; V.sq = 0.3; V.anim = false; puff(V.x, V.y); });
          });
          setTimeout(() => sfx.whoosh(), 60);
          await ok(Promise.all(fly));
          await ok(wait(140));
        }
        if (ev.home) {
          sfx.home(); vibrate([30, 40, 30]);
          confetti(P.x, P.y, 46, 9);
          floater(P.x, P.y - 0.5, 'Chegou! 🏠', col.d, 1);
          await ok(wait(750));
        }
        P.anim = false;
        break;
      }
      case 'finish': {
        S.ranking.push(ev.seat);
        const y = yardC(ev.seat);
        confetti(0, 0, 90, 14); confetti(y.x, y.y, 40, 9);
        sfx.win(); vibrate([60, 40, 60, 40, 160]);
        toast(`${MEDALS[ev.place - 1]} ${S.bySeat[ev.seat].name} completou!`, 2200);
        await ok(wait(1300));
        break;
      }
      case 'over': {
        S.phase = 'over'; S.ranking = ev.ranking; S.deadline = 0; setStatus();
        await ok(wait(500));
        showResults();
        break;
      }
    }
  }

  // ---------- início / fim de partida ----------
  function beginGame(snap) {
    resetQueue();
    parts.length = 0; floats.length = 0;
    const gm = snap.game;
    S = {
      seats: gm.seats, n: gm.n, pos: gm.pos, players: snap.players, bySeat: {}, ranking: gm.ranking.slice(),
      turnSeat: gm.seats[gm.turn], phase: 'wait', movable: [], dice: gm.dice || 1, deadline: 0, turnMs: 0, sent: false,
    };
    for (const p of snap.players) S.bySeat[p.seat] = p;
    rot = PI / 3 * (1 - driver.mySeat);
    vis = {};
    for (const seat of S.seats) vis[seat] = S.pos[seat].map((st, i) => { const p = posOf(seat, st, i); return { x: p.x, y: p.y, tx: p.x, ty: p.y, lift: 0, sq: 0, sc: 1, tsc: 1, anim: false }; });
    if (gm.phase === 'over') S.phase = 'over';
    else if (gm.phase === 'roll') S.phase = 'roll';
    else { S.movable = gm.movable; S.phase = driver.controls(S.turnSeat) && !C.isForced(S.pos[S.turnSeat], gm.movable) ? 'move' : 'wait'; }
    cubeTo(S.dice, false);
    $('#results').hidden = true;
    $('#btnEmote').hidden = !driver.online; $('#emotes').hidden = true;
    show('game'); resize(); renderStatic(); setStatus();
    if (S.phase === 'over') showResults();
  }
  function endGame() {
    resetQueue();
    if (driver && driver.stop) driver.stop();
    driver = null; S = null;
    $('#results').hidden = true;
  }

  function startLocal(cfg) {
    lastLocal = cfg;
    const lay = C.LAYOUTS[cfg.players.length];
    const players = cfg.players.map((p, i) => ({ ...p, seat: lay[i] }));
    const eng = new C.Engine({ players: players.map((p) => ({ seat: p.seat, bot: p.bot })), pieces: cfg.pieces, turnMs: 0, emit: enqueue });
    const firstHuman = players.find((p) => !p.bot);
    driver = {
      online: false, mySeat: (firstHuman || players[0]).seat,
      controls: (seat) => !S.bySeat[seat].bot,
      send: (a) => eng.act(eng.game.seat, a),
      stop: () => eng.stop(),
    };
    beginGame({ game: eng.game.snapshot(), players });
    eng.start();
  }

  function showResults() {
    const ol = $('#rank'); ol.textContent = '';
    S.ranking.forEach((seat, i) => {
      const li = document.createElement('li'); li.style.animationDelay = i * 0.12 + 's';
      const md = document.createElement('span'); md.className = 'md'; md.textContent = MEDALS[i];
      const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = COLORS[seat].c;
      const nm = document.createElement('span'); nm.textContent = S.bySeat[seat].name + (S.bySeat[seat].bot ? ' 🤖' : '');
      li.append(md, dot, nm); ol.appendChild(li);
    });
    const host = !driver.online || (net && net.lobby && net.lobby.hostId === net.pid);
    $('#btnAgain').hidden = !host; $('#resWait').hidden = host;
    $('#results').hidden = false;
    confetti(0, -4, 120, 16);
  }

  // ---------- entrada ----------
  function tryRoll() {
    if (!S || !driver || S.phase !== 'roll' || S.sent || !driver.controls(S.turnSeat)) return;
    S.sent = true; sfx.click(); vibrate(12);
    const s0 = S; setTimeout(() => { if (S === s0 && S.phase === 'roll') S.sent = false; }, 2500);
    driver.send({ t: 'roll' });
  }
  diceEl.addEventListener('click', tryRoll);
  window.addEventListener('keydown', (e) => {
    if ((e.code === 'Space' || e.code === 'Enter') && $('#game').classList.contains('active') && !e.target.matches('input')) { e.preventDefault(); tryRoll(); }
  });
  cv.addEventListener('pointerdown', (e) => {
    sfx.unlock();
    if (!S || S.phase !== 'move' || S.sent || !driver.controls(S.turnSeat)) return;
    const r = cv.getBoundingClientRect(), ux = (e.clientX - r.left - CX) / U, uy = (e.clientY - r.top - CY) / U;
    const seat = S.turnSeat;
    let best = -1, bd = 1.1;
    for (const i of S.movable) {
      const P = vis[seat][i], st = S.pos[seat][i], t = posOf(seat, st < 0 ? 0 : st + S.dice, i);
      const d = min(Math.hypot(P.x - ux, P.y - uy), Math.hypot(t.x - ux, t.y - uy) + 0.15);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) return;
    S.sent = true; S.phase = 'wait'; sfx.click(); vibrate(12);
    vis[seat][best].sq = -0.2;
    const s0 = S; setTimeout(() => { if (S === s0 && S.sent && S.phase === 'wait' && S.movable.length) { S.sent = false; S.phase = 'move'; } }, 2500);
    driver.send({ t: 'move', piece: best });
  });
  document.addEventListener('pointerdown', () => sfx.unlock(), { once: true });

  function syncToggles() {
    $('#btnSound').textContent = soundOn ? '🔊' : '🔇'; $('#btnSound').classList.toggle('off', !soundOn);
    $('#btnVib').classList.toggle('off', !vibOn);
  }
  $('#btnSound').onclick = () => { soundOn = !soundOn; store.set('ludo.sound', soundOn ? '1' : '0'); syncToggles(); sfx.click(); };
  $('#btnVib').onclick = () => { vibOn = !vibOn; store.set('ludo.vib', vibOn ? '1' : '0'); syncToggles(); vibrate(40); sfx.click(); };
  syncToggles();

  let exitArm = 0;
  $('#btnExit').onclick = () => {
    if (S && S.phase !== 'over' && Date.now() - exitArm > 3000) { exitArm = Date.now(); toast('Toque de novo para sair da partida', 2500); return; }
    leaveAll();
  };
  function leaveAll() {
    if (net) netLeave(); else { endGame(); show('menu'); }
  }
  $('#btnResExit').onclick = leaveAll;
  $('#btnAgain').onclick = () => {
    sfx.click();
    if (driver && driver.online) netSend({ t: 'rematch' });
    else { endGame(); startLocal(lastLocal); }
  };

  // reações
  EMOTES.forEach((e) => {
    const b = document.createElement('button'); b.textContent = e;
    b.onclick = () => { netSend({ t: 'emote', e }); $('#emotes').hidden = true; };
    $('#emotes').appendChild(b);
  });
  $('#btnEmote').onclick = () => { $('#emotes').hidden = !$('#emotes').hidden; sfx.click(); };

  // ---------- menu / config local ----------
  const inName = $('#inName');
  inName.value = store.get('ludo.name', '');
  inName.addEventListener('input', () => store.set('ludo.name', inName.value));
  const myName = () => inName.value.trim().slice(0, 12) || 'Jogador';
  const menuErr = (m) => { $('#menuErr').textContent = m || ''; };

  let slots = ['human', 'bot', 'bot', 'bot', 'bot', 'bot'], localPieces = 2;
  function renderSlots() {
    const ul = $('#slots'); ul.textContent = '';
    let h = 0, b = 0;
    slots.forEach((kind, i) => {
      const li = document.createElement('li'); li.className = 'tap' + (kind === 'off' ? ' empty' : ''); li.tabIndex = 0;
      const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = kind === 'off' ? '#555' : COLORS[i].c;
      const nm = document.createElement('span'); nm.className = 'nm';
      nm.textContent = kind === 'human' ? (h++ === 0 ? myName() : 'Jogador ' + h) : kind === 'bot' ? BOT_NAMES[b++] : 'Vazio';
      const tag = document.createElement('span'); tag.className = 'tag' + (kind === 'human' ? ' you' : '');
      tag.textContent = kind === 'human' ? 'Pessoa' : kind === 'bot' ? 'Bot 🤖' : '+';
      li.append(dot, nm, tag);
      const cyc = () => { slots[i] = kind === 'human' ? 'bot' : kind === 'bot' ? 'off' : 'human'; sfx.click(); renderSlots(); };
      li.onclick = cyc; li.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cyc(); } };
      ul.appendChild(li);
    });
    $('#btnStartLocal').disabled = slots.filter((s) => s !== 'off').length < 2;
  }
  $('#btnLocal').onclick = () => { sfx.click(); renderSlots(); show('setup'); };
  $('#btnStartLocal').onclick = () => {
    let h = 0, b = 0;
    const players = slots.filter((s) => s !== 'off').map((kind) => (kind === 'human' ? { name: h++ === 0 ? myName() : 'Jogador ' + h, bot: false } : { name: BOT_NAMES[b++], bot: true }));
    sfx.join(); startLocal({ players, pieces: localPieces });
  };
  function seg(id, cb) {
    $$(`#${id} button`).forEach((b) => { b.onclick = () => { sfx.click(); cb(+b.dataset.n); }; });
  }
  const segSet = (id, n) => $$(`#${id} button`).forEach((b) => b.classList.toggle('on', +b.dataset.n === n));
  seg('segPiecesLocal', (n) => { localPieces = n; segSet('segPiecesLocal', n); });
  $$('[data-back]').forEach((b) => { b.onclick = () => { sfx.click(); show('menu'); }; });
  $('#btnRules').onclick = () => { $('#rules').hidden = false; sfx.click(); };
  $$('[data-close]').forEach((b) => { b.onclick = () => { b.closest('.modal').hidden = true; sfx.click(); }; });

  // ---------- online ----------
  let net = null;
  async function api(path, bodyObj) {
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(bodyObj) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Não foi possível conectar.');
    return j;
  }
  function netSend(a) {
    if (!net) return;
    api('/api/act', { room: net.room, pid: net.pid, token: net.token, a }).catch(() => {});
  }
  function connect(sess) {
    net = { ...sess, lobby: null, es: null, count: 0 };
    store.set('ludo.sess', JSON.stringify(sess));
    const es = new EventSource(`/api/events?room=${sess.room}&pid=${sess.pid}&token=${sess.token}`);
    net.es = es;
    es.onopen = () => { $('#reconn').hidden = true; };
    es.onmessage = (e) => { if (net && net.es === es) onNet(JSON.parse(e.data)); };
    es.onerror = () => {
      if (!net || net.es !== es) return;
      if (es.readyState === 2) { netDrop(); menuErr('A sala não existe mais.'); } else $('#reconn').hidden = false;
    };
  }
  function netDrop() {
    if (net && net.es) net.es.close();
    net = null; store.del('ludo.sess');
    $('#reconn').hidden = true;
    endGame(); show('menu');
  }
  function netLeave() { netSend({ t: 'leave' }); netDrop(); }

  function startOnline(snap) {
    if (driver) endGame();
    const me = snap.players.find((p) => p.id === net.pid);
    driver = { online: true, mySeat: me ? me.seat : snap.players[0].seat, controls: (seat) => !!me && seat === me.seat, send: netSend, stop() {} };
    beginGame(snap);
  }
  function onNet(m) {
    if (m.k === 'lobby') {
      const before = net.lobby ? net.lobby.players.length : 0;
      net.lobby = m.lobby;
      if (!m.lobby.started) {
        if (driver) endGame();
        renderLobby(m.lobby.players.length > before);
        if (!$('#lobby').classList.contains('active')) show('lobby');
      }
    } else if (m.k === 'start' || m.k === 'sync') {
      net.lobby = m.lobby; if (m.k === 'start') sfx.join();
      startOnline(m.snap);
    } else if (m.k === 'ev') {
      if (S) enqueue(m.ev);
    } else if (m.k === 'emote') {
      if (S && S.bySeat[m.seat] && EMOTES.includes(m.e)) { const y = yardC(m.seat); floater(y.x, y.y - 0.6, m.e, '#fff', 2.4); sfx.emote(); }
    }
  }
  function renderLobby(joined) {
    const L = net.lobby, host = L.hostId === net.pid;
    $('#roomCode').textContent = L.code;
    const ul = $('#lobbySlots'); ul.textContent = '';
    for (let i = 0; i < 6; i++) {
      const p = L.players[i], li = document.createElement('li');
      const dot = document.createElement('span'); dot.className = 'dot';
      const nm = document.createElement('span'); nm.className = 'nm';
      if (!p) { li.className = 'empty'; dot.style.background = '#555'; nm.textContent = 'Aguardando jogador…'; li.append(dot, nm); }
      else {
        if (joined && i === L.players.length - 1) li.className = 'in';
        dot.style.background = COLORS[p.seat].c; nm.textContent = p.name;
        const tag = document.createElement('span');
        tag.className = 'tag' + (p.id === net.pid ? ' you' : '');
        tag.textContent = p.id === net.pid ? 'Você' : p.bot ? 'Bot 🤖' : p.id === L.hostId ? 'Anfitrião' : p.online ? 'Online' : 'Caiu…';
        li.append(dot, nm, tag);
        if (host && p.bot) {
          const x = document.createElement('button'); x.className = 'x'; x.textContent = '✕'; x.setAttribute('aria-label', 'Remover bot');
          x.onclick = () => { sfx.click(); netSend({ t: 'rmBot', id: p.id }); };
          li.appendChild(x);
        }
      }
      ul.appendChild(li);
    }
    if (joined) sfx.join();
    $('#hostTools').hidden = !host; $('#lobbyWait').hidden = host;
    segSet('segPiecesNet', L.pieces);
    $('#btnStartNet').disabled = L.players.length < 2;
    $('#btnStartNet').textContent = L.players.length < 2 ? 'Faltam jogadores' : `Começar (${L.players.length})`;
    $('#btnAddBot').disabled = L.players.length >= 6;
  }
  seg('segPiecesNet', (n) => netSend({ t: 'pieces', n }));
  $('#btnAddBot').onclick = () => { sfx.click(); netSend({ t: 'addBot' }); };
  $('#btnStartNet').onclick = () => { sfx.click(); netSend({ t: 'start' }); };
  $('#btnLeaveLobby').onclick = () => { sfx.click(); netLeave(); };
  $('#btnCopy').onclick = async () => {
    const link = `${location.origin}${location.pathname}?sala=${net.lobby.code}`;
    sfx.click();
    try {
      if (navigator.share && matchMedia('(pointer:coarse)').matches) await navigator.share({ title: 'Ludo 6', text: 'Vem jogar Ludo comigo!', url: link });
      else { await navigator.clipboard.writeText(link); $('#btnCopy').textContent = '✅ Link copiado!'; setTimeout(() => { $('#btnCopy').textContent = '🔗 Copiar convite'; }, 1800); }
    } catch (e) { prompt('Copie o link do convite:', link); }
  };
  $('#btnCreate').onclick = async () => {
    sfx.click(); menuErr('');
    try { connect(await api('/api/create', { name: myName() })); } catch (e) { menuErr(e.message); }
  };
  async function join() {
    sfx.click(); menuErr('');
    const code = $('#inCode').value.trim().toUpperCase();
    if (code.length !== 4) return menuErr('Digite o código de 4 letras da sala.');
    try { connect(await api('/api/join', { room: code, name: myName() })); } catch (e) { menuErr(e.message); }
  }
  $('#btnJoin').onclick = join;
  $('#inCode').addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });

  // inicialização: detecta servidor, convite por link e sessão anterior
  (async () => {
    let online = false;
    try { online = location.protocol.startsWith('http') && (await fetch('/api/ping')).ok; } catch (e) { /* offline */ }
    if (!online) {
      $('#netHint').hidden = false;
      $('#btnCreate').disabled = true; $('#btnJoin').disabled = true; $('#inCode').disabled = true;
      return;
    }
    const code = (new URLSearchParams(location.search).get('sala') || '').toUpperCase().slice(0, 4);
    let sess = null;
    try { sess = JSON.parse(store.get('ludo.sess', 'null')); } catch (e) { /* */ }
    if (sess && sess.room && (!code || code === sess.room)) connect(sess);
    else if (code) { $('#inCode').value = code; (inName.value ? $('#btnJoin') : inName).focus(); }
  })();
})();
