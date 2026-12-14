// Separate interior camera keeps close surfaces out of the road camera's depth range.
import * as T from 'three';

export function makeCockpit(mirrorMap = null, driverMap = null) {
  const scene = new T.Scene();
  const f = 1050, camera = new T.PerspectiveCamera(2 * Math.atan(540 / f) * 180 / Math.PI, 16 / 9, 10, 4900);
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
  const suede = gradient(['#1a1c20','#424649','#505457','#34383b','#26272b','#131517'],21);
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
  strip(mat({map:glare,transparent:true,depthWrite:false}),-80,2000,()=>-60,()=>794,2920,3690,1,8);
  const roof=x=>29+67*((x-1180)/1220)**2;
  strip(seal,-160,2140,()=>-198,shift(roof,23),2740,2530,7);
  strip(suede,-160,2140,()=>-140,roof,2410,2380,7);
  strip(trim,-160,2140,shift(roof,-4),shift(roof,4),2490,2460);
  const ceramic=image(256,64,c=>{
    c.fillStyle='#0b1012';
    for(let i=0;i<32;i++) for(let j=0;j<7;j++) {
      c.beginPath(); c.arc(i*8+2+(j%2)*4,j*8+5,3.7-j*.45,0,TAU); c.fill();
    }
  });
  ceramic.wrapS=T.RepeatWrapping;
  strip(mat({map:ceramic,transparent:true}),0,2000,shift(roof,21),shift(roof,40),2610,2630,24);
  const bodyEdge = gradient(['#050708','#24292d','#101215','#020305'],5);
  // Driver's A-pillar is closer and broader. Its lower junction meets the door sail.
  for(const left of [true,false]) {
    const windEdge=y=>left
      ? 358-.102*y+.000039*y*y+78*gauss(y,22,91)+30*gauss(y,818,88)
      : 1849+.184*y-73*gauss(y,23,90)-128*gauss(y,806,84);
    const pillar=(m,from,to,d)=>{
      surface(m,68,6,(u,v)=>{
        const y=u*(left?823:819)-60, width=(left?1:.78)*lerp(1.01,.65,u);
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
    const bottom=x=>left?690+.22*x:746-.16*(x-1720);
    if(left) strip(black,-200,315,bottom,()=>1220,2600,1690);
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
    panel(obsidian,104,690,164,46,15,2890,{skew:48,slope:.27});
    panel(shell,76,621,233,131,46,2840,side);
    panel(black,77,619,218,116,37,2810,side);
    const wing=driverMap?mat({map:driverMap,color:0xe2edeb}):mirror;
    panel(wing,77,620,202,100,29,2795,{...side,flip:true});
    panel(glareLayer,77,620,202,100,29,2788,side);
  }

  // Full-width padded dashboard. The top catches sky light, dropping into shadow at the waterfall.
  const sill=x=>772-.000026*(x-1140)**2-15*gauss(x,200,220);
  const lip=x=>854-45*gauss(x,410,410)-28*gauss(x,1860,390);
  const belt=x=>1041-65*gauss(x,285,385)-77*gauss(x,1990,515);
  strip(seal,-180,2100,shift(sill,-15),shift(sill,6),3570);
  strip(lining,-160,2100,sill,lip,3480,2630,6,8);
  strip(grille,410,1750,shift(sill,10),shift(sill,21),3060,3010,4);
  strip(trim,410,1750,shift(sill,21),shift(sill,24),2990);
  strip(hide,-140,2140,shift(lip,-12),belt,2510,2200,7,9);
  strip(gunmetal,-180,2120,shift(belt,-19),()=>1250,2170,2020,5,4);
  strip(silver,-180,2120,shift(belt,-24),shift(belt,5),2150,2090,5,4);
  strip(trim,-180,2120,shift(belt,4),shift(belt,11),2090,2060,5);
  function seam(path,x0,x1,y,d,step=8){
    strip(rubber,x0,x1,shift(path,y),shift(path,y+1.4),d+3,d+3);
    for(let x=x0;x<x1;x+=step) {
      surface(stitch,1,1,(u,v)=>front(x+step*.68*u,path(x+step*.68*u)+y+1.9*v,d));
    }
  }
  seam(lip,0,1980,16,2380); seam(lip,0,1980,22,2375);
  // Door cap and tweeter at base of the driver-side window.
  strip(hide,-150,251,x=>701+x*.16,()=>1100,2300,2020);
  panel(trim,245,982,11,469,5,2010,{skew:-11});
  strip(trim,-210,243,x=>773+.36*x,x=>788+.36*x,2010,1960);
  strip(black,-160,243,x=>782+.36*x,()=>1210,1930,1640);
  strip(silver,-210,243,x=>811+.43*x,x=>832+.43*x,1850);
  strip(shell,-210,243,x=>831+.43*x,()=>1250,1820,1450);
  panel(trim,104,763,177,46,20,2190,{skew:22,slope:.18});
  panel(grille,104,763,164,34,16,2160,{skew:22,slope:.18});
  panel(black,109,992,184,72,29,1650,{slope:.13,taper:10});
  panel(silver,120,986,120,20,9,1610,{slope:.12,skew:-15});
  // Swept multi-vane vents with radiused corners, rotating louvers and knurled adjusters.
  function airVent(x,y,w,h,slope,skew) {
    const style={slope,skew,arch:4,taper:18,bow:7};
    for(const [m,by,r,d] of [[shell,33,35,2040],[bright,22,31,2025],[gunmetal,15,28,2010],[trim,7,25,1995],[shadow,0,23,1970]]) {
      panel(m,x,y,w+by,h+by,r,d,style);
    }
    for(let j=-3;j<=3;j++) {
      panel(black,x+j*w/8,y+j*w/8*slope,6,h-6,3,1950,{slope,skew:skew*.8});
    }
    for(let j=0;j<6;j++) {
      const v=(j+.5)/6-.5, yr=y+v*h, xr=x+skew*v;
      const ww=w-12-18*v-18*(2*v)**6;
      const opt={slope,skew:1.5,arch:3,bow:7};
      panel(vent,xr,yr,ww,h/7.5,4,1930,opt);
      panel(trim,xr,yr-6,ww-3,2.6,1,1924,opt);
    }
    panel(shell,x,y,89,34,9,1900,{slope});
    panel(bright,x,y-3,80,19,6,1890,{slope});
    panel(black,x,y-1,74,8,2,1880,{slope});
    for(let j=-6;j<=6;j++) {
      surface(trim,1,1,(u,v)=>front(x+4*j+2*u,y-4+6*v+(4*j)*slope,1870));
    }
  }
  airVent(385,905,263,120,.116,27);
  airVent(1559,940,294,126,-.104,-13);
  airVent(1986,897,304,126,-.104,-13);
  panel(gunmetal,1769,917,91,152,15,1950,{slope:-.10,skew:-12});
  panel(black,1771,886,78,73,12,1930,{slope:-.10,skew:-5});
  const triangle=image(128,128,c=>{
    c.beginPath();c.moveTo(64,14);c.lineTo(121,111);c.lineTo(7,111);c.closePath();
    c.strokeStyle='#e25348';c.lineWidth=9;c.stroke();
    c.fillStyle='#a83127';c.fill();
  });
  panel(mat({map:triangle,transparent:true}),1772,884,32,32,1,1920,{slope:-.1,skew:1});
  panel(trim,1767,957,75,47,7,1910,{slope:-.1});
  panel(bright,1767,954,52,21,5,1900,{slope:-.1});
  strip(silver,1400,2080,x=>1036-.099*(x-1400),x=>1042-.099*(x-1400),2010);
  strip(shell,1400,2080,x=>1042-.099*(x-1400),()=>1200,2000,1830);
  // A raised cowl merges into the two vent surrounds. The opening narrows
  // towards the top and covers only the area behind the three instruments.
  const arch=x=>696+48*((x-960)/395)**2+116*((x-960)/395)**6;
  const recess=x=>747+68*((x-960)/332)**2+96*((x-960)/332)**8;
  strip(hide,515,1405,arch,shift(arch,71),2520,1960,4,8);
  strip(black,522,1398,shift(arch,57),()=>1145,1950,1860,3,6);
  strip(trim,529,1391,shift(arch,55),shift(arch,64),1940,1920,4,2);
  strip(shell,530,1390,shift(arch,63),()=>1160,1910,1850,4,5);
  seam(arch,535,1385,39,1990);
  seam(arch,535,1385,45,1977);
  strip(gunmetal,572,1348,recess,()=>1200,1850,1830,3,6);
  strip(silver,586,1334,shift(recess,8),shift(recess,17),1818);
  strip(trim,586,1334,shift(recess,17),shift(recess,23),1815);
  strip(shadow,604,1316,shift(recess,23),()=>1150,1810);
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
  tilt.position.set(0,-742,-1350); tilt.rotation.x=-.22;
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
  function pad(points,depth,z,m,bevel=4) {
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
    const object=mesh(new T.ExtrudeGeometry(shape,{depth,bevelThickness:bevel,bevelSize:bevel,bevelSegments:4}),m,wheel);
    object.position.z=z;
    return object;
  }
  for(const side of [-1,1]) {
    const flip=arr=>arr.map(([x,y])=>[x*side,y]);
    pad(flip([[85,-92],[381,9],[414,97],[382,198],[353,205],[101,108]]),53,-31,plastic,8);
    pad(flip([[103,-66],[354,40],[371,101],[355,168],[319,173],[101,90]]),10,23,satin);
    pad(flip([[115,-40],[349,50],[356,94],[343,151],[317,155],[108,78]]),7,36,obsidian);
    const controls=new T.Group(); wheel.add(controls);
    controls.position.set(side*250,93,50); controls.rotation.z=side*.36;
    const keyImage=image(576,224,c=>{
      c.textAlign='center'; c.textBaseline='middle';
      const symbols=side<0?['−','MODE','+','‹','▶Ⅱ','›']:['RES','+','SET','◀','OK','▶'];
      for(let i=0;i<6;i++) {
        const x=192*(i%3),y=112*Math.floor(i/3);
        const g=c.createLinearGradient(0,y,0,y+112);
        g.addColorStop(0,'#65686c');g.addColorStop(.14,'#353a3e');g.addColorStop(.76,'#202428');g.addColorStop(1,'#141516');
        c.fillStyle=g;c.beginPath();c.roundRect(x+3,y+3,186,106,18);c.fill();
        c.fillStyle='#f2f3ed'; c.font='600 '+(symbols[i].length===1?56:37)+'px Arial, sans-serif';
        c.fillText(symbols[i],x+95,y+58);
      }
    });
    const keys=mesh(new T.PlaneGeometry(191,75),mat({map:keyImage,transparent:true}),controls);
    keys.rotation.x=-.055;
  }
  pad([[-67,-100],[-37,-397],[37,-397],[67,-100]],28,-18,plastic);
  pad([[-55,-127],[-24,-371],[24,-371],[55,-127]],8,12,satin);
  pad([[-36,-119],[-14,-339],[14,-339],[36,-119]],8,24,obsidian);
  const hub=mesh(new T.SphereGeometry(171,56,32),plastic,wheel);
  hub.scale.set(1.09,.86,.45);hub.position.z=44;
  const cap=mesh(new T.SphereGeometry(150,52,28),leather,wheel);
  cap.scale.set(1.09,.87,.43); cap.position.z=70;
  const fill=new T.HemisphereLight(0xc7def6,0xa89782,1.28);
  const sun=new T.DirectionalLight(0xffecca,2.78);sun.position.set(3,5,-2);
  const bounce=new T.DirectionalLight(0xb7d2fb,1.08);bounce.position.set(-4,2,.55);
  const sheen=new T.DirectionalLight(0xfff4ec,.57);sheen.position.set(.8,4,3);
  scene.add(fill,sun,bounce,sheen);

  return {
    render(renderer,mph=0,steer=0,t=0,u={}) {
      const speed=Math.max(0,mph),value=Math.round(speed);
      const gear=u.gear??Math.min(6,1+Math.floor(speed/13));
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
