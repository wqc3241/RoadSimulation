// A single Node process owns the session directory. No database, analytics,
// accounts or HTTP download endpoint. Run "node server.mjs export" locally.
import {createServer} from 'node:http';
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {homedir, networkInterfaces} from 'node:os';
import {dirname, extname, join, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  appendFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync,
  readdirSync, realpathSync, renameSync, rmSync, writeFileSync
} from 'node:fs';
import {Study, plan} from './src/study.js';

const root = realpathSync(dirname(fileURLToPath(import.meta.url)));
const defaultDir = process.env.ROAD_DATA_DIR || join(homedir(), 'RoadSimulation-data');
const maxBytes = 8 * 1024 * 1024;
const trialHeader = new Study({id:'urban'}).csv().trim();
const legacyTrialHeader = trialHeader.split(',').slice(0,22).join(',');
const legacyTelemetryHeader = 'time_ms,station_m,speed_mph,steer,brake,throttle,x_m,z_m,offset_m,space,frame_ms,width_px,height_px,cruise';
const telemetryHeader = legacyTelemetryHeader + ',wheel_rad,heading_rad,yaw_rate,ax_mps2,ay_mps2,rpm,gear,input_device,lead_gap_m,collision,signal';
const telemetryColumns = telemetryHeader.split(',');
const codes = [
  ['input_device',[0,1,2,3]], ['collision',[0,1,2]], ['signal',[-1,0,1]]
].map(([name,values]) => [telemetryColumns.indexOf(name),values]);
const identity = ['id','subject','route','mode','createdAt'];
const fields = [...identity,'state','trials','telemetry'];
const uid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const mime = {
  '.html':'text/html; charset=utf-8', '.css':'text/css', '.js':'text/javascript',
  '.mjs':'text/javascript', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg',
  '.svg':'image/svg+xml', '.webp':'image/webp', '.woff2':'font/woff2', '.json':'application/json'
};

class HttpError extends Error {
  constructor(status, code) { super(code); this.status = status; }
}
function check(ok, status = 422, code = 'invalid_session') {
  if (!ok) throw new HttpError(status, code);
}
function insideDrive(file) { return file === root || file.startsWith(root + sep); }
function storage(dir) {
  const folder = resolve(dir);
  if (insideDrive(folder)) throw Error('ROAD_DATA_DIR must be outside Drive.');
  mkdirSync(folder, {recursive:true, mode:0o700});
  const actual = realpathSync(folder);
  if (insideDrive(actual)) throw Error('ROAD_DATA_DIR resolves inside Drive.');
  const sessions = join(actual, 'sessions');
  mkdirSync(sessions, {recursive:true, mode:0o700});
  if (lstatSync(sessions).isSymbolicLink()) throw Error('Use a private sessions directory.');
  return sessions;
}

// Only the exporter's constrained CSV dialect is accepted. No free text,
// embedded delimiters, worksheet formulas or additional participant attributes.
const numeric = s => /^-?\d{1,16}(\.\d{1,18})?([eE][-+]?\d{1,3})?$/.test(s) && Number.isFinite(+s);
// Keep the submitted file unchanged. Normalize only in memory so old runs can
// share an export with the new ones without inventing measurements.
function clean(raw, header, legacyHeader) {
  const lines = raw.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n');
  const found = lines.shift();
  if (found === header) return {rows:lines,legacy:false};
  check(found === legacyHeader);
  const padding = ','.repeat(header.split(',').length - legacyHeader.split(',').length);
  return {rows:lines.map(line => line + padding),legacy:true};
}
function subjectCell(code) { return code.startsWith('-') ? "'" + code : code; }
function unquote(cell) {
  return cell.length >= 2 && cell.startsWith('"') && cell.endsWith('"') ? cell.slice(1,-1) : cell;
}
function validateTrials(rows, data) {
  const schedule = plan({id:data.route}, data.mode, data.subject);
  check(rows.length <= schedule.length && (data.state === 'partial' || rows.length === schedule.length));
  const parsed = rows.map((row,i) => {
    const c = row.split(',').map(unquote), sign = schedule[i];
    const expected = [subjectCell(data.subject),data.route,data.mode,i+1,sign.type,sign.limit,sign.s,sign.onset];
    check(c.length === 25 && expected.every((value,j) => c[j] === String(value)));
    check(c[22]===String(sign.previous??'') && c[23]===String(sign.prior??''));
    check(c[24]==='' || (sign.prior!=null && numeric(c[24])));
    check(c.slice(8,19).every(v => !v || numeric(v)));
    check([11,12,20].every(j => ['0','1'].includes(c[j])));
    check([15,16].every(j => /^\d+$/.test(c[j])) && c[17] === '5000');
    check(['timeout','pause','overlap','skipped','finish','open'].includes(c[19]));
    check(['hit','pending','invalid','miss'].includes(c[21]));
    if (c[19] === 'open') check(data.state === 'partial' && i === rows.length-1);
    return c;
  });
  check(parsed.every(c => c[16] === parsed[0][16]));
  return parsed;
}
function validateTelemetry(rows) {
  for (const row of rows) {
    const c = row.split(',').map(unquote);
    check(c.length === telemetryColumns.length && c.every(v => !v || numeric(v)));
    for (const [index,values] of codes) check(c[index] === '' || values.includes(Number(c[index])));
  }
}
function parse(data) {
  check(data && typeof data === 'object' && Object.keys(data).length === fields.length &&
    fields.every(k => Object.hasOwn(data,k) && typeof data[k] === 'string'));
  check(uid.test(data.id) && /^[A-Za-z0-9_-]{1,24}$/.test(data.subject));
  check(['urban','freeway'].includes(data.route) && ['mixed','led','static','change'].includes(data.mode));
  check(['partial','complete'].includes(data.state));
  check(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d{1,3})?Z$/.test(data.createdAt) && Number.isFinite(Date.parse(data.createdAt)));
  const {rows:trials,legacy:legacyTrials} = clean(data.trials,trialHeader,legacyTrialHeader);
  const {rows:telemetry,legacy} = clean(data.telemetry,telemetryHeader,legacyTelemetryHeader);
  check(!legacyTrials || (legacy && data.mode !== 'change'));
  validateTelemetry(telemetry);
  const parsed = validateTrials(trials,data);
  return {trials,telemetry,parsed,schemaVersion:legacy ? 1 : 2,legacyTrials};
}

function advances(before, after) {
  if (before.schemaVersion !== after.schemaVersion || before.legacyTrials !== after.legacyTrials) return false;
  if (before.telemetry.length > after.telemetry.length ||
      !before.telemetry.every((line,i) => after.telemetry[i] === line)) return false;
  return before.parsed.every((row,i) => {
    const next = after.parsed[i];
    if (!next || +next[16] < +row[16]) return false;
    // A cumulative session error count can change on every row. A currently
    // open trial can acquire responses, but a recorded response cannot change.
    return row.every((v,j) => j === 16 || v === next[j] ||
      (row[19] === 'open' && ([18,19,20,21].includes(j) || ([13,14].includes(j) && !v))));
  });
}

function save(sessions, data) {
  const next = parse(data);
  const file = join(sessions, data.id+'.json');
  const exists = existsSync(file);
  if (exists) {
    if (!lstatSync(file).isFile()) throw Error('Invalid session file');
    const old = JSON.parse(readFileSync(file,'utf8'));
    if (fields.every(k => old[k] === data[k])) return 200;
    check(old.state === 'partial' && identity.every(k => old[k] === data[k]) &&
          advances(parse(old),next), 409, 'conflict');
  }
  // No awaits between reading the last revision and atomically publishing it.
  const temp = file + '.' + randomBytes(8).toString('hex') + '.tmp';
  try {
    writeFileSync(temp, JSON.stringify(data), {mode:0o600, flag:'wx', flush:true});
    renameSync(temp,file);
  } finally { rmSync(temp, {force:true}); }
  return exists ? 200 : 201;
}

async function body(req) {
  check(/^application\/json(?:;|$)/i.test(req.headers['content-type'] || ''),415,'json_required');
  check(!(Number(req.headers['content-length']) > maxBytes),413,'too_large');
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    check(size <= maxBytes,413,'too_large');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new HttpError(400,'invalid_json'); }
}

function send(res,status,payload,type = 'application/json; charset=utf-8') {
  const bytes = Buffer.isBuffer(payload) ? payload : Buffer.from(JSON.stringify(payload));
  res.writeHead(status,{'Content-Type':type,'Content-Length':bytes.length});
  res.end(bytes);
}
function staticFile(path,res) {
  if (path === '/') path = '/index.html';
  const type = mime[extname(path)];
  check(type && (/^\/(index\.html|style\.css)$/.test(path) ||
      /^\/(assets|src|vendor)\/[\w.\/-]+$/.test(path)) && !path.includes('/.'),404,'not_found');
  const file = join(root,path);
  check(existsSync(file) && insideDrive(realpathSync(file)) && lstatSync(file).isFile(),404,'not_found');
  send(res,200,readFileSync(file),type);
}
export function createCollector({directory = defaultDir, token = '', lan = false, origin = ''} = {}) {
  if ((lan || origin || token) && !/^[a-zA-Z0-9_-]{24,128}$/.test(token))
    throw Error('ROAD_JOIN_TOKEN requires 24–128 URL-safe characters.');
  if (origin && (new URL(origin).origin !== origin || !origin.startsWith('https://')))
    throw Error('ROAD_ORIGIN must be an HTTPS origin without a trailing slash.');
  const sessions = storage(directory);
  return createServer(async (req,res) => {
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    try {
      const host = req.headers.host || '';
      check(lan || /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host) ||
        (origin && new URL(origin).host === host),403,'host');
      const path = req.url.split('?')[0];
      if (req.method === 'GET' || req.method === 'HEAD') {
        if (path === '/api/status') return send(res,200,{collect:true,requiresToken:Boolean(token)});
        return staticFile(path,res);
      }
      check(req.method === 'POST' && path === '/api/sessions',404,'not_found');
      check(!req.headers.origin || req.headers.origin === 'http://' + host ||
        (origin && req.headers.origin === origin),403,'origin');
      if (token) {
        const actual = Buffer.from(req.headers.authorization || ''), expected = Buffer.from('Bearer ' + token);
        check(actual.length === expected.length && timingSafeEqual(actual,expected),401,'unauthorized');
      }
      const data = await body(req);
      const status = save(sessions,data);
      send(res,status,{ok:true,id:data.id,state:data.state});
    } catch (err) {
      const known = err instanceof HttpError;
      send(res,known ? err.status : 503,{ok:false,error:known ? err.message : 'storage_unavailable'});
    }
  });
}

// Only users who can read the researcher's private data folder can export.
export function exportCsv(directory = defaultDir) {
  const sessions = storage(directory);
  // Only surface a finished export after every source file was checked.
  const parent = dirname(sessions);
  const out = mkdtempSync(join(parent, '.building-'));
  try {
    const count = writeExports(sessions,out);
    const published = join(parent,'export-' + new Date().toISOString().slice(0,10) + '-' + out.slice(-6));
    renameSync(out,published);
    return {out:published,count};
  } catch (err) {
    rmSync(out,{recursive:true,force:true});
    throw err;
  }
}
function writeExports(sessions,out) {
  const headers = {
    sessions:'session_id,created_at,state,subject,route,mode,trial_rows,telemetry_rows,schema_version',
    trials:'session_id,created_at,state,' + trialHeader,
    telemetry:'session_id,created_at,state,' + telemetryHeader
  };
  const name = key => join(out, key + '.csv');
  for (const [key,header] of Object.entries(headers))
    writeFileSync(name(key),'\uFEFF' + header + '\r\n',{mode:0o600,flag:'wx'});
  let count = 0;
  for (const entry of readdirSync(sessions, {withFileTypes:true})) {
    if (!entry.isFile() || !entry.name.endsWith('.json') || !uid.test(entry.name.slice(0,-5))) continue;
    const data = JSON.parse(readFileSync(join(sessions,entry.name),'utf8'));
    const {trials,telemetry,schemaVersion} = parse(data);
    check(data.id + '.json' === entry.name);
    const prefix = [data.id,data.createdAt,data.state].join(',') + ',';
    appendFileSync(name('sessions'), prefix +
      [subjectCell(data.subject),data.route,data.mode,trials.length,telemetry.length,schemaVersion].join(',') + '\r\n');
    for (const [key,rows] of Object.entries({trials,telemetry})) {
      if (rows.length) appendFileSync(name(key),prefix + rows.join('\r\n' + prefix) + '\r\n');
    }
    count++;
  }
  return count;
}

function start(args) {
  if (args.length === 1 && args[0] === 'export') {
    const {out,count} = exportCsv();
    console.log('已导出 ' + count + ' 场记录至 ' + out);
    return;
  }
  if (args.length > 1 || (args.length && args[0] !== '--lan'))
    throw Error('用法  node server.mjs [--lan | export]');
  const lan = args[0] === '--lan';
  const origin = process.env.ROAD_ORIGIN || '';
  const token = process.env.ROAD_JOIN_TOKEN || (lan || origin ? randomBytes(24).toString('base64url') : '');
  const port = Number(process.env.PORT || '8080');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('PORT should be 1–65535.');
  const server = createCollector({token,lan,origin});
  server.on('request', (req,res) => {
    if (req.method === 'POST') res.once('finish', () => {
      console.log(res.statusCode < 300 ? '已保存或确认一次实验快照。' : '提交失败，HTTP ' + res.statusCode);
    });
  });
  server.on('error', e => {
    console.error('无法启动服务，检查端口和网络权限。', e.code);
    process.exitCode = 1;
  });
  server.listen(port,lan ? '0.0.0.0' : '127.0.0.1', () => {
    const suffix = token ? '/#join=' + token : '/';
    console.log('本机  http://127.0.0.1:' + port + suffix);
    if (origin) console.log('远程  ' + origin + suffix);
    if (lan) {
      console.log('已在所有 IPv4 接口监听。仅在受信网络使用，加入链接请保密。');
      for (const list of Object.values(networkInterfaces())) {
        for (const net of list || []) {
          if (net.family === 'IPv4' && !net.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(net.address))
            console.log('局域网  http://' + net.address + ':' + port + suffix);
        }
      }
    }
    console.log('数据  ' + join(resolve(defaultDir),'sessions'));
    console.log('导出  在本目录另开终端，运行 node server.mjs export');
  });
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { start(process.argv.slice(2)); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}
