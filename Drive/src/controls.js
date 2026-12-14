// The standard gamepad and wheel use explicit enrollment. A connected
// controller left on the desk must not silently change a participant's input.
const limit=v=>Math.max(0,Math.min(1,v));
const zone=(v,z)=>Math.sign(v)*limit((Math.abs(v)-z)/(1-z));
const readButton=(pad,k)=>pad?.buttons?.[k]?.value||0;

function dominant(start,end,minTravel=.38) {
  const deltas=start.map((n,i)=>Math.abs(end[i]-n));
  const index=deltas.indexOf(Math.max(...deltas));
  if(index<0||!(deltas[index]>=minTravel))throw Error('未检测到足够的行程。请重新操作，保持到点击「记录」后再松开。');
  return {index,base:start[index],range:end[index]-start[index]};
}
export function snapshot(pad){
  if(!pad)throw Error('请连接设备，按一下设备上的按键，再松开。');
  return {id:pad.id,axes:Array.from(pad.axes),buttons:Array.from(pad.buttons,b=>b.value)};
}
export function calibrate(samples){
  const [base,left,right,gas,brake,button]=samples;
  if(samples.some(p=>p.id!==base.id))throw Error('请选择同一个方向盘完成校准。');
  const l=dominant(base.axes,left.axes),r=dominant(base.axes,right.axes);
  if(l.index!==r.index||l.range*r.range>=0)throw Error('左右转向行程不匹配，请将方向盘回正后重新校准。');
  const all=p=>p.axes.concat(p.buttons);
  const g=dominant(all(base),all(gas)),b=dominant(all(base),all(brake));
  if([g.index,b.index].includes(l.index)||(g.index===b.index&&g.range*b.range>0))
    throw Error('未能区分油门、制动和转向，请每次仅操作提示的踏板。');
  const key=dominant(base.buttons,button.buttons);
  if([g.index,b.index].includes(base.axes.length+key.index)||key.range<0)throw Error('请用独立按键确认读数。');
  return {id:base.id,l,r,g,b,key:key.index};
}

export function readControls(keys,device=0,pad=null,config=null) {
  const held=(a,b)=>keys.has(a)||keys.has(b);
  const input={
    turn:Number(held('ArrowRight','KeyD'))-Number(held('ArrowLeft','KeyA')),
    gas:+held('ArrowUp','KeyW'),brake:+held('ArrowDown','KeyS'),
    space:keys.has('Space'),signalLeft:keys.has('KeyQ'),signalRight:keys.has('KeyE'),
    parking:keys.has('KeyB'),analog:false,wheel:false,device,
    digital:device===0||device===2,full:held('ShiftLeft','ShiftRight')
  };
  if(device===0||device===2)return input;
  if(!pad||pad.connected===false)throw Error('驾驶设备已断开。请重新连接后再继续。');
  input.analog=true;
  if(device===1){
    if(pad.mapping!=='standard')throw Error('需要 Chrome 识别为标准布局的手柄。');
    input.turn=zone(pad.axes[0],.07);
    input.gas=zone(readButton(pad,7),.03);
    input.brake=zone(readButton(pad,6),.03);
    input.space ||= readButton(pad,0)>.5;
    input.signalLeft ||= readButton(pad,4)>.5;
    input.signalRight ||= readButton(pad,5)>.5;
    input.parking ||= readButton(pad,1)>.5;
  }else{
    if(!config||config.id!==pad.id)throw Error('请先在驾驶设备中校准此方向盘。');
    const p=snapshot(pad),v=p.axes.concat(p.buttons);
    const norm=({index,base,range})=>limit((v[index]-base)/range);
    input.turn=zone(norm(config.r)-norm(config.l),.003);
    input.wheel=true;
    input.gas=zone(norm(config.g),.025);input.brake=zone(norm(config.b),.025);
    input.space ||= readButton(pad,config.key)>.5;
  }
  return input;
}

// No hardware ID, axis mapping or enrollment data is uploaded.
export function setupControls($,panel,keys){
  let device=0,config=null,samples=[],raf,lastPad=-1;
  const prompts=['方向盘回正，松开所有踏板和按键','向左打满并保持','向右打满并保持','回正方向盘，只把油门踩到底并保持','松开油门，只把制动踩到底并保持','松开踏板，按住一个用于确认限速的按键'];
  function pads(){
    try{return Array.from(navigator.getGamepads?.()||[]).filter(Boolean);}
    catch{return [];}
  }
  const current=()=>pads().find(p=>p.index===lastPad);
  const candidate=()=>pads().find(p=>p.index===Number($('padIndex').value));
  const which=()=>+$('deviceType').value;
  function refresh(){
    if($('devices').hidden||!$('modal').open)return;
    const list=pads();
    const indices=list.map(p=>p.index).join(',');
    if($('padIndex').dataset.indices!==indices){
      $('padIndex').dataset.indices=indices;
      $('padIndex').replaceChildren(...list.map(p=>new Option(p.id,p.index)));
    }
    const pad=candidate(),choice=which();
    $('padRow').hidden=!choice;
    $('calibrate').hidden=choice!==3||!!config;
    $('deviceHelp').textContent=choice===3
      ?(config?'已完成校准。请检查下方实时输入。':'请按步骤校准。第 '+(samples.length+1)+' / 6 步，'+prompts[samples.length]+'。')
      :choice===1?'左摇杆转向，右扳机加速，左扳机制动。A 键确认，左右肩键打灯。':'方向键或 WASD 驾驶。触屏可用屏幕按键。';
    try{
      if(choice&&!pad)throw Error('请接入设备并按下任意按键，使 Chrome 识别设备。');
      const c=readControls(keys,choice,pad,config);
      const pct=n=>Math.round(n*100)+'%';
      $('liveInput').textContent=choice?'方向 '+pct(c.turn)+'　油门 '+pct(c.gas)+'　制动 '+pct(c.brake)+(c.space?'　确认':''):'';
      $('applyDevice').disabled=false;
    }catch(err){$('liveInput').textContent=choice===3&&pad?'等待校准':err.message;$('applyDevice').disabled=true;}
    raf=requestAnimationFrame(refresh);
  }
  let savedConfig=null;
  function reset(){samples=[];config=null;$('deviceError').textContent='';}
  $('controller').onclick=()=>{
    reset();config=savedConfig;
    $('deviceType').value=device===2?'0':String(device);
    panel('devices');cancelAnimationFrame(raf);refresh();
    if(lastPad>=0)$('padIndex').value=String(lastPad);
  };
  $('deviceType').onchange=$('padIndex').onchange=reset;
  $('resetWheel').onclick=reset;
  $('sampleAxis').onclick=()=>{
    try{
      samples.push(snapshot(candidate()));
      if(samples.length===6)config=calibrate(samples);
      $('deviceError').textContent='';
    }catch(err){reset();$('deviceError').textContent=err.message;}
  };
  $('closeDevice').onclick=()=>panel(null);
  $('applyDevice').onclick=()=>{
    device=which();savedConfig=config;lastPad=candidate()?.index??-1;
    $('controller').textContent=['键盘驾驶','手柄驾驶','','方向盘驾驶'][device];
    panel(null);
  };
  return {read:(touch=false)=>readControls(keys,device||(touch?2:0),current(),savedConfig),device:()=>device};
}

// Retain short taps between animation frames. Integrate segments in event
// order even on a monitor slower than the rate of pedal and steering inputs.
export class InputTimeline {
  constructor(){this.samples=[];}
  push(ms,command){this.samples.push({ms,command});}
  advance(vehicle,from,to,current){
    let cursor=from;
    for(const {ms,command} of this.samples){
      const end=Math.max(cursor,Math.min(ms,to));
      if(end>cursor)vehicle.advance((end-cursor)*.001,command);
      cursor=end;
    }
    this.samples.length=0;
    if(to>cursor)vehicle.advance((to-cursor)*.001,current);
  }
}
