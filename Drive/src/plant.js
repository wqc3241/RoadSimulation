import * as T from 'three';

// Prepare alpha-tested, mipmapped foliage from the six views in the atlas.
// Trim bright matte pixels and extend leaf colour to avoid light fringes.
function foliage(source){
  const canvas=document.createElement('canvas');
  const w=canvas.width=source.image.width,h=canvas.height=source.image.height;
  const g=canvas.getContext('2d');g.drawImage(source.image,0,0);
  const im=g.getImageData(0,0,w,h),p=im.data;
  for(let i=0;i<p.length;i+=4){
    const b=p[i+2],c=Math.min(p[i],p[i+1],b);
    const a=Math.min(1,Math.max(0,(222-c)/118));
    if(a<.12){p[i]=65;p[i+1]=78;p[i+2]=40;p[i+3]=0;continue;}
    for(let j=0;j<3;j++)p[i+j]=(p[i+j]-231*(1-a))/a;
    p[i+3]=255*a;
  }
  g.putImageData(im,0,0);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide,alphaTest:.42});
}

export function plant({scene,assets,route:r,at,yaw,rand,signs,pole}){
  const m=foliage(assets.canopy);
  const urban=r.id==='urban',w=r.lanes*r.laneWidth,edge=w/2+r.shoulder;
  const groups=new Map(),limits=r.length+280;
  function grow(s,x,H,near=false,bush=false) {
    const base=at(s,x,-.16),angle=yaw(s),type=rand()<.16?5:Math.floor(rand()*5);
    let b=groups.get(Math.floor(s/100));
    if(!b){b={v:[],t:[],c:[],i:[]};groups.set(Math.floor(s/100),b);}
    const u=(type%3)/3,v=type>=3?0:.5;
    const tone=new T.Color().setRGB(.76+rand()*.29,.75+rand()*.27,.72+rand()*.42);
    if(bush)tone.multiplyScalar(.66);
    const W=H*(bush?1.45:.73+rand()*.31);
    const facing=angle+(x>0?-1:1)*(.36+rand()*.5);
    const layers=near?3:Math.abs(x)>46?1:2;
    for(let j=0;j<layers;j++){
      const k=b.v.length/3,a=facing+j*Math.PI/layers;
      const A=j===0?1:j===1?.90:.84;
      const shift=H*(1-A)*.55;
      const Y=bush?-.24*H:-.035*H;
      for(let i=0;i<4;i++){
        const top=i>1,t=i%2,f=(t-.5)*W*A;
        b.v.push(base.x+Math.cos(a)*f,base.y+Y+shift+(top?H*A:0),base.z-Math.sin(a)*f);
        b.t.push(u+(t?.332:.001),v+(top?.499:.001));
        const c=tone.clone().multiplyScalar(top?1.19:.48);
        b.c.push(c.r,c.g,c.b);
      }
      b.i.push(k,k+1,k+2,k+2,k+1,k+3);
    }
    if(near&&!bush) pole(s,x,-.08,0,0,H*.32,H*.023,0x514435);
  }
  function clear(s,x) {
    return !r.crossings.some(c=>Math.abs(s-c.s-x*Math.tan(c.angle))<c.width*.58+3&&
      (c.side===0||Math.sign(x)===c.side));
  }
  for(let s=-80;s<limits;s+=2+rand()*4.5){
    if(urban){
      const mid=-(w+r.median)*.5;
      if(clear(s,mid)&&rand()<(s>505&&s<1560?.125:.32))grow(s,mid+rand()*3-1.5,8+rand()*6,true);
      const outer=-w-r.median-edge-1;
      if(clear(s,outer)&&rand()<.13)grow(s,outer,7+rand()*4,true);
      const gap=signs.some(q=>s<q.s+4&&s>q.s-46);
      if(!gap&&Math.abs(s-815)>26&&Math.abs(s-1450)>40&&clear(s,edge+1.2)&&rand()<.23)grow(s,edge+1.2,8+rand()*7,true);
      if(clear(s,edge+7)&&Math.abs(s-819)>18&&Math.abs(s-1472)>32){
        if(rand()<.53)grow(s,edge+6.9+rand()*6,11+rand()*8,true);
        if(rand()<.65)grow(s,edge+6,1.6+rand(),false,true);
      }
      for(let i=0;i<3;i++) {
        const x=edge+17+rand()*69;
        if(clear(s,x)&&!(s>1390&&s<1513&&x<53))grow(s,x,10+rand()*15);
      }
      grow(s,-57-rand()*24,12+rand()*14);
    }else{
      for(const side of [-1,1]){
        const x=side===1?edge:-w-r.median-edge;
        const open=s>896&&s<1590&&side===1;
        if(side<0&&s>48&&s<518)continue;
        if(open&&s>1020&&s<1545&&rand()<.79)continue;
        const ramp=side===1&&r.ramps.some(a=>a.side===1&&
          (a.type==='exit'?s>=a.s&&s<a.s+a.length:s<=a.s&&s>a.s-a.length));
        const low=r.crossings.some(c=>c.type!=='overpass'&&Math.abs(s-c.s)<c.width*.52+10);
        if(!clear(s,x)||low)continue;
        for(let j=0;j<(open?1:3);j++) {
          const d=(ramp?54:open?30:8)+rand()*(j===0?12:47);
          grow(s+rand()*3,x+side*d,8+rand()*14,d<17);
        }
        if(!ramp&&!open)grow(s,x+side*(5+rand()*4),2.6+rand()*4,false,true);
      }
    }
  }
  for(const b of groups.values()){
    const g=new T.BufferGeometry();
    for(const [name,data,n] of [['position',b.v,3],['uv',b.t,2],['color',b.c,3]])
      g.setAttribute(name,new T.Float32BufferAttribute(data,n));
    g.setIndex(b.i);g.computeVertexNormals();
    const mesh=new T.Mesh(g,m);mesh.castShadow=true;mesh.name='Roadside woodland';scene.add(mesh);
  }
}
