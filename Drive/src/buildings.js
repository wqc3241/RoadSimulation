// Street-facing East Lansing massing. Coordinates are metres relative to the
// near wall. Each rigid building has its own frame even where the road bends.
import * as T from 'three';

function randomSeries(seed) {
  return () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
}

const stores = [
  'BOOKS & MUSIC', 'GRAND RIVER COFFEE', 'COLLEGE OPTICAL', 'THE CORNER DELI',
  'RECORDS', 'STUDENT BOOK STORE', 'PIZZA HOUSE', 'EAST LANSING',
  'CAMPUS BARBER', 'FLOWERS', 'STATE NEWS', 'UNIVERSITY PHARMACY',
  'BICYCLES', 'BAGELS', 'NOODLES', 'CAMPUS BAKERY',
];
const storefrontColors = [
  '#16463d','#722b21','#253541','#27352f','#252324','#1e4c45',
  '#802026','#46443e','#48302b','#27384b','#4e4136','#273f34',
];
const finishes = [
  // wall, trim, window width, frame
  ['#975744','#d8c7ae',.56,'#ded5c8'], // 0 red brick
  ['#775044','#ad8f7f',.58,'#352d29'],
  ['#b19876','#dbccb3',.53,'#373735'],
  ['#c9bba6','#e3d7bd',.68,'#353532'],
  ['#574e49','#8f877e',.74,'#292b2a'],
  ['#878e90','#a9b2b1',.97,'#394246'], // 5 curtain wall
  ['#a8977c','#d4c2a7',.51,'#dfd8c7'], // 6 limestone
  ['#754432','#ac8d66',.45,'#ccbfa7'], // 7 collegiate
  ['#844938','#b98b6b',0,'#484848'],   // 8 blind brick
  ['#bca383','#dccab0',0,'#514536'],
  ['#abada8','#d6d7d4',0,'#363531'],   // 10 steel
  ['#3f5258','#41464b',.99,'#242829'],
  ['#aa7358','#f4e8cf',.73,'#e2dcc8'],
  ['#b0a699','#dfd5c7',.85,'#2f373b'],
  ['#6f6657','#d0c4ac',.54,'#483c32'],
];
// Every parcel uses the same material and atlas. Draw them once, with no
// network dependencies or image decoding in the experiment's frame loop.
function atlas(names, urban) {
  const W=4096, H=2048, C=document.createElement('canvas');
  C.width=W; C.height=H;
  const p=C.getContext('2d',{willReadFrequently:true}), r=randomSeries(31624);
  function rect(x,y,w,h,color) {p.fillStyle=color; p.fillRect(x,y,w,h)}
  function grad(x,y,w,h,colors) {
    const q=p.createLinearGradient(x,y,x,y+h);
    colors.forEach((c,i)=>q.addColorStop(i/(colors.length-1),c));
    rect(x,y,w,h,q);
  }
  function windowGlass(x,y,w,h,frame,dusk,grid) {
    p.save(); p.translate(x,y);
    rect(-2,-1,w+4,h+4,'#433f39');
    rect(0,0,w,h,frame);
    rect(2,2,w-4,h-4,'#1d272c');
    const tint=r();
    const colors=tint<.25? ['#83949a','#68787b','#344140','#1d2426'] :
      tint<.72 ? ['#587485','#43555e','#212f30','#151c1d']:
      ['#87949a','#707771','#3d4b46','#2b3433'];
    grad(4,4,w-8,h-8,colors);
    // Shallow reflected canopy, individual shades and sill occlusion.
    p.beginPath(); p.rect(4,4,w-8,h-8); p.clip();
    let i=0;
    while (i<w) {
      const k=4+r()*9, j=h*(.49+r()*.26);
      rect(i,j,k,h,'#2431275c');
      p.fillStyle='#212a235f';p.beginPath();p.arc(i,j,5+r()*9,0,Math.PI*2);p.fill();
      i+=k;
    }
    if (!dusk && r()<.53) {
      const stop=h*(.16+r()*.72);
      rect(4,3,w-8,stop,'#b6afa585');
      for(let j=5;j<stop;j+=4)rect(4,j,w-8,1,'#372e2b44');
    }
    if (dusk && r()<.7) {
      for (let j=0;j<6;j++)
        rect(2+r()*w,h*r()*.35+5,3+r()*10,1.5,'#f3ce9966');
      for (let j=0;j<5;j++)
        rect(5+r()*(w-12),h*.61+r()*6,5+r()*16,10+r()*21,'#0f151780');
    }
    grad(0,0,w,h*.2,['#0b161cc9','#18212b00']);
    rect(4,2,3,h,'#101a2166');
    if(grid) {
      for(let j=1;j<grid;j++) rect(w*j/grid-1,0,2,h,frame);
      rect(0,h*.51,w,2,frame);
    }
    p.restore();
  }
  function masonry(style,index) {
    const [wall,trim,width,frame]=style;
    const coursing = [3,4,5,6,9,10,11,13].includes(index);
    const cw=coursing?64:16, ch=coursing?32:6;
    rect(0,0,512,512,wall);
    if (index===10) {
      grad(0,0,512,512,['#a4a8a8','#818484','#aeb2b1','#989c9d']);
      for(let j=0;j<512;j+=8){
        rect(j,0,7,512,r()<.5?'#f4f8f81f':'#363a3c22');
        rect(j,0,1,512,'#353839a8');
        rect(j+1,0,1,512,'#ededec7a');
      }
      return;
    }
    for(let j=0;j<512;j+=ch) {
      rect(0,j,512,coursing?1:.9,coursing?'#282a2a52':'#ebd2b48c');
      for(let i=-(Math.round(j/ch)%2)*cw/2;i<512;i+=cw) {
        p.globalAlpha=.025+r()*.12;
        rect(i,j+1,cw-1,ch-1,r()<.48?'#14131a':'#fff2ce');
        p.globalAlpha=1;
        rect(i,j,1,ch,coursing?'#352f2f42':'#e4d6ac54');
      }
    }
    if(width===0)return;
    for(let j=0;j<3;j++) {
      const fy=j*512/3, step=128;
      const height=(index===5||index===11)?159:(index===7?122:104);
      const ww=step*width;
      for(let i=0;i<4;i++) {
        const u=i*step+(step-ww)*.5,v=fy+(512/3-height)/2;
        const t=(index===7||index===6)?8:4;
        if(width<.9) {
          grad(u-6,v+height,ww+12,13,['#251d1b9a','#140f0c00']);
          rect(u-t,v-8,ww+2*t,8,trim);
          rect(u-t,v+height,ww+2*t,6,trim);
        }
        if(index===7) {
          p.fillStyle=trim;p.beginPath();p.arc(u+ww/2,v,ww*.5+3,Math.PI,Math.PI*2);p.fill();
          p.fillStyle='#344043';p.beginPath();p.arc(u+ww/2,v,ww*.5-4,Math.PI,Math.PI*2);p.fill();
        }
        windowGlass(u,v,ww,height,frame,false,index===7?3:2);
      }
      if(index===5 || index===4 || index===13 || index===11) {
        rect(0,fy,512,5,trim);rect(0,fy+4,512,3,'#2324278c');
      }
    }
  }
  function shop(name,i) {
    const shade=storefrontColors[i%storefrontColors.length];
    rect(0,0,512,256,shade);
    rect(3,67,506,184,'#1b1e1e');
    const end=i%2?2:4;
    for(let j=0;j<7;j++) {
      const x=7+j*71.3, door=j===end;
      windowGlass(x,70,69,door?178:147,'#434743',true,0);
      rect(x,105,69,4,'#2f3130');
      if(door){
        rect(x+9,150,2,41,'#cfccc0');
        rect(x+20,124,29,14,'#e3ded499');
      } else {
        rect(x,213,69,25,shade);
        rect(x,218,69,1,'#c2b19a55');
      }
    }
    rect(7,8,498,53,shade);
    rect(5,3,502,2,'#ffffff44');rect(5,62,502,2,'#ffffff44');
    p.font=(i%3===0?'bold 37px Georgia':'bold 36px Arial');
    p.textAlign='center';p.textBaseline='middle';p.fillStyle='#ffeed4';
    p.shadowBlur=2;p.shadowColor='#0008';p.shadowOffsetY=2;
    p.fillText(name,256,36,478);
    p.shadowBlur=0;p.shadowOffsetY=0;
    grad(0,61,512,53,['#0c1318a8','#20252900']);
  }
  const uv=(x,y,w,h)=>[(x+3)/W,1-(y+h-3)/H,(x+w-3)/W,1-(y+3)/H];
  const wall=[], brands=new Map();
  finishes.forEach((style,i)=>{
    const x=(i%8)*512,y=Math.floor(i/8)*512;
    wall.push(uv(x,y,512,512));
    p.save();p.translate(x,y);masonry(style,i);p.restore();
  });
  const unique=[...new Set([...names,...(urban?stores:[])])].slice(0,32);
  unique.forEach((name,i)=>{
    const x=i%8*512,y=1024+Math.floor(i/8)*256;
    p.save();p.translate(x,y);shop(name,i);p.restore();
    brands.set(name,uv(x,y,512,256));
  });
  const pixels=p.getImageData(0,0,W,H), a=pixels.data;
  for(let i=0;i<a.length;i+=4) {
    const n=(r()-.5)*16;
    a[i]+=n;a[i+1]+=n;a[i+2]+=n;
  }
  p.putImageData(pixels,0,0);
  rect(3584,512,512,512,'white');
  const map=new T.CanvasTexture(C);
  map.anisotropy=8;map.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshStandardMaterial({map,roughness:.77,metalness:.03,
    vertexColors:true,side:T.DoubleSide});
  return {material,wall,brands,plain:uv(3600,540,400,400)};
}

const slice=([a,b,c,d],x,y,w,h)=>[a+x*(c-a),b+y*(d-b),a+(x+w)*(c-a),b+(y+h)*(d-b)];

function fabric(ctx, kit) {
  const chunks=new Map(), color=new T.Color();
  function parcel(s,side,offset) {
    const origin=ctx.at(s,offset*side,0), k=Math.floor(s/128);
    const sn=side*Math.sin(ctx.yaw(s)), cs=side*Math.cos(ctx.yaw(s));
    if(!chunks.has(k)) chunks.set(k,{pos:[],col:[],uv:[],idx:[]});
    const {pos,col,uv,idx}=chunks.get(k);
    function q(a,b,c,d,tint=0xffffff,tex=kit.plain) {
      const first=pos.length/3;
      color.set(tint);
      for(const [u,y,z] of [a,b,c,d]) {
        pos.push(origin.x+sn*u+cs*z,origin.y+y,origin.z+cs*u-sn*z);
        col.push(color.r,color.g,color.b);
      }
      const [l,bt,r,t]=tex;
      uv.push(l,bt,r,bt,r,t,l,t);
      idx.push(first,first+1,first+2,first,first+2,first+3);
    }
    // Solid trim pieces. Surface structure is batched with the façades so
    // cornices and awnings cast shadows without a draw call per feature.
    function beam(x,y,z,w,h,d,tint) {
      const l=x-w/2, r=x+w/2, t=y+h/2,b=y-h/2, f=z-d/2, a=z+d/2;
      q([l,b,f],[r,b,f],[r,t,f],[l,t,f],tint);
      q([r,b,a],[l,b,a],[l,t,a],[r,t,a],tint);
      q([r,b,f],[r,b,a],[r,t,a],[r,t,f],tint);
      q([l,b,a],[l,b,f],[l,t,f],[l,t,a],tint);
      q([l,t,f],[r,t,f],[r,t,a],[l,t,a],tint);
      q([l,b,a],[r,b,a],[r,b,f],[l,b,f],tint);
    }
    // Tile in whole storeys to avoid partial windows at the roof line.
    function wall(a,b,y,h,floors,style,tint) {
      const dx=b[0]-a[0],dz=b[1]-a[1], bays=Math.max(1,Math.round(Math.hypot(dx,dz)/3.17));
      const point=(i,j)=>[a[0]+dx*i/bays,y+h*j/floors,a[1]+dz*i/bays];
      for(let i=0;i<bays;i+=4) for(let j=0;j<floors;j+=3) {
        const e=Math.min(i+4,bays), top=Math.min(j+3,floors);
        const tex=slice(kit.wall[style],0,0,(e-i)/4,(top-j)/3);
        q(point(i,j),point(e,j),point(e,top),point(i,top),tint,tex);
      }
    }
    function block(x,z,w,d,y,floors,style,floor=3.36,tint=0xffffff,sideStyle=style) {
      const h=floors*floor,r=x+w/2,l=x-w/2;
      wall([l,z],[r,z],y,h,floors,style,tint);
      wall([r,z],[r,z+d],y,h,floors,sideStyle,tint);
      wall([r,z+d],[l,z+d],y,h,floors,style,tint);
      wall([l,z+d],[l,z],y,h,floors,sideStyle,tint);
      q([l,y+h,z],[r,y+h,z],[r,y+h,z+d],[l,y+h,z+d],0x666761);
      return y+h;
    }
    function roof(x,z,w,d,y,h,tint=0x504f52) {
      const l=x-w/2-.27,r=x+w/2+.27, f=z-.28,a=z+d+.28;
      const m=[l+Math.min(d,w)*.41,y+h,z+d/2],n=[r-Math.min(d,w)*.41,y+h,z+d/2];
      q([l,y,f],[r,y,f],n,m,tint);
      q([r,y,a],[l,y,a],m,n,tint);
      q([l,y,a],[l,y,f],m,m,tint);
      q([r,y,f],[r,y,a],n,n,tint);
    }
    return {beam,block,q,wall,roof};
  }
  function finish() {
    for(const [key,m] of chunks) {
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(m.pos,3));
      g.setAttribute('uv',new T.Float32BufferAttribute(m.uv,2));
      g.setAttribute('color',new T.Float32BufferAttribute(m.col,3));
      g.setIndex(m.idx);g.computeVertexNormals();g.computeBoundingSphere();
      const mesh=new T.Mesh(g,kit.material);
      mesh.name='Architecture · '+key;mesh.castShadow=true;mesh.receiveShadow=true;
      ctx.scene.add(mesh);
    }
  }
  return {parcel,finish};
}

function addStorefront(b,kit,x,z,w,name,i) {
  const tex=kit.brands.get(name)||kit.brands.values().next().value;
  const trim=storefrontColors[i%storefrontColors.length];
  const l=x-w/2,r=x+w/2;
  b.q([l,.09,z],[r,.09,z],[r,4.52,z],[l,4.52,z],0xffffff,tex);
  b.beam(l+.12,2.26,z-.06,.24,4.49,.27,0xb6a99b);
  b.beam(r-.12,2.26,z-.06,.24,4.49,.27,0xb6a99b);
  b.beam(x,4.58,z-.14,w+.07,.19,.55,0xcbc4b4);
  if(i%4!==2) {
    b.q([l+.25,2.92,z-1.46],[r-.25,2.92,z-1.46],[r-.25,3.36,z],[l+.25,3.36,z],trim);
    b.beam(x,2.81,z-1.45,w-.5,.24,.04,trim);
    b.beam(x,2.72,z-1.48,w-.44,.045,.054,0xb7a88b);
  } else {
    b.beam(x,3.29,z-.88,w-.44,.13,1.8,0x363f40);
  }
}

function retail(b,kit,r,w,levels,style,name,hotel=false) {
  const d=hotel?25:15+r()*7, n=Math.max(1,Math.round(w/11));
  b.block(0,.1,w,d,-.68,1,style===5?5:8,5.26);
  for(let j=0;j<n;j++) {
    const i=Math.floor(r()*stores.length);
    addStorefront(b,kit,-w/2+(j+.5)*w/n,0,w/n,
      (name && j===Math.floor(n/2))?name:stores[i],i);
  }
  let h=4.58;
  const trim=finishes[style][1];
  if(levels>1) {
    h=b.block(0,0,w,d,h,levels-1,style,3.25,r()<.35?0xece5de:0xffffff);
    const bay=Math.max(1,Math.round(w/6.4));
    for(let j=0;j<=bay;j++)
      b.beam(-w/2+j*w/bay,(h+4.58)*.5,.02,.36,h-4.58,.33,trim);
    if(levels>=5) {
      for(let j=1;j<levels-1;j+=2) {
        if(j%4===1) b.beam(0,4.58+3.25*j,0,w,.19,.55,trim);
      }
      for(const u of [-w/2+.5,w/2-.5])
        b.beam(u,(h+4.58)/2,0,.78,h-4.58,.64,trim);
    }
  }
  b.beam(0,h+.12,d/2,w+.2,.28,d+.26,trim);
  b.beam(0,h+.33,d/2,w+.42,.16,d+.52,0xc9c1b3);
  for(let j=0;j<Math.round(w/12);j++) {
    const x=(r()-.5)*w*.73;
    b.beam(x,h+1,d*(.24+.47*r()),2.5,1.38,3.1,0x97918b);
  }
  if(hotel) {
    b.block(0,d*.26,w*.73,d*.6,h+.4,1,4,2.7);
    b.beam(0,4.55,-2,w*.43,.45,4.5,0x49433d);
    for (const sign of [-1,1]) b.beam(sign*w*.19,2.24,-3.69,.3,4.38,.3,0x777166);
    const tex=kit.brands.get(name);
    if(tex) {
      const a=3.9,z=d*.41;
      for(const dir of [-1,1]) {
        const x=dir*(w/2+.04);
        b.q([x,h-3,z-dir*a],[x,h-3,z+dir*a],[x,h-1,z+dir*a],[x,h-1,z-dir*a],
          0xffffff,slice(tex,0,.747,1,.253));
      }
    }
  }
}

// Interlocking folded panels and recessed glazing for the Broad Museum.
// Vary the fluting angle in the texture coordinates, keeping a clean silhouette.
function broadMuseum(b,kit) {
  const silver=[0xcbd3d4,0xe2e5e5,0xc7cdd0,0xadb7bc], glass=kit.wall[11];
  const seam=kit.wall[10], F=[-31,11,5], A=[-18,.2,4], B=[-6,13,-1],
    C=[3,.2,3], D=[16,10.5,2], E=[30,14,7], G=[28,.2,10], H=[-23,13,19],
    I=[29,12,24], J=[-16,0,22], K=[28,0,24];
  b.block(2,6.5,44,16,-.8,3,11,3.4);
  b.q(A,C,B,F,0xa7b0b3,glass);
  b.q(C,G,E,D,0x9ba7ae,glass);
  b.q(A,F,H,J,0x8998a4,glass);
  b.q(G,K,I,E,0x82939c,glass);
  b.q(F,B,D,H,silver[1],seam);
  b.q(H,D,E,I,silver[2],seam);
  b.q(A,[-12,.2,2],B,F,silver[0],seam);
  b.q([-12,.2,2],[-9,.2,2],B,B,silver[2],seam);
  b.q(C,[9,.2,3],D,B,silver[1],seam);
  b.q([9,.2,3],G,E,[21,7.9,2],silver[0],seam);
  b.q([21,7.9,2],E,E,D,silver[3],seam);
  b.q(F,[-25,8,7],[-16,1,19],H,silver[2],seam);
  b.q(G,K,I,[27,9,8],silver[1],seam);
  b.beam(-4,1.35,1.95,6,2.7,.32,0x25363b);
  for(let j=-7;j<=-1;j+=1.5)b.beam(j,1.3,1.72,.085,2.6,.15,0x9ca6ab);
  b.beam(-4,2.8,1.04,7.8,.15,2.4,0x728086);
  b.beam(-4,.13,.5,8.3,.25,3.7,0xc8c2b3);
  b.beam(-4,.06,-1.6,9,.12,1.1,0xc8c2b3);
}

function university(b,kit,type,name) {
  const stone=0xc8b99e, slate=0x414541;
  if(type==='gate') {
    for(const u of [-8.4,8.4]) {
      b.block(u,0,1.5,1.5,-.2,1,9,4);
      b.beam(u,3.83,.75,1.84,.34,1.84,stone);
      b.beam(u,.31,.75,1.91,.63,1.92,stone);
      b.roof(u,0,1.42,1.5,4,.68,slate);
      const x=Math.sign(u)*13;
      b.beam(x,.85,.75,8,1.7,.68,0x784638);
      b.beam(x,1.78,.75,8,.16,.81,stone);
      b.q([x-3.5,.47,.38],[x+3.5,.47,.38],[x+3.5,1.54,.38],[x-3.5,1.54,.38],
          0xffffff,slice(kit.brands.get('MICHIGAN STATE UNIVERSITY'),0,.746,1,.254));
    }
    return;
  }
  if(type==='broad') {broadMuseum(b,kit);return}
  if(type==='tower'||type==='church') {
    const church=type==='church', h=church?19:32,w=church?6:9;
    if(church) {
      b.block(-4,4,28,27,-.3,2,6,5.3);
      b.roof(-4,4,28,27,10.3,7.4,slate);
      b.block(-8,0,13,9,-.2,1,7,7);
      b.roof(-8,0,13,9,6.8,4.3,slate);
    }
    const x=church?5:0;
    b.block(x,0,w,w,-.25,4,church?9:8,h/4);
    for(const i of [-1,1])for(const j of [-1,1]) {
      const a=x+i*(w/2-.25),d=w/2+j*(w/2-.25);
      b.beam(a,h*.49,d,.84,h+.83,.84,stone);
      b.beam(a,h+.61,d,1.1,.26,1.1,stone);
    }
    for (const z of [h*.68,h*.94,h]) b.beam(x,z,w/2,w+.36,.33,w+.36,stone);
    for(let i=-1;i<=1;i++) {
      b.beam(x+i*1.35,h*.82,-.08,.88,h*.18,.25,0x28231f);
      for(let j=0;j<7;j++)b.beam(x+i*1.35,h*(.74+j*.023),-.23,.87,.065,.07,0x6c685d);
    }
    if(church)b.roof(x,0,w,w,h,11,slate);
    else for(let i=-3;i<=3;i+=2)b.beam(i,h+.53,0,.88,1.13,.68,stone);
    return;
  }
  const house=type==='house', union=/union/i.test(name), w=house?20:union?47:58;
  const levels=house?2:union?4:3, style=union?0:house?12:7;
  const h=b.block(0,3,w,18,-.38,levels,style,3.87);
  b.beam(0,h,12,w+.4,.46,18.4,stone);
  b.roof(0,3,w,18,h+.22,house?4.1:5.6,slate);
  for(const i of [-1,1]) {
    const x=i*w*.38;
    b.block(x,0,w*.24,25,-.3,levels,style,3.87);
    b.beam(x,h+.21,12.5,w*.24+.5,.4,25.5,stone);
    b.roof(x,0,w*.24,25,h+.4,4.9,slate);
  }
  b.block(0,.9,8,6,0,levels,6,3.87);
  b.beam(0,2,.77,4.6,4,.48,0x332b22);
  for(const x of [-3.4,-2.44,2.44,3.4])b.beam(x,2.4,.26,.52,4.9,.63,stone);
  b.beam(0,5,.3,8.2,.56,1.7,stone);
  for(let i=0;i<3;i++)b.beam(0,.11+i*.16,-1.51+i*.62,9,.18,.7,stone);
}

function suburban(b,kit,landmark) {
  const {type,name}=landmark, mall=type==='mall', w=mall?124:64;
  const floorCount=mall?1:/quality/i.test(name)?3:5;
  const h=b.block(0,0,w,28,-1,floorCount,mall?9:13,mall?9:3.42);
  b.beam(0,h,14,w+.4,.5,28.42,0xd5cdbe);
  b.beam(0,3.92,-2,w*.33,.4,4.4,0x494947);
  for(const i of [-1,1])b.beam(i*w*.15,2,-3,.45,4,.45,0x776559);
  b.block(0,-.2,w*.28,4,.1,1,5,3.65);
  const tex=slice(kit.brands.get(name),0,.744,1,.256);
  b.q([-9,h-3.4,-.27],[9,h-3.4,-.27],[9,h-.43,-.27],[-9,h-.43,-.27],0xffffff,tex);
  b.beam(-17,5.8,-22,.71,11.8,.71,0x615c55);
  b.beam(-17,11.47,-22,1.3,3,10,0x535550);
  b.q([-17.69,10,-17],[-17.69,10,-27],[-17.69,12.92,-27],[-17.69,12.92,-17],0xffffff,tex);
}

export function addBuildings(ctx) {
  const {route}=ctx, urban=route.id==='urban', r=randomSeries(9231);
  const names=route.landmarks.filter(m=>['shop','hotel','mall'].includes(m.type)).map(m=>m.name);
  const kit=atlas(['MICHIGAN STATE UNIVERSITY',...names],urban);
  const {parcel,finish}=fabric(ctx,kit);
  const left=1.5*route.lanes*route.laneWidth+route.median+route.shoulder+7.4;
  const blocked=[];
  for(const m of route.landmarks) {
    if(m.type==='park')continue;
    const at=m.side===-1?Math.max(left,m.offset):m.offset;
    const b=parcel(m.s,m.side,at);
    if(!urban) {
      if(m.type==='hotel'||m.type==='mall')suburban(b,kit,m);
      continue;
    }
    if(m.type==='hotel'||m.type==='shop') {
      const hotel=m.type==='hotel', w=hotel?43:17.8;
      retail(b,kit,r,w,hotel?11:2,hotel?1:0,m.name,hotel);
      if(at<55) blocked.push([m.s-w/2-1,m.s+w/2+1]);
    } else {
      university(b,kit,m.type,m.name);
      if(m.side===-1&&at<55)blocked.push([m.s-28,m.s+27]);
    }
  }
  if (urban) {
    for(const c of route.crossings) {
      if(c.side===1)continue;
      const s=c.s-left*Math.tan(c.angle||0), reserve=c.type==='signal'?12:8;
      blocked.push([s-reserve,s+reserve]);
    }
    // The commercial strip gets progressively denser toward Abbot Road.
    // Leave open lots west of downtown and gaps at the cross streets.
    blocked.push([route.length+65,route.length+66]);
    blocked.sort((a,b)=>a[0]-b[0]);
    let start=-58;
    for(const [lo,hi] of blocked) {
      const run=lo-start;
      if(run>=9) {
        const n=Math.max(1,Math.round(run/(start<480?22:19))), step=run/n;
        for(let i=0;i<n;i++) {
          const s=start+step*(i+.5), downtown=s>695&&s<1325;
          const w=step-(s<480?3.4:.4), long=r();
          const levels=downtown?Math.floor(r()*4)+2:s<480?1+Math.floor(r()*3):2+Math.floor(r()*2);
          const offset=left+(s<480?2+r()*9:1+r()*.85);
          const style=[0,1,2,3,4,12,13,14][Math.floor(long*8)];
          const b=parcel(s,-1,offset);
          if(s<365&&long>.45) {
            const h=b.block(0,0,w,16,-.55,3,style);
            b.roof(0,0,w,16,h,4.6,0x4e5051);
          } else retail(b,kit,r,w,levels,style);
          if(downtown&&i%2===0&&long>.49) {
            const distance=34+r()*17;
            const h=b.block(0,distance,w,21,-.5,Math.floor(4+r()*6),long>.75?5:2);
            b.beam(0,h,distance+10.5,w+.4,.48,21.46,0x9b978c);
          }
        }
      }
      start=Math.max(start,hi);
    }
    for(const s of [292,466,571,1177,1294,1682,1789])
      university(parcel(s,1,s<660?125:72+r()*22),kit,'hall','');
  }
  finish();
}
