// Interior sound field. No external fetches, microphones, sign or trial inputs.
// All pitched sources run continuously so throttle/gear changes preserve phase.
const clamp = (x, lo=0, hi=1) => Math.max(lo,Math.min(hi,x));
const tau = 2*Math.PI;
const level = .58;

function synth(ctx) {
  const sr = ctx.sampleRate;
  let seed = 0x173845af;
  function random() {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed|0)/2147483648;
  }
  function gain(value, out) {
    const n = ctx.createGain();
    n.gain.value = value;
    n.connect(out);
    return n;
  }
  function filter(type, hz, q, out) {
    const f = ctx.createBiquadFilter();
    f.type=type; f.frequency.value=hz; f.Q.value=q;
    f.connect(out);
    return f;
  }
  function buffer(channels, seconds, sample) {
    const b = ctx.createBuffer(channels,Math.round(sr*seconds),sr);
    for (let c=0;c<channels;c++) {
      const pcm=b.getChannelData(c);
      for(let i=0;i<pcm.length;i++) pcm[i]=sample(i/sr);
    }
    return b;
  }
  const master = gain(0,ctx.destination);
  const interior = gain(0,filter('highpass',29,.62,master));
  // Dry cabin plus low-level early reflection from glass and firewall.
  const echo=ctx.createDelay(.1);
  echo.delayTime.value=.017;
  echo.connect(gain(.095,master));
  interior.connect(echo);

  const noise=buffer(2,3.789,random);
  function noiseLoop(node, offset) {
    const src=ctx.createBufferSource();
    src.buffer=noise; src.loop=true; src.connect(node);
    src.start(0,offset);
    return src;
  }

  // Four-cylinder four-stroke. Uneven combustion pulse heights and minute
  // timing differences create engine orders below and above the firing rate.
  // One complete waveform covers two turns of the crankshaft.
  const real=new Float32Array(81), imag=new Float32Array(81);
  const strength=[1,.81,.94,.76], phases=[0,.251,.497,.752];
  for (let k=1;k<real.length;k++) {
    const envelope=1/(1+(k/9)**1.62);
    for(let j=0;j<4;j++) {
      const a=tau*k*phases[j]+Math.atan(k*.21);
      real[k]+=envelope*strength[j]*Math.cos(a);
      imag[k]+=envelope*strength[j]*Math.sin(a);
    }
  }
  const engine=gain(0,interior);
  const body=filter('peaking',115,.92,engine);
  body.gain.value=3.5;
  const inlet=filter('lowpass',310,.7,body);
  const crank=ctx.createOscillator();
  crank.setPeriodicWave(ctx.createPeriodicWave(real,imag));
  crank.frequency.value=6.5;
  crank.connect(inlet);
  // Slowly wandering crank speed is most audible at idle.
  const flutter=gain(320,crank.detune);
  noiseLoop(filter('lowpass',7,.7,flutter),.4);
  crank.start();
  const intake=gain(0,interior);
  const induction=filter('bandpass',340,1.37,intake);
  noiseLoop(induction,1.2);

  // Independent stereo bands for suspension rumble, tyres, seals and slip.
  const rumble=gain(0,interior), tyres=gain(0,interior), wind=gain(0,interior);
  const gravel=filter('lowpass',175,.91,rumble);
  noiseLoop(filter('highpass',43,.74,gravel),1.9);
  const tread=filter('bandpass',410,.9,tyres);
  noiseLoop(tread,.12);
  const air=filter('lowpass',1200,.62,wind);
  noiseLoop(filter('highpass',350,.7,air),2.65);
  const scrub=gain(0,interior);
  const slipFilter=filter('bandpass',930,4.2,scrub);
  noiseLoop(slipFilter,3.1);

  const pan=ctx.createStereoPanner();
  pan.connect(interior);
  const pass=gain(0,pan);
  const passing=filter('bandpass',620,1.05,pass);
  const hiss=noiseLoop(passing,2.23);
  const outsideMotor=ctx.createOscillator();
  outsideMotor.type='triangle';
  outsideMotor.connect(gain(.037,pass));
  outsideMotor.start();

  // Short mechanical transients are generated once, then triggered on edges.
  const clicks=[1280,870].map(hz=>buffer(1,.06,t=>
    (.48*random()+.37*Math.sin(tau*hz*t)+.15*Math.sin(tau*hz*2.73*t))*Math.exp(-177*t)));
  let previous=0;
  const impact=buffer(1,.46,t=>{
    previous=.81*previous+.19*random();
    const strike=Math.sin(tau*(95*t-95*t*t))*Math.exp(-17*t);
    const rattle=Math.max(0,t-.047);
    return .53*strike + 1.1*previous*Math.exp(-11*t) +
      (t>.047 ? .2*random()*Math.exp(-37*rattle) : 0);
  });
  function play(clip,volume) {
    const src=ctx.createBufferSource();
    const amp=gain(volume,master);
    src.buffer=clip;
    src.connect(amp);
    src.onended=()=>{ src.disconnect();amp.disconnect(); };
    src.start();
  }

  let gear=0, shift=0, signal=0, nextTick=0, tick=0, hit=false;
  function update(u,seconds,traffic={}) {
    const time=ctx.currentTime;
    const target=(p,v,t=.065)=>p.setTargetAtTime(v,time,t);
    const v=clamp(u.v||0,0,60), rpm=clamp(u.rpm||780,650,7100);
    const gas=clamp(u.throttle||0), brake=clamp(u.brake||0);
    const speed=clamp(v/29,0,1.6), rotating=clamp(v/3);
    if(gear && u.gear!==gear) shift=.24;
    gear=u.gear;
    const torque=1-.62*Math.sin(Math.PI*shift/.24);
    shift=Math.max(0,shift-clamp(seconds||0,0,.12));
    const load=clamp(.84*gas+.045*Math.max(0,u.ax||0))*torque;
    const rev=clamp((rpm-780)/5200);
    target(crank.frequency,rpm/120,.026);
    target(flutter.gain,320-215*clamp(v/10));
    target(engine.gain,(.091+.045*rev+.16*load)*(.69+.31*torque),.032);
    target(inlet.frequency,210+470*load+380*rev);
    target(induction.frequency,245+480*rev+130*load);
    target(intake.gain,.018+.27*load+.036*rev);
    const s=u.s||0;
    const surface=1+.055*Math.sin(s*.81)+.048*Math.sin(s*.227)+.022*Math.cos(s*2.9);
    target(gravel.frequency,110+74*speed);
    target(rumble.gain,.59*surface*Math.pow(speed,.67));
    target(tread.frequency,290+310*speed);
    target(tyres.gain,.231*surface*speed**.81);
    target(air.frequency,900+490*speed);
    target(wind.gain,.155*speed**1.85,.17);
    const corner=Math.abs(u.ay||0);
    const skid=clamp(Math.max((corner-4.1)/4.9,(brake-.62)/.38,
      (Math.max(Math.abs(u.slipFront||0),Math.abs(u.slipRear||0))-.064)*11));
    target(scrub.gain,rotating*skid*.46,.043);
    target(slipFilter.frequency,790+305*skid+45*Math.sin(time*23));

    // Nearby traffic uses its actual lane separation and signed relative
    // velocity. The nearest vehicle moves across the cabin sound field.
    const nearby=traffic||{};
    const side=nearby.passX??0;
    const gap=nearby.passGap??nearby.leadGap;
    if(Number.isFinite(gap)) {
      const distance=Math.hypot(side,gap,2.3);
      const other=nearby.passSpeed??nearby.leadSpeed??0;
      const closing=(v-other)*gap/distance;
      const doppler=clamp(343/(343-closing),.74,1.38);
      const energy=clamp((Math.abs(other)+Math.abs(v-other)*.44)/29,0,1.5);
      target(pan.pan,clamp(side/distance,-.93,.93),.04);
      target(outsideMotor.frequency,(52+Math.abs(other)*1.95)*doppler);
      target(hiss.playbackRate,doppler);
      target(passing.frequency,(420+260*energy)*doppler);
      target(pass.gain,(.067+.40*energy)*Math.min(1,4/distance)**1.25,.055);
    } else target(pass.gain,0,.11);

    const indicator=(u.signal===-1 || u.signal===1) ? u.signal : 0;
    if(indicator!==signal) {signal=indicator;nextTick=time;tick=0;}
    if(signal && time>=nextTick) {
      play(clicks[tick],tick ? .105 : .15);
      tick=1-tick;
      nextTick=time+.36;
    }
    u.signalLit=Boolean(signal&&tick);
    if(u.crashed && !hit) play(impact,.17+.41*clamp(v/22));
    hit=!!u.crashed;
    target(interior.gain,hit ? 0 : 1,hit ? .034 : .095);
  }
  return {
    update,
    volume(on){master.gain.setTargetAtTime(on?level:0,ctx.currentTime,.018);},
    stop(){
      interior.gain.setTargetAtTime(0,ctx.currentTime,.023);
      signal=gear=shift=0;
    }
  };
}

export function createAudio() {
  let ctx, sound, playing=false, silent=false, suspend;
  return {
    start(){
      const Audio=globalThis.AudioContext || globalThis.webkitAudioContext;
      if(!Audio) return;
      clearTimeout(suspend);
      try {
        if(!ctx || ctx.state==='closed') {
          ctx=new Audio({latencyHint:'interactive'});
          sound=synth(ctx);
        }
        // Call from the Start / Resume gesture, before any asynchronous work.
        ctx.resume().catch(()=>{});
        playing=true;
        sound.volume(!silent);
      } catch { playing=false; } // Graphics and recording remain usable without audio.
    },
    update(vehicle,frameSeconds,traffic){
      if(playing && !silent) sound.update(vehicle,frameSeconds,traffic);
      else vehicle.signalLit=undefined;
    },
    stop(){
      if(!playing) return;
      playing=false;
      sound.stop();
      // Leave enough time for a final collision transient and the cabin fade.
      suspend=setTimeout(()=>{ if(!playing) ctx.suspend().catch(()=>{}); },500);
    },
    muted(value){
      silent=Boolean(value);
      if(sound) sound.volume(!silent);
    }
  };
}
