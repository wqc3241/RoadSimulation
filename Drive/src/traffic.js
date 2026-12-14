// Vehicles use metres, +Y up and -Z forward. Each body style is a single
// instanced draw, including the wheels, glass, lamps, trim and painted parts.
import * as T from 'three';

const PAINT = 0xffffff, GLASS = 0x1d303c, INK = 0x141719, RUBBER = 0x24262a;
const CHROME = 0xc4cbd0, ALLOY = 0x90999e, HEAD = 0xfff9e9, LED = 0xff2416;
const RED = 0x970d09, AMBER = 0xe58921, SEAM = 0x34363a;
const colors = [0xe7e9e7,0x343b41,0x9aa5ad,0x284562,0xc8c8c5,0x811c1a,
                0x222528,0xb4b7b7,0xe8e7e0,0x34413d,0x4a5056,0x273544];
const mix = (a,b,t) => a + (b-a)*t;
const TAU = Math.PI*2;

function vehicle(suv,sport,far=false) {
  const xyz=[], rgb=[], tags=[], axles=[], indices=[];
  const tones = new Map();
  let axle = 0;
  function vertex(p, tone) {
    const i = tags.length;
    xyz.push(...p);
    if (!tones.has(tone)) tones.set(tone,new T.Color(tone).toArray());
    rgb.push(...tones.get(tone));
    tags.push(tone === PAINT ? 0 : tone === GLASS ? 2 :
      tone === CHROME || tone === ALLOY ? 3 : tone === LED ? 5 : tone === HEAD ? 4 : tone === RED ? 6 : 1);
    axles.push(axle);
    return i;
  }
  // Shared vertices produce continuous highlights over each loft. Separate
  // panels retain sharp edges between glass, weather seals and sheet metal.
  function loft(rows, tone) {
    const n = rows[0].length;
    let k = tags.length;
    for (let i=0; i<rows.length; i++) for (let j=0; j<n; j++, k++) {
      vertex(rows[i][j],tone);
      if (i && j) indices.push(k-n-1,k-1,k, k-n-1,k,k-n);
    }
  }
  function block(x,y,z,dx,dy,dz,tone) {
    const sides = [-1,1].map(a=>[x+a*dx/2,y-dy/2,z-dz/2]);
    const a=sides[0][0], b=sides[1][0], c=y-dy/2, d=y+dy/2, e=z-dz/2, f=z+dz/2;
    const rim = h => [[a,h,e],[b,h,e],[b,h,f],[a,h,f]];
    const lo=rim(c),hi=rim(d);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      loft([[lo[i],lo[j]],[hi[i],hi[j]]],tone);
    }
    for (const r of [lo,hi]) loft([[r[0],r[1]],[r[3],r[2]]],tone);
  }

  function shell(x,y,z,dx,dy,dz,tone) {
    // Ellipsoidal accessories, including mirror caps and projector lenses.
    const ring=far?6:12;
    loft(Array.from({length:7},(_,j)=>{
      const a=(j/6-.5)*Math.PI;
      return Array.from({length:ring+1},(_,i)=>{
        const b=TAU*i/ring;
        return [x+dx*Math.cos(a)*Math.cos(b),y+dy*Math.sin(a),z+dz*Math.cos(a)*Math.sin(b)];
      });
    }),tone);
  }

  // Longitudinal sections: station, half width, window sill, roof, roof edge.
  const sections = suv ? [
    [-2.34,.827,.855,.879,.72],[-2.24,.91,.937,.977,.76],
    [-1.74,.969,.983,1.032,.79],[-1.2,.965,1.004,1.076,.805],
    [-1.05,.961,1.01,1.11,.81],[-.41,.956,1.027,1.62,.737],
    [-.30,.954,1.03,1.674,.723],[.15,.953,1.044,1.72,.719],
    [1.29,.969,1.073,1.71,.728],[1.83,.96,1.091,1.67,.732],
    [1.92,.952,1.096,1.644,.743],[2.23,.927,1.106,1.169,.823],
    [2.34,.856,1.082,1.098,.811]
  ] : [
    [-2.34,.803,.681,.705,.733],[-2.25,.882,.762,.799,.75],
    [-1.72,.93,.831,.861,.767],[-1.22,.932,.864,.909,.787],
    [-1.05,.93,.877,.933,.799],[-.37,.914,.909,1.378,.714],
    [-.23,.91,.915,1.429,.704],[.23,.907,.936,1.471,.698],
    [.72,.914,.954,1.454,.703],[.97,.926,.964,1.398,.724],
    [1.755,.947,.998,1.064,.821],[2.08,.937,.996,1.027,.828],
    [2.34,.841,.945,.971,.774]
  ];
  if(sport){
    // The fastback has a lower, tapering greenhouse and an extended glass
    // hatch. The wagon has a flatter hood and a curved, low rear roof rail.
    const roofline=suv ?
      [.872,.945,.982,1.011,1.057,1.49,1.546,1.602,1.584,1.522,1.478,1.133,1.097] :
      [.687,.769,.844,.896,.935,1.31,1.352,1.397,1.346,1.303,1.101,1.044,.995];
    sections.forEach((p,i)=>{
      p[3]=roofline[i];
      if(suv && p[0]<0) p[2]-=.041;
      if(p[0]>0 && p[0]<1.9) p[2]+=suv?.016:.04;
      if(p[0]>-.5 && p[0]<1.7) p[4]-=suv?.046:.017;
    });
  }
  const r=suv ? .368 : .338, arch=r+.053, base=suv ? .224 : .164, hub=1.436;
  const topGlass = suv ? [[-1.05,-.41],[1.92,2.23]] : [[-1.05,-.37],[.97,sport?2.08:1.755]];
  const windows = suv ? [[-.983,.239],[.334,1.311],[1.413,1.983]] :
                        [[-.943,.225],[.315,1.412]];
  const stations = new Set(sections.map(row=>row[0]));
  if(!far) for(let i=1;i<sections.length;i++){
    for (let k=1;k<4;k++) stations.add(mix(sections[i-1][0],sections[i][0],k/4));
  }
  for (const [a,b] of windows) for(const z of [a,a+.022,b-.022,b]) stations.add(z);
  for (const d of [-hub,hub]) {
    const count=far?6:23;
    for (let i=0; i<=count; i++) stations.add(d+Math.cos(i*Math.PI/count)*arch);
    stations.add(d-arch-.016); stations.add(d+arch+.016);
  }
  const sorted=[...stations].sort((a,b)=>a-b);
  // Shape-preserving cubic Hermite interpolation keeps curves smooth through
  // the hood, glass, and haunches without creating ripples at control points.
  const slopes=sections.map((p,i)=>p.map((v,k)=>{
    const a=sections[i-1],b=sections[i+1];
    const left=a?(v-a[k])/(p[0]-a[0]):0;
    const right=b?(b[k]-v)/(b[0]-p[0]):0;
    if(!a || !b) return left+right;
    return left*right<=0?0:2*left*right/(left+right);
  }));
  function section(z) {
    let i=1;
    while (i<sections.length-1 && z>sections[i][0]) i++;
    const a=sections[i-1], b=sections[i];
    const t=(z-a[0])/(b[0]-a[0]);
    const h=b[0]-a[0];
    return b.map((v,k)=> k===0 ? z : mix(a[k],v,t*t*(3-2*t)) +
      h*t*(1-t)*((1-t)*slopes[i-1][k]-t*slopes[i][k]));
  }
  const profile = sorted.map(section);
  const roof = ([z,w,h,y,c],x) => {
    const crown=Math.min(.077,(y-h)*.41);
    const edge=x*x*(.47+.53*x*x*x*x);
    const crease=z< -1.08?.011*Math.exp(-(((Math.abs(x)-.73)/.106)**2)):0;
    return [x*c,y-crown*edge+crease,z];
  };
  function side([z,w,h],sign) {
    const a=Math.abs(Math.abs(z)-hub);
    const cut = a<=arch+.0001 ? r+Math.sqrt(Math.max(0,arch*arch-a*a)) : base;
    const flare = Math.exp(-((a/.63)**2))*(sport?.035:.021);
    const bead = (1-Math.min(1,Math.abs(z)/1.5)**4)*.019;
    return [[.966*w*sign,h,z],[(.991*w+.5*flare)*sign,h-.048,z],[(w+flare)*sign,h-.094,z],
            [(w+flare-.007)*sign,mix(h-.094,cut,.111),z],
            [(w+flare-.012-bead)*sign,mix(h-.094,cut,.45),z],
            [(w+flare-.012-.71*bead)*sign,mix(h-.094,cut,.754),z],
            [(w+flare-.001)*sign,mix(h-.094,cut,.826),z],
            [(w+flare-.024)*sign,cut+.019,z],[(w+flare-.04)*sign,cut,z]];
  }
  // Split continuous strips only at material boundaries.
  function strips(makeRow, finish) {
    let run=[], old=-1;
    for (let i=1; i<profile.length; i++) {
      const tone=finish((profile[i-1][0]+profile[i][0])/2);
      if(tone!==old) {
        if(run.length) loft(run,old);
        run=[makeRow(profile[i-1])]; old=tone;
      }
      run.push(makeRow(profile[i]));
    }
    loft(run,old);
  }
  const rib=far?[-1,-.69,0,.69,1]:[-1,-.968,-.909,-.79,-.73,-.64,-.47,-.21,0,.21,.47,.64,.73,.79,.909,.968,1];
  strips(p=>rib.map(x=>roof(p,x)),
    z=>topGlass.some(([a,b])=>z>a && z<b) ? GLASS : PAINT);
  for(const sign of [-1,1]) {
    function pillar(p,t) {
      const [x,y,z]=roof(p,sign);
      const crown=.033*Math.sin(Math.PI*t)*Math.min(1,(y-p[2])*2.2);
      return [mix(x,.966*sign*p[1],t)+sign*crown,mix(y,p[2],t),z];
    }
    function surround(z) {
      if(z>.225 && z<.34) return INK;
      return windows.some(([a,b])=>z>a && z<b) ? INK : PAINT;
    }
    function arc(p,t){
      const z=p[0];
      // Round the corners and taper each rear quarter window.
      const pane=windows.find(([a,b])=>z>=a && z<=b);
      if(!pane) return pillar(p,t);
      const [a,b]=pane;
      const end=Math.max(0,1-Math.min(z-a,b-z)/.127)**2;
      const taper=b>1.39 ? Math.max(0,1-(b-z)/.34)**2 : 0;
      return pillar(p,mix(t,.66,Math.min(.78,end*.29+taper*.42)));
    }
    strips(p=>[pillar(p,0),arc(p,.078)],()=>PAINT);
    strips(p=>[arc(p,.078),arc(p,.118)],surround);
    strips(p=>[.118,.4,.72,.95].map(t=>arc(p,t)),
      z=>windows.some(([a,b])=>z>a+.022 && z<b-.022) ? GLASS : surround(z));
    strips(p=>[arc(p,.95),pillar(p,1)],z=>surround(z)===INK ? (sport?INK:CHROME) : PAINT);
    loft(profile.map(p=>side(p,sign)),PAINT);
    loft(profile.map(p=>{
      const q=side(p,sign).at(-1);
      return [q,[q[0]*.72,q[1]-.045,q[2]]];
    }),INK);
    for (const pos of [-hub,hub]) {
      const edge=profile.filter(([z])=>Math.abs(z-pos)<=arch+.019);
      loft(edge.map(p=>{
        const [x,y,z]=side(p,sign).at(-2);
        return [[x+sign*.003,y+.006,z],[x-sign*.011,y-.023,z]];
      }),suv ? SEAM : PAINT);
    }
    if(far) continue;
    // Door seams follow the rocker panel and fender line.
    for(const z of [-.916,.281,.993]) {
      loft([z-.004,z+.004].map(t=>side(section(t),sign).slice(0,-1)
        .map(([x,y,a])=>[x+sign*.002,y,a])),SEAM);
    }
    for (const z of [.055,.938]) {
      const p=section(z),x=side(p,sign)[3][0]+sign*.01;
      shell(x,p[2]-.145,z,.018,.033,.105,SEAM);
      shell(x+.017*sign,p[2]-.133,z,.016,.018,.091,sport?PAINT:CHROME);
    }
    block(sign*(suv?.927:.882),base+.043,0,.054,.081,2.031,suv ? SEAM : PAINT);
    // Wing mirror with separate stalk, black lower shell and lens.
    const h=suv?1.104:1.003;
    block(sign*.946,h-.043,-.736,.145,.041,.073,INK);
    shell(sign*1.036,h,-.713,.115,.073,.087,INK);
    shell(sign*1.036,h+.021,-.732,.116,.061,.079,PAINT);
    shell(sign*1.036,h,-.647,.089,.051,.026,ALLOY);
    shell(sign*1.129,h-.003,-.741,.021,.007,.042,CHROME);
    if (suv && !sport) {
      block(sign*.669,1.735,.741,.053,.047,1.879,ALLOY);
      for (const z of [-.133,1.558]) block(sign*.669,1.688,z,.061,.084,.114,INK);
    }
  }

  for (const sign of [-1,1]) {
    const front = sign<0, p=section(sign*2.34), h=p[2];
    const face = (x,y,lift=0) => [x,y, sign*(2.34+.062*(1-(x/p[1])**2)+lift)];
    const span = rib;
    const sidewall=side(p,1);
    const rim=span.map(f=>face(f*sidewall[0][0],h));
    loft([span.map(f=>roof(p,f)),rim],PAINT);
    const endRows=[sidewall[0]];
    for(let i=1;i<sidewall.length;i++){
      const a=sidewall[i-1], b=sidewall[i];
      const steps=Math.ceil(Math.abs(a[1]-b[1])/(far?.085:.032));
      for(let j=1;j<=steps;j++)endRows.push(a.map((v,k)=>mix(v,b[k],j/steps)));
    }
    loft(endRows.map(([x,y])=>span.map(f=>face(x*f,y))),PAINT);
    for (const edge of [-1,1]) loft(endRows.map(([x,y,z])=>[[edge*x,y,z],face(edge*x,y)]),PAINT);
    function band(x1,x2,y1,y2,tone,lift=.009,skew=0,rise=0) {
      const m=Math.max(2,Math.ceil(Math.abs(x1-x2)/(far?.27:.096)));
      const n=Math.max(1,Math.ceil(Math.abs(y2-y1)/(far?.099:.037)));
      loft(Array.from({length:m+1},(_,i)=>{
        const t=i/m;
        return Array.from({length:n+1},(_,j)=>face(mix(x1,x2,t)+skew*j/n,
          mix(y1,y2,j/n)+rise*t*t,lift));
      }),tone);
    }
    band(-.724,.724,base+.014,base+.104,INK);
    for (const dir of [-1,1]) {
      const a=dir*(front?(sport?.465:.418):(sport?.272:.378)), b=dir*(p[1]-.035), offset=front?.012:.048;
      const tilt=front?.041:.027;
      band(a,b,h-.174,h-.049,front?INK:RED,.015,dir*.016,tilt);
      band(a,b,h-.094,h-.064,front?HEAD:LED,.026,dir*.006,tilt);
      band(a,b,h-.166,h-.15,front?ALLOY:LED,.02,dir*.016,tilt);
      band(b-dir*.065,b,h-.151,h-.076,front?AMBER:LED,.021);
      band(b-dir*.139,b-dir*.073,h-.136,h-.086,front?CHROME:ALLOY,.021);
      if(!far){
        const pt=face(dir*.584,h-.101,.023);
        shell(...pt,.057,.044,.016,front?CHROME:RED);
        shell(...face(dir*.584,h-.101,.036),.034,.032,.011,front?HEAD:LED);
        // Light guides across each lens and secondary bumper intakes.
        for(let k=0;k<4;k++){
          const x=a+dir*(.03+k*.024);
          band(x,x+dir*.011,h-.114,h-.079,front?HEAD:LED,.03,dir*.008);
        }
        if(front) band(dir*.524,dir*.696,base+.084,base+.202,INK,.013,-dir*.031);
      }
      band(dir*.569,dir*.721,base+.128,base+.161,front?INK:RED,.016,0,.026);
      if (front) {
        band(dir*.525,dir*.738,base+.052,base+.264,INK,.019,-dir*.051,.018);
        band(dir*.561,dir*.72,base+.058,base+.075,ALLOY,.027,-dir*.007,.062);
        band(dir*.55,dir*.704,base+.213,base+.231,HEAD,.028,0,.012);
        for(let k=0;k<3;k++) band(dir*.553,dir*.677,base+.117+k*.029,base+.129+k*.029,SEAM,.027,0,.01);
      }
      else band(dir*.492,dir*.611,base+.025,base+.067,ALLOY,.021);
      // Lenses wrap onto the fender.
      const upper=front?.177:.264;
      const lens=[0,.3,.65,1].map(t=>{
        const a=side(section(sign*(2.34-upper*t)),dir);
        return [[a[1][0]+dir*.005,a[1][1],a[1][2]],
          [a[2][0]+dir*.01,mix(a[2][1]-offset,a[1][1]-.007,t),a[2][2]]];
      });
      loft(lens,front?CHROME:RED);
    }
    if(front) {
      const low=suv?h-.342:h-.253;
      for(const d of [-1,1]){
        const outer=sport?.486:.442;
        band(0,d*(outer-.111),low,h-.046,INK,.017,d*.106,.019);
        band(d*(outer-.128),d*(outer-.108),low,h-.046,sport?SEAM:CHROME,.024,d*.106,.009);
        band(0,d*(outer-.108),low,low+.013,sport?SEAM:CHROME,.026,0,.019);
        band(0,d*outer,h-.058,h-.036,CHROME,.028,0,.015);
        const rows=suv?7:5;
        for(let i=0;i<rows;i++){
          const y=low+.035+i*(h-low-.102)/(rows-1);
          band(0,d*(outer-.119+.096*i/rows),y,y+.008,sport?SEAM:ALLOY,.023,0,.02);
        }
        band(0,d*.51,base+.048,base+.184,INK,.018,-d*.051,.001);
        band(0,d*.698,base+.029,base+.044,sport?INK:ALLOY,.025,-d*.004,.006);
        band(0,d*.476,base+.09,base+.102,SEAM,.025,0,.001);
      }
    } else {
      band(-.371,.371,h-.158,h-.145,sport?LED:CHROME,.017);
      if(!far){
        for(const dir of [-1,1]){
          band(0,dir*.476,h-.439,h-.431,SEAM,.015,0,.042);
          band(dir*.469,dir*.477,h-.397,h-.158,SEAM,.024,dir*.041);
          band(dir*.081,dir*.462,h-.198,h-.18,sport?SEAM:ALLOY,.026,0,.014);
          band(0,dir*.72,base+.011,base+.107,SEAM,.012,0,.048);
          band(0,dir*.695,base+.106,base+.123,sport?INK:CHROME,.026,0,.045);
          shell(...face(dir*.573,base+.059,.022),.081,.04,.034,ALLOY);
          shell(...face(dir*.573,base+.059,.048),.064,.032,.021,INK);
        }
      }
      const y=h-.299;
      band(-.174,.174,y-.09,y+.09,INK,.019);
      band(-.15,.15,y-.075,y+.075,0xdedfd5,.025);
      band(-.147,.147,y+.039,y+.068,0x26456b,.029);
      for(let i=0;i<7;i++) band(-.115+i*.034,-.095+i*.034,y-.036,y+.012,0x385574,.03);
    }
    band(-.048,.048,h-.12,h-.051,CHROME,.028);
    band(-.031,.031,h-.111,h-.06,INK,.033);
  }
  block(0,base,0,1.533,.083,4.46,INK);
  if(suv) {
    const h=sport?1.452:1.626;
    shell(0,h,1.963,.79,.044,.143,PAINT);
    block(0,h-.008,2.098,.39,.023,.014,RED);
  } else {
    const h=sport?1.044:1.028;
    shell(0,h,2.131,.809,.023,.097,PAINT);
    block(0,h+.014,2.149,.375,.014,.015,RED);
  }
  if(!far) {
    for(const [start,end] of topGlass) {
      // Elastomer windshield seals and the heated rear glass traces.
      for(const z of [start,end]){
        loft([z-.009,z+.009].map(t=>rib.map(x=>{
          const a=roof(section(t),x);a[1]+=.004;return a;
        })),INK);
      }
      if(start>0) for(let j=1;j<10;j++){
        const z=mix(start,end,j/10);
        loft([z-.0008,z+.0008].map(t=>rib.map(x=>{
          const a=roof(section(t),x*.94);a[1]+=.004;return a;
        })),SEAM);
      }
    }
    const roofTop=section(.646)[3];
    shell(0,roofTop+.017,.646,.033,.061,.102,sport?INK:PAINT);
  }

  // Axle IDs let both front and rear wheels turn without additional draws.
  for(const center of [-hub,hub]) for (const sign of [-1,1]) {
    axle=center;
    const outer=suv?.944:.915;
    function polar(x,rad,a) {
      return [sign*(outer+x),r+rad*Math.cos(a),center+rad*Math.sin(a)];
    }
    function lathe(path,tone) {
      const n=far?12:36;
      loft(Array.from({length:n+1},(_,i)=>path.map(([x,rad])=>polar(x,rad*r,TAU*i/n))),tone);
    }
    if(far){
      lathe([[-.213,.98],[-.022,1],[.002,.866],[0,.673]],RUBBER);
      lathe([[.001,.678],[.003,.001]],ALLOY);
      continue;
    }
    lathe([[-.218,.58],[-.224,.873],[-.203,.98],[-.157,1],[-.049,1],
           [-.013,.971],[.004,.891],[.008,.797],[0,.67]],RUBBER);
    lathe([[.004,.68],[.01,.689],[.008,.635],[-.018,.61]],CHROME);
    lathe([[-.021,.617],[-.021,.001]],SEAM);
    lathe([[-.018,.492],[-.018,.251]],ALLOY);
    const spokes=sport?(suv?7:9):(suv?6:5);
    for(let k=0;k<spokes;k++) {
      const a=TAU*k/spokes;
      for(const d of [-1,1]) {
        loft([[polar(.011,.055,a-.181),polar(.011,.055,a+.181)],
          [polar(.005,.64*r,a+d*.142-.059),polar(.005,.64*r,a+d*.142+.059)]],CHROME);
      }
    }
    lathe([[.016,.19],[.019,.001]],ALLOY);
    lathe([[.02,.108],[.023,.001]],SEAM);
    for(let k=0;k<5;k++) {
      const a=k*TAU/5;
      loft([[polar(.022,.043,a-.14),polar(.022,.043,a+.14)],
        [polar(.022,.058,a-.111),polar(.022,.058,a+.111)]],CHROME);
    }
  }
  // Deform all attached fascia pieces together. A rolled lower valance,
  // radiused corners and a shallow belt recess continue across the lamps.
  for(let i=0;i<xyz.length;i+=3){
    const x=xyz[i], y=xyz[i+1], z=xyz[i+2], d=Math.abs(z);
    if(d<=1.94) continue;
    const t=Math.min(1,(d-1.94)/.456), a=t*t*(3-2*t);
    const h=sections[z<0?0:sections.length-1][2];
    const u=(y-base)/(h-base);
    const lobe=(at,s)=>Math.exp(-(((u-at)/s)**2));
    const corner=.143*(Math.min(1.07,Math.abs(x)/.862)**3.7);
    const shape=.081*lobe(-.02,.137)+.033*lobe(.564,.123)+.047*lobe(1.003,.114);
    xyz[i+2]-=Math.sign(z)*a*(corner+shape);
    xyz[i]*=1-a*(.041*lobe(-.02,.144)+.014*lobe(.56,.19));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setAttribute('surface',new T.Float32BufferAttribute(tags,1));
  g.setAttribute('axle',new T.Float32BufferAttribute(axles,1));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function carFinish(radius,assets) {
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
    roughness:.38,metalness:.1});
  // Retain the scene's shadow, fog and color pipeline. Simulate a broad
  // sky/treeline/road reflection in the clear coat without a cube capture.
  const photographic=!!(assets?.sky && assets?.canopy);
  material.customProgramCacheKey=()=> 'clear-coat-'+photographic;
  material.onBeforeCompile = shader => {
    shader.uniforms.tireRadius={value:radius};
    if(photographic){
      shader.uniforms.reflectSky={value:assets.sky};
      shader.uniforms.reflectCanopy={value:assets.canopy};
    }
    const shared = `
      varying float vFinish;
      varying float vBrake;
      varying vec3 vPanel;
    `;
    shader.vertexShader = `
      attribute float surface;
      attribute float axle;
      attribute vec2 movement;
      uniform float tireRadius;
      ${shared}
    ` + shader.vertexShader
      .replace('#include <color_vertex>', `
        vColor = color;
        if(surface < .5) vColor *= instanceColor;
        vFinish = surface;
        vBrake = movement.y;
        vPanel = position;
        float spin = movement.x;
        mat2 turn = mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
      `)
      .replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        if (axle != 0.) objectNormal.yz = turn * objectNormal.yz;
      `)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        if (axle != 0.) {
          vec2 hub = vec2(tireRadius,axle);
          transformed.yz = hub+turn*(transformed.yz-hub);
        }
      `);
    shader.fragmentShader = shared + (photographic ? `
      uniform sampler2D reflectSky;
      uniform sampler2D reflectCanopy;
    ` : '') + shader.fragmentShader
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        if(vFinish < .5) {roughnessFactor=.23; metalnessFactor=.29;}
        else if(vFinish < 1.5) {roughnessFactor=.66; metalnessFactor=.02;}
        else if(vFinish < 2.5) {roughnessFactor=.19; metalnessFactor=.08;}
        else if(vFinish < 3.5) {roughnessFactor=.26; metalnessFactor=.71;}
      `)
      .replace('#include <opaque_fragment>',`
        if(vFinish < .5 || (vFinish > 1.5 && vFinish < 3.5)) {
          vec3 eye = normalize(vViewPosition);
          vec3 ray = inverseTransformDirection(reflect(-eye,normal),viewMatrix);
          float edge = pow(clamp(1.-dot(normal,eye),0.,1.),4.);
          float ridge = .09+.07*sin(ray.x*17.+ray.z*9.)+.025*sin(ray.z*51.+ray.x*34.);
          vec3 env = mix(vec3(.108,.111,.115),vec3(.048,.061,.046),smoothstep(-.16,.02,ray.y));
          vec3 sky = mix(vec3(.81,.86,.912),vec3(.198,.381,.624),sqrt(max(ray.y,0.)));
          env = mix(env, sky, smoothstep(ridge-.027,ridge+.028,ray.y));
          ${photographic ? `
          // Project the same sky and canopy photographs seen by the driver
          // onto the reflection vector. Translation moves the reflected trees.
          vec3 worldPoint = cameraPosition-inverseTransformDirection(eye,viewMatrix)*length(vViewPosition);
          float az = atan(ray.z,ray.x)*.15915494;
          vec2 skyUV = vec2(fract(az+.67),clamp(.035+asin(clamp(ray.y,-1.,1.))*1.066,.004,.996));
          sky = texture2D(reflectSky,skyUV).rgb;
          float turn = az*6.+dot(worldPoint.xz,vec2(.0068,.0098));
          vec2 leavesUV = vec2(fract(turn),clamp(ray.y*.91,.01,.99));
          vec3 leaves = texture2D(reflectCanopy,leavesUV).rgb;
          float branch = (1.-smoothstep(.34,.81,min(leaves.r,leaves.b))) *
                         smoothstep(.004,.082,ray.y)*(1.-smoothstep(.69,.97,ray.y));
          sky = mix(sky,leaves*.62,branch);
          env = mix(env,sky,smoothstep(.045,.23,ray.y));
          ` : ''}
          float f = vFinish<.5 ? .136+edge*.45 : vFinish<2.5 ? .285+edge*.58 : .74;
          outgoingLight = outgoingLight * (1.-f*.53) + env*f;
          if(vFinish<.5) outgoingLight *= .59+.41*smoothstep(.13,.57,vPanel.y);
        }
        if(vFinish>3.5 && vFinish<4.5) outgoingLight += diffuseColor.rgb*.91;
        if(vFinish>4.5) {
          float intensity = vFinish>5.5 ? .03 : .41;
          outgoingLight += diffuseColor.rgb*(intensity+1.94*vBrake);
          outgoingLight += vec3(.45,.033,.013)*vBrake;
        }
        #include <opaque_fragment>
      `);
  };
  return material;
}

// Soft chassis occlusion fills the tiny gap between wheel contact and the
// asphalt. Real-time directional shadows are rendered by the parent scene.
function contactShadow() {
  const n=96, data=new Uint8Array(n*n*4);
  for(let y=0; y<n; y++) for(let x=0; x<n; x++) {
    const dx=(x/(n-1)-.5)*3.44, dz=(y/(n-1)-.5)*6.4;
    const q = (Math.max(0,Math.abs(dx)-.62)/.48)**2 +
              (Math.max(0,Math.abs(dz)-1.98)/.61)**2;
    const tire = ((Math.abs(dx)-.808)/.181)**2+((Math.abs(dz)-1.436)/.247)**2;
    data[4*(y*n+x)+3]=Math.round(255*Math.min(.94,.69*Math.exp(-q*1.52)+.55*Math.exp(-tire)));
  }
  const map=new T.DataTexture(data,n,n);
  map.magFilter=T.LinearFilter;
  map.minFilter=T.LinearFilter;
  map.needsUpdate=true;
  const m = new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  return m;
}

// Carriageway positions are in road metres. In each stream q grows in the
// travel direction, including for oncoming traffic. Vehicles stay in lane.
// Integrating front-to-back gives a hard minimum spacing even during an
// emergency stop and allows the queue behind the participant to propagate.
const MPH=.44704, EGO_HALF=2.34;
function streamsFor(route,rand) {
  const {lanes:n,laneWidth:w,median,length}=route;
  const urban=route.id==='urban', right=(n-1)*w/2, opposite=-n*w-median;
  const cruise=route.speed*MPH, duration=length/cruise;
  const streams=[];
  function spawn(lane,direction,first,spacing,bias) {
    const x=(direction>0?0:opposite)+right-lane*w;
    const near=direction>0 ? -185 : -length-440;
    const far=direction>0 ? length+440 : 185;
    const cars=[];
    for(let j=Math.ceil((far-first)/spacing); j>=Math.floor((near-first)/spacing); j--){
      const s=first+(j+(j===0?0:(rand()-.5)*.31))*spacing;
      const q=direction*s;
      // Right-lane free speeds vary, but the initial unperturbed cruise
      // trajectory remains outside the 50 m bumper gap for both routes.
      let target=cruise+(bias+(rand()-.5)*(urban?5.2:10.2))*MPH;
      if(direction>0 && lane===0){
        if(j===0) target=cruise-(urban?.15:.30);
        // A slower second leader must not pull the first vehicle back into
        // the driver’s envelope through the car-following law.
        if(s>0) target=Math.max(target,cruise+(68-s)/duration,cruise-(urban?.52:1.2));
        else target=Math.min(target,cruise+Math.max(0,(-68-s)/duration));
      }
      const type=Math.floor(rand()*4);
      const scale=[1,1.034,.933,1.011][type]*(.985+.03*rand());
      cars.push({q,origin:q,target,v:target,travel:0,brake:0,
        x:x+(rand()-.5)*.25,half:2.43*scale,side:(type%2?.97:.936)*scale,
        scale,type,paint:new T.Color(colors[Math.floor(rand()*colors.length)])});
    }
    cars.sort((a,b)=>b.q-a.q);
    streams.push({direction,near,far,spacing,cars});
  }
  spawn(0,1,urban?93:109,urban?183:217,-.2);
  if(n>1) spawn(n-1,1,urban?32:47,urban?98:149,urban?4:6);
  if(n>2) spawn(1,1,57,119,1.4);
  spawn(0,-1,urban?56:91,urban?87:132,.9);
  if(n>1) spawn(n-1,-1,urban?14:35,urban?112:163,-1);
  if(n>2) spawn(1,-1,98,143,-.6);
  return streams;
}

function advanceTraffic(streams,dt,s,x,speed) {
  for(const stream of streams){
    const {cars,direction,near,far,spacing}=stream;
    let lead=null;
    for(const c of cars) {
      let gap=lead ? lead.q-lead.half-c.q-c.half : Infinity;
      let vFront=lead?.v ?? 0;
      if(Math.abs(x-c.x)<.945+c.side){
        const toDriver=direction*s-c.q-EGO_HALF-c.half;
        if(toDriver>=0 && toDriver<gap){gap=toDriver;vFront=Math.max(0,direction*speed);}
      }
      let acc=Math.min(1.85,(c.target-c.v)*.93);
      // Dynamic headway and closing-speed braking. Never move a vehicle
      // backwards to resolve a sudden cut-in. Contact is reported separately.
      const safe=2.65+c.v*1.23+Math.max(0,c.v*(c.v-vFront)/5.2);
      if(gap<safe+15) acc=Math.min(acc,(gap-safe)*.29+(vFront-c.v)*.69);
      acc=Math.max(-8.5,acc);
      let v=Math.max(0,c.v+acc*dt);
      const ds=Math.min((c.v+v)*.5*dt,Math.max(0,gap-1.35));
      if(ds<v*dt-.001 && gap<1.35+v*dt) v=ds/dt;
      c.brake=(acc<-.34 || (gap<4 && v<.5)) ? 1 : Math.max(0,c.brake-dt*3);
      c.q+=ds;
      c.travel+=ds;
      c.v=v;
      lead=c;
    }
    // Recycle strictly beyond the extended pavement, never at the finish.
    while(cars[0].q>far){
      const car=cars.shift();
      car.q=Math.min(near-1,cars[cars.length-1].q-spacing);
      car.v=car.target;
      car.brake=0;
      cars.push(car);
    }
  }
}

export function addTraffic(ctx) {
  const {scene,route,at,yaw,rand,assets}=ctx;
  const right=(route.lanes-1)*route.laneWidth/2;
  const streams=streamsFor(route,rand);
  const capacity=streams.reduce((n,s)=>n+s.cars.length,0);
  const ground = new T.InstancedMesh(new T.PlaneGeometry(3.44,6.4).rotateX(-Math.PI/2)
    .translate(0,.034,0),contactShadow(),capacity);
  ground.name='Chassis contact shadows';
  ground.frustumCulled=false;
  ground.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(ground);
  const styles=['Sedans','Crossovers','Fastbacks','Sport wagons'];
  // Keep the full silhouette at distance. Omit only sub-pixel parts and
  // reduce the number of radial subdivisions outside the near field.
  const batches=Array.from({length:8},(_,index)=>{
    const type=index%4, far=index>=4, suv=type%2===1;
    const name=styles[type]+(far?' · distant':'');
    const geometry=vehicle(suv,type>=2,far), radius=suv?.368:.338;
    const finish=carFinish(radius,assets);
    const movement=new T.InstancedBufferAttribute(new Float32Array(capacity*2),2);
    movement.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('movement',movement);
    const mesh=new T.InstancedMesh(geometry,finish,capacity);
    mesh.name=name;
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.setColorAt(0,new T.Color(PAINT));
    mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    return {mesh,movement,radius};
  });

  const transform=new T.Object3D();
  let lastTime=0,lastS=0,lastX=right,lastSpeed=route.speed*MPH;
  function reset(){
    for(const {cars} of streams){
      for(const c of cars){
        c.q=c.origin;c.v=c.target;c.travel=0;c.brake=0;
      }
      cars.sort((a,b)=>b.q-a.q);
    }
    lastTime=lastS=0;lastX=right;lastSpeed=route.speed*MPH;
  }
  // s = route station, t = elapsed driving seconds, speed = m/s. Lateral
  // coordinates are relative to the centre of the rightmost through lane.
  function update(s,t,speed=route.speed*MPH,lateral=0,recover=false) {
    const x=right+lateral;
    if(t<lastTime || (t===0 && recover===false && (lastS!==0 || lastX!==right))) reset();
    const dt=t-lastTime;
    const seek=dt>1.5 || Math.abs(s-lastS)>Math.max(8,dt*65);
    const steps=Math.ceil(dt/(seek?.125:.05));
    let collision=false;
    for(let i=1;i<=steps;i++){
      const f=i/steps, sx=mix(lastX,x,f), ss=mix(lastS,s,f);
      advanceTraffic(streams,dt/steps,ss,sx,mix(lastSpeed,speed,f));
      // Sample long frames as well so a quick side-swipe is not missed.
      if(!seek && i<steps) for(const {direction,cars} of streams) for(const c of cars) {
        if(Math.abs(ss-direction*c.q)<EGO_HALF+c.half && Math.abs(sx-c.x)<.93+c.side)
          collision=true;
      }
    }
    if(recover){
      // Recovery is explicit. Only clear the participant's lane and keep
      // relocated vehicles in sequence well behind the start of the road.
      const {cars,near,spacing}=streams[0];
      let tail=Math.min(near,cars[cars.length-1].q);
      for(const c of cars){
        if(c.q<s-36 || c.q>s+70) continue;
        c.q=tail-=spacing;
        c.v=c.target;
        c.brake=0;
      }
      cars.sort((a,b)=>b.q-a.q);
      collision=false;
    }
    lastTime=t;lastS=s;lastX=x;lastSpeed=speed;
    let leadGap=Infinity,leadSpeed=0,passGap=Infinity,passX=0,passSpeed=0,nearest=90*90;
    for(const {mesh} of batches) mesh.count=0;
    ground.count=0;
    for(const {direction,cars} of streams) for(const c of cars){
      const station=c.q*direction, dz=station-s, dx=c.x-x;
      if(Math.abs(dx)<.93+c.side){
        const clearance=Math.abs(dz)-EGO_HALF-c.half;
        if(clearance<=0) collision=true;
        if(dz>=0 && clearance<leadGap){
          leadGap=Math.max(0,clearance);leadSpeed=direction*c.v;
        }
      }
      const d2=dx*dx+dz*dz;
      if(d2<nearest){nearest=d2;passGap=dz;passSpeed=direction*c.v;passX=dx;}
      if(dz < -210 || dz>420 || station>route.length+433 || station< -181) continue;
      const {mesh,movement,radius}=batches[c.type+(Math.abs(dz)>78?4:0)], k=mesh.count++;
      const pitch=Math.atan2(at(station+1,c.x).y-at(station-1,c.x).y,2);
      transform.position.copy(at(station,c.x,.012));
      transform.rotation.set(direction*pitch,yaw(station)+(direction<0?Math.PI:0),0,'YXZ');
      transform.scale.setScalar(c.scale);
      transform.updateMatrix();
      mesh.setMatrixAt(k,transform.matrix);
      mesh.setColorAt(k,c.paint);
      movement.setXY(k,(-c.travel/(radius*c.scale))%TAU,c.brake);
      ground.setMatrixAt(ground.count++,transform.matrix);
    }
    for (const {mesh,movement} of batches) {
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.needsUpdate=true;
      movement.needsUpdate=true;
    }
    ground.instanceMatrix.needsUpdate=true;
    return {collision,leadGap,leadSpeed,passGap,passSpeed,passX};
  }
  update(0,0,route.speed*MPH);
  return update;
}
