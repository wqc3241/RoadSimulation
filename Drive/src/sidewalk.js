import * as T from 'three';

// World-space walkers on the far sidewalk. No random numbers are shared
// with sign assignment, foliage or traffic. Time is in simulation seconds.
const PI=Math.PI, TAU=PI*2, up=new T.Vector3(0,1,0);
const clothing=[
  [0x15433b,0x343536,0x6c4a32],[0x877865,0x354454,0x26353f],
  [0x763c33,0x24282d,0x948052],[0xbcaf95,0x3c4750,0x3e3e43],
  [0x343e4c,0x8a785e,0x6d3928],[0x676d61,0x292928,0x203e34],
  [0xbaa491,0x323037,0x5e4740],[0x375371,0x494b4b,0x252328],
  [0x623748,0x1e2b35,0x9d8562],[0xd4d3c7,0x4c575e,0x243e42]
];
const tones=[0xbb8466,0x885537,0xe1b495,0xc18e68,0x70402b,0xb9805f,0xd39a72];
const hair=[0x31241d,0x433027,0x221b19,0x5f4129,0xb39069,0x231f1e];
const dark=0x242427, sole=0xb0aba0;
function itineraries(route) {
  // Exclude cut corners using the actual signed intersection slopes.
  const x=-(route.lanes*route.laneWidth*1.5+route.median+route.shoulder+3.22);
  const stops=route.crossings.filter(c=>c.side!==1).map(c=>{
    const s=c.s+x*Math.tan(c.angle), span=.58*c.width/Math.cos(c.angle)+6;
    return [s-span,s+span];
  }).sort((a,b)=>a[0]-b[0]);
  stops.push([route.length-7,route.length]);
  let start=10,seed=1379;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const groups=[];
  for(const [lo,hi] of stops) {
    const length=lo-start;
    if(length>28) {
      const n=Math.max(1,Math.round(length/(start<390?123:94)));
      for(let i=0;i<n;i++) {
        const l=start+i*length/n+2, reach=Math.min(length/n-4,65+rand()*27);
        const pair=rand()<.53, pace=1.07+rand()*.34;
        const group={l,reach,pace,offset:rand()*2*reach,walkers:[]};
        for(let j=0;j<(pair?2:1);j++) {
          const index=Math.floor(rand()*clothing.length);
          group.walkers.push({
            x:x+(pair?j*.99-.49:rand()*.49-.24),offset:j*.38,
            scale:.92+rand()*.145,width:.91+rand()*.17,step:rand(),
            palette:clothing[index],skin:tones[Math.floor(rand()*tones.length)],
            hair:hair[Math.floor(rand()*hair.length)],pack:rand()<.56,
            coat:rand()<.42,long:rand()<.31,cap:rand()<.19, partner:pair?1-2*j:0
          });
        }
        groups.push(group);
      }
    }
    start=Math.max(start,hi);
  }
  return groups;
}

// A latitude profile with a tapered waist or a round, softly squared cap.
// Its y extent is [-.5,.5]; width and depth are also unit diameters.
function form(profile) {
  const points=profile.map(([h,r])=>new T.Vector2(r,h));
  const geo=new T.LatheGeometry(points,10);
  const rgb=[],p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const k=.86+.21*p.getY(i)+.048*Math.sin(13*p.getY(i));
    rgb.push(k,k,k);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));return geo;
}
function contact() {
  const n=64,data=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++) {
    const x=(i%n+.5)/n*2-1,y=(Math.floor(i/n)+.5)/n*2-1;
    data[4*i+3]=Math.round(138*Math.max(0,1-x*x-y*y)**2);
  }
  const map=new T.DataTexture(data,n,n);map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
}

export function addPedestrians({route,scene,at,yaw}) {
  if(route.id!=='urban')return ()=>{};
  const groups=itineraries(route);
  const count=groups.reduce((n,g)=>n+g.walkers.length,0);
  if(!count)return ()=>{};
  const cloth=new T.MeshLambertMaterial({vertexColors:true});
  function batch(geo,mat,capacity,label) {
    const o=new T.InstancedMesh(geo,mat,count*capacity);
    o.count=0;o.frustumCulled=false;o.castShadow=o.receiveShadow=mat===cloth;
    o.instanceMatrix.setUsage(T.DynamicDrawUsage);
    o.name='Grand River · '+label;
    scene.add(o);return o;
  }
  const oval=batch(new T.SphereGeometry(.5,10,8),cloth,39,'body details');
  const sleeve=batch(form([[-.5,0],[-.48,.26],[-.4,.39],[-.04,.44],[.21,.5],[.42,.48],[.5,.27],[.5,0]]),cloth,17,'limbs');
  const vest=batch(form([[-.5,0],[-.49,.44],[-.46,.48],[-.26,.42],[.05,.455],[.31,.5],[.4,.495],[.5,.24],[.5,0]]),cloth,7,'outerwear');
  const shoe=batch(form([[-.5,0],[-.49,.46],[-.36,.5],[.23,.48],[.42,.41],[.5,.3],[.5,0]]),cloth,13,'shoes and bags');
  const shadow=batch(new T.PlaneGeometry(1,1).rotateX(-PI/2),contact(),3,'contact shadows');
  const all=[oval,sleeve,vest,shoe,shadow];
  // SphereGeometry has no built-in tint; provide one explicitly for the
  // shared vertex-colour material, including the first rendered frame.
  const white=new Float32Array(oval.geometry.attributes.position.count*3).fill(1);
  oval.geometry.setAttribute('color',new T.Float32BufferAttribute(white,3));
  const root=new T.Matrix4(),mat=new T.Matrix4(),rot=new T.Quaternion(),
        vec=new T.Vector3(),dim=new T.Vector3(),euler=new T.Euler(),color=new T.Color();
  function place(batch,c,x,y,z,w,h,d,rx=0,ry=0,rz=0) {
    rot.setFromEuler(euler.set(rx,ry,rz,'YXZ'));
    mat.compose(vec.set(x,y,z),rot,dim.set(w,h,d)).premultiply(root);
    const index=batch.count++;
    batch.setMatrixAt(index,mat);
    if(batch!==shadow)batch.setColorAt(index,color.setHex(c));
  }
  // Local forward is -Z. Solve the knee bend from a planted ankle rather
  // than swinging rigid legs through the paving. Opposite arm leads.
  function human(person,distance,time,direction,turn) {
    const {width:w,scale,skin,hair:locks,pack,coat,palette:[top,jeans,bag]}=person;
    const phase=distance/(1.33*scale)+person.step, angle=TAU*phase;
    const effort=Math.abs(Math.cos(turn)),swing=Math.cos(angle)*effort;
    const hip=.914-.024*Math.cos(2*angle)*effort;
    const chest=hip+.33,head=hip+.718,twist=.109*swing,side=.026*Math.sin(angle)*effort;
    const lean=.021+(pack?.018:0);
    const look=.123*Math.sin(.52*time+person.step*7)+person.partner*.14*Math.sin(.9*time);
    place(shadow,0,0,.014,0,.97,1,1.31);
    place(oval,jeans,side,hip-.012,.005,.343*w,.228,.238);
    place(vest,top,side,chest-.039,-lean,.435*w,coat?.664:.58,.263,.084,twist,side*.44);
    place(oval,top,side,chest+.177,-lean-.015,.461*w,.164,.22,0,twist);
    place(sleeve,skin,side,hip+.575,-.065,.123,.176,.126,.11);
    place(oval,coat?top:0xdbd8cb,side,hip+.543,-.058,.197,.066,.178);
    if(coat)place(oval,top,side,hip+.52,.042,.306,.151,.186);
    // Cranium, cheek plane, jaw, nose and hairline.
    place(oval,skin,side,head,-.074,.165,.228,.186,.05,look);
    place(oval,skin,side,head-.05,-.110,.133,.141,.122,.12,look);
    place(oval,skin,side-.157*Math.sin(look),head-.023,-.169,.032,.047,.033);
    place(oval,locks,side+.034*Math.sin(look),head+.051,-.045,.18,.165,.197,.19,look);
    if(person.long) {
      place(oval,locks,side,head-.02,.021,.192,.26,.109,.15,look);
      place(oval,locks,side+.023*Math.sin(angle),head-.152,.074,.095,.246,.079,-.19,look);
    }
    if(person.cap){
      place(oval,bag,side,head+.093,-.075,.185,.1,.21);
      place(oval,bag,side,head+.061,-.168,.166,.019,.146,0,look);
    }
    if(pack) {
      place(shoe,bag,side,chest,.159,.336,.477,.2,.097,twist);
      place(shoe,dark,side,chest-.104,.249,.284,.194,.092,.1,twist);
      place(oval,0xac9f86,side,chest+.014,.269,.057,.042,.008);
    }
    for(const sign of [-1,1]){
      const x=sign*.092, f=(phase+(sign===1?.5:0))%1;
      const u=Math.max(0,(f-.54)/.46),lift=Math.sin(u*PI);
      const stride=.718*effort;
      const foot=(f<.54?f/.54-.5:.5-u*u*(3-2*u))*stride;
      const ankle=.084+.133*lift*effort;
      const dy=hip-ankle,l=Math.hypot(dy,foot),bend=Math.sqrt(Math.max(0,.443**2-l*l*.25));
      const ky=(hip+ankle)/2-foot*bend/l,kz=foot*.5-dy*bend/l;
      const hipX=x+side;
      place(sleeve,jeans,hipX,(hip+ky)/2,kz/2,.178*w,.521,.186,-Math.atan2(kz,hip-ky));
      place(oval,jeans,hipX,ky,kz,.142,.157,.15);
      place(sleeve,jeans,hipX,(ky+ankle)/2,(kz+foot)/2,.136*w,.501,.142,-Math.atan2(foot-kz,ky-ankle));
      const pitch=-.38*lift*effort;
      place(shoe,dark,hipX,ankle-.019,foot-.043,.115,.11,.247,pitch);
      place(shoe,sole,hipX,ankle-.065,foot-.046,.118,.035,.261,pitch);
      place(shadow,0,hipX,.016,foot-.049,.27,1,.46-.24*lift*effort);
      // Humerus and forearm counter-rotate around a flexed elbow.
      const sx=side+sign*.222*w,sy=chest+.157,sz=-lean-.019*sign*swing;
      const arm=sign*swing*.36-.074,elbow=arm+.316;
      const ey=sy-.302*Math.cos(arm),ez=sz-.302*Math.sin(arm);
      const wrist=ey-.256*Math.cos(elbow),wz=ez-.256*Math.sin(elbow);
      place(sleeve,top,sx,(sy+ey)/2,(sz+ez)/2,.126,.366,.133,arm);
      place(sleeve,coat?top:skin,sx,(ey+wrist)/2,(ez+wz)/2,coat?.104:.084,.307,.098,elbow);
      place(oval,skin,sx,wrist-.053,wz-.025,.067,.137,.082,elbow);
      if(pack){
        place(oval,bag,side+sign*.137,sy-.12,-.151,.049,.363,.043,.065,0,-sign*.085);
        place(oval,bag,side+sign*.144,sy+.032,-.034,.057,.067,.315,.07);
      }
    }
  }

  return (s,t)=>{
    for(const o of all)o.count=0;
    for(const g of groups) {
      if(g.l>s+260||g.l+g.reach<s-150)continue;
      const travel=(t*g.pace+g.offset)%(2*g.reach);
      const back=travel>g.reach;
      const along=back?2*g.reach-travel:travel;
      const turnDist=1.07,edge=Math.min(along,g.reach-along);
      const f=Math.min(1,edge/turnDist),theta=.5*PI*(1-f);
      const angle=back?PI:0;
      const turn=(along>g.reach/2?1:-1)*(back?-1:1)*theta;
      const smooth=edge<turnDist?turnDist*(1-Math.cos(PI*f/2))*2/PI:edge-turnDist*(1-2/PI);
      const path=along<g.reach/2?smooth:g.reach-smooth;
      for(const person of g.walkers){
        const station=g.l+path+person.offset;
        const ground=at(station,person.x,.14);
        const heading=yaw(station)+angle+turn;
        root.compose(ground,rot.setFromAxisAngle(up,heading),dim.setScalar(person.scale));
        human(person,t*g.pace,t,angle,turn);
      }
    }
    for(const o of all){
      o.visible=!!o.count;
      if(!o.visible)continue;
      o.instanceMatrix.needsUpdate=true;
      if(o.instanceColor)o.instanceColor.needsUpdate=true;
    }
  };
}
