import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../vendor/three.module.min.js';
import { Vehicle } from '../src/dynamics.js';
import { routes } from '../src/routes.js';

// Resolve the same import-map entry as index.html without needing a package install.
const url=new URL('../vendor/three.module.min.js',import.meta.url);
const code=readFileSync(new URL('../src/traffic.js',import.meta.url),'utf8').replace("'three'","'"+url.href+"'");
const {addTraffic}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
function road(route){
  let state=194273;
  const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
  return addTraffic({scene:new T.Scene(),route,rand,at:(s,x,y)=>new T.Vector3(x,y,-s),yaw:()=>0,assets:{}});
}

for(const route of routes)test(route.id+' vehicle interacts with actual traffic, including contact and recovery',()=>{
  const car=new Vehicle(route,{cruise:true}),update=road(route);
  let min=Infinity;
  while(car.s<route.length&&car.sim<210&&!car.crashed){
    car.advance(.05);
    const status=update(car.s,car.sim,car.v,car.x);
    min=Math.min(min,status.leadGap);
    assert.equal(status.collision,false);
  }
  assert.ok(car.s>=route.length&&min>50&&min<150);
  update(0,0,0);
  for(let t=.25;t<30;t+=.25)assert.equal(update(0,t,0).collision,false);
  update(0,0,0);
  let t=0,hit=false;
  while(!hit&&t<10){t+=.025;hit=update(50*t,t,50).collision;}
  assert.ok(hit);
  assert.ok(!update(50*t,t,0,0,true).collision);
});
