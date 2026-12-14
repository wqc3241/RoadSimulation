import * as T from 'three';

// A single surface batch per material. Each strip follows the horizontal and vertical alignment.
function surface(scene,at,mat,name='Road surface',raised=false){
  const p=[],uv=[],idx=[],rgb=[];
  function quad(a,b,c,d,u,v,U,V,tone) {
    const i=p.length/3;
    for (const q of [a,b,c,d]){p.push(q.x,q.y,q.z);rgb.push(...tone);}
    uv.push(u,v,U,v,u,V,U,V);idx.push(i,i+1,i+2,i+2,i+1,i+3);
  }
  function band(start,end,left,right,height,color,repeat=6,step=4){
    const point=(s,x)=>{
      const px=typeof x==='function'?x(s):x;
      const h=typeof height==='function'?height(s,px):height;
      return at(s,px,h);
    };
    let a=point(start,left),b=point(start,right);
    const tone=new T.Color(color).toArray();
    for(let s=start;s<end;s+=step){
      const t=Math.min(end,s+step),c=point(t,left),d=point(t,right);
      quad(a,b,c,d,0,s/repeat,a.distanceTo(b)/repeat,t/repeat,tone);
      a=c;b=d;
    }
  }
  // Sweep a section along the alignment. Shared vertices keep the shading
  // continuous around curves. Repeat in metres instead of stretching one
  // photograph along the whole route. Profile points are [x,y,sRGB tint].
  function sweep(start,end,profile,repeat,step=3,variation=0,vertical=false){
    const n=profile.length, count=Math.ceil((end-start)/step);
    const section=profile.map(([x,h,c],i)=>{
      const prev=profile[i-1];
      return {x,h,tone:new T.Color(c),dist:i?Math.hypot(x-prev[0],h-prev[1]):0};
    });
    for(let i=0;i<=count;i++){
      const s=start+(end-start)*i/count;
      let across=0;
      for(let j=0;j<n;j++){
        const {x,h,tone,dist}=section[j], a=at(s,x,h);
        const t=p.length/3;
        p.push(a.x,a.y,a.z);
        const m=1+variation*(.57*Math.sin(.11*s+.37*x)+.28*Math.sin(.048*s-1.55*x)+.15*Math.sin(.43*s-x));
        rgb.push(tone.r*m,tone.g*m,tone.b*m);
        across+=dist;
        if(vertical)uv.push(s/repeat,across/repeat);
        else uv.push(across/repeat,s/repeat);
        if(i&&j)idx.push(t-n-1,t-n,t-1, t-1,t-n,t);
      }
    }
  }
  function patch(s0,s1,x0,x1,h,color){
    quad(at(s0,x0,h),at(s0,x1,h),at(s1,x0,h),at(s1,x1,h),0,0,1,1,new T.Color(color).toArray());
  }
  function finish(){
    if(!p.length)return;
    const g=new T.BufferGeometry();
    for(const [key,arr,n] of [['position',p,3],['uv',uv,2],['color',rgb,3]])
      g.setAttribute(key,new T.Float32BufferAttribute(arr,n));
    g.setIndex(idx);g.computeVertexNormals();
    mat.side=T.DoubleSide;mat.vertexColors=true;
    const o=new T.Mesh(g,mat);o.name=name;o.receiveShadow=true;o.castShadow=raised;scene.add(o);
  }
  return {band,sweep,patch,finish};
}

function sheet(text,w,h,{bg='#126147',font=65,arrow=false,fg='#fff',outline=true}={}){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  const g=c.getContext('2d');
  g.fillStyle=bg;g.fillRect(0,0,w,h);
  g.fillStyle=fg;g.strokeStyle=fg;g.lineWidth=Math.max(3,w/120);
  if(outline){g.beginPath();g.roundRect(9,9,w-18,h-18,16);g.stroke();}
  g.font='bold '+font+'px Arial, sans-serif';g.textAlign='center';g.textBaseline='middle';
  const lines=text.split('|');
  lines.forEach((line,i)=>g.fillText(line,w/2,h/2+(i-(lines.length-1)/2)*font*1.08,w-43));
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return new T.MeshLambertMaterial({map});
}

function urbanCross(ctx,c,edge,other,concrete,street){
  const {s,name,angle:a,width,side,type}=c,{box,pole,plane}=ctx;
  const k=Math.tan(a),l=side===1?edge:-93,r=side===-1?-other:93;
  const mid=(l+r)/2;
  box(s+mid*k,mid,-.039,(r-l)/Math.cos(a),.074,width,street,a);
  for (const [lo,hi] of [[l,-other],[edge,r]])if(hi>lo){
    const m=(lo+hi)/2;
    box(s+m*k,m,.003,(hi-lo)/Math.cos(a),.01,.14,0xe7b136,a);
  }
  if(type!=='signal')return;
  const signalS=s+width*.62+2;
  const right=edge+1.4;
  box(signalS,right,.25,.61,.54,.61,concrete);
  for(const dx of [-.17,.17])for(const ds of [-.17,.17])
    pole(signalS+ds,right+dx,.42,0,0,.17,.035,0x655e55);
  pole(signalS,right,0,0,0,7.8,.21,0x4c5153);
  pole(signalS,right,7.4,0,-right-4.8,0,.145,0x424749);
  pole(signalS,right,6.1,0,-3,1.3,.08,0x535355);
  const green=new T.MeshBasicMaterial({color:0x39ff95});
  for(const x of [-3.4,0,3.4]){
    box(signalS,x,6.33,.48,1.38,.33,0x20211f);
    box(signalS-.18,x,6.33,.52,1.42,.045,0xdaa32e);
    pole(signalS,x,7,0,0,.42,.055,0x212526);
    for(let i=0;i<3;i++) {
      const h=6.77-i*.44;
      pole(signalS-.20,x,h,-.18,0,0,.38,0x242725);
      pole(signalS-.38,x,h,-.012,0,0,.292,i===2?green:(i===0?0x4d2823:0x584831));
      box(signalS-.42,x,h+.16,.33,.03,.24,0x141715);
    }
  }
  plane(signalS-.13,1.67,6.41,2.38,.57,sheet(name,768,180,{font:100}));
  pole(signalS,1.67,6.67,0,0,.73,.04,0x73736d);
  // Backplates, walk signal and pedestrian push-button at the near corner.
  for(const x of [-3.4,0,3.4]) {
    box(signalS+.17,x,6.33,.74,1.58,.05,0x222626);
    pole(signalS,x-.11,7.2,0,.22,0,.07,0x9c998c);
  }
  box(signalS,right-.31,2.64,.51,.55,.29,0x2e3031);
  box(signalS-.15,right-.31,2.64,.46,.49,.03,0x1a1a19);
  box(signalS-.18,right-.31,2.91,.5,.05,.25,0xc59b44);
  for(let i=0;i<4;i++)
    box(signalS-.17,right-.38+i*.047,2.68,.029,.14-.016*Math.abs(i-1),.02,0xf87839);
  box(signalS-.17,right-.307,2.585,.17,.115,.02,0xf97836);
  box(signalS,right-.14,1.14,.18,.34,.12,0xe0b63f);
  pole(signalS-.07,right-.14,1.1,-.04,0,0,.076,0x333a3a);
  const line=s-width*.6-4;
  box(line,0,.011,edge*2-.35,.012,.39,0xe1e0d9);
  for(let x=-edge+.57;x<edge;x+=1.03)box(line+2.4+x*k*.38,x,.012,.53,.013,2.45,0xe0ded4,a*.38);
}

function freewayCross(ctx,c,edge,other,concrete,street){
  const {box,plane,pole}=ctx;
  const {s,name,angle:a,width:w}=c;
  if(c.type!=='overpass'){
    for(const x of [-other,edge]){
      box(s,x,.48,.34,1.05,w+12,concrete);
      box(s,x,1.04,.4,.12,w+12,0xe5ddc7);
    }
    const water=c.type==='river';
    box(s,0,-5.4,180,.36,w,water?0x618995:street,a);
    for(const j of [-1,1]){
      const t=s+j*(w*.5+5.5);
      box(t,-6.6,.009,edge+other,.011,.105,0x272624);
      box(t+.067,-6.6,.011,edge+other,.012,.028,0x756e64);
    }
    if(water) {
      for (const dx of [edge+.65,edge+2.47])pole(s-w/2-26,dx,0,0,0,3.4,.075,0x838379);
      plane(s-w/2-26.07,edge+1.56,2.96,2.83,.83,sheet('Red Cedar River',768,224,{font:81}));
    }
    return;
  }
  const deckY=6.35;
  box(s,0,deckY,132,.85,w,concrete,a);
  for(let j=-w/2+.78;j<w/2;j+=1.6){
    box(s+j*Math.cos(a),-j*Math.sin(a),5.74,114,.55,.38,0x655f52,a);
  }
  for(const j of [-1,1]){
    const t=s+j*w*.49*Math.cos(a),x=-j*w*.49*Math.sin(a);
    box(t,x,7.16,122,.9,.44,concrete,a);
    box(t,x,7.72,122,.19,.52,0xcac8c0,a);
    for(let d=-27;d<36;d+=3)box(t+d*Math.sin(a),x+d*Math.cos(a),7.96,.07,.5,.07,0x6d6e65,a);
    box(t,x,8.19,121,.08,.09,0x514e48,a);
  }
  for(const x of [edge+5,-6.6,-other-5]){
    const t=s+x*Math.tan(a);
    box(t,x,5.15,1.9,.74,w+.24,concrete,a);
    for (const k of [-.35,0,.35])pole(t+k*w,x,-2,0,0,7.2,1.32,0x9b9689);
  }
  plane(s-w*.5-.45,0,6.84,3.75,.83,sheet(name,900,200,{font:98}),a);
}

// The ramps are visual context. The researcher's driving path stays on the main line.
function interchange(ctx,asphalt,mark){
  const {box,pole,plane}=ctx;
  const pos=ctx.route.ramps.find(r=>r.side<0&&r.type==='exit').s;
  const gantry=pos-137;
  for(const x of [-6.7,7.55]){
    pole(gantry,x,0,0,0,8.58,.32,0x9d9f9a);
    pole(gantry,x,0,0,0,.8,.64,0x8e8b83);
  }
  for(const y of [6.5,8.4])pole(gantry,-6.7,y,0,14.25,0,.22,0x999b98);
  for(let i=0;i<7;i++)pole(gantry,-6.7+i*2,6.5,0,2,1.9,.1,0x81837c);
  plane(gantry-.41,-3.4,7.56,5.95,2.92,sheet('I-496   WEST|↖   Lansing',1180,580,{font:154}));
  plane(gantry-.42,-5.07,9.38,2.65,.75,sheet('LEFT',620,165,{font:110,bg:'#fbbc24',fg:'#151b19'}));
  plane(gantry-.41,3.03,7.56,6.49,2.92,sheet('US 127   NORTH|Clare     ↑',1250,570,{font:143}));
  // Westbound connector beyond the southbound lanes.
  const a=pos-156,b=pos+357;
  const x=t=>-26.6-.00061*Math.max(0,t-pos+54)**2;
  const h=t=>Math.max(.14,Math.min(3.8,(t-a)*.021));
  asphalt.band(a,b,t=>x(t)-5.7,t=>x(t)+5.7,h,0xf0efeb);
  for (let i=a;i<b;i+=4){
    const rot=Math.atan(.00122*Math.max(0,i-pos+54));
    const length=4.4/Math.cos(rot);
    box(i,x(i),h(i)-.48,11.67,.91,length,0x8d8a81,rot);
    for(const side of [-1,1])box(i,x(i)+side*5.5,h(i)+.39,.39,.82,length,0xc0bab2,rot);
    if((i-a)%24===0)pole(i,x(i),-4,0,0,3.8+h(i),1.77,0x9a9589);
  }
}

function hardscape(base,repeat,scale=1){
  const map=base.clone();
  map.wrapS=map.wrapT=T.MirroredRepeatWrapping;
  map.repeat.set(repeat,scale);map.needsUpdate=true;
  return new T.MeshLambertMaterial({map});
}

// Bake small repeated road fittings once. A single transparent batch carries
// the iron covers, and one narrow mipmapped strip carries the shoulder cuts.
function coverMap(){
  const c=document.createElement('canvas');c.width=c.height=256;
  const g=c.getContext('2d');g.translate(128,128);
  for(const [r,color] of [[126,'#494842'],[123,'#857e71'],[117,'#302f2e'],[112,'#625c55'],[99,'#474543']]){
    g.fillStyle=color;g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.fill();
  }
  g.rotate(Math.PI/4);
  for(let i=-90;i<=90;i+=14)for(let j=-90;j<=90;j+=14){
    if(i*i+j*j>8300)continue;
    g.fillStyle='#2e2c28';g.fillRect(i-5,j-2,10,7);
    g.fillStyle='#817a6f';g.fillRect(i-5,j-4,10,3);
  }
  for(const k of [-1,1]){
    g.fillStyle='#171714';g.fillRect(k*86-7,-12,14,24);
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;return map;
}
function rumbleMap(){
  const size=64,data=new Uint8Array(size*size*4);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    const edge=Math.min(1,(size-x)/6,x/6);
    const v=y/size, dip=Math.sin(Math.min(1,v/.46)*Math.PI);
    const glint=v>.36&&v<.49;
    data[i]=data[i+1]=data[i+2]=glint?215:20;
    data[i+3]=edge*(glint?34:118*dip);
  }
  const map=new T.DataTexture(data,size,size);
  map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=T.RepeatWrapping;map.generateMipmaps=true;
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.anisotropy=8;map.needsUpdate=true;return map;
}

// Wheel-path wear and a lighter, weathered shoulder are vertex colours on the
// same continuous asphalt, so no overlapping strips shimmer at a distance.
function carriageway(surface,r,center,min,max) {
  const half=r.lanes*r.laneWidth/2,edge=half+r.shoulder;
  const section=[
    [center-edge,0,0xb9b5b0],[center-half-.17,0,0xf6efe7],
    [center-half,0,0xe6e5e1],
  ];
  for(let i=0;i<r.lanes;i++){
    const x=center+(i-(r.lanes-1)/2)*r.laneWidth;
    for(const [offset,tint] of [
      [-1.28,0xfafaf8],[-.91,0xd7d7d6],[-.72,0xe1dfdd],[-.39,0xf7f7f4],
      [0,0xfafaf9],[.46,0xf3f2ef],[.82,0xd9dada],[1,0xdadad9],[1.29,0xf7f7f5],
    ])section.push([x+offset,0,tint]);
    section.push([x+r.laneWidth/2,0,0xe5e3e0]);
  }
  section.push([center+half+.17,0,0xf6efe7],[center+edge,0,0xb9b5b0]);
  surface.sweep(min,max,section,4.1,2.5,.095);
}

function repairs(ctx,details,patches,center,min,max,clear,random){
  const {route:r}=ctx;
  const half=r.lanes*r.laneWidth/2;
  for(let s=min;s<max;s+=14+random()*31){
    if(!clear(s,0,7))continue;
    // Bituminous longitudinal sealant with short branches.
    const base=center+(random()-.5)*(2*half-1.5);
    const n=10+Math.floor(random()*18), seed=random()*7;
    const x=t=>base+.081*Math.sin(t*1.82+seed)+.051*Math.sin(6.8*t)-.015*Math.cos(20*t);
    const width=.012+random()*.024;
    details.band(s,s+n*.33,x,t=>x(t)+width,.0035,0x3f3d39,4,.165);
    if(random()<.47) {
      const t=s+1.7;
      const joint=u=>x(t)+.41*(u-t)+.02*Math.sin(21*u);
      details.band(t,t+1,joint,u=>joint(u)+.018,.0036,0x373632,4,.11);
    }
    if(random()<.37){
      const w=.4+random()*.5, h=.85+random()*2.6;
      patches.band(s+6,s+6+h,base-w*.5,base+w*.5,.0024,0xc1bfbb,3.4,1.2);
      for(const e of [-.5,.5])details.band(s+6,s+6+h,base+e*w-.014,base+e*w+.014,.0037,0x474440);
    }
  }
}

function drain(ctx,s,k,side) {
  const {box}=ctx, x=k-.34*side;
  box(s,x,.014,.34,.021,.84,0x544e43);
  box(s,x,.025,.294,.01,.78,0x191b19);
  for(let i=-5;i<=5;i++)box(s+i*.067,x,.032,.292,.018,.022,0x756d60);
  box(s,x,.035,.028,.014,.76,0x867e71);
  box(s,k-.145*side,.069,.017,.077,.73,0x2c2925);
}

function bench(ctx,s,x,side){
  const {box}=ctx;
  for(const i of [-1,1]){
    for(const k of [-1,1])box(s+i*.72,x+k*.19,.32,.052,.36,.07,0x2d3837);
    box(s+i*.72,x,.497,.51,.065,.075,0x2a3531);
    box(s+i*.72,x+.235*side,.76,.055,.57,.073,0x313c39);
  }
  for(let i=-2;i<=2;i++)
    box(s,x+i*.09,.55,.081,.049,1.87,i%2?0x754732:0x935d3a);
  for(let i=0;i<3;i++)
    box(s,x+.215*side,.765+i*.096,.055,.084,1.87,i%2?0x74432b:0x895139);
}

function streetFittings(ctx,edge,clear,iron){
  const {route,box,pole,signs}=ctx;
  for(let s=63;s<route.length;s+=91){
    if(!clear(s,0,9)||signs.some(q=>Math.abs(s-q.s)<16))continue;
    // Hydrants on the park strip. Seating and bins stay outside the path.
    const x=edge+1.32;
    pole(s,x,.1,0,0,.71,.177,0x964234);
    for(const [y,d] of [[.17,.26],[.61,.236],[.79,.217],[.86,.153],[.91,.081]])
      pole(s,x,y,0,0,.064,d,0xa84d39);
    pole(s-.2,x,.58,.4,0,0,.105,0x8b392b);
    pole(s,x,.54,0,-.173,0,.136,0x983f2f);
    if(s>455) {
      bench(ctx,s+2,edge+4.24,1);
      pole(s+3.78,edge+4.2,.14,0,0,.76,.51,0x36453e);
      pole(s+3.78,edge+4.2,.9,0,0,.055,.55,0x252e29);
      pole(s+3.78,edge+4.2,.955,0,0,.01,.38,0x141918);
      for(let i=0;i<10;i++)
        box(s+3.78+.256*Math.cos(i*.628),edge+4.2+.256*Math.sin(i*.628),.51,.033,.71,.033,0x51605a);
    }
    const m=s+12, a=edge-1.43;
    if(clear(m,0,2))iron.patch(m-.35,m+.35,a-.35,a+.35,.006,0xffffff);
  }
}

function ramps(ctx,asphalt,mark,edge){
  const {route,box,plane,pole}=ctx;
  interchange(ctx,asphalt,mark);
  for(const r of route.ramps){
    const {s,length:n,type,number}=r;
    if(r.side<0)continue;
    const D=type==='exit'?1:-1,lo=D>0?s:s-n,hi=D>0?s+n:s;
    const x=t=>edge-.94+Math.pow((t-s)/n,2)*49;
    const H=t=>.013+Math.max(0,(x(t)-edge-15)/19)*1.7;
    asphalt.band(lo,hi,t=>x(t)-3.2,t=>x(t)+3.2,H,0xffffff);
    for(const offset of [-2.04,2.04])
      mark.band(lo,hi,t=>x(t)+offset-.07,t=>x(t)+offset+.07,t=>H(t)+.012,0xe4e2dc);
    if(D<0)continue;
    const start=s-68;
    for(const X of [-5.4,edge+1.2]){
      for (const dz of [-.44,.44])pole(start+dz,X,0,0,0,8.43,.19,0x8d908c);
      for(let y=.1;y<8;y+=.75)pole(start-.44,X,y,.88,0,.71,.055,0x838586);
    }
    for (const dz of [-.44,.44])for(const y of [7.42,8.42])
      pole(start+dz,-5.4,y,0,edge+6.6,0,.115,0x979892);
    for(let k=-5;k<edge+.75;k+=1)
      pole(start,k,7.42,0,1,1,.078,0x959993);
    const lines=r.name.split(' / ');
    plane(start-.6,3.63,7.48,6.55,3.07,sheet(lines[0]+'|'+lines[1]+'    ↗',1280,600,{font:135}));
    plane(start-.61,5.41,9.37,2.97,.79,sheet('EXIT  '+number,660,173,{font:96}));
    plane(start-.61,-2.06,7.48,4.45,3.07,sheet('127   NORTH|Clare|↓       ↓',810,560,{font:120}));
    plane(s+99,edge+1.43,2.17,1.94,1.55,sheet('EXIT|'+number+' ↗',480,380,{font:121}));
    pole(s+99.12,edge+1.43,0,0,0,2.5,.08,0x999998);
  }
}

export function buildRoad(ctx){
  const {scene,route:r,at,box,pole,assets,rand}=ctx;
  const urban=r.id==='urban',w=r.lanes*r.laneWidth,half=w/2,edge=half+r.shoulder,opp=-w-r.median,other=edge-opp;
  const min=-185,max=r.length+440;
  const batches=[];
  function layer(mat,name,raised=false){
    const batch=surface(scene,at,mat,name,raised);
    batches.push(batch);return batch;
  }
  const grassMap=assets.grass||assets.asphalt;
  const pavingMap=assets.paving||assets.asphalt;
  const wallMap=assets.wall||assets.asphalt;
  const asphalt=layer(new T.MeshStandardMaterial({map:assets.asphalt,roughness:.92,
    bumpMap:assets.asphalt,bumpScale:.018}),'Worn asphalt and ramps');
  const ground=layer(new T.MeshLambertMaterial({map:grassMap}),'Mown turf');
  const forest=layer(new T.MeshLambertMaterial({map:assets.forestfloor||grassMap}),'Woodland floor');
  const details=layer(new T.MeshLambertMaterial({polygonOffset:true,
    polygonOffsetFactor:-.2,polygonOffsetUnits:-1}),'Sealed cracks and expansion joints');
  const marking=new T.MeshLambertMaterial({map:pavingMap,polygonOffset:true,
    polygonOffsetFactor:-.65,polygonOffsetUnits:-1});
  marking.color.multiplyScalar(1.52);
  const paint=layer(marking,'Thermoplastic striping');
  const concrete=hardscape(wallMap,3,1);
  const street=hardscape(assets.asphalt,30,3);
  const cast=layer(new T.MeshLambertMaterial({map:wallMap}),'Cast concrete profiles',true);
  const grass=assets.grass?0xfffdf2:0xabc072;
  const metal=urban?null:layer(new T.MeshStandardMaterial({metalness:.18,roughness:.61}),'Galvanized W beams',true);
  const walk=urban?layer(new T.MeshLambertMaterial({map:pavingMap}),'Sidewalk and gutters'):null;
  const iron=urban?layer(new T.MeshLambertMaterial({map:coverMap(),alphaTest:.5}),'Utility covers'):null;
  const grooves=urban?null:layer(new T.MeshLambertMaterial({map:rumbleMap(),transparent:true,
    depthWrite:false,polygonOffset:true,polygonOffsetFactor:-.24,polygonOffsetUnits:-1}),'Milled shoulder');
  // Keep pavement detail independent of the random seed used for traffic.
  let seed=urban?708:334;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  // Keep highway embankments lower than bridge decks.
  function grade(s,x){
    if(urban)return -.1;
    let dip=0;
    for(const c of r.crossings)if(c.type!=='overpass')
      dip=Math.max(dip,Math.max(0,Math.min(1,(c.width/2+21-Math.abs(s-c.s))/16)));
    const left=Math.max(x-edge,-other-x,0);
    return -.12-Math.min(5,left*.46)*dip+Math.min(1,Math.max(0,left-15)/19)*(1-dip)*1.6;
  }
  for(const [a,b] of [[-310,-other-30],[-other-30,-other-10],[-other-10,-other],[-other,edge],[edge,edge+10],[edge+10,edge+32],[edge+32,310]]){
    const woodland=b<=-other-30 || a>=edge+32;
    (woodland?forest:ground).band(min,max,a,b,grade,woodland?0xd1c8bd:grass,woodland?3.7:2.32);
  }
  const clear=(s,side=0,b=0)=>!r.crossings.some(c=>(!side||!c.side||side===c.side)&&Math.abs(s-c.s)<c.width*.58+b);
  const openRamp=s=>r.ramps.some(q=>q.side===1&&Math.abs(s-q.s)<91);
  for(const center of [0,opp]){
    carriageway(asphalt,r,center,min,max);
    repairs(ctx,details,asphalt,center,min,max,clear,random);
    for(let i=0;i<r.lanes;i++){
      const x=center+(i-(r.lanes-1)/2)*r.laneWidth;
      if(i)for(let s=min;s<max;s+=urban?9.3:12.2){
        if(!urban||clear(s+1.5,center? -1:1,1))
          paint.band(s,s+3.05,x-r.laneWidth/2-.068,x-r.laneWidth/2+.068,.009,rand()>.33?0xfaf8f4:0xe5e3dc,.92);
      }
    }
    for(const side of [-1,1]){
      const outside=side===(center?-1:1);
      const x=center+side*half,k=center+side*edge;
      for(let s=min;s<max;s+=3){
        if(urban&&!r.crossings.every(c=>
          (c.side && (outside?c.side!==side:true)) ||
          Math.abs(s+1.5-c.s-k*Math.tan(c.angle))>c.width*.54/Math.cos(c.angle)+.9))continue;
        paint.band(s,s+3,x-.066,x+.066,.009,outside?0xfbf9f5:0xffc62c,.93);
        if(urban){
          const profile=(points)=>points.map(([dx,h,c])=>[k+side*dx,h,c]);
          cast.sweep(s,s+3,profile([[-.14,-.02,0x514e47],[-.14,.12,0xc7c6c0],
            [-.11,.155,0xfdfcfd],[.12,.155,0xfffefa],[.14,.128,0xe1dfd8],[.14,-.08,0x75716b]]),1.7,3,.035,true);
          walk.sweep(s,s+3,profile([[-.59,.002,0x8d8a84],[-.465,.005,0xc5c3bf],
            [-.29,.004,0xb5ad9f],[-.14,.003,0x746958]]),1.7,3,.085);
          const ax=k-side*.59;
          details.band(s,s+3,ax-.013,ax+.013,.005,0x464640);
          if((s-min)%9===0)box(s,k,.154,.264,.004,.023,0x6b6760);
          if(outside){
            ground.sweep(s,s+3,profile([[.12,.097,0xb3a889],[.36,.119,0xf8edc8],[1.5,.12,0xfffce7],[1.97,.113,0xd8d4b6]]),1.52,3,.22);
            walk.sweep(s,s+3,profile([[1.95,.08,0xa4a09d],[1.95,.14,0xd8d4cc],
              [2,.145,0xf7f4ef],[4.51,.135,0xfefbf2],[4.56,.129,0xe6dfd2],[4.56,-.105,0x80786c]]),2.2,3,.042);
            for(const ds of [.05,1.55]) box(s+ds,k+side*3.25,.143,2.59,.009,.016,0x88817a);
            if((s-min)%39===0)drain(ctx,s+1.75,k,side);
          }
        } else if(!(center===0&&side===1&&openRamp(s))){
          const a=x+side*(outside ? .37 : .27);
          grooves.band(s,s+3,a-.15,a+.15,.005,0xffffff,.3);
          if((s-min)%21===0){
            box(s+1.58,x+side*.12,.017,.102,.026,.15,0x555551);
            box(s+1.518,x+side*.12,.023,.077,.021,.03,outside?0xf9f6ec:0xe3a841);
          }
        }
      }
    }
  }
  if(urban){
    streetFittings(ctx,edge,clear,iron);
    for(let s=min;s<max;s+=3) {
      const mid=opp*.5;
      if(r.crossings.some(c=>!c.side&&Math.abs(s+1.5-c.s-mid*Math.tan(c.angle))<c.width*.61+3))continue;
      ground.sweep(s,s+3,[[opp+edge+.11,.097,0xd9c696],[mid,.19,0xfffce9],[-edge-.11,.103,0xdedbb0]],2.65,3,.18);
    }
  }else{
    ramps(ctx,asphalt,paint,edge);
    const median=opp*.5;
    const flange=[[.345,-.04,0x635f55],[.345,.087,0x928b7e],[.24,.34,0xc9beb1],
      [.19,.93,0xf0eae2],[.163,1.01,0xffffff]];
    const crown=[...flange.map(([x,y,c])=>[median-x,y,c]),...flange.slice().reverse().map(([x,y,c])=>[median+x,y,c])];
    cast.sweep(min,max,crown,2.8,2.6,.11,true);
    for(let s=min;s<max;s+=4){
      box(s+1.93,median+.223,.65,.014,.59,.027,0x79786f,-.006);
      box(s+1.93,median,1.011,.326,.006,.026,0x655f55);
      if((s-min)%24===0){
        box(s,median+.1,1.07,.12,.16,.043,0x49463f);
        box(s-.023,median+.1,1.082,.091,.103,.013,0xf1ba35);
      }
      if (r.crossings.some(c=>c.type!=='overpass'&&Math.abs(c.s-s)<c.width/2+5))continue;
      for(const side of [-1,1]){
        if(side===1&&openRamp(s))continue;
        const x=side===1?edge+.34:-other-.34;
        for(const t of [-1,1])box(s+t*.057,x,.35,.151,.974,.019,0x898a84);
        box(s,x,.35,.024,.974,.115,0x494944);
        const beam=[[.073,.487,0xc0c4c0],[.166,.547,0xece9e3],[.17,.59,0xbbbbb8],
          [.082,.648,0x696c6d],[.166,.707,0xe4e4e2],[.17,.751,0xb7b7b3],[.065,.806,0xe7e7df]];
        metal.sweep(s-2,s+2,beam.map(([d,y,c])=>[x-d*side,y,c]),1,4,.04);
        box(s,x-side*.11,.642,.047,.054,.046,0x46494b);
        if((s-min)%24===0){
          box(s,x,.94,.125,.31,.054,0x96948b);
          box(s-.03,x,.967,.101,.156,.018,0xfaf5d9);
        }
      }
    }
  }
  for (const c of r.crossings) (urban?urbanCross:freewayCross)(ctx,c,edge,other,concrete,street);
  const campus=urban?sheet('M|S|U',256,596,{bg:'#16493b',font:155,outline:false}):null;
  for(let s=-26;s<max;s+=urban?31:73) {
    if(!clear(s,0,6)||ctx.signs.some(v=>Math.abs(s-v.s)<9))continue;
    const x=urban?edge+.79:opp*.5,h=urban?8.4:13,col=urban?0x363c3f:0x9b9a90;
    pole(s,x,0,0,0,h,.135,col);pole(s,x,0,0,0,.6,.33,0x434447);
    if(urban) {
      pole(s,x,.09,0,0,.129,.46,0x505353);
      pole(s,x,.58,0,0,.096,.256,0x525857);
      pole(s,x,h-.22,0,0,.19,.198,0x353b38);
    }
    for(const side of urban?[-1]:[-1,1]){
      pole(s,x,h,0,side*1.66,.71,.094,col);pole(s,x+side*1.66,h+.71,0,side*1.22,.21,.08,col);
      pole(s,x,h-.74,0,side*1.63,1.42,.044,col);
      box(s,x+side*2.82,h+.89,1.18,.155,.45,col);
      box(s,x+side*2.82,h+.792,.98,.052,.37,0xede4ca);
    }
    if(urban&&s>368){
      box(s,x+.49,5.34,1.02,.042,.044,0x1e2727);
      box(s,x+.49,4.41,.76,1.78,.026,campus);
      box(s,x+.49,3.66,.76,.081,.04,0xe0dfbd);
      box(s,x+.49,3.485,1.02,.042,.044,0x303c3b);
    }
  }
  for(const batch of batches)batch.finish();
}
