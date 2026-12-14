import test from 'node:test';
import assert from 'node:assert/strict';
import { Vehicle } from '../src/dynamics.js';
import { routes } from '../src/routes.js';

const [urban,freeway]=routes;
const flat=(route=urban,grade=0)=>({
  ...route,length:5000,points:[[0,0,0,0],[5000,0,grade*5000,-5000]],
});
const close=(actual,expected,tol=1e-8)=>
  assert.ok(Math.abs(actual-expected)<=tol,actual+' differs from '+expected);

test('Rolling start, upright at rest, creep and parking brake',()=>{
  const moving=new Vehicle(urban);
  assert.equal(moving.v,25*.44704);
  assert.equal(moving.cruise,false);
  const u=new Vehicle(flat(),{rolling:false});
  u.advance(3,{parking:true,gas:1});
  assert.equal(u.v,0);
  assert.equal(u.s,0);
  assert.equal(u.gear,1);
  assert.equal(u.throttle,0);
  u.advance(5);
  assert.ok(u.v>1 && u.v<2.1);
  assert.ok(u.s>0);
  u.advance(2,{parking:true});
  assert.equal(u.v,0);
});

test('Coasting loses speed, climbs cost more than descents',()=>{
  const [up,level,down]=[.03,0,-.03].map(grade=>{
    const u=new Vehicle(flat(urban,grade));
    const start=u.v;
    u.advance(5);
    assert.equal(u.x,0);
    assert.equal(u.theta,0);
    return start-u.v;
  });
  assert.ok(level>0);
  assert.ok(up-level>1 && level-down>1);
});

test('Pedal travel builds progressively, automatic gears shift and brake stays stopped',()=>{
  const u=new Vehicle(flat(),{rolling:false});
  const gears=new Set();
  for(let j=0;j<600;j++){
    u.advance(1/60,{gas:1});
    if(!j)assert.ok(u.throttle>0 && u.throttle<.3);
    assert.ok(u.rpm>=780 && u.rpm<6500);
    gears.add(u.gear);
  }
  assert.deepEqual([...gears],[1,2,3]);
  assert.ok(u.v>25 && u.v<35);
  u.advance(.5,{brake:1,gas:1});
  assert.ok(u.ax<-6 && u.pitch<0 && u.brake>.99);
  u.advance(5,{brake:1});
  assert.equal(u.v,0);
  const stop=u.s;
  u.advance(5,{brake:1});
  assert.equal(u.s,stop);
  assert.equal(u.gear,1);
  assert.equal(u.v,0);
});

test('Braking from freeway speed has a finite stop distance and does not reverse',()=>{
  const u=new Vehicle(flat(freeway));
  u.advance(6,{brake:1});
  assert.ok(u.s>45 && u.s<55);
  close(u.v,0);
  assert.equal(u.crashed,'');
});

test('Mechanical steering ratio, inertial response, tyre slip and self-centering',()=>{
  const u=new Vehicle(flat());
  const controls={turn:-.04,analog:true,wheel:true};
  u.advance(1/240,controls);
  assert.ok(u.steer<0 && u.steer>-.04);
  u.advance(.35,controls);
  close(u.steer,-.04,.0001);
  close(u.wheelAngle,u.steer*2.5*Math.PI);
  close(u.wheelAngle,u.frontAngle*14.4);
  assert.ok(u.slipFront<0 && u.slipRear<0 && u.roll<0);
  assert.ok(u.theta<0 && u.yawRate<0 && u.ay<0);
  const x=u.x;
  u.advance(.8);
  close(u.steer,0,.00001);
  assert.ok(u.x<x && u.theta<0,'straightened wheels must not undo a turn');
});

test('A thumbstick has finer response near centre and less travel at speed',()=>{
  const steer=(route,turn)=>{
    const u=new Vehicle(flat(route));
    u.advance(.28,{analog:true,turn});
    return u.steer;
  };
  assert.ok(steer(urban,.4)<.4*steer(urban,1));
  assert.ok(steer(freeway,.4)<steer(urban,.4));
});

test('Manual car follows its own heading, leaves a bend, freezes and can recover explicitly',()=>{
  const u=new Vehicle(freeway);
  u.advance(2);
  assert.equal(u.steer,0);
  assert.equal(u.yawRate,0);
  assert.ok(u.theta>.02 && u.x>.25);
  u.advance(8);
  assert.match(u.crashed,/右侧/);
  const {s,sim}=u;
  u.advance(2,{gas:1});
  assert.equal(u.s,s);
  u.resetLane();
  assert.equal(u.crashed,'');
  assert.equal(u.sim,sim);
  assert.equal(u.s,s);
  for(const k of ['x','theta','v','vy','steer','wheelAngle','yawRate','pitch','roll'])assert.equal(u[k],0);
  u.advance(.25,{gas:1});
  assert.ok(u.s>s);
});

test('All lanes are accessible but road boundaries stop the experiment',()=>{
  const u=new Vehicle(flat(urban));
  u.x=-2*urban.laneWidth;
  u.advance(.2);
  assert.equal(u.crashed,'');
  u.advance(3,{turn:-1});
  assert.match(u.crashed,/左侧路缘/);
  const highway=new Vehicle(flat(freeway));
  highway.advance(5,{turn:-1});
  assert.match(highway.crashed,/中央隔离墙/);
});

for(const route of routes) {
  test(route.id+' manual key inputs yield a full lane change and countersteer',()=>{
    const u=new Vehicle(flat(route));
    const duration=route===urban ? .75 : .8;
    u.advance(duration,{turn:-1});
    u.advance(.6);
    u.advance(duration,{turn:1});
    u.advance(1);
    assert.equal(u.crashed,'');
    close(u.x,-route.laneWidth,.25);
    close(u.theta,0,.015);
  });

  test(route.id+' assisted cruise completes the course with bounded error',()=>{
    const u=new Vehicle(route,{cruise:true});
    let maxOffset=0,maxSpeedError=0,maxRoll=0;
    while(!u.crashed && u.s<route.length && u.sim<200) {
      u.advance(1/30);
      maxOffset=Math.max(maxOffset,Math.abs(u.x));
      maxSpeedError=Math.max(maxSpeedError,Math.abs(u.v-u.targetSpeed));
      maxRoll=Math.max(maxRoll,Math.abs(u.roll));
    }
    assert.equal(u.crashed,'');
    assert.ok(u.s>=route.length && maxOffset<.1 && maxSpeedError<.1);
    assert.ok(maxRoll>.001);
  });

  test(route.id+' manual mode is controllable using only discrete steering and gas',()=>{
    // An independent test driver sees current road curvature, position and
    // motion every 160 ms and can only press A, D, W, or release the keys.
    const u=new Vehicle(route);
    let worst=0;
    while(!u.crashed && u.s<route.length && u.sim<210) {
      const desired=u.v*u.v*u.curvature-1.25*u.x-1.95*(u.theta*u.v+u.vy);
      const error=desired-.45*u.v*u.yawRate;
      const turn=Math.abs(error)<.19?0:Math.sign(error);
      u.advance(.16,{turn,gas:u.v<u.targetSpeed-.2?1:0});
      worst=Math.max(worst,Math.abs(u.x));
    }
    assert.ok(!u.cruise && !u.crashed && u.s>=route.length);
    assert.ok(worst<.8);
  });
}

test('Emergency braking in a bend preserves yaw stability and permits cruise recovery',()=>{
  const u=new Vehicle(freeway,{cruise:true});
  while(u.s<510)u.advance(1/60);
  u.advance(5,{brake:1});
  assert.equal(u.v,0);
  assert.ok(Math.abs(u.theta)<.05 && Math.abs(u.x)<.15);
  u.advance(25);
  assert.equal(u.crashed,'');
  close(u.v,u.targetSpeed,.15);
});

test('Input replay agrees across render rates, and zero-duration input is inert',()=>{
  const replay=hz=>{
    const u=new Vehicle(flat(freeway));
    u.advance(0,{turn:1});
    for(let i=0;i<3*hz;i++)
      u.advance(1/hz,{turn:i<hz/2?-1:i<hz?1:0,brake:i>=hz ? .25 : 0});
    return u;
  };
  const a=replay(30),b=replay(120);
  for(const k of ['sim','s','v','x','theta','gear','rpm','pitch','roll'])close(a[k],b[k]);
});
