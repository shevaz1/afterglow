/* 잔광의 심연 — 규칙 엔진. 화면과 무관한 순수 함수만 둔다 (node 검증과 브라우저가 같이 쓴다).
   설계: ../../afterglow-game-design-v1.md (Dot). 판정은 좌표 거리가 아니라 룬별 목록(bridges, reveals)이 기준이다. */
(function (root) {
  const ROOMS = [
    {
      name: '깨어난 빛',
      nodes: {
        S: { x: 2, y: 6 }, X: { x: 2, y: 5, bridge: true }, P: { x: 2, y: 4 },
        K: { x: 3, y: 4, hidden: true }, E: { x: 4, y: 4, hidden: true, exit: true },
      },
      edges: [['S', 'X'], ['X', 'P'], ['P', 'K'], ['K', 'E']],
      sockets: {
        A: { x: 1, y: 6, bridges: [], reveals: [] },
        B: { x: 1, y: 5, bridges: ['X'], reveals: [] },
        C: { x: 3, y: 3, bridges: [], reveals: ['K', 'E'] },
      },
      start: 'S', light: 'A', shard: 'K',
    },
    {
      name: '문을 지키는 그림자',
      nodes: {
        S: { x: 2, y: 6 }, X: { x: 2, y: 5, bridge: true }, Y: { x: 2, y: 4, bridge: true },
        P: { x: 2, y: 3 }, E: { x: 3, y: 3, exit: true },
      },
      edges: [['S', 'X'], ['X', 'Y'], ['Y', 'P'], ['P', 'E']],
      sockets: {
        A: { x: 1, y: 6, bridges: [], reveals: [] },
        B: { x: 1, y: 4.5, bridges: ['X', 'Y'], reveals: [] },
        C: { x: 4, y: 2, bridges: [], reveals: [] },
      },
      start: 'S', light: 'A',
      guard: { home: 'P', lure: 'C', path: [[2, 3], [2, 2], [3.85, 1.75]] },
    },
  ];
  const GLOW_STEPS = 3;

  function init(ri, ability) {
    const r = ROOMS[ri];
    return { room: ri, ability: ability || null, at: r.start, light: r.light, fixed: null, decoy: null,
      glow: 0, glowSock: null, used: false, shard: false, seen: [], won: false };
  }
  const clone = s => Object.assign({}, s, { seen: s.seen.slice() });
  function neighbors(r, n) { return r.edges.filter(e => e.includes(n)).map(e => e[0] === n ? e[1] : e[0]); }
  /* 그 칸이 지금 밟을 수 있는 상태인가 */
  function solid(s, n) {
    const r = ROOMS[s.room], node = r.nodes[n];
    if (node.bridge) {
      if ([s.light, s.fixed].some(k => k && r.sockets[k].bridges.includes(n))) return true;
      return s.glow > 0 && !!s.glowSock && r.sockets[s.glowSock].bridges.includes(n);
    }
    return !node.hidden || s.seen.includes(n);
  }
  function guardAway(s) {
    const g = ROOMS[s.room].guard; if (!g) return true;
    return s.light === g.lure || s.fixed === g.lure || s.decoy === g.lure;
  }
  function reveal(s, sock) { ROOMS[s.room].sockets[sock].reveals.forEach(n => { if (!s.seen.includes(n)) s.seen.push(n); }); }
  const no = why => ({ ok: false, why });

  /* 행동: {t:'move',to:칸} | {t:'light',to:룬} | {t:'split',to:룬} | {t:'decoy',to:룬} */
  function act(s, a) {
    const r = ROOMS[s.room];
    if (s.won) return no('won');
    const n = clone(s);
    if (a.t === 'move') {
      if (!neighbors(r, s.at).includes(a.to)) return no('far');
      const node = r.nodes[a.to];
      if (n.glow > 0) { n.glow--; if (!n.glow) n.glowSock = null; }
      if (!solid(n, a.to)) return no(node.bridge ? (solid(s, a.to) ? 'fade' : 'dark') : 'unseen');
      if (r.guard && !guardAway(s) && a.to === r.guard.home) return no('guard');
      if (node.exit && r.shard && !s.shard) return no('door');
      n.at = a.to;
      if (r.shard === a.to) n.shard = true;
      if (node.exit) n.won = true;
      return { ok: true, state: n };
    }
    if (!r.sockets[a.to]) return no('far');
    if (r.nodes[s.at].bridge) return no('onbridge');
    if (a.t === 'light') {
      if (a.to === s.light || a.to === s.fixed) return no('same');
      if (s.ability === 'glow' && !s.used && r.sockets[s.light].bridges.length) { n.glow = GLOW_STEPS; n.glowSock = s.light; n.used = true; }
      n.light = a.to;
    } else if (a.t === 'split') {
      if (s.ability !== 'split') return no('noability');
      if (s.used) return no('used');
      if (a.to === s.light) return no('same');
      n.fixed = s.light; n.light = a.to; n.used = true;
    } else if (a.t === 'decoy') {
      if (s.ability !== 'decoy') return no('noability');
      if (s.used) return no('used');
      n.decoy = a.to; n.used = true;
    } else return no('far');
    reveal(n, n.light);
    if (r.guard && !guardAway(n) && n.at === r.guard.home) return no('guardback');
    return { ok: true, state: n };
  }
  function actions(s) {
    const r = ROOMS[s.room], out = [];
    neighbors(r, s.at).forEach(to => out.push({ t: 'move', to }));
    Object.keys(r.sockets).forEach(to => { out.push({ t: 'light', to }); out.push({ t: 'split', to }); out.push({ t: 'decoy', to }); });
    return out;
  }
  const key = s => [s.at, s.light, s.fixed, s.decoy, s.glow, s.glowSock, s.used, s.shard, s.seen.slice().sort().join('')].join('|');
  /* 너비 우선 탐색. 최소 행동 수와 그 풀이를 돌려준다. 못 풀면 null */
  function solve(start) {
    const seen = new Set([key(start)]); let q = [[start, []]];
    while (q.length) {
      const next = [];
      for (const [s, path] of q) for (const a of actions(s)) {
        const res = act(s, a); if (!res.ok) continue;
        const p = path.concat([a]);
        if (res.state.won) return p;
        const k = key(res.state); if (seen.has(k)) continue;
        seen.add(k); next.push([res.state, p]);
      }
      q = next;
    }
    return null;
  }
  /* 걸어서 갈 수 있는 가장 짧은 길 (빛은 안 건드린다). 없으면 null */
  function walkPath(s, target) {
    const seen = new Set([s.at + s.glow]); let q = [[s, []]];
    while (q.length) {
      const next = [];
      for (const [st, path] of q) for (const to of neighbors(ROOMS[st.room], st.at)) {
        const res = act(st, { t: 'move', to }); if (!res.ok) continue;
        const p = path.concat([to]);
        if (to === target) return p;
        if (res.state.won) continue;
        const k = to + res.state.glow; if (seen.has(k)) continue;
        seen.add(k); next.push([res.state, p]);
      }
      q = next;
    }
    return null;
  }
  const api = { ROOMS, GLOW_STEPS, init, act, solid, guardAway, neighbors, solve, walkPath };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(typeof window !== 'undefined' ? window : globalThis);
