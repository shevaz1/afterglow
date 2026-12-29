/* 규칙 검증: node test.js */
const E = require('./engine.js');
const assert = require('assert');
const show = p => p.map(a => (a.t === 'move' ? '' : a.t + ':') + a.to).join(' ');

// 방 1: 능력 없이 풀린다
const r1 = E.solve(E.init(0, null));
assert(r1, '방 1은 풀려야 한다'); console.log('방 1:', r1.length, '동작 /', show(r1));

// 방 2: 능력이 없으면 못 푼다, 능력 하나씩으로는 풀린다
assert.strictEqual(E.solve(E.init(1, null)), null, '방 2는 능력 없이 풀리면 안 된다');
console.log('방 2 능력 없음: 풀이 없음');
for (const ab of ['glow', 'split', 'decoy']) {
  const p = E.solve(E.init(1, ab));
  assert(p, ab + ' 로 방 2가 풀려야 한다'); console.log('방 2', ab + ':', p.length, '동작 /', show(p));
}

// 막혀야 하는 행동들
const run = (s, list) => list.reduce((st, a) => { const r = E.act(st, a); assert(r.ok, JSON.stringify(a) + ' ' + r.why); return r.state; }, s);
const why = (s, a) => { const r = E.act(s, a); assert(!r.ok, '막혀야 한다: ' + JSON.stringify(a)); return r.why; };
let s = E.init(0, null);
assert.strictEqual(why(s, { t: 'move', to: 'X' }), 'dark');                       // 빛 없는 다리
s = run(s, [{ t: 'light', to: 'B' }, { t: 'move', to: 'X' }]);
assert.strictEqual(why(s, { t: 'light', to: 'C' }), 'onbridge');                  // 다리 위에서 빛 옮기기
s = run(s, [{ t: 'move', to: 'P' }]);
assert.strictEqual(why(s, { t: 'move', to: 'K' }), 'unseen');                     // 아직 안 드러난 바닥
s = run(s, [{ t: 'light', to: 'C' }]);
assert.strictEqual(why(s, { t: 'move', to: 'X' }), 'dark');                       // 빛이 떠난 다리
s = run(s, [{ t: 'light', to: 'B' }, { t: 'light', to: 'C' }, { t: 'move', to: 'K' }, { t: 'move', to: 'E' }]);
assert(s.won && s.shard);
s = E.init(1, 'glow');
s = run(s, [{ t: 'light', to: 'B' }, { t: 'move', to: 'X' }, { t: 'move', to: 'Y' }]);
assert.strictEqual(why(s, { t: 'move', to: 'P' }), 'guard');                      // 그림자가 막음
s = run(E.init(1, 'glow'), [{ t: 'light', to: 'B' }, { t: 'light', to: 'C' }, { t: 'move', to: 'X' }, { t: 'move', to: 'S' }]);
assert.strictEqual(why(s, { t: 'move', to: 'X' }), 'fade');                       // 잔광이 다 되는 걸음
s = run(E.init(1, 'glow'), [{ t: 'light', to: 'B' }, { t: 'light', to: 'C' }, { t: 'move', to: 'X' }, { t: 'move', to: 'Y' }, { t: 'move', to: 'P' }]);
assert.strictEqual(why(s, { t: 'light', to: 'A' }), 'guardback');                 // 그림자가 돌아올 자리에 서 있음
s = run(E.init(1, 'split'), [{ t: 'light', to: 'B' }, { t: 'split', to: 'C' }]);
assert.strictEqual(why(s, { t: 'split', to: 'A' }), 'used');                      // 방당 한 번
assert.strictEqual(why(E.init(1, 'glow'), { t: 'decoy', to: 'C' }), 'noability');
// 미끼는 길을 밝히지 않는다
s = run(E.init(1, 'decoy'), [{ t: 'decoy', to: 'B' }]);
assert.strictEqual(why(s, { t: 'move', to: 'X' }), 'dark');
// 걷기 경로
s = run(E.init(1, 'split'), [{ t: 'light', to: 'B' }, { t: 'split', to: 'C' }]);
assert.deepStrictEqual(E.walkPath(s, 'E'), ['X', 'Y', 'P', 'E']);
console.log('전부 통과');
