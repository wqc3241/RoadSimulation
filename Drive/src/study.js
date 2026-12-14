// Fixed physical locations across conditions. At nominal speed the first
// stimulus is revealed after ~4 seconds. Keep these stations paired with the
// current routes. The map tests check clearances and response windows.
const layouts = {
  urban:   { stations: [110,414,634,1002,1286,1659], approach: 70, limits: [20,25,30] },
  freeway: { stations: [236,854,1124,1302,1758,2395], approach: 120, limits: [55,60,65] }
};
const WINDOW_MS = 5000;

// Each template has three A, three B, and each limit exactly once per
// condition. No adjacent repeated limits or runs of three of the same type.
const templates = [
  ['ABBABA', '012102'],
  ['AABABB', '010212'],
  ['ABAABB', '012120'],
  ['ABBAAB', '012120'],
  ['AABBAB', '012120']
];

function hash(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}

// P001/P002, P003/P004, ... share geometry and a limit sequence, with
// opposite sign types at every location. Alphanumeric IDs without a numeric
// suffix receive a stable assignment but do not guarantee a balanced cohort.
export function plan(route, mode = 'mixed', subject = '') {
  const {stations, approach, limits} = layouts[route.id];
  if (!['mixed','static','led','change'].includes(mode)) throw new Error('Unknown sign mode');
  const id = String(subject).trim();
  const match = id.match(/^(.*?)(\d{1,9})$/);
  const index = match ? Math.max(0, Number(match[2])-1) : hash(id);
  const key = route.id + '/' + (match ? match[1] : '') + '/' + Math.floor(index/2);
  const [types, values] = templates[hash(key) % templates.length];
  const rotation = hash(key + '/limits') % 3;
  const direction = hash(key + '/order') % 2 ? 1 : -1;
  return stations.map((s, i) => {
    const led = (types[i] === 'B') !== Boolean(index % 2);
    const type = mode === 'mixed' ? (led ? 'led' : 'static') : mode;
    const limit = limits[(rotation + direction * Number(values[i]) + 3) % 3];
    if(mode==='change'){
      // Each target is preceded by a different, adjacent legal display value.
      // The old value is shown first. Measure from the update, never the reveal.
      const previous=limits[1]===limit?limits[(i%2)*2]:limits[1];
      return {s,onset:s-approach+(route.id==='urban'?25:45),
        type:'led',limit,previous,prior:s-approach};
    }
    return {s, onset: s - approach, type, limit};
  });
}

function csvCell(value) {
  if (value == null) return '';
  if (typeof value === 'number') return String(Math.round(value * 1000) / 1000);
  if (typeof value === 'boolean') return value ? '1' : '0';
  let text = String(value);
  // A participant code is data even when opened by a spreadsheet application.
  if (/^\s*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

const mean = values => values.length ? values.reduce((a,b) => a+b, 0) / values.length : null;

export class Study {
  constructor(route, mode = 'mixed', subject = '') {
    this.route = route.id;
    this.mode = mode;
    this.subject = subject;
    this.signs = plan(route, mode, subject);
    this.rows = [];
    this.active = null;
    this.priorTimes = new Map();
    this.done = this.brake = this.down = false;
    this.falseStarts = this.pendingFalseStarts = 0;
  }

  close(now, reason) {
    const row = this.active;
    if (!row) return;
    row.elapsedMs = Math.min(WINDOW_MS, now - row.onsetMs);
    row.end = reason;
    row.invalid ||= reason === 'pause' || reason === 'overlap' ||
      (reason === 'finish' && row.elapsedMs < WINDOW_MS && row.keyMs === null);
    this.active = null;
  }

  // Call at the first frame that displays a number, subsequent frames and on
  // input edges. All callers must use the same monotonic time base (ms). The
  // software timestamp estimates presentation, not physical monitor scanout.
  update(s, now, mph, brake, down) {
    if (this.done) return;
    const keyEdge = down && !this.down;
    const brakeEdge = brake && !this.brake;
    this.down = Boolean(down);
    this.brake = Boolean(brake);
    if (this.active && now - this.active.onsetMs > WINDOW_MS) this.close(now, 'timeout');

    // A press on or before the reveal is not a zero-millisecond response.
    // A held input needs a release and a fresh rising edge after the reveal.
    const next = this.signs[this.rows.length];
    if(next && next.prior != null && s>=next.prior && s<next.onset && !this.priorTimes.has(next.s))
      this.priorTimes.set(next.s,now);
    if (keyEdge && (!this.active || now <= this.active.onsetMs || (next && s >= next.onset))) {
      this.falseStarts++;
      if (this.active && now === this.active.onsetMs) this.active.falseStarts++;
      else this.pendingFalseStarts++;
    }
    while (this.rows.length < this.signs.length) {
      const sign = this.signs[this.rows.length];
      if (s < sign.onset) break;
      this.close(now, 'overlap');
      // A skipped location (e.g. a discontinuous replay) has no observed onset.
      const skipped = s >= sign.s;
      const priorMs=this.priorTimes.get(sign.s) ?? null;
      const row = {
        ...sign, priorMs, trial: this.rows.length + 1,
        onsetMs: skipped ? null : now, station: s, mph,
        keyHeld: this.down, brakeHeld: this.brake, keyMs: null, brakeMs: null,
        falseStarts: this.pendingFalseStarts, elapsedMs: null,
        end: skipped ? 'skipped' : 'open', invalid: skipped || (sign.prior!=null && priorMs===null)
      };
      this.rows.push(row);
      this.pendingFalseStarts = 0;
      if (!skipped) this.active = row;
    }
    const row = this.active;
    if (!row) return;
    const elapsed = now - row.onsetMs;
    if (elapsed <= 0) {
      row.keyHeld ||= this.down;
      row.brakeHeld ||= this.brake;
      return;
    }
    if (keyEdge && row.keyMs === null) row.keyMs = elapsed;
    if (brakeEdge && row.brakeMs === null) row.brakeMs = elapsed;
  }

  pause(now) {
    const next=this.signs[this.rows.length];
    if(next && this.priorTimes.has(next.s))this.priorTimes.set(next.s,null);
    if (this.active) this.close(now, now - this.active.onsetMs > WINDOW_MS ? 'timeout' : 'pause');
  }

  finish(now) {
    this.close(now, 'finish');
    this.done = true;
  }

  summary() {
    const describe = type => {
      const shown = this.rows.filter(r => r.type === type && r.onsetMs !== null);
      const valid = shown.filter(r => !r.invalid);
      const keys = valid.map(r => r.keyMs).filter(t => t !== null);
      const brakes = valid.map(r => r.brakeMs).filter(t => t !== null);
      return {
        n: shown.length, hits: keys.length, mean: mean(keys),
        invalid: shown.length - valid.length,
        misses: valid.filter(r => r.end !== 'open' && r.keyMs === null).length,
        brakeHits: brakes.length, brakeMean: mean(brakes),
        falseStarts: shown.reduce((n,r) => n + r.falseStarts, 0)
      };
    };
    return { static: describe('static'), led: describe('led') };
  }

  csv() {
    const header = 'subject,route,mode,trial,condition,limit_mph,sign_m,trigger_m,actual_onset_m,onset_ms,entry_mph,held_key,held_brake,key_ms,brake_ms,false_starts,session_false_starts,window_ms,elapsed_ms,end_reason,invalid,key_status,previous_mph,previous_trigger_m,previous_onset_ms';
    const data = this.rows.map(r => [
      this.subject, this.route, this.mode, r.trial, r.type, r.limit, r.s, r.onset,
      r.onsetMs === null ? null : r.station, r.onsetMs, r.onsetMs === null ? null : r.mph,
      r.keyHeld, r.brakeHeld, r.keyMs, r.brakeMs, r.falseStarts, this.falseStarts,
      WINDOW_MS, r.elapsedMs, r.end, r.invalid,
      r.invalid ? 'invalid' : r.keyMs !== null ? 'hit' : r.end === 'open' ? 'pending' : 'miss',
      r.previous, r.prior, r.priorMs
    ].map(csvCell).join(','));
    return [header, ...data].join('\r\n') + '\r\n';
  }
}
