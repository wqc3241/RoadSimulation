import test from 'node:test';
import assert from 'node:assert/strict';
import {plan, Study} from '../src/study.js';
import {routes} from '../src/routes.js';

for (const route of routes) {
  test(route.id + ' stations clear junctions and allow a full response window', () => {
    const signs = plan(route, 'mixed', 'P001');
    const mps = route.speed * 0.44704;
    assert.equal(signs.length, 6);
    assert.ok(Math.abs(signs[0].onset / mps - 4) < .5);
    for (const [i, sign] of signs.entries()) {
      assert.equal(sign.s - sign.onset, route.id === 'urban' ? 70 : 120);
      assert.ok(sign.s < route.length);
      assert.ok(((signs[i + 1]?.onset ?? route.length) - sign.onset) / mps > 5);
      for (const c of route.crossings) {
        assert.ok(Math.abs(c.s - sign.s) > 16 + c.width / 2, c.name);
      }
    }
  });

  test(route.id + ' limits are balanced and consecutive ID pairs swap conditions', () => {
    const expected = route.id === 'urban' ? [20,25,30] : [55,60,65];
    const sequences = new Set();
    for (let n = 1; n <= 199; n += 2) {
      const id = 'P' + String(n).padStart(3, '0');
      const pair = 'P' + String(n+1).padStart(3, '0');
      const a = plan(route, 'mixed', id);
      const b = plan(route, 'mixed', pair);
      assert.deepEqual(a, plan(route, 'mixed', id));
      sequences.add(a.map(s => s.type).join('/'));
      for (const type of ['led', 'static']) {
        assert.deepEqual(a.filter(s => s.type === type).map(s => s.limit).sort(), expected);
        assert.deepEqual(plan(route, type, id), a.map(s => ({...s, type})));
      }
      for (const [i, sign] of a.entries()) {
        assert.notEqual(sign.type, b[i].type);
        assert.deepEqual(sign, {...b[i], type: sign.type});
        if (i) assert.notEqual(sign.limit, a[i-1].limit);
        if (i > 1) assert.ok(!(a[i-2].type === a[i-1].type && a[i-1].type === sign.type));
      }
    }
    assert.ok(sequences.size > 1);
  });
}

function setup() {
  const study = new Study(routes[0], 'static', 'P001');
  const first = study.signs[0].onset;
  const second = study.signs[1].onset;
  const sample = (t, key = false, brake = false, s = first) => study.update(s,t,25,brake,key);
  return {study, sample, first, second};
}

test('first button and brake edges are independent, with fractional timestamps', () => {
  const {study, sample} = setup();
  sample(682.25);
  sample(843.75, true);
  sample(852, true);
  sample(958);
  sample(1000.5, true, true);
  sample(1570);
  sample(2200, true, true);
  sample(6000);
  const r = study.rows[0];
  assert.equal(r.keyMs, 161.5);
  assert.equal(r.brakeMs, 318.25);
  assert.equal(study.summary().static.hits, 1);
  assert.equal(study.summary().static.brakeMean, 318.25);
  assert.equal(study.summary().led.mean, null);
});

test('preheld controls require release and a new rising edge', () => {
  const {study, sample, first} = setup();
  sample(1, true, false, first-12);
  sample(2, true, true, first-9);
  sample(3, true, true);
  sample(500, true, true);
  const r = study.rows[0];
  assert.ok(r.keyHeld && r.brakeHeld);
  assert.equal(r.falseStarts, 1);
  assert.equal(r.keyMs, null);
  assert.equal(r.brakeMs, null);
  sample(512);
  sample(610, true);
  sample(765, true, true);
  assert.equal(r.keyMs, 607);
  assert.equal(r.brakeMs, 762);
});

test('same-frame guesses never become zero-ms hits, with deadline inclusive at 5s', () => {
  const {study, sample, second} = setup();
  sample(500, true);
  sample(600);
  sample(5500, true);
  sample(5800);
  sample(18000, false, false, second);
  sample(23000.1, true, false, second);
  assert.equal(study.rows[0].keyMs, 5000);
  assert.equal(study.rows[1].keyMs, null);
  assert.equal(study.summary().static.misses, 1);
  assert.equal(study.summary().static.mean, 5000);
  assert.equal(study.falseStarts, 2);
});

test('pause preserves raw timing but invalidates the trial, then finish seals the run', () => {
  const {study, sample, second} = setup();
  sample(101);
  sample(350, true);
  study.pause(400);
  sample(9000);
  sample(12000, false, false, second);
  sample(12200, true, false, second);
  study.finish(12300);
  sample(14000, false, false, study.signs[2].onset);
  assert.equal(study.rows.length, 2);
  assert.equal(study.rows[0].keyMs, 249);
  assert.equal(study.rows[0].end, 'pause');
  assert.equal(study.summary().static.invalid, 1);
  assert.equal(study.summary().static.hits, 1);
  assert.equal(study.summary().static.mean, 200);
});

test('skips, overlap and early retirement cannot invent misses or hits', () => {
  const {study, sample, second} = setup();
  sample(100, false, false, second);
  sample(130, false, false, study.signs[2].onset);
  study.finish(200);
  assert.deepEqual(study.rows.map(r => r.end), ['skipped','overlap','finish']);
  assert.equal(study.summary().static.n, 2);
  assert.equal(study.summary().static.invalid, 2);
  assert.equal(study.summary().static.misses, 0);
});

test('CSV escapes participant codes and leaves missing reaction times empty', () => {
  const study = new Study(routes[0], 'static', '=1,"x"');
  study.update(study.signs[0].onset, 0, 28, false, false);
  study.finish(6000);
  const [header, row] = study.csv().trimEnd().split('\r\n');
  assert.ok(header.includes('key_ms,brake_ms'));
  assert.ok(row.startsWith('"\'=1,""x"""'));
  assert.ok(row.endsWith(',0,0,,,0,0,5000,5000,"finish",0,"miss",,,'));
});

test('in-place LED changes time the new numeral and retain the previous display',()=>{
  for(const route of routes){
    const study=new Study(route,'change','P004');
    for(const sign of study.signs){
      assert.equal(sign.type,'led');
      assert.equal(Math.abs(sign.limit-sign.previous),5);
      assert.ok(sign.prior<sign.onset);
    }
    const s=study.signs[0];
    study.update(s.prior,100,route.speed,false,false);
    study.update(s.prior+2,200,route.speed,false,true);
    assert.equal(study.rows.length,0);
    study.update(s.onset,2300,route.speed,false,false);
    study.update(s.onset+1,2550,route.speed,false,true);
    study.finish(7500);
    assert.equal(study.rows[0].keyMs,250);
    assert.equal(study.falseStarts,1);
    assert.equal(study.summary().led.mean,250);
    assert.ok(study.csv().trim().endsWith([s.previous,s.prior,100].join(',')));
  }
});
test('a paused preview of a previous number cannot become a valid change trial',()=>{
  const study=new Study(routes[0],'change','P001'),s=study.signs[0];
  study.update(s.prior,10,25,false,false);
  study.pause(25);
  study.update(s.onset,2100,25,false,false);
  study.update(s.onset+2,2520,25,false,true);
  study.finish(8000);
  assert.equal(study.summary().led.invalid,1);
  assert.equal(study.summary().led.hits,0);
});
