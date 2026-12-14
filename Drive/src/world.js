import * as T from 'three';
import { addBuildings } from './buildings.js';
import { addTraffic } from './traffic.js';
import { buildRoad } from './road.js';
import { plant } from './plant.js';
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
  const [sky,asphalt,canopy]=await Promise.all(['sky','asphalt','canopy'].map(k=>load.loadAsync(globalThis.ROAD_ASSETS?.[k]||'./assets/'+k+'.webp')));
  for(const m of [sky,asphalt,canopy]) m.colorSpace=T.SRGBColorSpace;
  asphalt.wrapS=asphalt.wrapT=T.MirroredRepeatWrapping;asphalt.anisotropy=12;
  return {sky,asphalt,canopy};
}

export function makeWorld(route, signs, assets) {
  const scene=new T.Scene(), {at,yaw}=reference(route);
  const camera=new T.PerspectiveCamera(57,16/9,.12,1120);
  scene.fog=new T.FogExp2(0xb8d4e2,0.00285);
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
  const moveTraffic=addTraffic(ctx);
  const lane=(route.lanes-1)*route.laneWidth/2;
  const dir=new T.Vector3(52,85,49);
  function position(s,t,speed,lateral=0,heading=0,brake=0) {
    const x=lane+lateral;
    const eye=at(s,x,1.43+.003*Math.sin(s*2.5));
    camera.position.copy(eye);
    const ahead=at(s+16,x,1.43);
    camera.rotation.order='YXZ';
    camera.rotation.set(Math.atan2(ahead.y-eye.y,16)-.032-.008*brake,
      yaw(s+2)-heading,0,'YXZ');
    sky.position.copy(eye);
    const focus=at(s+24,0,0);
    focus.multiplyScalar(10).round().multiplyScalar(.1);
    sun.target.position.copy(focus);sun.position.copy(focus).add(dir);
    setSigns(s);moveTraffic(s,t,speed);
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
  return {scene,camera,position,dispose,at,lane};
}
