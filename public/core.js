/* Ludo 6 — regras e motor de partida (usado pelo navegador e pelo servidor) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LudoCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const PER = 13;        // casas de pista por braço
  const TRACK = 78;      // 6 braços x 13
  const LAST = 76;       // último passo na pista (ponta do próprio braço)
  const HOME = 82;       // 77..81 = reta final, 82 = centro
  const START_I = 8;     // índice da casa de saída dentro do braço
  const LAYOUTS = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5] };

  const gidx = (seat, step) => (seat * PER + START_I + step) % TRACK;
  const isSafe = (g) => { const i = g % PER; return i === START_I || i === 3; };
  const isForced = (posArr, movable) =>
    movable.length === 1 || (movable.length > 1 && movable.every((i) => posArr[i] === posArr[movable[0]]));

  class Game {
    constructor(o) {
      this.seats = o.seats.slice().sort((a, b) => a - b);
      this.n = o.pieces || 4;
      this.rng = o.rng || Math.random;
      this.pos = {};
      for (const s of this.seats) { this.pos[s] = Array(this.n).fill(-1); this.pos[s][0] = 0; } // uma peça já começa em jogo
      this.turn = 0; this.phase = 'roll'; this.dice = 0;
      this.sixes = 0; this.tries = 0; this.ranking = []; this.movable = [];
    }
    get seat() { return this.seats[this.turn]; }
    targetOf(seat, i, dice) {
      const p = this.pos[seat][i];
      if (p === HOME) return -1;
      if (p === -1) return dice === 6 ? 0 : -1;
      return p + dice <= HOME ? p + dice : -1;
    }
    calcMovable(seat, dice) {
      const out = [];
      for (let i = 0; i < this.n; i++) if (this.targetOf(seat, i, dice) >= 0) out.push(i);
      return out;
    }
    _next(evs, extra, retry) {
      const seat = this.seat;
      this.movable = [];
      if (extra && !this.ranking.includes(seat)) {
        this.phase = 'roll';
        evs.push({ t: 'turn', seat, extra: true, retry: !!retry });
        return;
      }
      this.sixes = 0; this.tries = 0;
      do { this.turn = (this.turn + 1) % this.seats.length; } while (this.ranking.includes(this.seat));
      this.phase = 'roll';
      evs.push({ t: 'turn', seat: this.seat });
    }
    roll(seat) {
      if (this.phase !== 'roll' || seat !== this.seat) return null;
      const v = 1 + Math.floor(this.rng() * 6);
      this.dice = v;
      const evs = [];
      if (v === 6) this.sixes++;
      if (this.sixes === 3) {
        evs.push({ t: 'roll', seat, value: v, movable: [], three: true });
        this._next(evs, false);
        return evs;
      }
      const allIdle = this.pos[seat].every((p) => p === -1 || p === HOME);
      const mv = this.calcMovable(seat, v);
      if (!mv.length) {
        evs.push({ t: 'roll', seat, value: v, movable: [], none: true });
        if (allIdle && v !== 6 && this.tries < 2) { this.tries++; this._next(evs, true, true); }
        else this._next(evs, v === 6);
        return evs;
      }
      this.tries = 0;
      this.movable = mv; this.phase = 'move';
      evs.push({ t: 'roll', seat, value: v, movable: mv.slice() });
      return evs;
    }
    move(seat, i) {
      if (this.phase !== 'move' || seat !== this.seat || !this.movable.includes(i)) return null;
      const from = this.pos[seat][i], to = this.targetOf(seat, i, this.dice);
      this.pos[seat][i] = to;
      const captures = [];
      if (to <= LAST) {
        const cell = gidx(seat, to);
        if (!isSafe(cell)) {
          for (const o of this.seats) {
            if (o === seat) continue;
            this.pos[o].forEach((p, j) => {
              if (p >= 0 && p <= LAST && gidx(o, p) === cell) { this.pos[o][j] = -1; captures.push({ seat: o, piece: j, from: p }); }
            });
          }
        }
      }
      const home = to === HOME;
      const evs = [{ t: 'move', seat, piece: i, from, to, captures, home }];
      if (this.pos[seat].every((p) => p === HOME)) {
        // a partida termina no primeiro vencedor; os demais são ordenados pelo progresso
        const prog = (s) => this.pos[s].reduce((a, p) => a + Math.max(0, p), 0);
        const rest = this.seats.filter((s) => s !== seat).sort((a, b) => prog(b) - prog(a));
        this.ranking = [seat, ...rest];
        this.phase = 'over'; this.movable = [];
        evs.push({ t: 'finish', seat, place: 1 });
        evs.push({ t: 'over', ranking: this.ranking.slice() });
        return evs;
      }
      this._next(evs, this.dice === 6 || captures.length > 0 || home);
      return evs;
    }
    snapshot() {
      return {
        seats: this.seats.slice(), n: this.n, pos: JSON.parse(JSON.stringify(this.pos)), turn: this.turn,
        phase: this.phase, dice: this.dice, ranking: this.ranking.slice(), movable: this.movable.slice(),
      };
    }
  }

  // ---------- IA simples ----------
  function threat(g, seat, cell) {
    let n = 0;
    for (const o of g.seats) {
      if (o === seat) continue;
      for (const p of g.pos[o]) {
        if (p < 0 || p > LAST) continue;
        const d = (cell - gidx(o, p) + TRACK) % TRACK;
        if (d >= 1 && d <= 6 && p + d <= LAST) n++;
      }
    }
    return n;
  }
  function chooseMove(g, seat) {
    let best = g.movable[0], bs = -1e9;
    for (const i of g.movable) {
      const from = g.pos[seat][i], to = g.targetOf(seat, i, g.dice);
      let s = Math.random() * 4 + to * 0.15;
      if (to === HOME) s += 45; else if (to > LAST) s += 12;
      if (from === -1) s += 28;
      if (to <= LAST) {
        const cell = gidx(seat, to);
        if (isSafe(cell)) s += 14;
        else {
          for (const o of g.seats) if (o !== seat) for (const p of g.pos[o]) if (p >= 0 && p <= LAST && gidx(o, p) === cell) s += 50 + p * 0.4;
          s -= threat(g, seat, cell) * 9;
        }
      }
      if (from >= 0 && from <= LAST && !isSafe(gidx(seat, from))) s += threat(g, seat, gidx(seat, from)) * 7;
      if (s > bs) { bs = s; best = i; }
    }
    return best;
  }

  // duração estimada das animações no cliente (ms) — dita o ritmo da partida
  function dur(e) {
    if (e.t === 'roll') return 950 + (e.three ? 900 : 0) + (e.none ? 650 : 0);
    if (e.t === 'move') return (e.from === -1 ? 520 : (e.to - e.from) * 125 + 200) + e.captures.length * 800 + (e.home ? 900 : 0);
    if (e.t === 'finish') return 1400;
    if (e.t === 'turn') return 300;
    return 0;
  }

  // ---------- Motor: ritmo, bots, jogada automática, tempo de turno ----------
  class Engine {
    constructor(o) {
      this.players = o.players; this.emit = o.emit; this.turnMs = o.turnMs || 0;
      this.game = new Game({ seats: o.players.map((p) => p.seat), pieces: o.pieces });
      this.timer = null; this.busyUntil = 0; this.dead = false;
    }
    start() {
      this.emit({ t: 'turn', seat: this.game.seat, turnMs: this.turnMs, first: true });
      this.busyUntil = Date.now() + 900;
      this._arm();
    }
    stop() { this.dead = true; clearTimeout(this.timer); }
    _pl(seat) { return this.players.find((p) => p.seat === seat); }
    _apply(evs) {
      let d = 0;
      for (const e of evs) { if (e.t === 'turn') e.turnMs = this.turnMs; d += dur(e); this.emit(e); }
      this.busyUntil = Date.now() + d;
      this._arm();
    }
    _arm() {
      clearTimeout(this.timer);
      const g = this.game;
      if (this.dead || g.phase === 'over') return;
      const seat = g.seat, pl = this._pl(seat);
      const wait = Math.max(0, this.busyUntil - Date.now());
      const forced = g.phase === 'move' && isForced(g.pos[seat], g.movable);
      let delay;
      if (forced) delay = wait + 220;
      else if (pl.bot || pl.away) delay = wait + (g.phase === 'roll' ? 450 : 500);
      else if (this.turnMs) delay = wait + this.turnMs + 1500;
      else return;
      this.timer = setTimeout(() => this._auto(), delay);
    }
    _auto() {
      const g = this.game, seat = g.seat;
      if (this.dead || g.phase === 'over') return;
      const evs = g.phase === 'roll' ? g.roll(seat) : g.move(seat, chooseMove(g, seat));
      if (evs) this._apply(evs);
    }
    act(seat, a) {
      const g = this.game;
      if (this.dead || !a || seat !== g.seat) return false;
      const evs = a.t === 'roll' ? g.roll(seat) : a.t === 'move' ? g.move(seat, a.piece | 0) : null;
      if (!evs) return false;
      this._apply(evs);
      return true;
    }
    setAway(seat, v) {
      const pl = this._pl(seat);
      if (!pl || !!pl.away === !!v) return;
      pl.away = !!v;
      if (this.game.seat === seat) this._arm();
    }
  }

  return { PER, TRACK, LAST, HOME, START_I, LAYOUTS, gidx, isSafe, isForced, Game, Engine, chooseMove };
});
