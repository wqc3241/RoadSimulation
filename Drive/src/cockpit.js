// Separate interior camera keeps close surfaces out of the road camera's depth range.
import * as T from 'three';
import { driverProjection } from './view.js';
import { mountWheel } from './wheel.js';
import { mountConsole } from './console.js';
import { mountDisplay } from './infotainment.js';

export function makeCockpit(mirrorMap = null, driverMap = null, passengerMap = null) {
  const scene = new T.Scene();
  const f = 1050, camera = new T.PerspectiveCamera(2 * Math.atan(540 / f) * 180 / Math.PI, 16 / 9, 10, 4900);
  // Asymmetric crop of the driver-eye perspective. The steering column,
  // instrument cluster and forward road direction share the principal point.
  // The extra area on the right contains the centre console and passenger dash.
  driverProjection(camera,true);
  const materials = new Set(), maps = new Set(), batches = new Map();
  const pi = Math.PI, TAU = 2 * pi, sin = Math.sin, cos = Math.cos;
  let seed = 1817;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  function image(w, h, paint) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 4;
    maps.add(tex);
    return tex;
  }
  function mat(props, lit = false) {
    const M = lit ? T.MeshStandardMaterial : T.MeshBasicMaterial;
    const m = new M({side:T.DoubleSide, ...props});
    materials.add(m);
    return m;
  }
  const basic = color => mat({color});
  const front = (x, y, d) => new T.Vector3((x-960)*d/f, (540-y)*d/f, -d);
  function mesh(geometry, material, parent = scene) {
    const obj = new T.Mesh(geometry, material);
    parent.add(obj);
    return obj;
  }
  // Assemble parametric surfaces into a single indexed mesh per trim material.
  function surface(m, nu, nv, point, repeatX = 1, repeatY = 1) {
    if (!batches.has(m)) batches.set(m, {positions:[],uv:[],indexes:[]});
    const {positions,uv,indexes}=batches.get(m);
    const start=positions.length/3;
    for(let j=0;j<=nv;j++) for(let i=0;i<=nu;i++) {
      const u=i/nu, v=j/nv;
      const p=point(u,v);
      positions.push(p.x,p.y,p.z); uv.push(u*repeatX,1-v*repeatY);
      if(i<nu && j<nv) {
        const a = start + j*(nu+1)+i, b = a+nu+1;
        indexes.push(a,b,a+1,b,b+1,a+1);
      }
    }
  }
  function finishSurfaces() {
    for(const [m,b] of batches) {
      const g = new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(b.positions,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
      g.setIndex(b.indexes);
      g.computeVertexNormals();
      mesh(g,m);
    }
    batches.clear();
  }
  function gradient(stops, grain=0, brushed=false) {
    const tex=image(512,256,(c,w,h)=>{
      const grd=c.createLinearGradient(0,0,0,h);
      stops.forEach((val,j)=>grd.addColorStop(j/(stops.length-1),val));
      c.fillStyle=grd; c.fillRect(0,0,w,h);
      if(grain) {
        const pix=c.getImageData(0,0,w,h);
        for(let y=0;y<h;y++) {
          const row=brushed?(rand()-.5)*grain:0;
          for(let x=0;x<w;x++) {
            const light=(rand()-.5)*grain+row;
            const k=(y*w+x)*4;
            for(let i=0;i<3;i++) pix.data[k+i]+=light;
          }
        }
        c.putImageData(pix,0,0);
      }
    });
    tex.wrapS=T.RepeatWrapping;
    return mat({map:tex});
  }
  const shadow = basic(0x090b0c), rubber=basic(0x15191c);
  const bright = gradient(['#696d69','#e6e5d6','#b2b9bc','#747b82','#525659','#303436'],10,true);
  const trim = gradient(['#050708','#2c3031','#636a6a','#202426','#0b0d0f'],4);
  const stitch = gradient(['#202325','#a09c90','#646660','#212325'],10);
  const lining = gradient(['#303332','#4d5154','#5d6265','#515657','#444849','#363a3a','#2f3335'],19);
  const hide = gradient(['#42484c','#575e60','#494d4e','#383c3e','#282d2e','#1a1f22','#121517'],15);
  const black = gradient(['#111517','#32363a','#262b2e','#131619','#0d1013'],8);
  const vent = gradient(['#464d52','#2a3135','#13171a','#080a0b','#121516'],7);
  const seal = gradient(['#141719','#484e51','#24282a','#111418'],6);
  const weave = image(256,128,(c,w,h)=>{
    c.fillStyle='#26292b'; c.fillRect(0,0,w,h);
    for(let j=0;j<32;j++) for(let i=0;i<32;i++) {
      const x=i*8+(j%2)*4, y=j*4;
      c.fillStyle='#414749'; c.fillRect(x,y+1,5,3);
      c.fillStyle='#0c0e0f'; c.fillRect(x,y,5,3);
    }
  });
  weave.wrapS = weave.wrapT = T.RepeatWrapping;
  const grille=mat({map:weave});
  function strip(m, left, right, top, bottom, back, fore=back, repeat=1, layers=1) {
    surface(m,Math.max(4,Math.ceil((right-left)/34)),layers,(u,v)=>{
      const x=left+(right-left)*u;
      return front(x,top(x)*(1-v)+bottom(x)*v,back*(1-v)+fore*v);
    },repeat);
  }
  // The cabin is laid out along sight lines of a 16:9 driver-eye frustum.
  const shift = (fn,dy) => x=>fn(x)+dy;
  const lerp = (a,b,t) => a + (b-a)*t;
  const clamp = (n,a,b) => Math.min(b,Math.max(a,n));
  const gauss = (x,c,r) => Math.exp(-(((x-c)/r)**2));
  const alloy = mat({color:0x9c9d9b,roughness:.35,metalness:.24},true);
  const obsidian = mat({color:0x141618,roughness:.33,metalness:.11},true);
  const shell = gradient(['#333a3e','#15181b','#0e1012','#07090a','#181d20','#0b0d0f'],6);
  const suede = gradient(['#555654','#898984','#b2b1a9','#95968e','#8a8980','#474744'],23);
  const silver = gradient(['#242523','#888985','#e8eff4','#72767b','#adb3b5','#424749','#191a1a'],12,true);
  const gunmetal = gradient(['#171919','#383c3f','#1b1c1f','#1a1e22','#0d1116'],7,true);
  // Rounded in perspective, with each trim piece following its own curved envelope.
  function panel(m,x,y,w,h,r,d,{slope=0,skew=0,arch=0,taper=0,bow=0,dz=0,crop,flip=false}={}) {
    const before = batches.get(m)?.uv.length||0;
    surface(m,w>300?16:w>36?6:2,h>75?16:h>26?6:4,(u,v)=>{
      const dy=Math.max(0,r-h*Math.min(v,1-v));
      const inset=r-Math.sqrt(Math.max(0,r*r-dy*dy));
      const dx=(u-.5)*(w-inset*2+taper*(.5-v));
      return front(x+dx+skew*(v-.5),y+(v-.5)*h+dx*slope+arch*(2*u-1)**2,
        d+dz*(u-.5)+bow*(2*u-1)**2);
    });
    if(crop||flip) {
      const uv=batches.get(m).uv,[u0,v0,du,dv]=crop||[0,0,1,1];
      for(let k=before;k<uv.length;k+=2){
        uv[k]=u0+(flip?1-uv[k]:uv[k])*du;
        uv[k+1]=v0+uv[k+1]*dv;
      }
    }
  }

  // Wraparound laminated windshield, upper frit band and shaded headlining.
  const glare=image(1024,512,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'rgba(10,41,44,.38)'); g.addColorStop(.28,'rgba(24,61,63,.085)');
    g.addColorStop(.58,'rgba(70,123,120,.008)');g.addColorStop(.82,'rgba(82,143,135,.022)');
    g.addColorStop(1,'rgba(200,226,235,.15)');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    const glint=c.createLinearGradient(670,0,920,190);
    for(const [x,a] of [[0,0],[.42,.055],[.44,0],[.6,.053],[1,0]]) {
      glint.addColorStop(x,'rgba(248,243,214,'+a+')');
    }
    c.fillStyle=glint;c.fillRect(0,0,w,h);
    for(let n=0;n<220;n++) {
      c.fillStyle='rgba(247,254,255,'+(.065+rand()*.19)+')';
      c.fillRect(w*rand(),h*rand(),rand()*.9+.1,.75);
    }
  });
  strip(mat({map:glare,transparent:true,depthWrite:false}),-80,2800,()=>-60,()=>794,2920,3690,1,8);
  const roof=x=>14+57*((x-1270)/1430)**2;
  strip(seal,-160,2850,()=>-198,shift(roof,23),2740,2530,7);
  strip(suede,-160,2850,()=>-140,roof,2410,2380,7);
  strip(trim,-160,2850,shift(roof,-4),shift(roof,4),2490,2460);
  const ceramic=image(256,64,c=>{
    c.fillStyle='#0b1012';
    for(let i=0;i<32;i++) for(let j=0;j<7;j++) {
      c.beginPath(); c.arc(i*8+2+(j%2)*4,j*8+5,3.7-j*.45,0,TAU); c.fill();
    }
  });
  ceramic.wrapS=T.RepeatWrapping;
  strip(mat({map:ceramic,transparent:true}),0,2850,shift(roof,21),shift(roof,40),2610,2630,24);
  const bodyEdge = gradient(['#050708','#24292d','#101215','#020305'],5);
  // Driver's A-pillar is closer and broader. Its lower junction meets the door sail.
  for(const left of [true,false]) {
    const windEdge=y=>left
      ? 290+.218*y+.000025*y*y
      : 2540-.445*y-.000072*y*y;
    const pillar=(m,from,to,d)=>{
      surface(m,68,6,(u,v)=>{
        const y=u*(left?820:812)-60, width=(left?.805:.705)*lerp(1,.76,u);
        const x=windEdge(y)+(left?-1:1)*width*lerp(from,to,v);
        return front(x,y,d+300*u-16*sin(pi*v));
      },3);
    };
    pillar(seal,0,14,2310);
    pillar(bodyEdge,13,46,2280);
    pillar(trim,43,48,2240);
    pillar(suede,47,144,2110);
    pillar(black,143,167,2030);
    pillar(seal,166,184,2010);
    const bottom=x=>left?796-.15*x:735+.16*(x-2220);
    if(left)strip(black,-200,410,bottom,()=>1490,2950,2170);
    else {
      const lower=x=>737+.23*(x-2290);
      strip(seal,2252,2750,shift(lower,-25),lower,2670,2690,2);
      strip(hide,2252,2750,lower,shift(lower,49),2680,2510,2);
      strip(shell,2380,2570,x=>805+.11*(x-2220),x=>809+.11*(x-2220),2490);
    }
  }
  const mask=mat({color:0x0c1112});
  // The externally supplied rear camera renders straight backward; mirror only once.
  const mirror=mirrorMap?mat({map:mirrorMap,color:0xe1efec}):gradient(['#91b3bd','#b4c7c6','#4c6256','#414a49','#2c3739']);
  const glareLayer=mat({transparent:true,depthWrite:false,map:image(512,160,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w*.32,h);
    for(const [t,a] of [[0,.24],[.45,.036],[.63,.07],[.64,.025],[.95,0],[1,.025]]) g.addColorStop(t,'rgba(225,244,246,'+a+')');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    const g2=c.createLinearGradient(0,0,0,h);
    g2.addColorStop(0,'rgba(0,10,16,.27)');g2.addColorStop(.24,'rgba(0,10,16,0)');g2.addColorStop(.84,'rgba(0,10,16,0)');
    g2.addColorStop(1,'rgba(10,18,20,.19)');c.fillStyle=g2;c.fillRect(0,0,w,h);
  })});
  // Reflective glass is recessed in a molded pod, including a dimmer and light sensor.
  panel(mask,1497,28,179,144,37,2410,{taper:72,skew:-6});
  panel(black,1482,69,58,109,21,2240,{skew:-22});
  const pod={slope:.017,skew:-7,arch:-2,taper:15,bow:12,dz:22};
  panel(shell,1488,127,502,166,43,1904,pod);
  panel(trim,1488,124,488,153,34,1887,pod);
  panel(shadow,1488,124,481,149,31,1877,pod);
  panel(mirror,1488,123,471,136,26,1864,{...pod,flip:true});
  panel(glareLayer,1488,123,471,136,26,1859,pod);
  panel(black,1487,207,71,17,7,1850,{skew:-5});
  panel(basic(0x7abb83),1511,199,4,3,1,1830);
  if(mirrorMap) {
    const side={skew:27,slope:.056,arch:5,taper:14,bow:9};
    panel(obsidian,253,718,243,52,15,2890,{skew:48,slope:.27});
    panel(shell,169,640,340,170,59,2840,side);
    panel(black,169,637,319,152,44,2810,side);
    const wing=driverMap?mat({map:driverMap,color:0xe2edeb}):mirror;
    panel(wing,168,640,303,140,39,2795,{...side,flip:true});
    panel(glareLayer,168,640,303,140,39,2788,side);
  }

  if(passengerMap) {
    const shape={skew:-13,slope:-.016,arch:3,taper:9,bow:6};
    const glass=mat({map:passengerMap,color:0xe2edea});
    panel(black,2332,718,198,42,14,2890,{skew:-40,slope:-.18});
    panel(shell,2400,659,261,132,54,2840,shape);
    panel(trim,2400,659,242,119,45,2810,shape);
    panel(black,2400,659,235,112,42,2800,shape);
    panel(glass,2401,659,225,104,40,2790,{...shape,flip:true});
    panel(glareLayer,2401,659,225,104,40,2785,shape);
  }
  // Full-width padded dashboard. The top catches sky light, dropping into shadow at the waterfall.
  const sill=x=>761-.000025*(x-1280)**2-18*gauss(x,410,210);
  const lip=x=>871-.000020*(x-1110)**2-35*gauss(x,380,220);
  const belt=x=>1042-.000021*(x-1010)**2;
  strip(seal,-180,2700,shift(sill,-11),shift(sill,6),3570);
  strip(lining,-160,2700,sill,lip,3480,2630,6,8);
  // Soft moulded transitions from the pillar bases into the dash pad.
  panel(lining,468,783,179,77,23,2110,{slope:.014,taper:-41,skew:12});
  panel(lining,2257,772,288,82,25,2200,{slope:.038,taper:-96,skew:-14});
  panel(grille,2230,789,159,27,13,2170,{slope:.024,skew:26});
  strip(grille,488,2240,shift(sill,15),shift(sill,28),3060,3010,4);
  strip(trim,488,2240,shift(sill,27),shift(sill,30),2990);
  strip(hide,-140,2700,shift(lip,-12),shift(belt,13),2610,2230,8,9);
  strip(black,-150,2710,shift(belt,-7),()=>1540,2250,2140,7,6);
  strip(trim,390,2510,shift(belt,-13),shift(belt,1),2160);
  strip(gunmetal,372,2480,shift(belt,-3),shift(belt,11),2155);
  // Passenger glovebox and soft rolled seam above the aluminium strip.
  const glove=x=>1303-.065*(x-1600);
  strip(rubber,1650,2440,glove,shift(glove,7),2100);
  strip(trim,1650,2440,shift(glove,6),shift(glove,9),2098);
  panel(black,2025,1308,168,28,11,2095,{slope:-.06,bow:4});
  panel(silver,2024,1296,129,4,1,2090,{slope:-.06});
  function seam(path,x0,x1,y,d,step=8){
    strip(rubber,x0,x1,shift(path,y),shift(path,y+1.4),d+3,d+3);
    for(let x=x0;x<x1;x+=step)
      surface(stitch,1,1,(u,v)=>front(x+step*.68*u,path(x+step*.68*u)+y+1.9*v,d));
  }
  seam(belt,420,2415,-34,2180);seam(belt,420,2415,-29,2178);
  // Near-side window sill, tweeter, latch and upper door card.
  const rail=x=>807-.163*x, ridge=x=>1053-.393*x;
  strip(seal,-100,432,shift(rail,-19),shift(rail,5),2540,2370,2,4);
  strip(hide,-110,404,rail,ridge,2340,2060,3,6);
  strip(trim,-110,404,ridge,shift(ridge,13),2040,2010);
  strip(black,-110,404,shift(ridge,11),()=>1510,2010,1580,3,6);
  strip(shell,-110,402,shift(ridge,33),shift(ridge,242),1970,1700,2,2);
  strip(silver,-110,397,shift(ridge,220),shift(ridge,231),1660,1640);
  strip(hide,-110,397,shift(ridge,228),()=>1510,1630,1510,2,3);
  panel(trim,397,1118,12,648,5,1600,{skew:-13});
  panel(grille,492,791,119,22,10,2090,{skew:-54,slope:-.05});
  panel(silver,278,1036,180,101,35,1635,{skew:8,slope:-.34,taper:-2});
  panel(shadow,279,1036,165,88,33,1610,{skew:9,slope:-.34});
  panel(gunmetal,285,1039,141,59,22,1585,{skew:7,slope:-.32});
  panel(bright,288,1031,125,27,11,1560,{skew:8,slope:-.32});
  panel(black,312,981,40,14,3,1550,{slope:-.32});
  panel(basic(0xa72617),325,977,5,11,2,1545,{slope:-.32});
  // Passenger door is seen at a much more oblique angle.
  const farRail=x=>810+.16*(x-2420);
  strip(black,2380,2800,farRail,()=>1420,2210,2040,2);
  strip(hide,2382,2800,shift(farRail,12),shift(farRail,161),2150,2030,2,4);
  strip(silver,2401,2780,shift(farRail,159),shift(farRail,167),1990);
  panel(silver,2520,1070,170,79,26,1900,{slope:.28});
  panel(black,2520,1070,158,67,24,1880,{slope:.28});
  panel(bright,2520,1064,122,20,6,1860,{slope:.28});
  mountConsole({T,mat,image,panel,strip,front,surface,mesh,gradient,basic,black,trim,shell,gunmetal,bright,silver,shadow,clamp});
  mountDisplay({T,mat,image,panel,strip,front,surface,mesh,gradient,basic,black,trim,shell,gunmetal,bright,silver,shadow,clamp});
  // A raised cowl merges into the two vent surrounds. The opening narrows
  // towards the top and covers only the area behind the three instruments.
  const arch=x=>726+62*((x-960)/365)**2+146*((x-960)/377)**6;
  const recess=x=>762+62*((x-960)/329)**2+102*((x-960)/343)**8;
  strip(hide,568,1352,arch,shift(arch,71),2520,1960,4,8);
  strip(black,572,1348,shift(arch,57),()=>1480,1950,1860,3,6);
  strip(trim,575,1345,shift(arch,55),shift(arch,64),1940,1920,4,2);
  strip(shell,576,1344,shift(arch,63),()=>1490,1910,1850,4,5);
  seam(arch,581,1339,39,1990);
  seam(arch,581,1339,45,1977);
  strip(gunmetal,572,1348,recess,()=>1490,1850,1830,3,6);
  strip(silver,586,1334,shift(recess,8),shift(recess,17),1818);
  strip(trim,586,1334,shift(recess,17),shift(recess,23),1815);
  strip(shadow,604,1316,shift(recess,23),()=>1490,1810);
  // True recessed dials. The scales are static printed artwork, their needles
  // are lit parts with real pivots, driven by the transmission and wheel speed.
  function dialFace(isTach) {
    return image(512,512,c=>{
      c.translate(256,256);
      const disc=c.createRadialGradient(0,0,10,0,0,258);
      disc.addColorStop(0,'#05090f');disc.addColorStop(.5,'#141920');
      disc.addColorStop(.77,'#080c12');disc.addColorStop(.92,'#242d38');disc.addColorStop(1,'#06080d');
      c.fillStyle=disc;c.fillRect(-256,-256,512,512);
      c.textAlign='center';c.textBaseline='middle';
      for(let i=0;i<84;i++) {
        const a=rand()*pi*2;
        c.beginPath();c.arc(0,0,132+rand()*116,a,a+rand()*.62);
        c.strokeStyle='rgba(219,237,255,.044)';c.lineWidth=.7;c.stroke();
      }
      for(let i=0;i<=40;i++) {
        const a=(135+270*i/40)*pi/180, major=i%5===0,red=isTach&&i>=32;
        c.save();c.rotate(a);
        c.fillStyle=red?'#f14f2f':major?'#f3f4ee':'#a5b6c2';
        c.fillRect(major?190:212,-(major?3.4:1.8),major?42:20,major?6.8:3.6);
        c.restore();
        if(major) {
          c.font='600 34px Arial, sans-serif'; c.fillStyle=red?'#ff7550':'#f0f4f6';
          c.fillText(String(i/5*(isTach?1:20)),cos(a)*151,sin(a)*151);
        }
      }
      c.beginPath(); c.arc(0,0,238,.75*pi,2.25*pi);
      c.lineWidth=3;c.strokeStyle='#98bfd2';c.stroke();
      if(isTach) {
        c.beginPath();c.arc(0,0,239,1.95*pi,2.25*pi);c.strokeStyle='#f44a32';c.lineWidth=8;c.stroke();
      }
      c.font='600 20px Arial, sans-serif';c.fillStyle='#c3cbd2';c.fillText(isTach?'×1000 RPM':'MPH',0,73);
      c.font='600 22px Arial, sans-serif';
      c.fillText(isTach?'C':'E',-99,165);c.fillText(isTach?'H':'F',99,165);
      for(let j=0;j<13;j++){
        const x=(j-6)*12.3;
        c.fillStyle=j<=(isTach?5:9)?'#adcede':'#35414c';
        c.fillRect(x-4,184-x*x*.004,8,17);
      }
    });
  }
  const spindle = mat({color:0x25282a,roughness:.31,metalness:.18},true);
  const red = mat({color:0xff5129,emissive:0xda2705,emissiveIntensity:.68,roughness:.36},true);
  const glint = basic(0xffb59a);
  function clock(x,isTach) {
    const y=949, group=new T.Group();
    scene.add(group);
    group.position.copy(front(x,y,1750));
    group.scale.setScalar(.86*1750/f);
    group.rotation.y=isTach?.077:-.077;
    group.rotation.x=-.045;
    mesh(new T.CircleGeometry(103,96),mat({map:dialFace(isTach)}),group);
    for(const [r,tube,z,m] of [[115,11,0,obsidian],[110,5.4,6,alloy],[105,3.2,8,spindle],[103,1.3,4,alloy]]) {
      mesh(new T.TorusGeometry(r,tube,12,100),m,group).position.z=z;
    }
    const hand=new T.Group();group.add(hand); hand.position.z=8;
    const shape=new T.Shape([new T.Vector2(-18,-4),new T.Vector2(95,-1.2),new T.Vector2(95,1.2),new T.Vector2(-18,4)]);
    mesh(new T.ExtrudeGeometry(shape,{depth:2,bevelEnabled:false}),red,hand);
    const line=mesh(new T.BoxGeometry(101,1.3,.2),glint,hand);line.position.set(34,.55,2.2);
    const pivot=mesh(new T.CylinderGeometry(8,13,7,36),spindle,group);
    pivot.rotation.x=pi/2; pivot.position.z=14;
    mesh(new T.TorusGeometry(9,.8,8,40),alloy,group).position.z=17;
    return hand;
  }
  const tach=clock(805,true),speedometer=clock(1115,false);
  // Arrow timing follows the relay when audio is active. The same .36 s
  // cadence uses simulation time when the sound device is absent or muted.
  const arrow=new T.Shape([[-15,-4],[-3,-4],[-3,-10],[14,0],[-3,10],[-3,4],[-15,4]].map(([x,y])=>new T.Vector2(x,y)));
  const indicator=mesh(new T.ShapeGeometry(arrow),basic(0x45fa88));
  indicator.position.z=-1610;
  let lastSignal=0,signalStart=0;
  const digits=image(384,396,()=>{});
  const dc=digits.image.getContext('2d');
  dc.textAlign='center';dc.textBaseline='middle';
  const digitBackground=gradient(['#050b0e','#0c141c','#0d1219','#060a0f']);
  panel(digitBackground,960,919,160,192,17,1740);
  panel(mat({map:digits,transparent:true}),960,920,167,172,12,1710);
  const lens=image(1024,320,(c,w,h)=>{
    const g=c.createLinearGradient(20,0,84,270);
    for(const [t,a] of [[0,.28],[.23,.09],[.37,.028],[.45,.058],[.46,0],[.86,0],[1,.04]]) g.addColorStop(t,'rgba(191,220,242,'+a+')');
    c.fillStyle=g;c.fillRect(0,0,w,h);
  });
  panel(mat({map:lens,transparent:true,depthWrite:false}),960,920,600,231,85,1650,{bow:16,arch:11});
  // Indicator and wiper stalks sit behind the steering column.
  function stalk(x,side) {
    const slope=-.23*side;
    panel(black,x+side*75,1035,239,39,14,1605,{slope});
    const cx=x+side*181;
    panel(shell,cx,1009,112,62,21,1590,{slope});
    for(let j=0;j<8;j++){
      panel(trim,cx+side*(j*3+9),1009-.23*(j*3+9),2.2,53,1,1580,{skew:-slope*52});
    }
    const markings=image(132,64,(c,w,h)=>{
      c.fillStyle='#c3c7c7';c.font='600 23px Arial, sans-serif';
      c.textAlign='center';c.fillText(side<0?'AUTO':'INT',66,24);c.fillText(side<0?'←  →':'−  +',66,54);
    });
    panel(mat({map:markings,transparent:true}),cx-side*20,1012,58,33,0,1570,{slope,skew:-slope*34});
  }
  stalk(742,-1);stalk(1178,1);
  let lastStatus='';
  finishSurfaces();
  const tilt=new T.Group(), wheel=new T.Group();
  scene.add(tilt); tilt.add(wheel);
  tilt.position.set(0,-777,-1390); tilt.rotation.x=-.24;
  const leatherTex=image(1024,512,(c,w,h)=>{
    c.fillStyle='#25282a'; c.fillRect(0,0,w,h);
    for(let j=0;j<123000;j++) {
      const x=rand()*w,y=rand()*h,l=rand()*3+.6;
      const tone=Math.floor(23+27*rand());
      c.fillStyle='rgb('+tone+','+(tone+2)+','+(tone+4)+')';
      c.fillRect(x,y,l,l);
    }
    for(let j=0;j<320;j++) {
      c.lineWidth=rand()*.75;
      c.strokeStyle='rgba(20,22,20,.35)';
      c.beginPath(); const x=rand()*w, y=rand()*h;
      c.moveTo(x,y);c.quadraticCurveTo(x+6,y+14,x+18,y+16);c.stroke();
    }
  });
  leatherTex.wrapS=leatherTex.wrapT=T.RepeatWrapping;
  leatherTex.repeat.set(7,1);
  const leather=mat({map:leatherTex,bumpMap:leatherTex,bumpScale:1.35,roughness:.69,metalness:0},true);
  const plastic=mat({color:0x191e21,roughness:.5},true);
  const satin=mat({color:0x929895,roughness:.36,metalness:.18},true);
  const thread=mat({color:0x8d8b81,roughness:.8},true);
  const radius=436, grip=43;
  // Molded thumb rests and a slightly flattened lower rim.
  const rimGeometry=new T.TorusGeometry(radius,grip,30,184);
  const rimPos=rimGeometry.attributes.position;
  for(let i=0;i<rimPos.count;i++) {
    const x=rimPos.getX(i),y=rimPos.getY(i),a=Math.atan2(y,Math.abs(x));
    const rest=gauss(a,.44,.175);
    const r=Math.hypot(x,y);
    const inner=clamp((radius+grip-r)/(grip*2),0,1);
    const scale=1-(rest*23*inner+Math.max(0,-y-330)*.23)/r;
    rimPos.setXYZ(i,x*scale,y*scale,rimPos.getZ(i)*(1.13+rest*.19));
  }
  rimGeometry.computeVertexNormals();
  mesh(rimGeometry,leather,wheel);
  const gripTexture=image(512,256,(c,w,h)=>{
    c.fillStyle='#272b2e';c.fillRect(0,0,w,h);
    for(let i=0;i<48;i++) for(let j=0;j<24;j++) {
      const x=(i+.5*(j%2))*w/48,y=j*h/24;
      c.fillStyle='#545653';c.beginPath();c.arc(x,y+1,2.6,0,TAU);c.fill();
      c.fillStyle='#101113';c.beginPath();c.arc(x,y,2.5,0,TAU);c.fill();
    }
  });
  gripTexture.wrapS=gripTexture.wrapT=T.RepeatWrapping;
  gripTexture.repeat.set(1.25,1);
  const grips=mat({map:gripTexture,bumpMap:gripTexture,bumpScale:1,roughness:.72},true);
  for(const a of [-.67,pi-.67]){
    const quarter=new T.TorusGeometry(radius,grip+.55,30,58,1.34);
    const pos=quarter.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i);
      const rest=gauss(Math.atan2(y,x)-.67,a<0?.44:-.44,.175);
      const r=Math.hypot(x,y);
      const scale=1-rest*23*clamp((radius+grip-r)/(grip*2),0,1)/r;
      pos.setXYZ(i,x*scale,y*scale,pos.getZ(i)*(1.13+rest*.19));
    }
    quarter.computeVertexNormals();
    mesh(quarter,grips,wheel).rotation.z=a;
  }
  const threadCount=235, instance=new T.Object3D();
  const stitches=new T.InstancedMesh(new T.CylinderGeometry(1.05,1.05,7.7,5),thread,threadCount);
  for(let i=0;i<threadCount;i++) {
    const a=i*TAU/threadCount;
    const rest=gauss(Math.atan2(sin(a),Math.abs(cos(a))),.44,.175);
    const r=radius-33-20*rest-Math.max(0,-(radius-33)*sin(a)-330)*.23;
    instance.position.set(r*cos(a),r*sin(a),36+6*rest);
    instance.rotation.z=a+(i%2?.46:-.46);instance.updateMatrix();stitches.setMatrixAt(i,instance.matrix);
  }
  wheel.add(stitches);
  for(const a of [.67,pi-.67,pi+.67,TAU-.67]) {
    const join=mesh(new T.TorusGeometry(grip+.45,1.6,8,36),plastic,wheel);
    join.position.set(radius*cos(a),radius*sin(a),0);
    join.rotation.z=a;join.rotateX(pi/2);join.scale.y=1.14;
  }
  mountWheel({T,wheel,leather,obsidian,plastic,satin,mat,image,mesh});
  const fill=new T.HemisphereLight(0xc7def6,0xa89782,1.28);
  const sun=new T.DirectionalLight(0xffecca,2.78);sun.position.set(3,5,-2);
  const bounce=new T.DirectionalLight(0xb7d2fb,1.08);bounce.position.set(-4,2,.55);
  const sheen=new T.DirectionalLight(0xfff4ec,.57);sheen.position.set(.8,4,3);
  scene.add(fill,sun,bounce,sheen);

  return {
    render(renderer,mph=0,steer=0,t=0,u={}) {
      const speed=Math.max(0,mph),value=Math.round(speed);
      const gear=u.gear??Math.min(6,1+Math.floor(speed/12));
      const status=value+'-'+gear+'-'+Boolean(u.cruise);
      if(status!==lastStatus) {
        dc.clearRect(0,0,384,396);
        dc.font='600 190px Arial, sans-serif';dc.fillStyle='#f4fafc';
        dc.fillText(String(value),192,127,353);
        dc.font='600 33px Arial, sans-serif';dc.fillStyle='#b1c6d0';dc.fillText('M P H',192,239);
        dc.fillStyle='#647b89';dc.fillRect(55,278,274,2);
        dc.fillStyle='#eef4f6';dc.font='600 48px Arial, sans-serif';dc.fillText('D'+gear,u.cruise?98:192,329);
        if(u.cruise) {
          dc.font='600 32px Arial, sans-serif';dc.fillStyle='#6ce7ae';dc.fillText('CRUISE',251,329);
        }
        digits.needsUpdate=true;lastStatus=status;
      }
      const rpm=u.rpm??Math.max(780,speed*95/Math.max(gear*.65,1));
      speedometer.rotation.z=-(135+270*clamp(speed/160,0,1))*pi/180;
      tach.rotation.z=-(135+270*clamp(rpm/8000,0,1))*pi/180;
      wheel.rotation.z=-(u.wheelAngle??steer*.82);
      const signal=u.signal===-1||u.signal===1?u.signal:0;
      if(signal!==lastSignal||t<signalStart) {lastSignal=signal;signalStart=t;}
      indicator.visible=signal!==0&&(u.signalLit??(Math.floor((t-signalStart)/.36)%2===0));
      if(indicator.visible) {
        indicator.position.set(signal*67*1610/f,(540-837)*1610/f,-1610);
        indicator.scale.set(signal*1610/f,1610/f,1);
      }
      // The interior view moves independently of the sprung road camera. Keep the
      // displacement small so the instrument panel stays legible under braking.
      const travel=Math.min(speed/48,1), phase=(u.s??t*speed*.44704);
      camera.position.set(
        clamp(-(u.ay??0)*1.55,-15,15)+travel*.24*sin(phase*2.53),
        (u.pitch??0)*57+travel*(.6*sin(phase*.97)+.36*sin(phase*3.33)),
        clamp((u.ax??0)*3.5,-28,25));
      camera.rotation.z=-.071*(u.roll??0);
      const auto=renderer.autoClear;
      try {
        renderer.autoClear=false;
        renderer.clearDepth();
        renderer.render(scene,camera);
      } finally { renderer.autoClear=auto; }
    },
    dispose() {
      scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.isInstancedMesh)o.dispose();});
      materials.forEach(m=>m.dispose());maps.forEach(m=>m.dispose());
    }
  };
}
