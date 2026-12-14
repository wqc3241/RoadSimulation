import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshot, calibrate, readControls, InputTimeline } from '../src/controls.js';
import { Vehicle } from '../src/dynamics.js';
import { routes } from '../src/routes.js';
const keys=(...keys)=>readControls(new Set(keys));
const pad=(axes,buttons=[],id='rig')=>({axes,id,buttons:Array.from({length:8},(_,i)=>({value:buttons[i]||0}))});
const snap=(...values)=>snapshot(pad(...values));
const samples=[
  snap([0,1,1]),snap([-.96,1,1]),snap([1,1,1]),snap([0,-1,1]),snap([0,1,-1]),snap([0,1,1],[0,1])
];

test('Wheel enrollment preserves independent inverted pedals, asymmetrical travel and confirmation',()=>{
  const config=calibrate(samples);
  const a=readControls(new Set(),3,pad([-.48,0,-.25],[0,1]),config);
  assert.ok(a.wheel&&a.analog&&a.space);
  assert.ok(Math.abs(a.turn+.5)<.01&&Math.abs(a.gas-.5)<.02&&Math.abs(a.brake-.625)<.02);
  assert.throws(()=>readControls(new Set(),3,pad([0,1,1],[],'other'),config));
  assert.throws(()=>readControls(new Set(),3,null,config));
});
test('Enrollment rejects incorrect lock, duplicated pedal and button held at rest',()=>{
  for(const [i,j] of [[1,2],[4,3],[5,0]]){
    const d=samples.slice();d[i]=d[j];assert.throws(()=>calibrate(d));
  }
  const c=calibrate([snap([0,0]),snap([-1,0]),snap([1,0]),snap([0,-1]),snap([0,1]),snap([0,0],[1])]);
  const a=readControls(new Set(),3,pad([0,.6]),c);
  assert.ok(a.gas===0&&a.brake>.5&&a.brake<.62);
});
test('Standard controller dead zone and triggers are mapped explicitly',()=>{
  const device={...pad([.01],[1,0,0,0,0,1,.75,.3]),mapping:'standard'};
  const a=readControls(new Set(),1,device);
  assert.ok(a.space&&a.signalRight&&a.brake>.73&&a.gas<.3);
  assert.ok(a.turn===0&&a.analog&&!a.wheel);
  assert.equal(keys('KeyD','Space').turn,1);
  assert.equal(keys('KeyQ').signalLeft,true);
  assert.equal(readControls(new Set(['KeyW']),0,device).brake,0);
});
test('Keyboard lets the driver meter braking and demand emergency deceleration',()=>{
  const u=new Vehicle(routes[0]),v=new Vehicle(routes[0]);
  u.advance(.28,keys('ArrowDown'));v.advance(.28,keys('ShiftLeft','KeyS'));
  assert.ok(u.brake>.3&&u.brake<.5&&v.brake>.97&&u.v>v.v);
  u.advance(2.5,keys('KeyS'));assert.equal(u.v,0);
  const p=new Vehicle(routes[0],{rolling:false});
  p.advance(.5,keys('KeyW'));assert.ok(p.throttle>.28&&p.throttle<.5);
  p.advance(2,keys('KeyW'));assert.ok(p.throttle>.97);
});
test('Sub-frame key taps are integrated in order, exactly once',()=>{
  const timeline=new InputTimeline(),input=keys('ArrowLeft'),u=new Vehicle(routes[0]),v=new Vehicle(routes[0]);
  timeline.push(10,keys());timeline.push(25,input);timeline.advance(u,0,50,keys());
  v.advance(.01);v.advance(.015,input);v.advance(.025);
  assert.ok(u.wheelAngle<0);
  assert.equal(u.wheelAngle,v.wheelAngle);assert.equal(timeline.samples.length,0);
});
