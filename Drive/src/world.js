import * as T from 'three';
import { driverProjection,sightline } from './view.js';
import { addBuildings } from './buildings.js';
import { addTraffic } from './traffic.js';
import { buildRoad } from './road.js';
import { plant } from './plant.js';
import { addPedestrians } from './sidewalk.js';
import { addSigns } from './signs.js';

export function rng(seed) {
  return () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
}

// Local axes follow the survey tangent. No geographic coordinates are sent to a server.
function reference(route) {
  const p=route.points;
  const tangents = p.map(([s,x,y,z],i)=>{
    let a=p[Math.max(0,i-1)],b=p[Math.min(p.length-1,i+1)];
    return [1,2,3].map(k=>(b[k]-a[k])/(b[0]-a[0]));
  });
  function pos(s){
    let lo=0,hi=p.length-1;
    while (lo+1<hi) {const m=(lo+hi)>>1; if (s<p[m][0]) hi=m; else lo=m;}
    const a=p[lo],b=p[hi],span=b[0]-a[0],t=(s-a[0])/span;
    if(t<0||t>1) {
      const i=t<0?lo:hi,c=p[i],d=tangents[i],u=s-c[0];
      return new T.Vector3(c[1]+d[0]*u,c[2]+d[1]*u,c[3]+d[2]*u);
    }
    const w=t*t*(3-2*t),f=span*t*(1-t)*(1-t),g=span*(t-1)*t*t;
    const h=k=>a[k]+(b[k]-a[k])*w+tangents[lo][k-1]*f+tangents[hi][k-1]*g;
    return new T.Vector3(h(1),h(2),h(3));
  }
  function yaw(s){
    const d=pos(s+0.25).sub(pos(s-0.25));return Math.atan2(-d.x,-d.z);
  }
  function at(s,x=0,h=0){
    const p=pos(s),y=yaw(s); p.x+=x*Math.cos(y); p.z-=x*Math.sin(y); p.y+=h;return p;
  }
  return {at,yaw};
}

export async function loadAssets(){
  const load=new T.TextureLoader();
  const keys=['sky','asphalt','canopy','facades','sprays','materials'];
  const assets={};
  await Promise.all(keys.map(async k=>{
    const m=await load.loadAsync(globalThis.ROAD_ASSETS?.[k]||'./assets/'+k+'.webp');
    m.colorSpace=T.SRGBColorSpace;
    assets[k]=m;
  }));
  const atlas=assets.materials.image;
  for(const [i,k] of ['wall','grass','paving','forestfloor'].entries()){
    const c=document.createElement('canvas'), w=atlas.width/2,h=atlas.height/2;
    c.width=c.height=768;
    c.getContext('2d').drawImage(atlas,(i%2)*w+5,Math.floor(i/2)*h+5,w-10,h-10,0,0,768,768);
    assets[k]=new T.CanvasTexture(c);
    assets[k].colorSpace=T.SRGBColorSpace;
  }
  for(const k of ['asphalt','wall','grass','paving','forestfloor']){
    const m=assets[k];
    m.wrapS=m.wrapT=T.MirroredRepeatWrapping;m.anisotropy=12;
  }
  return assets;
}

export function makeWorld(route, signs, assets) {
  const scene=new T.Scene(), {at,yaw}=reference(route);
  const camera=new T.PerspectiveCamera(51,16/9,.12,1120);
  // The sight line through the left-hand steering column is x=695/1920.
  // Keep the road physically straight, not yawed toward the passenger seat.
  driverProjection(camera);
  const rear=new T.PerspectiveCamera(16,3.5,.28,236);
  const driverMirror=new T.PerspectiveCamera(20,2,.18,180);
  const passengerMirror=new T.PerspectiveCamera(22,2.16,.18,180);
  scene.background=new T.Color(0xc7dae4);
  scene.fog=new T.FogExp2(0xc7d6da,0.00338);
  const sun=new T.DirectionalLight(0xfff0cf,2.42);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-52,right:52,top:54,bottom:-54,near:1,far:230});
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias=-.00018;sun.shadow.normalBias=.024;
  scene.add(new T.HemisphereLight(0xd5e6ff,0xffefd6,1.68),sun,sun.target);
  const skyGeo=new T.SphereGeometry(870,96,48);
  const sky=new T.Mesh(skyGeo,new T.MeshBasicMaterial({map:assets.sky,side:T.BackSide,depthWrite:false,fog:false}));
  const uv=skyGeo.attributes.uv;
  for(let i=0;i<uv.count;i++){
    uv.setXY(i,1-uv.getX(i),Math.max(0,(uv.getY(i)-.49)*3.35));
  }
  sky.rotation.y=1.05;sky.renderOrder=-50;scene.add(sky);
  const queues=new Map(),unit=new T.BoxGeometry(),cubeMat=new T.MeshLambertMaterial({color:0xffffff});
  const rod=new T.CylinderGeometry(.5,.5,1,10);
  const mat4=new T.Matrix4(), rot=new T.Quaternion(),vec=new T.Vector3();
  const up=new T.Vector3(0,1,0);
  function queue(s,geo,material,p,q,size){
    const plain=!material?.isMaterial;
    const m=plain?cubeMat:material;
    const key=Math.floor(s/140)+'/'+geo.id+'/'+m.id;
    let batch=queues.get(key);
    if(!batch){batch={geo,m,objects:[]};queues.set(key,batch);}
    batch.objects.push([mat4.compose(p,q,size).clone(),plain?material:null]);
  }
  function box(s,x,h,w,H,d,material,angle=0){
    queue(s,unit,material,at(s,x,h),rot.setFromAxisAngle(up,yaw(s)+angle),vec.set(w,H,d));
  }
  function pole(s,x,y,ds,dx,dy,diam,color){
    const a=at(s,x,y),b=at(s+ds,x+dx,y+dy),p=a.clone().lerp(b,.5);
    queue(s,rod,color,p,rot.setFromUnitVectors(up,b.clone().sub(a).normalize()),vec.set(diam,a.distanceTo(b),diam));
  }
  function flush(){
    for (const {geo,m,objects} of queues.values()){
      const mesh=new T.InstancedMesh(geo,m,objects.length);
      objects.forEach(([matrix,col],i)=>{
        mesh.setMatrixAt(i,matrix);
        if(col!==null)mesh.setColorAt(i,new T.Color(col));
      });
      mesh.castShadow=mesh.receiveShadow=true;
      mesh.computeBoundingSphere();scene.add(mesh);
    }
    queues.clear();
  }
  function plane(s,x,y,w,h,material,angle=0) {
    const o=new T.Mesh(new T.PlaneGeometry(w,h),material);
    o.position.copy(at(s,x,y));o.rotation.y=yaw(s)+angle;
    o.receiveShadow=true;scene.add(o);return o;
  }
  const ctx={scene,route,at,yaw,rand:rng(824),box,pole,plane,assets,signs};
  buildRoad(ctx); plant(ctx);addBuildings(ctx);
  const setSigns=addSigns(ctx);
  flush();
  const moveTraffic=addTraffic(ctx), walkers=addPedestrians(ctx);
  const lane=(route.lanes-1)*route.laneWidth/2;
  const dir=new T.Vector3(52,85,49);
  // Eye is offset to the left seat of a 1.84 m car. Body motion and
  // forward sightline both follow the simulated heading, including on bends.
  let lastMirror=-Infinity;
  function position(s,t,speed,lateral=0,heading=0,body=null,recover=false) {
    const x=lane+lateral, azimuth=yaw(s)-heading;
    const heave=Math.min(1,speed/9)*(.0029*Math.sin(s*1.75)+.0014*Math.sin(s*3.09)+.0038*Math.sin(s*.56));
    const roll=body?.roll||0, pitch=body?.pitch||0;
    const eye=at(s,x,1.305+heave-.25*roll);
    const offset=sightline.seatX-.39*roll;
    eye.x+=offset*Math.cos(azimuth); eye.z-=offset*Math.sin(azimuth);
    camera.position.copy(eye);
    const grade=Math.atan2(at(s+6,x).y-at(s-6,x).y,12);
    camera.rotation.set(grade-.032+pitch*.74,azimuth,roll*.62,'YXZ');
    rear.position.copy(eye);
    rear.position.y+=.15;
    rear.position.x-=sightline.seatX*Math.cos(azimuth);rear.position.z+=sightline.seatX*Math.sin(azimuth);
    rear.rotation.set(-grade-.037-pitch*.62,azimuth+Math.PI,-roll*.62,'YXZ');
    // Left exterior mirror has a different optical centre from the roof pod.
    driverMirror.position.copy(eye);
    driverMirror.position.x-=.70*Math.cos(azimuth)+.48*Math.sin(azimuth);
    driverMirror.position.z+=.70*Math.sin(azimuth)-.48*Math.cos(azimuth);
    driverMirror.position.y-=.19;
    driverMirror.rotation.set(-grade-.055-pitch*.62,azimuth+Math.PI-.245,-roll*.62,'YXZ');
    passengerMirror.position.copy(eye);
    passengerMirror.position.x+=1.425*Math.cos(azimuth)-.48*Math.sin(azimuth);
    passengerMirror.position.z-=1.425*Math.sin(azimuth)+.48*Math.cos(azimuth);
    passengerMirror.position.y-=.19;
    passengerMirror.rotation.set(-grade-.055-pitch*.62,azimuth+Math.PI+.28,-roll*.62,'YXZ');
    sky.position.copy(eye);
    const focus=at(s+22,0,0);
    sun.target.position.copy(focus);sun.position.copy(focus).add(dir);
    setSigns(s);walkers(s,t);
    return moveTraffic(s,t,speed,lateral,recover);
  }
  function mirror(renderer,target,sideTarget,rightTarget,t,force=false){
    if(!force && t>=lastMirror && t-lastMirror<1/20)return;
    const old=renderer.getRenderTarget(),auto=renderer.shadowMap.autoUpdate;
    // Reuse the main camera's last shadow map and shorten the view distance.
    // The sky follows the car so reducing its radius preserves its projection.
    lastMirror=t;
    try{
      renderer.shadowMap.autoUpdate=false;
      renderer.setRenderTarget(target);sky.scale.setScalar(.22);
      renderer.render(scene,rear);
      renderer.setRenderTarget(sideTarget);sky.scale.setScalar(.175);
      renderer.render(scene,driverMirror);
      renderer.setRenderTarget(rightTarget);
      renderer.render(scene,passengerMirror);
    }finally{
      sky.scale.setScalar(1);
      renderer.setRenderTarget(old);renderer.shadowMap.autoUpdate=auto;
    }
  }
  function dispose(){
    const maps=new Set(), materials=new Set(), meshes=new Set();
    scene.traverse(o=>{
      if(o.geometry)meshes.add(o.geometry);
      if(o.isInstancedMesh)o.dispose();
      if(o.material)for(const m of [o.material].flat())materials.add(m);
    });
    materials.forEach(m=>{for(const v of Object.values(m))if (v?.isTexture)maps.add(v);m.dispose();});
    maps.forEach(m=>{if(!Object.values(assets).includes(m))m.dispose();});
    meshes.forEach(g=>g.dispose());sun.shadow.dispose();
  }
  return {scene,camera,position,mirror,dispose,at,lane};
}
