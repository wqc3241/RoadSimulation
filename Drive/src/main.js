import * as T from 'three';
import { Vehicle } from './dynamics.js';
import { createAudio } from './audio.js';
import { setupControls,InputTimeline } from './controls.js';
import { routes } from './routes.js';
import { Study,plan } from './study.js';
import { loadAssets,makeWorld } from './world.js';
import { makeCockpit } from './cockpit.js';
import { initStore,saveSession,listSessions,deleteLocal,download } from './storage.js';

const $=id=>document.getElementById(id);
const canvas=$('drive'),modal=$('modal'),MS=.44704;
const keys=new Set(),timeline=new InputTimeline();
let renderer,world,cabin,assets,storage,route=routes[0],selected=0,previewS=805;
let state='home',vehicle,study,session,lastSnapshot,sessionStart,frameStart,lastSample;
let tickHandle,noticeHandle,savedCount=0,freeRun=false,totalFrames=0,slowFrames=0;
let timing=[],viewKey='',lastFrame=0;
const num=x=>Math.round(x*1000)/1000;
const now=()=>performance.now();
const touch=matchMedia('(pointer:coarse)').matches;
let controls,command,traffic,mirrorTarget,sideTarget,rightTarget,practice=false,muted=false,touchDriving=false,collision=0;
let prevLeft=false,prevRight=false,signalTurn=false,signalSince=0;
const audio=createAudio();
const modeNames={mixed:'混合对照',change:'电子牌变速',led:'电子数字牌',static:'普通静态牌'};
const roadName=id=>routes.find(r=>r.id===id)?.name||'';
const traceHeader='time_ms,station_m,speed_mph,steer,brake,throttle,x_m,z_m,offset_m,space,frame_ms,width_px,height_px,cruise,wheel_rad,heading_rad,yaw_rate,ax_mps2,ay_mps2,rpm,gear,input_device,lead_gap_m,collision,signal\r\n';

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
  $('progress').hidden=next!=='drive'||practice;
  $('training').hidden=next!=='drive'||!practice;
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
function draw(s,t,mph,body=null,recover=false){
  traffic=world.position(s,t,mph*MS,body?.x||0,body?.theta||0,body,recover);
  world.mirror(renderer,mirrorTarget,sideTarget,rightTarget,t,!freeRun);
  renderer.render(world.scene,world.camera);
  cabin.render(renderer,mph,body?.steer||0,t,body||undefined);
}
function preview(){
  draw(previewS,previewS/(route.speed*MS),route.speed);
  $('seek').value=previewS;$('at').textContent=Math.round(previewS)+' m';
}
function home(change=false){
  cancelAnimationFrame(tickHandle);
  audio.stop();keys.clear();freeRun=false;panel(null);view('home');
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
async function capture(){
  if(freeRun)toggleFree();
  const width=canvas.width;
  const file=route.id+'-'+Math.round(previewS)+'m-4K.png';
  let handle;
  if(window.showSaveFilePicker){
    try{
      handle=await window.showSaveFilePicker({suggestedName:file,
        types:[{description:'4K PNG',accept:{'image/png':['.png']}}]});
    }catch(error){if(error.name==='AbortError')return;}
  }
  try{
    size(3840);preview();
    const image=new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    size(width);preview();
    const blob=await image;
    if(!blob)return toast('保存失败，请检查图形内存。');
    if(handle){
      const writer=await handle.createWritable();
      await writer.write(blob);await writer.close();
      toast('已保存 '+handle.name);
    }else{
      const a=document.createElement('a');a.download=file;a.href=URL.createObjectURL(blob);
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    }
  }catch(err){console.error(err);toast('无法保存，请检查目标文件夹及可用空间。');}
  finally{if(canvas.width!==width){size(width);preview();}}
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
  practice=e.currentTarget===$('practice');
  const d=$('control').value;
  $('taskKind').textContent=practice?'PRACTICE DRIVE':'DRIVING TASK';
  $('taskTitle').textContent=practice?'熟悉车辆和道路':'限速标志反应实验';
  $('instruction').textContent=practice
    ?'起步后试试松油滑行、轻点制动、打方向后回正。换道时注意后视镜，向反方向轻打回正车身。按 P 可退出练习。'
    :($('mode').value==='change'
      ?'等右侧电子牌的数字改变，读清新限速后立即按一下确认键并松开。'
      :'每次读清右侧新出现的限速数字，立即按一下确认键并松开。请勿提前按或等到经过标志。');
  const initial=d==='manual'?'从静止起步，D 挡松刹会缓慢前行。':'起始 '+route.speed+' mph。';
  const control=d==='cruise'?'辅助巡航自动转向并维持目标车速，松开操控后接管。':'请自行转向，按照限速加速或制动。入弯前减速，键盘转向请用短按。';
  const device=['方向键或 WASD 驾驶，空格确认。','左摇杆转向，右扳机加速，左扳机制动，A 键确认。','','使用校准过的方向盘、踏板和确认键。'][controls.device()];
  $('brief').textContent=route.name+' · '+(practice?'练习':modeNames[$('mode').value])+' · '+initial+control+device;
  $('disclosure').textContent=practice?'练习采用独立的标志位置。不会保存或上传本次数据。':
    '使用化名编号，记录时间、位置、驾驶输入、车身运动与前车间距。'+
    (storage.collect?'数据保存在浏览器并提交给本实验的研究端。':'只保存在此浏览器，可在结束后导出。')+
    (storage.local?'':'当前无法长期保存，请在关闭前导出。')+' 暂停、碰撞或离开窗口会使进行中的试次失效。';
  panel('intro');
}
function prepare(){
  const subject=$('participant').value.trim(),mode=$('mode').value,drive=$('control').value;
  keys.clear();touchDriving=false;
  try{command=controls.read();}catch(err){panel(null);toast(err.message);return;}
  study=new Study(route,mode,subject);
  if(practice){
    const offset=selected?95:73;
    for(const sign of study.signs){
      sign.s+=offset;sign.onset+=offset;sign.practice=true;
      if(sign.prior!=null)sign.prior+=offset;
    }
    study.signs=study.signs.filter(sign=>sign.s<route.length-22);
  }
  vehicle=new Vehicle(route,{cruise:drive==='cruise',rolling:drive!=='manual'});
  vehicle.signal=0;collision=0;prevLeft=prevRight=signalTurn=false;
  timing=[];totalFrames=0;slowFrames=0;savedCount=0;
  lastSample=-Infinity;lastFrame=0;
  session={id:idV4(),subject,mode,route:route.id,createdAt:new Date().toISOString()};
  $('count').textContent='3';
  lastSnapshot=null;
  try{
    size(+$('resolution').value);build(study.signs);
    // Warm all sign materials before measuring the first presentation.
    world.position(0,0,0);
    world.scene.traverse(o=>{
      if(o.material?.map?.userData.studyPanel)renderer.initTexture(o.material.map);
    });
    renderer.compile(world.scene,world.camera);
    draw(0,0,vehicle.v/MS,vehicle);
  }catch(err){panel(null);home();toast('图形初始化失败，请选用较低分辨率。');console.error(err);return;}
  countdown(true);
}
function countdown(fresh){
  keys.clear();
  try{command=controls.read(touchDriving);}catch(err){$('pauseSave').textContent=err.message;return;}
  if(vehicle.crashed){
    vehicle.resetLane();vehicle.signal=0;collision=0;
    draw(vehicle.s,vehicle.sim,0,vehicle,true);
  }
  audio.start();
  panel(null);view('countdown');
  let until=now()+(fresh?3000:1800);
  function step(){
    if(state!=='countdown')return;
    let remaining=until-now();
    if(remaining>0){
      $('count').textContent=String(Math.ceil(remaining/1000));
      tickHandle=requestAnimationFrame(step);return;
    }
    if(fresh||sessionStart===undefined)sessionStart=now();
    timeline.samples.length=0;frameStart=now();view('drive');frame();
  }
  if(fresh)sessionStart=undefined;
  step();
}
function sample(time,force=false){
  if(practice||timing.length>=45000||(!force&&time-lastSample<49.9))return;
  const u=vehicle,p=world.at(u.s,world.lane+u.x);
  const gap=traffic?.leadGap;
  timing.push([time,u.s,u.v/MS,u.steer,command.brake,command.gas,p.x,p.z,u.x,+command.space,lastFrame,
    canvas.width,canvas.height,+u.cruise,u.wheelAngle,u.theta,u.yawRate,u.ax,u.ay,u.rpm,u.gear,
    command.device,Number.isFinite(gap)?gap:null,collision,u.signal].map(v=>v===null?'':num(v)).join(',')+'\r\n');
  lastSample=time;
}
function response(time){
  study.update(vehicle.s,time,vehicle.v/MS,command.brake>=.08,command.space);
}
function poll(){
  try{command=controls.read(touchDriving);}catch(err){pause(err.message);return false;}
  const u=vehicle;
  const side=command.signalLeft&&!prevLeft?-1:command.signalRight&&!prevRight?1:0;
  if(side){
    u.signal=side===u.signal?0:side;signalSince=u.sim;signalTurn=false;
  }
  if(u.signal*u.wheelAngle>.24)signalTurn=true;
  if(u.signal&&(u.sim-signalSince>8||signalTurn&&u.signal*u.wheelAngle<.025))u.signal=0;
  prevLeft=command.signalLeft;prevRight=command.signalRight;
  return true;
}
function frame(){
  if(state!=='drive')return;
  const n=now(),u=vehicle;
  lastFrame=n-frameStart;frameStart=n;
  if(lastFrame>500){pause('画面停顿超过 500 毫秒。');return;}
  totalFrames++;if(lastFrame>50)slowFrames++;
  const previous=command;
  if(!poll())return;
  const dt=lastFrame*.001;
  timeline.advance(u,n-lastFrame,n,command);
  traffic=world.position(u.s,u.sim,u.v,u.x,u.theta,u);
  if(traffic.collision&&!u.crashed)u.crashed='与其他车辆碰撞';
  collision=u.crashed?(traffic.collision?2:1):0;
  audio.update(u,dt,traffic);
  world.mirror(renderer,mirrorTarget,sideTarget,rightTarget,u.sim);
  const time=now()-sessionStart;
  response(time);
  renderer.render(world.scene,world.camera);
  cabin.render(renderer,u.v/MS,u.steer,u.sim,u);
  sample(time,previous.space!==command.space||(previous.brake>=.08)!==(command.brake>=.08));
  $('progress').style.transform='scaleX('+Math.min(1,u.s/route.length)+')';
  if(collision){pause(u.crashed+'。');return;}
  if(u.s>=route.length){finish(true);return;}
  if(!practice&&!study.active && study.rows.length>savedCount)checkpoint('partial');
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
  const active=study.active;audio.stop();
  cancelAnimationFrame(tickHandle);keys.clear();
  if(state==='drive'){
    const t=now()-sessionStart;study.pause(t);sample(t,true);
  }
  view('paused');panel('pausePanel');
  $('pauseText').textContent=reason+(active&&!practice?'本次标志反应已标为无效。':'')+
    (vehicle.crashed?'恢复时将在当前里程的右车道停稳。':'')+
    (practice?' 练习进度 '+Math.round(100*vehicle.s/route.length)+'%':' 已经过 '+Math.min(6,study.rows.length)+' / 6 块标志。');
  $('pauseSave').textContent=practice?'练习数据不会保存。':'';
  $('quit').textContent=practice?'退出练习':'结束并保存';
  $('resume').textContent=vehicle.crashed?'复位并继续':'继续驾驶';
  if(!practice)checkpoint('partial','pauseSave');
}
const ms=v=>v==null?'—':Math.round(v)+' ms';
function finish(complete){
  audio.stop();
  if(practice){home();toast(complete?'练习完成，未保存数据。':'已退出练习，未保存数据。');return;}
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
function input(code,down,fromTouch=false){
  if(state!=='drive'||keys.has(code)===down)return;
  timeline.push(now(),command);
  touchDriving=fromTouch;
  down?keys.add(code):keys.delete(code);
  if(!poll())return;
  const time=now()-sessionStart;response(time);sample(time,true);
}
const accepted=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyW','KeyS','KeyA','KeyD','Space','KeyQ','KeyE','KeyB','ShiftLeft','ShiftRight'];
window.addEventListener('keydown',e=>{
  if(state==='countdown'&&accepted.includes(e.code)){
    e.preventDefault();
    if(e.code!=='Space')keys.add(e.code);
    return;
  }
  if(e.repeat){if(state==='drive'&&accepted.includes(e.code))e.preventDefault();return;}
  if(state==='drive'&&e.code==='KeyM'){
    muted=!muted;audio.muted(muted);toast(muted?'已静音':'车内声音已开启');return;
  }
  if(state==='drive'&&e.code==='KeyF'){$('screen').click();return;}
  if(e.code==='KeyP'||e.code==='Escape'){
    if(state==='drive'){e.preventDefault();pause();}
    else if(e.code==='KeyP'&&state==='paused')countdown(false);
    else if(state==='free')home();
    return;
  }
  if(state==='free'&&e.code==='Space'){e.preventDefault();toggleFree();return;}
  if(state==='drive'&&accepted.includes(e.code)){e.preventDefault();input(e.code,true);}
});
window.addEventListener('keyup',e=>{if(state==='countdown')keys.delete(e.code);else if(accepted.includes(e.code))input(e.code,false);});
for(const [id,key] of [['left','ArrowLeft'],['right','ArrowRight'],['respond','Space'],['slow','ArrowDown'],['gas','ArrowUp']]){
  const b=$(id);
  b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);input(key,true,true);};
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>input(key,false,true);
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
  assets=await loadAssets();
  mirrorTarget=new T.WebGLRenderTarget(700,200,{depthBuffer:true});
  sideTarget=new T.WebGLRenderTarget(360,180,{depthBuffer:true});
  rightTarget=new T.WebGLRenderTarget(324,150,{depthBuffer:true});
  cabin=makeCockpit(mirrorTarget.texture,sideTarget.texture,rightTarget.texture);
  controls=setupControls($,panel,keys);storage=await db;
  $('storage').textContent=storage.collect?'研究端收集 · 浏览器保留副本':storage.local?'本机自动保存 · 可导出 CSV':'临时记录 · 结束后请导出';
  $('start').disabled=$('practice').disabled=false;
  $('practice').onclick=startBrief;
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
