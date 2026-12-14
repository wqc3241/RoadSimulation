import * as T from 'three';

const TAU=Math.PI*2;
const vector=(x,y,z)=>new T.Vector3(x,y,z);
const up=vector(0,1,0);

// Each generated atlas uses a pale matte. Recover straight-alpha
// foliage before mip generation; dark transparent borders avoid pale halos.
function leaves(source, close=false) {
  const c=document.createElement('canvas'),g=c.getContext('2d');
  const w=c.width=source.image.width,h=c.height=source.image.height;
  g.drawImage(source.image,0,0);
  const im=g.getImageData(0,0,w,h),p=im.data;
  for(let i=0;i<p.length;i+=4){
    const lo=Math.min(p[i],p[i+1],p[i+2]);
    const a=Math.max(0,Math.min(1,((close?238:222)-lo)/(close?99:118)));
    if(a<.12){p[i]=57;p[i+1]=77;p[i+2]=31;p[i+3]=0;continue;}
    for(let j=0;j<3;j++)p[i+j]=(p[i+j]-(close?251:231)*(1-a))/a;
    p[i+3]*=a;
  }
  g.putImageData(im,0,0);
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide,alphaTest:close?.38:.42});
}

// Seamless ridges and narrow fissures in trunk space. No per-tree textures.
function bark() {
  const w=128,h=256,pixels=new Uint8Array(w*h*4);
  for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++){
    const u=x*TAU/w, v=y*TAU/h;
    const drift=u+.037*Math.sin(v+4*u)+.018*Math.cos(3*v+6*u);
    const cut=Math.max(0,Math.sin(drift*19+Math.sin(v+5*u)));
    const shade=188-61*cut**4+20*Math.sin(47*drift)+15*Math.sin(3*u+2*v)+11*Math.cos(29*(x+y*17));
    pixels[i++]=shade;pixels[i++]=shade;pixels[i++]=shade;
    pixels[i++]=255;
  }
  const map=new T.DataTexture(pixels,w,h);
  map.wrapS=map.wrapT=T.RepeatWrapping;
  map.magFilter=T.LinearFilter; map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.needsUpdate=true;
  return new T.MeshLambertMaterial({map,vertexColors:true});
}

// A soft ambient contact patch sits below the flared foot even if the
// directional shadow falls away from the camera or outside the shadow map.
function rootShade() {
  const n=64, pixels=new Uint8Array(n*n*4);
  for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++){
    const r=Math.hypot((x+.5)*2/n-1,(y+.5)*2/n-1);
    const fade=Math.max(0,1-r*r);
    pixels[i++]=6;pixels[i++]=7;pixels[i++]=3;
    pixels[i++]=Math.round(122*fade*fade*fade);
  }
  const map=new T.DataTexture(pixels,n,n);
  map.magFilter=map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
    side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-.35,polygonOffsetUnits:-1});
  mat.forceSinglePass=true;
  return mat;
}

function batch() {return {pos:[],uv:[],rgb:[],idx:[]};}
function vertex(b,p,c,f,u=0,v=0) {
  b.pos.push(p.x,p.y,p.z);
  b.rgb.push(c.r*f,c.g*f,c.b*f);
  b.uv.push(u,v);
}
function strip(b,a,d) {
  b.idx.push(a,a+1,d,d,a+1,d+1);
}

// Rings share normals across each bend. The flared foot, leader, scaffold
// branches and tapered forks all use the same UV-scaled wood geometry.
function limb(b,path,radii,sides,tint,phase) {
  let lateral=null, v=phase, prior;
  for(let n=0;n<path.length;n++){
    const centre=path[n], f=n/(path.length-1);
    const axis=path[Math.min(n+1,path.length-1)].clone().sub(path[Math.max(n-1,0)]).normalize();
    lateral??=Math.abs(axis.x)>.94?vector(0,0,1):vector(1,0,0);
    const second=axis.clone().cross(lateral).normalize();
    lateral=second.clone().cross(axis);
    const start=b.pos.length/3;
    if(n) v+=path[n-1].distanceTo(centre)/1.8;
    for(let i=0;i<=sides;i++){
      const angle=TAU*i/sides+phase;
      const p=centre.clone(),r=radii[n]*(1+.087*Math.cos(3*angle+f)+.04*Math.sin(5*angle));
      p.addScaledVector(lateral,r*Math.cos(angle)).addScaledVector(second,r*Math.sin(angle));
      vertex(b,p,tint,.74+.22*f+.07*Math.sin(3*angle),i/sides,v);
      if(n&&i)strip(b,prior+i-1,start+i-1);
    }
    prior=start;
  }
}

// Keep every photo patch physically small, close to its source aspect ratio
// and completely planar. Larger limbs carry several short overlapping shoots
// in different planes, so there is no centre crease in any photographed leaf.
function spray(b,base,angle,tilt,length,width,tile,tint,light,flip) {
  const dir=vector(Math.cos(angle),0,Math.sin(angle));
  const side=vector(-dir.z,0,dir.x);
  const fwd=dir.clone().multiplyScalar(Math.sin(tilt)).addScaledVector(up,Math.cos(tilt));
  const normal=side.clone().cross(fwd);
  const levels=length>3.48?3:length>2.04?2:1;
  const L=Math.min(2.1,length/(1+.72*(levels-1)));
  const W=L*Math.max(.98,Math.min(1.15,width/length));
  for(let layer=0;layer<levels;layer++) {
    const origin=base.clone().addScaledVector(fwd,L*.72*layer);
    const branches=levels===1?1:2;
    for(let j=0;j<branches;j++){
      const k=b.pos.length/3;
      const species=(layer+j)%2?3-tile:tile;
      const u=(species%2)*.5,v=species>1?0:.5;
      const pitch=branches===1?0:j===0?-.38:.48;
      const twist=Math.sin(angle*5+layer*1.9+j*3.1)*.53;
      const axis=side.clone().multiplyScalar(Math.cos(twist)).addScaledVector(normal,Math.sin(twist));
      const rise=fwd.clone().multiplyScalar(Math.cos(pitch)).addScaledVector(axis,Math.sin(pitch));
      const cross=axis.multiplyScalar(Math.cos(pitch)).addScaledVector(fwd,-Math.sin(pitch));
      const scale=j===0?1:.91;
      for(let i=0;i<4;i++) {
        const t=i%2,top=i>1;
        const p=origin.clone().addScaledVector(rise,top?L*scale:0).addScaledVector(cross,(t-.5)*W*scale);
        const right=flip?!t:t;
        vertex(b,p,tint,light*(top?1.12:.57),u+(right?.496:.004),v+(top?.496:.004));
      }
      strip(b,k,k+2);
    }
  }
}

function crown(chunk,base,H,R,bush,random,tint) {
  const {wood,sprays}=chunk;
  const phase=random()*TAU, barkColor=new T.Color().setRGB(.123+random()*.06,.101+random()*.025,.071);
  const species=random()<.53?0:1;
  const tile=()=>random()<.5?species:3-species;
  const point=(angle,radius,height)=>base.clone().add(vector(Math.cos(angle)*radius,height,Math.sin(angle)*radius));
  if(bush) {
    for(let i=0;i<8;i++){
      const a=phase+i*2.4,reach=R*random()*.48;
      const tilt=.21+random()*.57,h=H*(.72+random()*.31);
      const l=.62*h,w=l*(.98+random()*.16),leaf=tile(),sun=.74+random()*.25;
      const foot=point(a,reach*.4,-.07),fork=point(a,reach,h*.42);
      limb(wood,[foot,fork],[.023,.008],3,barkColor,a);
      spray(sprays,foot,a+.43,tilt+.24,l,w,leaf,tint,sun*.84,i%2);
      spray(sprays,fork,a,tilt,l,w,leaf,tint,sun,i%2);
      spray(sprays,fork,a+1.31,tilt+.16,l*.91,w*.91,3-leaf,tint,sun*.93,!(i%2));
    }
    return;
  }
  const stemRadius=Math.min(.37,H*(.015+random()*.0065));
  const lean=H*(.013+.028*random());
  const leader=[0,.035,.25,.37,.52,.66,.81].map((y,i)=>
    point(phase+.5*Math.sin(i*1.8),lean*y*1.7,y*H));
  limb(wood,leader,[1.59,1.1,.94,.8,.57,.38,.07].map(f=>stemRadius*f),9,barkColor,phase);
  const height=H*(.3+random()*.1);
  for(let i=0;i<10;i++) {
    const t=i/9,a=phase+i*2.39996+.37*random();
    const lift=height+H*t*.39;
    const n=leader.findIndex(p=>p.y>=base.y+lift);
    const prev=leader[n-1],next=leader[n];
    const root=prev.clone().lerp(next,(base.y+lift-prev.y)/(next.y-prev.y));
    const r=R*(.73+random()*.25)*Math.sqrt(1-.84*t*t);
    const elbow=point(a+.19,r*.38,lift+H*(.067+random()*.044));
    const fork=point(a,r*.65,lift+H*(.094+random()*.055));
    const radius=stemRadius*(.46-.26*t);
    limb(wood,[root,elbow,fork],[radius,radius*.66,radius*.3],5,barkColor,a);
    const sun=.78+.21*Math.cos(a-.76)+.16*t;
    for(let j=-1;j<=1;j++){
      const dir=a+j*(.66+random()*.42),start=j?fork:elbow;
      const end=start.clone().add(vector(Math.cos(dir)*r*.27,H*(.039+random()*.055),Math.sin(dir)*r*.27));
      limb(wood,[start,end],[radius*.39,radius*.085],3,barkColor,a);
      const len=H*(.14+random()*.091);
      spray(sprays,end,dir,.35+.77*random(),len,len*(.96+.37*random()),tile(),tint,sun,j<0);
      spray(sprays,start,dir+1.3,.1+random()*.51,len*1.15,len*1.21,tile(),tint,sun*.85,j>0);
    }
  }
  for(let i=0;i<5;i++)
    spray(sprays,leader[6],phase+i*1.26,.42+random()*.5,H*.211,H*.26,tile(),tint,1.15,i%2);
}

function distant(b,base,H,R,bush,angle,tile,tint,layers) {
  const u=(tile%3)/3,v=tile>=3?0:.5;
  for(let j=0;j<layers;j++){
    const k=b.pos.length/3,a=angle+j*Math.PI/layers;
    for(let i=0;i<4;i++){
      const top=i>1,t=i%2,f=(t-.5)*R*2;
      const p=base.clone().add(vector(Math.cos(a)*f,((top?1:0)-(bush?.24:.035))*H,-Math.sin(a)*f));
      vertex(b,p,tint,top?1.14:.49,u+(t?.332:.001),v+(top?.499:.001));
    }
    strip(b,k,k+2);
  }
}

// Bent blades use two tapered sections, with a second set of upright seed heads
// along the river banks. Only the near verge generates this fine ground layer.
function tuft(b,base,H,reed,random) {
  const tint=new T.Color(reed?0xa2a04a:random()<.3?0xa4ae55:0x82933e);
  const n=reed?10:6;
  for(let i=0;i<n;i++){
    const a=TAU*(i+random())/n,h=H*(.5+random()*.52);
    const dx=Math.cos(a),dz=Math.sin(a),width=reed?.015:.011;
    const p=base.clone().add(vector(dx*.055,0,dz*.055));
    const lean=h*(reed?.07+random()*.21:.27+random()*.54);
    const k=b.pos.length/3;
    for(let j=0;j<2;j++) for(const side of [-1,1]){
      const d=side*width*(1-j*.43);
      const q=p.clone().add(vector(j*dx*lean*.21-dz*d,h*j*.63,j*dz*lean*.21+dx*d));
      vertex(b,q,tint,j?.87:.25);
    }
    const tip=p.add(vector(dx*lean,h,dz*lean));
    vertex(b,tip,tint,1.38);strip(b,k,k+2);b.idx.push(k+2,k+3,k+4);
    if(reed&&i<3) {
      const seed=new T.Color(0xd5b569);
      for(const side of [-1,1])vertex(b,tip.clone().add(vector(side*.021,.075,side*.012)),seed,.82);
      vertex(b,tip.clone().add(vector(dx*.03,.19,dz*.03)),seed,1.1);
      b.idx.push(k+4,k+5,k+6,k+6,k+5,k+7);
    }
  }
}

function mesh(scene,b,m,name,shadow,receive=false) {
  if(!b.idx.length)return null;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(b.pos,3));
  if(m.map)g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
  g.setAttribute('color',new T.Float32BufferAttribute(b.rgb,3));
  g.setIndex(b.idx);
  if(receive)g.computeVertexNormals();
  g.computeBoundingSphere();
  const o=new T.Mesh(g,m);
  o.name=name;o.castShadow=shadow;o.receiveShadow=receive;
  scene.add(o);
  return o;
}

export function plant({scene,assets,route:r,at,yaw,rand,signs}) {
  const urban=r.id==='urban',w=r.lanes*r.laneWidth,edge=w/2+r.shoulder;
  const outer=-w-r.median-edge,mid=-(w+r.median)*.5;
  const canopy=leaves(assets.canopy),sprays=assets.sprays&&leaves(assets.sprays,true);
  const wood=bark(),shade=rootShade(),grass=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const river=r.crossings.find(c=>c.type==='river');
  const groups=[],span=64,limit=r.length+280;
  // Keep placement independent of branch counts and of experimental condition.
  let seed=(rand()*4294967296)>>>0;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const clear=(s,x)=>!r.crossings.some(c=>Math.abs(s-c.s-x*Math.tan(c.angle))<c.width*.58+3&&
    (!c.side||Math.sign(x)===c.side));
  const ramp=s=>r.ramps.some(a=>a.side===1&&
    (a.type==='exit'?s>=a.s-5&&s<a.s+a.length+5:s<=a.s+5&&s>a.s-a.length-5));
  const bridge=s=>r.crossings.some(c=>c.type!=='overpass'&&Math.abs(s-c.s)<c.width*.52+10);
  // Match the grade at the edge and interpolate down to the Red Cedar banks.
  function grade(s,x) {
    if(urban) {
      const d=Math.abs(x-mid),extent=-edge-mid-.11;
      if(d<extent)return .19-.091*d/extent;
      if((x>edge&&x<edge+1.97)||(x<outer&&x>outer-1.97))return .116;
      return -.1;
    }
    let dip=0;
    for(const c of r.crossings)if(c.type!=='overpass')
      dip=Math.max(dip,Math.max(0,Math.min(1,(c.width/2+21-Math.abs(s-c.s))/16)));
    const d=Math.max(x-edge,outer-x,0);
    const across=x>=edge?22:20;
    const t=Math.max(0,Math.min(1,(d-10)/across));
    const drop=d<10?d*.46:4.6+t*.4;
    const rise=t*1.6*(across-5)/19;
    return -.12-drop*dip+rise*(1-dip);
  }
  let chunk;
  const white=new T.Color(0xffffff);
  function groundShadow(s,x,H,bush) {
    const b=chunk.shade,start=b.pos.length/3;
    const radius=bush?H*.62:Math.min(1.58,.26+.071*H);
    const verge=urban&&((x>edge&&x<edge+2)||(x<outer&&x>outer-2));
    const rx=verge?Math.min(.76,radius):radius;
    for(let j=0;j<3;j++)for(let i=0;i<3;i++) {
      const t=s+(j-1)*radius*1.25,px=x+(i-1)*rx;
      vertex(b,at(t,px,grade(t,px)+.018),white,1,i/2,j/2);
      if(i&&j){const k=start+3*j+i;strip(b,k-4,k-1);}
    }
  }
  function grow(s,x,H,near=false,bush=false) {
    if(bush)H=Math.min(2.23,H*.69+.17);
    const base=at(s,x,grade(s,x)-(bush?.045:.12)),q=yaw(s);
    const tint=new T.Color().setRGB(.74+rand()*.34,.70+rand()*.29,.72+rand()*.44);
    if(bush)tint.multiplyScalar(.84);
    const R=H*(bush?.69:.33+rand()*.116);
    const tile=rand()<.16?5:Math.floor(rand()*5);
    const angle=q+(x>0?-1:1)*(.34+rand()*.59);
    const detailed=sprays&&(near||bush||(urban&&x>edge&&x<34));
    if(detailed)crown(chunk,base,H,R,bush,random,tint);
    if(detailed||Math.abs(x)<35)groundShadow(s,x,H,bush);
    distant(detailed?chunk.proxy:chunk.forest,base,H,R,bush,angle,tile,tint,
      detailed||Math.abs(x)>46?1:2);
  }
  function woods(s) {
    // Keep the entire approach clear, including the initial LED value.
    const gap=signs.some(q=>s<q.s+8&&s>(q.prior??q.onset)-9);
    if(urban){
      if(clear(s,mid)&&rand()<(s>505&&s<1560?.125:.32))grow(s,mid+rand()*3-1.5,8+rand()*6,true);
      if(clear(s,outer)&&rand()<.13)grow(s,outer-1,7+rand()*4,true);
      if(!gap&&Math.abs(s-815)>26&&Math.abs(s-1450)>40&&clear(s,edge+1.2)&&rand()<.23)
        grow(s,edge+1.2,8+rand()*7,true);
      if(clear(s,edge+7)&&Math.abs(s-819)>18&&Math.abs(s-1472)>32){
        if(rand()<.53)grow(s,edge+6.9+rand()*6,11+rand()*8,true);
        if(rand()<.65)grow(s,edge+6,gap?1.25:1.6+rand(),false,true);
      }
      for(let i=0;i<3;i++) {
        const x=edge+17+rand()*69;
        if(clear(s,x)&&!(s>1390&&s<1513&&x<53))grow(s,x,10+rand()*15);
      }
      grow(s,-57-rand()*24,12+rand()*14);
    }else{
      for(const side of [-1,1]){
        const x=side===1?edge:outer;
        const open=s>896&&s<1590&&side===1;
        if(side<0&&s>48&&s<518)continue;
        if(open&&s>1020&&s<1545&&rand()<.79)continue;
        const slip=side===1&&ramp(s);
        if(!clear(s,x)||bridge(s))continue;
        for(let j=0;j<(open?1:3);j++) {
          const d=(slip?54:open?30:8)+rand()*(j===0?12:47);
          grow(s+rand()*3,x+side*d,8+rand()*14,d<17);
        }
        if(!slip&&!open)grow(s,x+side*(5+rand()*4),gap&&side===1?1.7:2.6+rand()*4,false,true);
      }
    }
  }

  function groundCover(s) {
    const wet=river&&Math.abs(s-river.s)<54&&Math.abs(s-river.s)>river.width/2+3;
    const sign=random()<.72?1:-1;
    if(!urban){
      if(!wet&&(bridge(s)||(sign===1&&ramp(s))))return;
      if(sign<0&&s>48&&s<483)return;
    }
    const x=urban?(sign>0?edge+.43+random()*1.2:mid+(random()-.5)*5):
      (sign>0?edge:outer)+sign*(wet?2.5+random()*5:1+random()*3);
    if(urban&&!clear(s,x))return;
    const scale=wet?.88+random()*.68:urban?.09+random()*.14:.24+random()*.55;
    const count=wet?9:2+Math.floor(random()*3);
    for(let i=0;i<count;i++){
      const d=s+random()*.83,px=x+(random()-.5)*(wet?1.3:.39);
      const y=grade(d,px)-.023;
      tuft(chunk.grass,at(d,px,y),scale*(.69+random()*.53),wet,random);
    }
  }

  // Material batches cover a short stretch rather than the entire road. The
  // graphics driver can discard off-screen chunks and retain all buffers.
  let station=-80;
  for(let start=-80;start<limit;start+=span) {
    chunk={wood:batch(),sprays:batch(),forest:batch(),proxy:batch(),grass:batch(),shade:batch()};
    for(;station<start+span;station+=2+rand()*4.5)woods(station);
    for(let d=start;d<start+span;d+=.57+random()*1.28)groundCover(d);
    groups.push({
      centre:at(start+span*.5,0,0),
      forest:mesh(scene,chunk.forest,canopy,'Distant tree line',true),
      proxy:mesh(scene,chunk.proxy,canopy,'Canopy • distant',false),
      branches:mesh(scene,chunk.wood,wood,'Leaders and tapered forks',true,true),
      foliage:mesh(scene,chunk.sprays,sprays,'Maple and oak sprays',true),
      shade:mesh(scene,chunk.shade,shade,'Root contact shadows',false),
      grass:mesh(scene,chunk.grass,grass,'Verge and river sedges',false)
    });
  }
  chunk=null;
  const earlier=scene.onBeforeRender;
  scene.onBeforeRender=function(renderer,current,camera,...args){
    earlier?.call(this,renderer,current,camera,...args);
    const eye=camera.position, mirror=camera.far<300;
    const detail2=(mirror?95:300)**2,grass2=(mirror?57:121)**2;
    for(const g of groups){
      const d2=g.centre.distanceToSquared(eye);
      const near=d2<detail2, visible=d2<795*795;
      if(g.forest)g.forest.visible=visible;
      if(g.proxy)g.proxy.visible=visible&&!near;
      if(g.branches)g.branches.visible=near;
      if(g.foliage)g.foliage.visible=near;
      if(g.shade)g.shade.visible=d2<grass2;
      if(g.grass)g.grass.visible=d2<grass2;
    }
  };
}
