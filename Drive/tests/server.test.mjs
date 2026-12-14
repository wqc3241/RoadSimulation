import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtempSync,readFileSync,readdirSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Duplex} from 'node:stream';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createCollector} from '../server.mjs';
import {Study} from '../src/study.js';

const entry = fileURLToPath(new URL('../server.mjs',import.meta.url));
const token = 'demo-token-for-isolated-tests';
const url = '/api/sessions';
const telemetry = 'time_ms,station_m,speed_mph,steer,brake,throttle,x_m,z_m,offset_m,space,frame_ms,width_px,height_px,cruise\n';
function setup(t, options) {
  const directory = mkdtempSync(join(tmpdir(),'road-study-'));
  t.after(() => rmSync(directory,{recursive:true,force:true}));
  return {directory, server:createCollector({directory,...options})};
}

// Use the actual HTTP parser and request/response streams without opening a
// network port. This also works in locked-down CI environments and offline.
async function request(server,path,data,headers = {}) {
  const body = typeof data === 'string' ? data : JSON.stringify(data) || '';
  const head = {Host:'127.0.0.1:8080', Connection:'close', 'Content-Type':'application/json',
    'Content-Length':Buffer.byteLength(body), ...headers};
  const method = data === undefined ? 'GET' : 'POST';
  const chunks = [];
  const raw = await new Promise((resolve,reject) => {
    const socket = new Duplex({
      read(){},
      write(chunk,_,cb){chunks.push(chunk); cb();},
      final(cb){resolve(Buffer.concat(chunks).toString('utf8')); cb();}
    });
    socket.on('error',reject);
    server.emit('connection',socket);
    socket.push(method + ' ' + path + ' HTTP/1.1\r\n' +
      Object.entries(head).map(([k,v])=> k + ': ' + v).join('\r\n') + '\r\n\r\n' + body);
  });
  const payload = raw.slice(raw.indexOf('\r\n\r\n')+4);
  return {status:Number(raw.split(' ')[1]),body:payload.startsWith('{') ? JSON.parse(payload) : payload};
}
function scenario({subject='P003',route='urban',mode='mixed'} = {}) {
  const study = new Study({id:route},mode,subject);
  const id = randomUUID(), createdAt = '2026-12-13T20:00:00.000Z';
  let trace = telemetry;
  return study.signs.map((sign,i) => {
    const t = i*10000;
    if (i === 1) study.update(sign.onset-1,t-50,34,false,true); // global count changes on earlier rows
    study.update(sign.onset,t,34,false,false);
    study.update(sign.onset+5,t+230,34,false,true);
    study.update(sign.onset+10,t+430,33,true,false);
    study.update(sign.onset+54,t+5001,29,false,false);
    if (i===5) study.finish(t+6000);
    trace += [t,sign.onset,34,-0.42,0,1,10,-30,-0.001,0,16.67,3840,2160,1].join(',')+'\n';
    return {id,subject,route,mode,createdAt,state:i===5?'complete':'partial',trials:study.csv(),telemetry:trace};
  });
}

test('static allowlist and server discovery keep private data off HTTP',async t=>{
  const {server} = setup(t);
  assert.deepEqual((await request(server,'/api/status')).body,{collect:true,requiresToken:false});
  assert.equal((await request(server,'/src/study.js?version=123')).status,200);
  assert.equal((await request(server,'/api/status',undefined,{Host:'example.com'})).status,403);
  const [record] = scenario();
  assert.equal((await request(server,url,record,{Origin:'https://example.com'})).status,403);
  assert.equal((await request(server,url,record)).status,201);
  for (const path of [url,url+'/'+record.id,'/sessions/'+record.id+'.json','/server.mjs','/.env',
    '/tests/server.test.mjs','/src/../server.mjs','/src/%2E%2E/server.mjs','/COLLECT.md'])
    assert.equal((await request(server,path)).status,404,path);
  assert.throws(()=>createCollector({directory:join(entry,'..','src','leak')}),/outside Drive/);
});
test('same ID snapshots advance monotonically, retries cannot duplicate completed data',async t=>{
  const {server,directory} = setup(t);
  const runs = scenario(), first = runs[0], final = runs[5];
  assert.equal((await request(server,url,first)).status,201);
  assert.equal((await request(server,url,first)).status,200);
  assert.equal((await request(server,url,{...first,createdAt:new Date().toISOString()})).status,409);
  assert.equal((await request(server,url,{...first,telemetry:first.telemetry.replace('16.67','16.65')})).status,409);
  assert.equal((await request(server,url,{...first,trials:first.trials.replace(',230,',',231,')})).status,409);
  for (const run of runs.slice(1)) {
    const result = await request(server,url,run);
    assert.equal(result.status,200);
    assert.deepEqual(result.body,{ok:true,id:run.id,state:run.state});
    assert.equal((await request(server,url,first)).status,409);
  }
  assert.equal((await request(server,url,final)).status,200);
  assert.equal((await request(server,url,{...final,telemetry:telemetry})).status,409);
  const file = join(directory,'sessions',final.id+'.json');
  assert.deepEqual(JSON.parse(readFileSync(file,'utf8')),final);
  assert.deepEqual(readdirSync(join(directory,'sessions')),[final.id+'.json']);
  if (process.platform !== 'win32') assert.equal(statSync(file).mode & 0o077,0);
});
test('LAN and reverse proxy modes require authorization before writing',async t=>{
  const {server,directory} = setup(t,{lan:true,token});
  assert.throws(()=>createCollector({directory,lan:true}),/TOKEN/);
  const headers = {Host:'192.168.1.5:8080',Origin:'http://192.168.1.5:8080'};
  const run = scenario().at(-1);
  assert.deepEqual((await request(server,'/api/status',undefined,headers)).body,{collect:true,requiresToken:true});
  assert.equal((await request(server,url,run,headers)).status,401);
  assert.equal((await request(server,url,run,{...headers,Authorization:'Bearer '+token.slice(1)})).status,401);
  assert.equal((await request(server,url,run,{...headers,Authorization:'Bearer '+token})).status,201);
  const https = createCollector({directory,token,origin:'https://study.example.test'});
  const proxy = {Host:'study.example.test',Origin:'https://study.example.test',Authorization:'Bearer '+token};
  assert.equal((await request(https,url,run,proxy)).status,200);
  assert.equal((await request(https,url,run,{...proxy,Origin:'https://other.example.test'})).status,403);
});
test('invalid schema and untrusted spreadsheet fields never reach disk',async t=>{
  const {server,directory} = setup(t), [run] = scenario();
  assert.equal((await request(server,url,'{')).status,400);
  assert.equal((await request(server,url,run,{'Content-Type':'text/plain'})).status,415);
  assert.equal((await request(server,url,run,{'Content-Length':9*1024*1024})).status,413);
  for (const patch of [{name:'person'},{id:'../../bad'},{route:'wrong'},{subject:'person@example.org'},
      {subject:'too-long-'.repeat(3)},{mode:'unrecognized'},{createdAt:'yesterday'},{state:'complete'},
      {trials:run.trials.replace(',230,',',=1+2,')},{telemetry:run.telemetry.replace('-0.42','"=1+1"')},
      {telemetry:'unrecognized\n'},{trials:run.trials.replace('P003','P004')}])
    assert.equal((await request(server,url,{...run,...patch})).status,422);
  assert.deepEqual(readdirSync(join(directory,'sessions')),[]);
});
test('local CLI exports session index and linked CSVs for complete and partial runs',async t=>{
  const {server,directory} = setup(t);
  const one = scenario({subject:'-X',route:'freeway',mode:'led'}).at(-1);
  const two = scenario({subject:'PX_20',mode:'static'})[1];
  for (const run of [one,two]) assert.equal((await request(server,url,run)).status,201);
  const output = execFileSync(process.execPath,[entry,'export'],{env:{...process.env,ROAD_DATA_DIR:directory},encoding:'utf8'});
  const out = join(directory,readdirSync(directory).find(x=>x.startsWith('export-')));
  assert.ok(output.includes(out));
  for (const [key,count] of [['sessions',2],['trials',8],['telemetry',8]]) {
    const rows = readFileSync(join(out,key+'.csv'),'utf8').trim().split('\r\n');
    assert.equal(rows.length,1+count);
    assert.ok(rows.some(r=>r.startsWith(one.id+','+one.createdAt+',complete,')));
    assert.ok(rows.some(r=>r.startsWith(two.id+','+two.createdAt+',partial,')));
    assert.ok(rows.every(r=>r.split(',').length===rows[0].split(',').length));
  }
});

test('browser joins via fragment, uploads queued snapshots and verifies the disk receipt',async t=>{
  const {server,directory} = setup(t,{lan:true,token});
  const original = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = original;
    delete globalThis.history;
    delete globalThis.location;
  });
  globalThis.location = new URL('http://192.168.1.5:8080/#join=' + token);
  globalThis.history = {replaceState(_,__,target){ globalThis.location = new URL(target,location); }};
  globalThis.fetch = async (url,options) => {
    const target = new URL(url);
    assert.equal(target.origin,location.origin);
    assert.equal(target.hash,'');
    const result = await request(server,target.pathname,options.body,{Host:target.host,Origin:target.origin,...options.headers});
    return new Response(JSON.stringify(result.body),{status:result.status});
  };
  const client = await import('../src/storage.js?server-integration');
  const state = await client.initStore();
  assert.equal(state.collect,true);
  assert.equal(state.requiresToken,true);
  assert.equal(location.hash,'');
  const runs = scenario();
  const receipts = await Promise.all(runs.map(run => client.saveSession({...run,secret:'do-not-persist'})));
  assert.ok(receipts.every(r=>r.sent));
  const file = join(directory,'sessions',runs[0].id+'.json');
  assert.deepEqual(JSON.parse(readFileSync(file,'utf8')),runs.at(-1));
});

test('change-only protocol reaches disk with previous display metadata',async t=>{
  const {server}=setup(t);
  const [first]=scenario({mode:'change'});
  assert.equal((await request(server,url,first)).status,201);
  const tampered=first.trials.trim().split('\n');
  const row=tampered[1].split(','); row[22]='75';tampered[1]=row.join(',');
  assert.equal((await request(server,url,{...first,trials:tampered.join('\n')})).status,422);
});
