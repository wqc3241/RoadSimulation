import * as T from 'three';

// A single surface batch per material. Each strip follows the horizontal and vertical alignment.
function surface(scene,at,mat){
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
  function finish(){
    if(!p.length)return;
    const g=new T.BufferGeometry();
    for(const [key,arr,n] of [['position',p,3],['uv',uv,2],['color',rgb,3]])
      g.setAttribute(key,new T.Float32BufferAttribute(arr,n));
    g.setIndex(idx);g.computeVertexNormals();
    mat.side=T.DoubleSide;mat.vertexColors=true;
    const o=new T.Mesh(g,mat);o.receiveShadow=true;scene.add(o);
  }
  return {band,finish};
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

function urbanCross(ctx,c,edge,other){
  const {s,name,angle:a,width,side,type}=c,{box,pole,plane}=ctx;
  const k=Math.tan(a),l=side===1?edge:-93,r=side===-1?-other:93;
  const mid=(l+r)/2;
  box(s+mid*k,mid,-.039,(r-l)/Math.cos(a),.074,width,0x696969,a);
  for (const [lo,hi] of [[l,-other],[edge,r]])if(hi>lo){
    const m=(lo+hi)/2;
    box(s+m*k,m,.003,(hi-lo)/Math.cos(a),.01,.14,0xe7b136,a);
  }
  if(type!=='signal')return;
  const signalS=s+width*.62+2;
  const right=edge+1.4;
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
  const line=s-width*.6-4;
  box(line,0,.011,edge*2-.35,.012,.39,0xe1e0d9);
  for(let x=-edge+.57;x<edge;x+=1.03)box(line+2.4+x*k*.38,x,.012,.53,.013,2.45,0xe0ded4,a*.38);
}

function freewayCross(ctx,c,edge,other){
  const {box,plane,pole}=ctx;
  const {s,name,angle:a,width:w}=c;
  if(c.type!=='overpass'){
    for(const x of [-other,edge]){
      box(s,x,.48,.34,1.05,w+12,0xaea99c);
      box(s,x,1.04,.4,.12,w+12,0xe5ddc7);
    }
    const water=c.type==='river';
    box(s,0,-5.4,180,.36,w,water?0x618995:0x737678,a);
    if(water) {
      for (const dx of [edge+.65,edge+2.47])pole(s-w/2-26,dx,0,0,0,3.4,.075,0x838379);
      plane(s-w/2-26.07,edge+1.56,2.96,2.83,.83,sheet('Red Cedar River',768,224,{font:81}));
    }
    return;
  }
  const deckY=6.35;
  box(s,0,deckY,132,.85,w,0xa09c92,a);
  for(let j=-w/2+.78;j<w/2;j+=1.6){
    box(s+j*Math.cos(a),-j*Math.sin(a),5.74,114,.55,.38,0x655f52,a);
  }
  for(const j of [-1,1]){
    const t=s+j*w*.49*Math.cos(a),x=-j*w*.49*Math.sin(a);
    box(t,x,7.16,122,.9,.44,0xa9a79f,a);
    box(t,x,7.72,122,.19,.52,0xcac8c0,a);
    for(let d=-27;d<36;d+=3)box(t+d*Math.sin(a),x+d*Math.cos(a),7.96,.07,.5,.07,0x6d6e65,a);
    box(t,x,8.19,121,.08,.09,0x514e48,a);
  }
  for(const x of [edge+5,-6.6,-other-5]){
    const t=s+x*Math.tan(a);
    box(t,x,5.15,1.9,.74,w+.24,0x87857c,a);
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

// A concrete finish shared by the deck edges and paving joints.
function hardscape(base,repeat,scale=1){
  const map=base.clone();map.repeat.set(repeat,scale);
  map.needsUpdate=true;
  return new T.MeshLambertMaterial({map,color:0xeeeae0,
    emissive:0x777474,emissiveIntensity:.65});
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
  const asphalt=surface(scene,at,new T.MeshStandardMaterial({map:assets.asphalt,roughness:.94}));
  const ground=surface(scene,at,new T.MeshLambertMaterial({map:assets.asphalt}));
  const paint=surface(scene,at,new T.MeshLambertMaterial({polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
  const grass=urban?0xaad76b:0xc9d88b;
  const pavement=hardscape(assets.asphalt,1.4,1.3);
  const verge=new T.MeshLambertMaterial({map:assets.asphalt,color:0xbed975,emissive:0x42551d,emissiveIntensity:.3});
  // Keep highway embankments lower than bridge decks.
  function grade(s,x){
    if(urban)return -.1;
    let dip=0;
    for(const c of r.crossings)if(c.type!=='overpass')
      dip=Math.max(dip,Math.max(0,Math.min(1,(c.width/2+21-Math.abs(s-c.s))/16)));
    const left=Math.max(x-edge,-other-x,0);
    return -.12-Math.min(5,left*.46)*dip+Math.min(1,Math.max(0,left-15)/19)*(1-dip)*1.6;
  }
  for(const [a,b] of [[-310,-other-30],[-other-30,-other],[-other,edge],[edge,edge+10],[edge+10,edge+32],[edge+32,310]])
    ground.band(min,max,a,b,grade,grass,4.8);
  const clear=(s,side=0,b=0)=>!r.crossings.some(c=>(!side||!c.side||side===c.side)&&Math.abs(s-c.s)<c.width*.58+b);
  for(const center of [0,opp]){
    asphalt.band(min,max,center-edge,center+edge,0,0xffffff,5.6,2.4);
    for(let i=0;i<r.lanes;i++){
      const x=center+(i-(r.lanes-1)/2)*r.laneWidth;
      for(const t of [-.86,.86])
        asphalt.band(min,max,x+t-.31,x+t+.31,.003,0xeeeeec,5.6);
      if(i)for(let s=min;s<max;s+=urban?9.3:12.2){
        if(!urban||clear(s+1.5,center? -1:1,1))
          paint.band(s,s+3.05,x-r.laneWidth/2-.068,x-r.laneWidth/2+.068,.009,rand()>.33?0xece9de:0xd4d2c7);
      }
    }
    for(const side of [-1,1]){
      const outside=side===(center?-1:1);
      const x=center+side*half;
      for(let s=min;s<max;s+=3){
        if(urban&&!clear(s+1.5,outside?side:0,.65))continue;
        paint.band(s,s+3,x-.066,x+.066,.008,outside?0xe9e7df:0xeec242);
        if(urban){
          const k=center+side*edge;
          box(s+1.5,k,.065,.28,.174,3.025,0xb5b1a3);
          if(outside){
            box(s+1.5,k+side*3.28,.038,2.65,.187,2.974,pavement);
            box(s+1.5,k+side*1.045,.036,1.87,.144,3.04,verge);
          }
        }
      }
    }
  }
  if(!urban){
    ramps(ctx,asphalt,paint,edge);
    const median=opp*.5;
    for(let s=min;s<max;s+=4){
      for(const [y,W,H,col] of [[.23,.69,.5,0x9d9b95],[.69,.36,.54,0xada9a0],[.985,.39,.08,0xc4c2b8]])
        box(s,median,y,W,H,4.01,col);
      box(s+1.93,median+.189,.68,.009,.54,.034,0x79786f);
      box(s,median+.345,.068,.02,.11,4.015,0x696765);
      if((s-min)%24===0)box(s,median+.1,1.08,.11,.16,.04,0xe8bb3a);
      if (r.crossings.some(c=>c.type!=='overpass'&&Math.abs(c.s-s)<c.width/2+5))continue;
      for(const side of [-1,1]){
        if(side===1&&r.ramps.some(q=>q.side===1&&Math.abs(s-q.s)<91))continue;
        const x=side===1?edge+.34:-other-.34;
        box(s,x,.39,.14,.84,.16,0x6c655b);
        for(const y of [.55,.73])box(s,x-.12*side,y,.088,.117,4.032,0xa9aca8);
        box(s,x-.08*side,.64,.05,.205,4.018,0x666d70);
        if((s-min)%24===0)box(s,x,.94,.12,.25,.06,0xece6cd);
      }
    }
  }
  for (const c of r.crossings) (urban?urbanCross:freewayCross)(ctx,c,edge,other);
  for(let s=-26;s<max;s+=urban?31:73) {
    if(!clear(s,0,6)||ctx.signs.some(v=>Math.abs(s-v.s)<9))continue;
    const x=urban?edge+.79:opp*.5,h=urban?8.4:13,col=urban?0x363c3f:0x9b9a90;
    pole(s,x,0,0,0,h,.135,col);pole(s,x,0,0,0,.6,.33,0x434447);
    for(const side of urban?[-1]:[-1,1]){
      pole(s,x,h,0,side*1.66,.71,.094,col);pole(s,x+side*1.66,h+.71,0,side*1.22,.21,.08,col);
      box(s,x+side*2.82,h+.89,1.18,.155,.45,col);
      box(s,x+side*2.82,h+.792,.98,.052,.37,0xede4ca);
    }
    if(urban&&s>368){
      box(s,x+.49,5.34,1.02,.042,.044,0x1e2727);
      box(s,x+.49,4.41,.76,1.78,.026,0x184b3c);
      box(s,x+.49,3.66,.76,.081,.04,0xe0dfbd);
      box(s,x+.49,4.46,.35,.46,.04,0xcbdbc7);
    }
  }
  asphalt.finish();paint.finish();ground.finish();
}
