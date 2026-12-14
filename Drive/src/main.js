import * as T from 'three';
import { routes } from './routes.js';
import { Study,plan } from './study.js';
import { loadAssets,makeWorld } from './world.js';
import { makeCockpit } from './cockpit.js';
import { initStore,saveSession,listSessions,deleteLocal,download } from './storage.js';

const $=id=>document.getElementById(id);
const canvas=$('drive'),modal=$('modal'),MS=.44704;
const keys=new Set();
let renderer,world,cabin,assets,storage,route=routes[0],selected=0,previewS=805;
let state='home',vehicle,study,session,lastSnapshot,sessionStart,frameStart,lastSample;
let tickHandle,noticeHandle,savedCount=0,freeRun=false,totalFrames=0,slowFrames=0;
let timing=[],viewKey='',lastFrame=0;
const num=x=>Math.round(x*1000)/1000;
const now=()=>performance.now();
const touch=matchMedia('(pointer:coarse)').matches;
const isPressed=(a,b)=>keys.has(a)||keys.has(b);
const brake=()=>isPressed('ArrowDown','KeyS'),gas=()=>isPressed('ArrowUp','KeyW');
const space=()=>keys.has('Space');
const modeNames={mixed:'混合对照',change:'电子牌变速',led:'电子数字牌',static:'普通静态牌'};
const roadName=id=>routes.find(r=>r.id===id)?.name||'';
const traceHeader='time_ms,station_m,speed_mph,steer,brake,throttle,x_m,z_m,offset_m,space,frame_ms,width_px,height_px,cruise\r\n';

function idV4(){
  const b=crypto.getRandomValues(new Uint8Array(16));
  b[6]=b[6]&15|64;b[8]=b[8]&63|128;
  return Array.from(b,(x,i)=>([4,6,8,10].includes(i)?'-':'')+x.toString(16).padStart(2,'0')).join('');
}
function toast(text){
  clearTimeout(noticeHandle);$('notice').textContent=text;$('notice').hidden=false;
  noticeHandle=setTimeout(()=>$('notice').hidden=true,3600);
}
function panel(id){
  for(const child of modal.children)child.hidden=child.id!==id;
  if(id&&!modal.open)modal.showModal();
  if(!id&&modal.open)modal.close();
}
function view(next){
  state=next;
  document.body.dataset.view=state;
  $('home').hidden=next!=='home';
  $('playHUD').hidden=!['drive','free'].includes(next);
  $('free').hidden=next!=='free';$('pause').hidden=next==='free';
  $('touch').hidden=next!=='drive'||!touch;
  $('progress').hidden=next!=='drive';
  $('count').hidden=next!=='countdown';
}
function size(width){
  if(canvas.width===width)return;
  renderer.setSize(width,width*9/16,false);
  if(renderer.getContext().drawingBufferWidth!==width)throw Error('浏览器无法创建所选分辨率的画布。');
}
function build(signs){
  const key=route.id+JSON.stringify(signs);
  if(key===viewKey)return;
  world?.dispose();viewKey='';
  world=makeWorld(route,signs,assets);
  viewKey=key;
}
function draw(s,t,mph,x=0,theta=0,steer=0,pedal=0){
  world.position(s,t,mph*MS,x,theta,pedal);
  renderer.render(world.scene,world.camera);
  cabin.render(renderer,mph,steer,t);
}
function preview(){
  draw(previewS,previewS/(route.speed*MS),route.speed);
  $('seek').value=previewS;$('at').textContent=Math.round(previewS)+' m';
}
function home(change=false){
  cancelAnimationFrame(tickHandle);
  keys.clear();freeRun=false;panel(null);view('home');
  if(change)previewS=selected?478:805;
  route=routes[selected];
  $('locale').textContent=selected?'02   /   LANSING, MI':'01   /   EAST LANSING, MI';
  $('roadName').textContent=route.name;
  $('descriptor').textContent=selected?'北向　·　I-496 至 Grand River Ave　·　2.49 km':'东向　·　密歇根州立大学与商业街　·　1.79 km';
  $('seek').max=Math.floor(route.length);
  size(1920);
  build(plan(route,$('mode').value,$('participant').value.trim()));
  preview();
}
function nextRoute(){
  if(state!=='home')return;
  selected=1-selected;home(true);
}
function capture(){
  const width=canvas.width;
  try{
    size(3840);preview();
    const file=route.id+'-'+Math.round(previewS)+'m-4K.png';
    canvas.toBlob(blob=>{
      if(!blob)return toast('保存失败，请检查图形内存。');
      const a=document.createElement('a');a.download=file;a.href=URL.createObjectURL(blob);
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    },'image/png');
  }finally{size(width);preview();}
}
function freeLoop(){
  if(!freeRun||state!=='free')return;
  const time=now();
  previewS=Math.min(route.length,previewS+route.speed*MS*Math.min(.15,(time-frameStart)/1000));
  frameStart=time;preview();
  if(previewS>=route.length)return toggleFree();
  tickHandle=requestAnimationFrame(freeLoop);
}
function toggleFree(){
  freeRun=!freeRun;$('freeToggle').textContent=freeRun?'暂停':'行驶';
  if(!freeRun){cancelAnimationFrame(tickHandle);return;}
  if(previewS>=route.length)previewS=0;
  frameStart=now();tickHandle=requestAnimationFrame(freeLoop);
}
function startBrief(e){
  e.preventDefault();
  if(state!=='home'||!storage)return;
  const cruise=$('control').value==='cruise';
  $('instruction').textContent=$('mode').value==='change'
    ?'同一块电子牌会先显示旧数字。等数字变化，读清新限速后立即按一下空格并松开。'
    :'每次读清右侧新出现的限速数字，立即按一下空格并松开。不要提前按，也不用等到经过标志。';
  $('brief').textContent=route.name+' · '+modeNames[$('mode').value]+' · 起始车速 '+route.speed+' mph。'+
    (cruise?'车辆跟随道路行驶，松开加速或制动后恢复巡航。':'车辆跟随道路行驶，请自行加速或制动，按限速调整车速。');
  $('disclosure').textContent='使用化名编号，记录按键时间、车速、方向、踏板和位置。'+
    (storage.collect?'开始后，数据保存在浏览器并提交给本实验的研究端。':'记录只保存在此浏览器，可在结束后导出。')+
    (storage.local?'':'当前无法长期保存，请在关闭前导出。')+' 暂停或离开窗口会使进行中的试次失效。';
  panel('intro');
}
function prepare(){
  const subject=$('participant').value.trim(),mode=$('mode').value;
  study=new Study(route,mode,subject);
  vehicle={s:0,v:route.speed*MS,x:0,steer:0,theta:0,sim:0,cruise:$('control').value==='cruise'};
  timing=[];totalFrames=0;slowFrames=0;savedCount=0;
  lastSample=-Infinity;lastFrame=0;
  session={id:idV4(),subject,mode,route:route.id,createdAt:new Date().toISOString()};
  lastSnapshot=null;
  try{
    size(+$('resolution').value);build(study.signs);
    // Warm all sign materials before measuring the first presentation.
    world.position(0,0,0);
    renderer.compile(world.scene,world.camera);
    draw(0,0,route.speed);
  }catch(err){panel(null);home();toast('图形初始化失败，请选用较低分辨率。');console.error(err);return;}
  countdown(true);
}
function countdown(fresh){
  panel(null);view('countdown');keys.clear();
  let until=now()+(fresh?3000:1800);
  function step(){
    if(state!=='countdown')return;
    let remaining=until-now();
    if(remaining>0){
      $('count').textContent=String(Math.ceil(remaining/1000));
      tickHandle=requestAnimationFrame(step);return;
    }
    if(fresh||sessionStart===undefined)sessionStart=now();
    frameStart=now();view('drive');frame();
  }
  if(fresh)sessionStart=undefined;
  step();
}
function advance(dt){
  const u=vehicle,left=isPressed('KeyA','ArrowLeft'),right=isPressed('KeyD','ArrowRight');
  const target=Number(right)-Number(left);
  u.steer+=(target-u.steer)*(1-Math.exp(-dt*7.3));
  const v0=u.v;
  const drag=.12+.00047*u.v*u.v;
  const a=brake()?-6.9:gas()?3.4-drag:u.cruise?T.MathUtils.clamp((route.speed*MS-u.v)*1.4,-1.5,2.25):-drag;
  u.v=T.MathUtils.clamp(u.v+a*dt,0,(selected?78:42)*MS);
  // Lane-keeping assist constrains lateral travel to keep distractor cars separate.
  const desired=target?u.steer*1.92:0;
  u.x=T.MathUtils.clamp(u.x+desired*dt,-.93,.93);
  u.theta+=((target?u.steer*.041:0)-u.theta)*(1-Math.exp(-7*dt));
  u.s+=.5*(v0+u.v)*dt*Math.cos(u.theta);u.sim+=dt;
}
function sample(time,force=false){
  if(!force && time-lastSample<49.9)return;
  if(timing.length>=45000)return;
  const u=vehicle,p=world.at(u.s,world.lane+u.x);
  timing.push([time,u.s,u.v/MS,u.steer,+brake(),+gas(),p.x,p.z,u.x,+space(),lastFrame,
    canvas.width,canvas.height,+u.cruise].map(num).join(',')+'\r\n');
  lastSample=time;
}
function response(time){
  study.update(vehicle.s,time,vehicle.v/MS,brake(),space());
}
function frame(){
  if(state!=='drive')return;
  const n=now();
  lastFrame=n-frameStart;frameStart=n;
  if(lastFrame>500){pause('画面停顿超过 500 毫秒。');return;}
  totalFrames++;if(lastFrame>50)slowFrames++;
  for(let dt=lastFrame*.001;dt>.000001;dt-=.016)advance(Math.min(.016,dt));
  const u=vehicle;
  world.position(u.s,u.sim,u.v,u.x,u.theta,+brake());
  const time=now()-sessionStart;
  response(time);
  renderer.render(world.scene,world.camera);cabin.render(renderer,u.v/MS,u.steer,u.sim);
  sample(time);
  $('progress').style.transform='scaleX('+Math.min(1,u.s/route.length)+')';
  if(u.s>=route.length){finish(true);return;}
  if(!study.active && study.rows.length>savedCount)checkpoint('partial');
  if(u.sim>1200){finish(false);return;}
  tickHandle=requestAnimationFrame(frame);
}
function report(r){
  const status=r.sent?'研究端已收到记录':r.local?'已保存至本机浏览器':'仅保留在当前页面';
  return status+(r.error?'。'+r.error:'');
}
async function checkpoint(status,element){
  savedCount=study.rows.length;
  const data={...session,state:status,trials:study.csv(),telemetry:traceHeader+timing.join('')};
  lastSnapshot=data;
  if(element)$(element).textContent='正在保存…';
  const r=await saveSession(data);
  if(lastSnapshot===data&&element)$(element).textContent=report(r);
  return r;
}
function pause(reason=''){
  if(state==='free'){if(freeRun)toggleFree();return;}
  if(!['drive','countdown'].includes(state))return;
  const active=study.active;
  cancelAnimationFrame(tickHandle);keys.clear();
  if(state==='drive'){
    const t=now()-sessionStart;study.pause(t);sample(t,true);
  }
  view('paused');panel('pausePanel');
  $('pauseText').textContent=reason+(active?'本次标志反应已标为无效。':'')+' 已经过 '+Math.min(6,study.rows.length)+' / 6 块标志。';
  checkpoint('partial','pauseSave');
}
const ms=v=>v==null?'—':Math.round(v)+' ms';
function finish(complete){
  cancelAnimationFrame(tickHandle);
  const time=sessionStart===undefined?0:now()-sessionStart;
  study.finish(time);
  if(complete)sample(time,true);
  keys.clear();view('results');panel('results');
  $('summaryLabel').textContent=session.subject+'   /   '+route.name+'   /   '+modeNames[session.mode];
  $('summaryTitle').textContent=complete?'实验完成':'已提前结束';
  const summary=study.summary();
  $('summary').innerHTML='<table><thead><tr><th>标志</th><th>有效按键 / 呈现</th><th>按键均值</th><th>制动均值</th></tr></thead><tbody>'+
    ['static','led'].map(k=>{
      const v=summary[k];
      return '<tr><td>'+modeNames[k]+'</td><td>'+v.hits+' / '+v.n+'</td><td>'+ms(v.mean)+'</td><td>'+ms(v.brakeMean)+'</td></tr>';
    }).join('')+'</tbody></table>';
  const invalid=study.rows.filter(r=>r.invalid).length;
  $('quality').textContent='漏按 '+(summary.static.misses+summary.led.misses)+' 次，窗口外按键 '+study.falseStarts+' 次，无效 '+invalid+' 次。均值只包含有效响应。'+
    (totalFrames&&slowFrames/totalFrames>.03?' 帧间隔超过 50 ms 的比例为 '+(slowFrames/totalFrames*100).toFixed(1)+'%，下次建议降低分辨率。':'');
  checkpoint(complete?'complete':'partial','saveResult');
}
function input(code,down){
  if(state!=='drive'||keys.has(code)===down)return;
  down?keys.add(code):keys.delete(code);
  const time=now()-sessionStart;response(time);sample(time,true);
}
const accepted=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyS','KeyA','KeyD','Space'];
window.addEventListener('keydown',e=>{
  if(e.repeat){if(state==='drive'&&accepted.includes(e.code))e.preventDefault();return;}
  if(e.code==='KeyP'||e.code==='Escape'){
    if(state==='drive'){e.preventDefault();pause();}
    else if(e.code==='KeyP'&&state==='paused')countdown(false);
    else if(state==='free')home();
    return;
  }
  if(state==='free'&&e.code==='Space'){e.preventDefault();toggleFree();return;}
  if(state==='drive'&&accepted.includes(e.code)){e.preventDefault();input(e.code,true);}
});
window.addEventListener('keyup',e=>{if(accepted.includes(e.code))input(e.code,false);});
for(const [id,key] of [['respond','Space'],['slow','ArrowDown'],['gas','ArrowUp']]){
  const b=$(id);
  b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);input(key,true);};
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>input(key,false);
}
window.addEventListener('blur',()=>pause('窗口已失去焦点。'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause('页面已切到后台。');});
modal.oncancel=e=>{
  e.preventDefault();
  if(state==='home')panel(null);
  else if(state==='paused')countdown(false);
  else if(state==='results')home();
};

function element(tag,text){
  const e=document.createElement(tag);e.textContent=text;return e;
}
async function historyPanel(){
  panel('history');
  const list=$('historyList');list.replaceChildren();
  const items=await listSessions();
  $('historyNote').textContent=items.length?'本机共 '+items.length+' 场。移除本机副本不会影响研究端已收到的记录。':'尚无实验记录。';
  $('allCSV').disabled=!items.length;
  $('allCSV').onclick=()=>{
    const header='session_id,started_utc,state,'+items[0].trials.split('\r\n')[0];
    const rows=items.flatMap(it=>it.trials.trim().split(/\r?\n/).slice(1).map(line=>[it.id,it.createdAt,it.state,line].join(',')));
    download({id:'all',trials:[header,...rows].join('\r\n')+'\r\n'},'trials');
  };
  for(const it of items){
    const entry=element('div','');entry.className='entry';
    const desc=element('div',it.subject+' · '+roadName(it.route));
    const hint=element('span',new Date(it.createdAt).toLocaleString('zh-CN')+' · '+(it.state==='complete'?'完整':'部分')+(it.sent?' · 已收取':''));
    hint.className='hint';desc.append(hint);entry.append(desc);
    function button(label,fn){const b=element('button',label);b.onclick=fn;entry.append(b);return b;}
    button('反应',()=>download(it,'trials'));button('轨迹',()=>download(it,'telemetry'));
    if(storage.collect&&!it.sent)button('重传',async e=>{
      e.target.disabled=true;
      const res=await saveSession(it);
      if(res.sent)await historyPanel();else{hint.textContent=report(res);e.target.disabled=false;}
    });
    button('移除',async()=>{
      if(!confirm('确认删除本机的这场记录？如果尚未导出或上传，删除后将无法恢复。'))return;
      await deleteLocal(it.id);historyPanel();
    }).className='remove';
    list.append(entry);
  }
}
async function main(){
  const db=initStore();
  renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
  assets=await loadAssets();cabin=makeCockpit();storage=await db;
  $('storage').textContent=storage.collect?'研究端收集 · 浏览器保留副本':storage.local?'本机自动保存 · 可导出 CSV':'临时记录 · 结束后请导出';
  $('start').disabled=false;
  $('loading').hidden=true;
  $('prev').onclick=$('next').onclick=nextRoute;
  $('capture').onclick=$('shot').onclick=capture;
  $('mode').onchange=$('participant').onchange=()=>home();
  $('screen').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch{toast('请使用浏览器的全屏命令。');}
  };
  $('explore').onclick=()=>{
    view('free');size(+$('resolution').value);preview();$('freeToggle').textContent='行驶';
  };
  $('freeToggle').onclick=toggleFree;
  $('seek').oninput=e=>{previewS=Number(e.target.value);preview();};
  $('backHome').onclick=()=>home();
  $('records').onclick=historyPanel;$('closeRecords').onclick=()=>panel(null);
  $('config').onsubmit=startBrief;$('cancelStart').onclick=()=>panel(null);
  $('ready').onclick=prepare;$('pause').onclick=()=>pause();$('resume').onclick=()=>countdown(false);
  $('quit').onclick=()=>finish(false);
  $('done').onclick=()=>home();$('csv').onclick=()=>download(lastSnapshot,'trials');
  $('trace').onclick=()=>download(lastSnapshot,'telemetry');
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause('图形设备已断开。请先结束并保存。');});
  home();
}
main().catch(err=>{
  $('loading').hidden=false;$('loading').textContent='无法启动 3D 场景。请使用支持 WebGL 2 的桌面浏览器，或打开打包版 RoadSimulation.html。'+(err.message||'');
  console.error(err);
});
