import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../vendor/three.module.min.js';
import {driverProjection,sightline} from '../src/view.js';
import {routes} from '../src/routes.js';
import {plan} from '../src/study.js';

function project(camera,v){
  const p=v.clone().project(camera);
  return [(p.x+1)*960,(1-p.y)*540];
}
const cabin=driverProjection(new T.PerspectiveCamera(2*Math.atan(540/1050)*180/Math.PI,16/9,10,4900),true);
const road=driverProjection(new T.PerspectiveCamera(51,16/9,.12,1120));
const interiorPoint=(x,y,d)=>new T.Vector3((x-960)*d/1050,(540-y)*d/1050,-d);

test('Left-hand steering column, instrument centre and straight-ahead ray share a sightline',()=>{
  assert.ok(sightline.seatX<-.3);
  const [cx]=project(cabin,new T.Vector3(0,-777,-1390));
  const [ix]=project(cabin,interiorPoint(960,920,1710));
  const [rx]=project(road,new T.Vector3(0,0,-200));
  assert.ok(cx/1920>.33&&cx/1920<.40);
  assert.ok(Math.abs(cx-ix)<1e-5&&Math.abs(cx-rx)<1e-5);
  const [screen,sy]=project(cabin,interiorPoint(1553,875,2092));
  assert.ok(screen>1050&&sy>560);
  const [passenger]=project(cabin,interiorPoint(2310,1080,1960));
  assert.ok(passenger>screen+400&&passenger<1920);
});

for(const route of routes)test(route.id+' sign centres are within clear windshield at the designed onsets',()=>{
  const path=route.points;
  function at(s){
    let i=path.findIndex(p=>p[0]>s);
    if(i<0)i=path.length-1;
    i=Math.max(1,i);
    const a=path[i-1],b=path[i];
    const va=new T.Vector3(...a.slice(1)),vb=new T.Vector3(...b.slice(1));
    const yaw=Math.atan2(va.x-vb.x,va.z-vb.z);
    const pitch=Math.atan2(vb.y-va.y,b[0]-a[0]);
    return {p:va.lerp(vb,(s-a[0])/(b[0]-a[0])),yaw,pitch};
  }
  const offset=(loc,x,h)=>loc.p.clone().add(new T.Vector3(x*Math.cos(loc.yaw),h,-x*Math.sin(loc.yaw)));
  const urban=route.id==='urban',right=route.laneWidth*(route.lanes-1)/2;
  for(const mode of ['mixed','change'])for(const trial of plan(route,mode,'P001')){
    const eye=at(trial.onset),sign=at(trial.s);
    road.position.copy(offset(eye,right+sightline.seatX,1.305));
    road.rotation.set(eye.pitch-.032,eye.yaw,0,'YXZ');road.updateMatrixWorld();
    const dx=route.laneWidth*route.lanes/2+route.shoulder+(urban?1.23:1.45);
    const [x,y]=project(road,offset(sign,dx,urban?2.8:3.05));
    assert.ok(x>360&&x<1500&&y>220&&y<545,JSON.stringify({trial,x,y}));
  }
  road.position.set(0,0,0);road.rotation.set(0,0,0);road.updateMatrixWorld();
});
