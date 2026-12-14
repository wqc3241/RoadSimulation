// Single-track passenger car in a road-relative frame. SI units throughout.
// The centre of mass is the reference point. Heading, steering and side
// velocity are positive to the driver's right. Tunable representative values,
// not a calibration of a particular car or an instrumented research vehicle.
const G = 9.80665, MPH = .44704;
const MASS = 1560, IZ = 2580;
const A = 1.19, B = 1.58, L = A+B, CG = .53;
const CF = 89500, CR = 98200, MU = .93;
const UNDERSTEER = MASS/L*(B/CF-A/CR);
const WHEEL_LOCK = 2.5*Math.PI, RATIO = 14.4; // +/-450 degrees, 900 total
const LOCK = WHEEL_LOCK/RATIO;
const GEARS = [0,4.12,2.37,1.56,1.16,.88,.67];
const RPM_PER_MS = 3.43*60/(2*Math.PI*.332); // final drive, loaded radius
const clamp = (v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const mix = (a,b,t)=>a+(b-a)*t;
const smooth = t=>t*t*(3-2*t);
const lag = (dt,timeConstant)=>-Math.expm1(-dt/timeConstant);
const limited = (x,limit)=>clamp(x,-limit,limit);
const input = v=>Number.isFinite(+v)?clamp(+v,0,1):0;

// Signed angle between successive road chords divided by their mean length.
// atan2(cross,dot) handles roads crossing the heading wrap at +/-pi. Curvature
// changes the road frame, never the steering angle in the manual condition.
function roadProfile(points) {
  if(!points || points.length<2) throw new RangeError('A route needs two or more samples');
  const n=points.length, k=new Float64Array(n), slope=new Float64Array(n);
  for(let i=0;i<n;i++) {
    const a=points[Math.max(i-1,0)], b=points[i], c=points[Math.min(i+1,n-1)];
    if(i && b[0]<=a[0]) throw new RangeError('Route stations must increase');
    slope[i]=(c[2]-a[2])/(c[0]-a[0]);
    if(!i || i===n-1) continue;
    const ux=b[1]-a[1], uz=b[3]-a[3], vx=c[1]-b[1], vz=c[3]-b[3];
    k[i]=2*Math.atan2(ux*vz-uz*vx,ux*vx+uz*vz)/(c[0]-a[0]);
  }
  if(n>2) { k[0]=k[1]; k[n-1]=k[n-2]; }
  let j=0;
  return function sample(s,grade=false) {
    while(j>0 && s<points[j][0]) j--;
    while(j<n-2 && s>points[j+1][0]) j++;
    const r=grade?slope:k;
    const f=clamp((s-points[j][0])/(points[j+1][0]-points[j][0]),0,1);
    return mix(r[j],r[j+1],f);
  };
}

export class Vehicle {
  constructor(route,{cruise=false,rolling=true}={}) {
    this.route=route;
    this.cruise=cruise;
    this.targetSpeed=route.speed*MPH;
    this._profile=roadProfile(route.points);
    this._lane=(route.lanes-1)*route.laneWidth/2;
    this.s=0;
    this.sim=0;
    this.resetLane();
    if(rolling) {
      this.v=this.targetSpeed;
      while(this.gear<6 && this.v*RPM_PER_MS*GEARS[this.gear]>2150) this.gear++;
      this.rpm=Math.max(780,this.v*RPM_PER_MS*GEARS[this.gear]);
    }
  }

  // Explicit recovery for practice. The caller should invalidate any active
  // trial. Never move the car past a sign, rewind the clock or auto-recover.
  resetLane() {
    this.v=this.vy=this.theta=this.x=this.yawRate=0;
    this.steer=this.frontAngle=this.wheelAngle=this._rackRate=0;
    this.ax=this.ay=this.brake=this.throttle=0;
    this.pitch=this.roll=this._pitchRate=this._rollRate=0;
    this.slipFront=this.slipRear=this._key=0;
    this._gasDuration=this._brakeDuration=0;
    this.rpm=780;
    this.gear=1;
    this._shift=this._shiftLock=0;
    this.curvature=this._profile(this.s);
    this.slope=this._profile(this.s,true);
    this.crashed='';
  }

  advance(dt,controls={}) {
    if(!Number.isFinite(dt) || dt<=0 || this.crashed) return;
    // Bound the solver step independently of monitor refresh. Never drop
    // simulated time on slow frames. Pausing after focus loss is a UI policy.
    const steps=Math.ceil(dt*240), h=dt/steps;
    const turn=limited(Number(controls.turn)||0,1);
    const gas=input(controls.gas), brake=input(controls.brake);
    for(let i=0;i<steps && !this.crashed;i++)
      this._step(h,turn,gas,brake,controls);
  }

  _steering(h,turn,{analog,wheel}) {
    const v=this.v;
    let target=0;
    // Calibrated steering wheels preserve the handwheel-to-road-wheel ratio.
    // Keys instead move a virtual input, easing small taps at high speed.
    if(wheel || analog) this._key=turn;
    else {
      const release=!turn || turn*this._key<0;
      const rise=.24+.011*Math.min(v,35);
      this._key+=limited(turn-this._key,h/(release ? .15 : rise));
    }
    if(this.cruise && Math.abs(turn)<.001 && Math.abs(this._key)<.001) {
      const d=Math.max(5.5,2.4+.75*v);
      const k=this._profile(this.s+.19*v);
      const feed=k/(1-k*this._lane);
      const course=this.theta+Math.atan2(this.vy,Math.max(.5,v));
      const command=feed-2*(this.x+d*Math.sin(course))/(d*d);
      target=limited(Math.atan(L*command)+UNDERSTEER*v*v*command,LOCK);
    } else if(wheel) {
      target=turn*LOCK;
    } else {
      // A gamepad retains extra authority for sudden avoidance manoeuvres.
      const a=analog?7.8:5.4;
      const scale=Math.min(LOCK,(L+UNDERSTEER*v*v)*a/(v*v+20));
      const k=this._key;
      target=scale*k*(analog ? .53+.47*k*k : .64+.36*k*k);
    }
    // Damped rack with finite handwheel velocity. Releasing the keyboard
    // centres the wheels but never resets yaw or returns to a lane.
    const w=wheel?65:24;
    const accel=w*w*(target-this.frontAngle)-1.86*w*this._rackRate;
    this._rackRate=limited(this._rackRate+h*accel,wheel?1.95:1.06);
    this.frontAngle=limited(this.frontAngle+h*this._rackRate,LOCK);
    this.wheelAngle=this.frontAngle*RATIO;
    this.steer=this.wheelAngle/WHEEL_LOCK;
  }

  _transmission(h,demand) {
    const base=this.v*RPM_PER_MS;
    const rpm=base*GEARS[this.gear];
    this._shiftLock=Math.max(0,this._shiftLock-h);
    this._shift=Math.max(0,this._shift-h);
    if(!this._shiftLock) {
      const previous=this.gear;
      if(this.gear<6 && rpm>2150+3610*demand*demand) this.gear++;
      else if(this.gear>1 && rpm<1110+1780*demand*demand &&
              base*GEARS[this.gear-1]<5500) this.gear--;
      if(this.gear!==previous) {
        this._shift=.24;
        this._shiftLock=.6;
      }
    }
    if(this.v<.3) this.gear=1;
    const converter=780+1150*demand;
    const target=Math.max(converter,base*GEARS[this.gear]);
    this.rpm+=lag(h,.105)*(Math.min(6450,target)-this.rpm);
    const torque=154+90*Math.sin(Math.PI*this.rpm/7700);
    const cut=this._shift>0?1-.56*Math.sin(Math.PI*this._shift/.24):1;
    return torque*GEARS[this.gear]*3.43*.9/.332*cut;
  }

  _step(h,turn,gas,brake,controls) {
    const {v,vy,yawRate:r,theta}=this, park=!!controls.parking;
    // A brief keyboard tap should permit small speed corrections. A held
    // key progressively depresses the pedal. Shift bypasses this virtual
    // foot travel for emergency braking. Analog devices retain their range.
    this._gasDuration=gas&&controls.digital&&!brake?this._gasDuration+h:0;
    this._brakeDuration=brake&&controls.digital?this._brakeDuration+h:0;
    if(controls.digital&&!controls.full) {
      gas*=.31+.69*smooth(input(this._gasDuration/2.35));
      brake*=.31+.69*smooth(input(this._brakeDuration/.98));
    }
    this._steering(h,turn,controls);
    const delta=this.frontAngle, sin=Math.sin(delta), cos=Math.cos(delta);
    const grade=this._profile(this.s,true);
    const resistance=MASS*(G*grade+.112*Math.tanh(v/.25))+.5*1.225*.64*v*v;
    const overrun=MASS*(.092+.019*GEARS[this.gear])*Math.tanh(v/2);
    const creep=MASS*.91*clamp(1-v/2.1,0,1);
    const assist=this.cruise && !park && !brake && !gas;
    const demand=assist?clamp((this.targetSpeed-v)*1.15,-2.2,1.95):0;
    const available=this._transmission(h,assist?clamp(demand/4,0,.6):(park || brake>.015?0:gas));
    if(assist) {
      const effort=MASS*demand+resistance+overrun-creep;
      gas=clamp(effort/(available+overrun),0,1);
      brake=clamp(-effort/(MASS*8.85),0,1);
    }
    // Brake override, progressive pedal travel and automatic creep in drive.
    this.brake+=(brake-this.brake)*lag(h,brake>this.brake ? .058 : .085);
    const power=park || brake>.015?0:gas;
    this.throttle+=(power-this.throttle)*lag(h,power>this.throttle ? .115 : .065);
    const drive=this.throttle*available+creep*(1-this.throttle)-overrun*(1-this.throttle);
    const stop=MASS*8.85*this.brake;
    const transfer=MASS*CG*limited(this.ax,8.9)/L;
    const fzF=MASS*G*B/L-transfer, fzR=MASS*G-fzF;
    const frontMax=MU*fzF, rearMax=MU*fzR;
    // Proportional braking with friction-circle limits at both axles. The
    // parking brake acts on the rear axle only. Near rest, prevent reverse.
    const frontBias=clamp(.61-.012*this.ax,.55,.76);
    // Approximate ABS / electronic brake distribution. Unloading the rear
    // under hard braking reduces its cornering reserve first. Release some
    // rear brake torque before the rear tyres saturate in a turn.
    const corner=Math.abs(v*v*Math.tan(delta)/(L+UNDERSTEER*v*v));
    const reserveF=clamp(.19+.09*corner,.2,.65);
    const reserveR=clamp(.31+.21*corner,.31,.85);
    const fxF=limited(drive-stop*frontBias,frontMax*Math.sqrt(1-reserveF*reserveF));
    const fxR=limited(-stop*(1-frontBias)-(park?MASS*3.7:0),
      rearMax*(park ? .98 : Math.sqrt(1-reserveR*reserveR)));
    const capF=Math.sqrt(frontMax*frontMax-fxF*fxF);
    const capR=Math.sqrt(rearMax*rearMax-fxR*fxR);
    const u=Math.max(v,2.5);
    this.slipFront=delta-Math.atan2(vy+A*r,u);
    this.slipRear=-Math.atan2(vy-B*r,u);
    const fyF=capF*Math.tanh(CF*this.slipFront/capF);
    const fyR=capR*Math.tanh(CR*this.slipRear/capR);
    const frontY=fyF*cos+fxF*sin;
    const dynamicY=(frontY+fyR)/MASS;
    const dynamicYaw=(A*frontY-B*fyR)/IZ;

    // The no-slip kinematic limit replaces the singular tyre equations at
    // walking speeds. Blend continuously as rolling tyres build lateral force.
    const blend=smooth(clamp((v-2.25)/3.25,0,1));
    // A rotating body frame changes the forward velocity component even
    // during a pure skid. Exclude that term from IMU and load-transfer cues.
    const ax=(fxF*cos+fxR-fyF*sin*blend-resistance)/MASS;
    this.v=clamp(v+(ax+vy*r)*h,0,54);
    this.ax=this.v===0 || this.v===54?(this.v-v)/h:ax;
    const lowYaw=this.v*Math.tan(delta)/L;
    const relax=lag(h,.04);
    this.yawRate=mix(r+(lowYaw-r)*relax,r+h*dynamicYaw,blend);
    this.vy=mix(vy+(B*lowYaw-vy)*relax,vy+h*(dynamicY-v*r),blend);
    if(!this.v) this.vy=this.yawRate=0;
    this.ay=mix(this.v*this.yawRate,dynamicY,blend);

    // Frenet equations: the inside lane travels a shorter arc. A car driven
    // straight on a bend accumulates heading error and runs off the road.
    const k=this._profile(this.s+.5*h*v);
    const denom=Math.max(.5,1-k*(this._lane+this.x));
    const speed=.5*(v+this.v), side=.5*(vy+this.vy);
    const yaw=.5*(r+this.yawRate);
    const mid=theta+.5*h*(yaw-k*speed/denom);
    const ds=h*(speed*Math.cos(mid)-side*Math.sin(mid))/denom;
    this.s+=ds;
    this.x+=h*(speed*Math.sin(mid)+side*Math.cos(mid));
    this.theta+=yaw*h-k*ds;
    this.curvature=k;
    this.slope=grade;
    this.sim+=h;

    // Sprung body response, positive nose-up pitch and left lean in a right turn.
    this._pitchRate+=h*(84*(.0039*limited(this.ax,10)-this.pitch)-12*this._pitchRate);
    this._rollRate+=h*(66*(.0086*limited(this.ay,10)-this.roll)-10.8*this._rollRate);
    this.pitch+=h*this._pitchRate;
    this.roll+=h*this._rollRate;
    this._checkRoad();
  }

  _checkRoad() {
    // Project the full 4.66 x 1.84 m footprint onto the road normal, rather
    // than waiting for the centre of the vehicle to cross a guardrail.
    const r=this.route, x=this._lane+this.x;
    const extent=.92*Math.abs(Math.cos(this.theta))+2.33*Math.abs(Math.sin(this.theta));
    const edge=r.lanes*r.laneWidth/2+(r.shoulder??0);
    const urban=r.id==='urban';
    const left=urban?edge-.14:edge-.345;
    const right=urban?edge-.14:edge+.16;
    if(x-extent<=-left) this.crashed=urban?'驶上左侧路缘':'碰到中央隔离墙';
    else if(x+extent>=right) this.crashed=urban?'驶上右侧路缘':'碰到右侧护栏';
    else if(Math.abs(this.theta)>Math.PI/2) this.crashed='车辆偏离行驶方向';
  }
}
