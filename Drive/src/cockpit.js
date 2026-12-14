// Separate interior camera keeps close surfaces out of the road camera's depth range.
import * as T from 'three';

export function makeCockpit() {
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
    surface(m,48,layers,(u,v)=>{
      const x=left+(right-left)*u;
      return front(x,top(x)*(1-v)+bottom(x)*v,back*(1-v)+fore*v);
    },repeat);
  }
  const sill = x => 802 - .000030*(x-1120)**2;
  const shift = (fn,dy) => x=>fn(x)+dy;
  strip(seal,-40,1960,shift(sill,-10),shift(sill,4),3600);
  strip(lining,-40,1960,sill,shift(sill,159),3560,2400,7,8);
  strip(hide,-40,1960,shift(sill,142),()=>1180,2390,2180,6,6);
  strip(grille,380,1660,shift(sill,13),shift(sill,24),3150,3040,4);
  strip(trim,380,1660,shift(sill,22),shift(sill,26),3025);
  for(const offset of [119,125]) for(let x=8;x<1920;x+=11) {
    surface(stitch,1,1,(u,v)=>front(x+u*7, sill(x+u*7)+offset+2*v,2460));
  }
  // Front quarter trim and the A-pillars taper toward the body side.
  for (const mirror of [false,true]) {
    const edge=y=>-63+y*.146+Math.pow(y/830,8)*105;
    const pillar=(m,from,to,d,end=926)=>{
      surface(m,48,4,(u,v)=>{
        const y=u*end;
        const x=edge(y)-from-(to-from)*v;
        return front(mirror?1920-x:x, y, d+140*u);
      });
    };
    pillar(seal,0,13,2280,790);
    pillar(black,12,40,2240,798);
    pillar(lining,39,124,2200,802);
    pillar(black,123,270,2170,806);
    pillar(seal,112,124,2160,802);
    const endX=mirror?1630:-30;
    strip(hide,endX,endX+320,shift(sill,3),shift(sill,154),2300,2140,1);
    strip(grille,endX+41,endX+236,shift(sill,28),shift(sill,72),2180,2130,1.6);
    strip(rubber,endX+41,endX+236,shift(sill,69),shift(sill,73),2100);
  }
  // Instrument binnacle, with a double-stitched leading edge and a shaded recess.
  const arch=x=>742+32*((x-960)/355)**2+99*((x-960)/355)**6;
  const brow=x=>arch(x)+37;
  strip(hide,580,1340,arch,shift(arch,44),2610,2030,4,8);
  strip(black,580,1340,brow,()=>1160,2010,1940,3,7);
  strip(seal,580,1340,shift(arch,33),shift(arch,42),1990);
  strip(shadow,613,1307,shift(brow,10),()=>1120,1950);
  strip(trim,617,1303,shift(brow,15),shift(brow,20),1940);
  for(let x=599;x<1320;x+=8) for(const y of [22,27]) {
    surface(stitch,1,1,(u,v)=>front(x+5*u,arch(x+5*u)+y+1.55*v,2030));
  }
  // Recessed vents and satin-aluminum strips.
  function airVent(x1,x2,top) {
    const span=x2-x1;
    for(const [m,dx,dy,h,d] of [
      [black,-11,-10,134,1960],[bright,-6,-4,120,1935],[trim,-2,0,111,1920],[shadow,3,5,100,1900]
    ]) strip(m,x1+dx,x2-dx,shift(top,dy),shift(top,dy+h),d,d,2);
    for(let i=1;i<8;i++) {
      const x=x1+span*i/8;
      strip(black,x-2,x+3,shift(top,4),shift(top,105),1890);
    }
    for(let j=0;j<6;j++) {
      const y=8+j*16;
      strip(vent,x1+5,x2-5,shift(top,y),shift(top,y+13),1880,1870,2);
      strip(trim,x1+5,x2-5,shift(top,y),shift(top,y+2),1860);
    }
    const mid=(x1+x2)/2;
    strip(trim,mid-35,mid+35,shift(top,42),shift(top,72),1840);
    strip(bright,mid-32,mid+32,shift(top,45),shift(top,61),1830);
    strip(black,mid-30,mid+30,shift(top,58),shift(top,69),1820);
  }
  const belt=x=>973-0.000061*(x-973)**2;
  strip(trim,-30,1960,shift(belt,-14),shift(belt,52),2120,2090,4);
  strip(bright,-30,1960,shift(belt,-12),shift(belt,21),2080,2055,6);
  strip(black,-30,1960,shift(belt,20),shift(belt,51),2050,2040,4);
  strip(trim,-20,186,shift(sill,37),()=>1180,2000,1770,1);
  strip(black,-20,175,shift(sill,44),()=>1180,1760,1750,1);
  airVent(244,526,x=>871+.088*(x-245));
  airVent(1387,1726,x=>902-.058*(x-1387));
  airVent(1810,2115,x=>878-.058*(x-1810));
  strip(black,1735,1800,()=>876,()=>1008,1900);
  const triangle=image(128,128,c=>{
    c.beginPath(); c.moveTo(64,14); c.lineTo(121,111); c.lineTo(7,111); c.closePath();
    c.strokeStyle='#c43b2e'; c.lineWidth=10; c.stroke();
    c.fillStyle='#95241b'; c.fill();
  });
  strip(mat({map:triangle,transparent:true}),1749,1787,()=>916,()=>954,1880);
  // Backlit instrument cluster. Only the two needles and numeric readout change each frame.
  const cluster=image(1536,640,(c,w,h)=>{
    c.scale(2,2);
    c.fillStyle='#06090d'; c.fillRect(0,0,768,320);
    const glow=c.createLinearGradient(0,0,0,320);
    glow.addColorStop(0,'#17212c'); glow.addColorStop(.6,'#090e16'); glow.addColorStop(1,'#05070b');
    c.fillStyle=glow; c.fillRect(0,0,768,320);
    c.textAlign='center'; c.textBaseline='middle';
    function clock(x,y,n,end,step,caption) {
      c.save(); c.translate(x,y);
      function ring(r,color,width) {
        c.strokeStyle=color; c.lineWidth=width; c.beginPath();c.arc(0,0,r,0,TAU);c.stroke();
      }
      const bezel=c.createLinearGradient(0,-104,0,104);
      for(const [at,co] of [[0,'#9ea3a2'],[.28,'#454c4e'],[.53,'#19212a'],[.75,'#656867'],[1,'#303532']]) bezel.addColorStop(at,co);
      ring(103,'#040505',11);ring(100,bezel,6);ring(96,'#000307',3);ring(93,'#466476',1.5);
      const disc=c.createRadialGradient(0,0,3,0,0,91);
      disc.addColorStop(0,'#101824');disc.addColorStop(.8,'#111a22');disc.addColorStop(1,'#263847');
      c.fillStyle=disc;c.beginPath();c.arc(0,0,92,0,TAU);c.fill();
      for(let i=0;i<=n*5;i++) {
        const a=(130+280*i/(n*5))*pi/180,major=i%5===0;
        const red=step===1&&i>=33;
        c.save(); c.rotate(a);
        c.fillStyle=red?'#ff6335':major?'#f2f5ef':'#97b6c9';
        c.fillRect(major?75:83,-(major?1.5:.85),major?15:7,major?3:1.7);
        c.restore();
        if(major) {
          c.font='bold 15px Arial, sans-serif'; c.fillStyle=red?'#ff6740':'#e8ecef';
          c.fillText(String(Math.round(end*i/(n*5))),cos(a)*61,sin(a)*61);
        }
      }
      c.font='bold 10px Arial, sans-serif'; c.fillStyle='#a1b7c3'; c.fillText(caption,0,32);
      c.restore();
    }
    clock(225,183,8,8,1,'×1000 r/min'); clock(543,183,8,160,20,'MPH');
    c.font='600 15px Arial, sans-serif'; c.fillStyle='#abc3d0'; c.fillText('M P H',384,183);
    c.fillStyle='#b2d1e3'; c.fillRect(324,204,120,1);
    c.fillStyle='#d9f4f8'; c.font='600 24px Arial, sans-serif'; c.fillText('D',384,229);
    c.fillStyle='#708796'; c.font='13px Arial, sans-serif'; c.fillText('P   R   N',346,229); c.fillText('S',406,229);
    c.fillStyle='#6aa3b1'; c.fillRect(377,244,14,2);
  });
  strip(mat({map:cluster}),576,1344,()=>812,()=>1132,1810);
  const needleTexture=image(256,80,(c,w,h)=>{
    const grd=c.createLinearGradient(0,0,0,80);
    grd.addColorStop(.34,'#ff6328'); grd.addColorStop(.5,'#ffaf81'); grd.addColorStop(.56,'#fb3e13');
    c.fillStyle=grd; c.beginPath(); c.moveTo(7,30); c.lineTo(255,38); c.lineTo(255,42); c.lineTo(7,50); c.fill();
    c.beginPath(); c.arc(48,40,26,0,TAU); c.fillStyle='#070a0d'; c.fill();
    c.lineWidth=3;c.strokeStyle='#393d42';c.stroke();
    c.beginPath();c.arc(48,40,17,0,TAU);c.fillStyle='#191f27';c.fill();
  });
  const needleMaterial=mat({map:needleTexture,transparent:true});
  function needle(x) {
    const g=new T.PlaneGeometry(109,34);
    g.translate(34.0625,0,0);
    const hand=mesh(g,needleMaterial);
    hand.position.copy(front(x,995,1780)); hand.scale.setScalar(1780/f);
    return hand;
  }
  const tach=needle(801), speedometer=needle(1119);
  const digits=image(384,224,()=>{});
  const readout=mesh(new T.PlaneGeometry(142,83),mat({map:digits,transparent:true}));
  readout.position.copy(front(960,938,1780));readout.scale.setScalar(1780/f);
  const dc=digits.image.getContext('2d');
  dc.textAlign='center';dc.textBaseline='middle';dc.fillStyle='#f4fafc';
  dc.font='600 196px Arial, sans-serif';
  let lastSpeed=-1;
  finishSurfaces();
  const tilt=new T.Group(), wheel=new T.Group();
  scene.add(tilt); tilt.add(wheel);
  tilt.position.set(0,-811,-1350); tilt.rotation.x=-.22;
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
  const radius=430, grip=45;
  const rim=mesh(new T.TorusGeometry(radius,grip,28,160),leather,wheel);
  rim.scale.z=1.12;
  // Inner piping and contrast stitch on the back of the leather join.
  mesh(new T.TorusGeometry(radius-36,3.4,8,168),plastic,wheel).position.z=30;
  const stitchGeo=new T.CylinderGeometry(1,1,7,5);
  const threadCount=213;
  const stitches=new T.InstancedMesh(stitchGeo,thread,threadCount);
  const instance=new T.Object3D();
  for(let i=0;i<threadCount;i++){
    const a=i*TAU/threadCount;
    instance.position.set((radius-33)*cos(a),(radius-33)*sin(a),35.4);
    instance.rotation.z=a+.2; instance.updateMatrix();stitches.setMatrixAt(i,instance.matrix);
  }
  wheel.add(stitches);
  for(const angle of [.55,pi-.55,pi+.55,TAU-.55]) {
    const join=mesh(new T.TorusGeometry(grip+.35,1.5,8,36),plastic,wheel);
    join.position.set(radius*cos(angle),radius*sin(angle),0);
    join.rotation.z=angle;join.rotateX(pi/2);join.scale.y=1.12;
  }
  function pad(points, depth, z, m) {
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
    const object=mesh(new T.ExtrudeGeometry(shape,{depth,bevelThickness:4,bevelSize:5,bevelSegments:3}),m,wheel);
    object.position.z=z;
    return object;
  }
  for(const side of [-1,1]) {
    const flip=arr=>arr.map(([x,y])=>[x*side,y]);
    pad(flip([[90,-112],[407,-32],[415,100],[386,126],[106,76]]),45,-25,plastic);
    pad(flip([[106,-88],[373,-22],[380,87],[356,97],[105,59]]),9,23,satin);
    pad(flip([[110,-66],[364,-14],[370,74],[352,86],[110,48]]),6,36,plastic);
    for(let k=0;k<3;k++) {
      const button=mesh(new T.BoxGeometry(50,34,9),plastic,wheel);
      button.position.set(side*(194+k*59),22+k*8,48);button.rotation.z=.13*side;
      const dash=mesh(new T.BoxGeometry(15,2,1),satin,wheel);
      dash.position.copy(button.position);dash.position.z+=5;dash.rotation.z=.13*side;
    }
  }
  const hub=mesh(new T.SphereGeometry(175,48,24),plastic,wheel);
  hub.scale.set(1.04,.91,.46);hub.position.z=42;
  const fill=new T.HemisphereLight(0xd9e7f5,0xb3a695,1.5);
  const sun=new T.DirectionalLight(0xffebce,2.0);
  sun.position.set(2,4,-3);
  const bounce=new T.DirectionalLight(0xc1d8ff,.86);
  bounce.position.set(-3,1,.3);
  scene.add(fill,sun,bounce);
  return {
    render(renderer,mph,steer,t) {
      const speed=Math.max(0,mph);
      const value=Math.round(speed);
      if(value!==lastSpeed) {
        dc.clearRect(0,0,384,224); dc.fillText(String(value),192,128,368);
        digits.needsUpdate=true; lastSpeed=value;
      }
      speedometer.rotation.z=-(130+280*Math.min(1,speed/160))*pi/180;
      const rpm=Math.max(.79,Math.min(7.9,speed/(speed>64?31:speed>44?24:speed>28?18:speed>14?12:7)+.35));
      tach.rotation.z=-(130+280*rpm/8)*pi/180;
      wheel.rotation.z=-steer*.82;
      const auto=renderer.autoClear;
      try {
        renderer.autoClear=false;
        renderer.clearDepth();
        renderer.render(scene,camera);
      } finally { renderer.autoClear=auto; }
    },
    dispose() {
      scene.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.isInstancedMesh)o.dispose();});
      materials.forEach(m=>m.dispose()); maps.forEach(m=>m.dispose());
    }
  };
}
