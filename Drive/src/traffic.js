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

function vehicle(suv) {
  const xyz=[], rgb=[], tags=[], axles=[], indices=[];
  const tones = new Map();
  let axle = 0;
  function vertex(p, tone) {
    const i = tags.length;
    xyz.push(...p);
    if (!tones.has(tone)) tones.set(tone,new T.Color(tone).toArray());
    rgb.push(...tones.get(tone));
    tags.push(tone === PAINT ? 0 : tone === GLASS ? 2 :
      tone === CHROME || tone === ALLOY ? 3 : tone === LED || tone === HEAD ? 4 : 1);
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
  const r=suv ? .368 : .338, arch=r+.053, base=suv ? .224 : .164, hub=1.436;
  const topGlass = suv ? [[-1.05,-.41],[1.92,2.23]] : [[-1.05,-.37],[.97,1.755]];
  const windows = suv ? [[-.983,.239],[.334,1.311],[1.413,1.983]] :
                        [[-.943,.225],[.315,1.412]];
  const stations = new Set(sections.map(row=>row[0]));
  for (const [a,b] of windows) for(const z of [a,a+.022,b-.022,b]) stations.add(z);
  for (const d of [-hub,hub]) {
    for (let i=0; i<=16; i++) stations.add(d+Math.cos(i*Math.PI/16)*arch);
    stations.add(d-arch-.016); stations.add(d+arch+.016);
  }
  const sorted=[...stations].sort((a,b)=>a-b);
  function section(z) {
    let i=1;
    while (i<sections.length-1 && z>sections[i][0]) i++;
    const a=sections[i-1], b=sections[i];
    const t=(z-a[0])/(b[0]-a[0]);
    return b.map((v,k)=>mix(a[k],v,t));
  }
  const profile = sorted.map(section);
  const roof = ([z,w,h,y,c],x) => [x*c, y-Math.min(.049,(y-h)*.28)*x*x, z];
  function side([z,w,h],sign) {
    const a=Math.abs(Math.abs(z)-hub);
    const cut = a<=arch+.0001 ? r+Math.sqrt(Math.max(0,arch*arch-a*a)) : base;
    const flare = Math.max(0,1-a/.65)*.017;
    return [[.966*w*sign,h,z],[.991*w*sign,h-.048,z],[(w+flare)*sign,h-.094,z],
            [(w+flare-.006)*sign,mix(h-.094,cut,.37),z],[(w+flare-.021)*sign,mix(h-.094,cut,.78),z],
            [(w+flare-.024)*sign,cut+.021,z],[(w+flare-.038)*sign,cut,z]];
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
  strips(p=>[-1,-.83,-.62,-.29,0,.29,.62,.83,1].map(x=>roof(p,x)),
    z=>topGlass.some(([a,b])=>z>a && z<b) ? GLASS : PAINT);
  for(const sign of [-1,1]) {
    function pillar(p,t) {
      const [x,y,z]=roof(p,sign);
      return [mix(x,.966*sign*p[1],t)+sign*.014*Math.sin(Math.PI*t),mix(y,p[2],t),z];
    }
    function surround(z) {
      if(z>.225 && z<.34) return INK;
      return windows.some(([a,b])=>z>a && z<b) ? INK : PAINT;
    }
    strips(p=>[pillar(p,0),pillar(p,.078)],()=>PAINT);
    strips(p=>[pillar(p,.078),pillar(p,.118)],surround);
    strips(p=>[.118,.55,.95].map(t=>pillar(p,t)),
      z=>windows.some(([a,b])=>z>a+.022 && z<b-.022) ? GLASS : surround(z));
    strips(p=>[pillar(p,.95),pillar(p,1)],z=>surround(z)===INK ? CHROME : PAINT);
    loft(profile.map(p=>side(p,sign)),PAINT);
    loft(profile.map(p=>{
      const q=side(p,sign)[6];
      return [q,[q[0]*.72,q[1]-.045,q[2]]];
    }),INK);
    for (const pos of [-hub,hub]) {
      const edge=profile.filter(([z])=>Math.abs(z-pos)<=arch+.019);
      loft(edge.map(p=>{
        const [x,y,z]=side(p,sign)[5];
        return [[x+sign*.003,y+.006,z],[x-sign*.011,y-.023,z]];
      }),suv ? SEAM : PAINT);
    }
    // Door seams follow the rocker panel and fender line.
    for(const z of [-.916,.281,.993]) {
      loft([z-.004,z+.004].map(t=>side(section(t),sign).slice(0,6)
        .map(([x,y,a])=>[x+sign*.002,y,a])),SEAM);
    }
    for (const z of [.055,.938]) {
      const p=section(z), x=sign*(p[1]+.004);
      block(x,p[2]-.116,z,.025,.032,.167,CHROME);
    }
    block(sign*(suv?.927:.882),base+.043,0,.054,.081,2.031,suv ? SEAM : PAINT);
    // Wing mirror with separate stalk, black lower shell and lens.
    const h=suv?1.104:1.003;
    block(sign*.946,h-.043,-.736,.145,.041,.073,INK);
    block(sign*1.039,h,-.713,.181,.099,.125,INK);
    block(sign*1.039,h+.024,-.727,.186,.068,.114,PAINT);
    block(sign*1.039,h,-.647,.154,.077,.009,ALLOY);
    if (suv) {
      block(sign*.669,1.735,.741,.053,.047,1.879,ALLOY);
      for (const z of [-.133,1.558]) block(sign*.669,1.688,z,.061,.084,.114,INK);
    }
  }

  for (const sign of [-1,1]) {
    const front = sign<0, p=section(sign*2.34), h=p[2];
    const face = (x,y,lift=0) => [x,y, sign*(2.34+.062*(1-(x/p[1])**2)+lift)];
    const span = [-1,-.9,-.7,-.45,0,.45,.7,.9,1];
    const sidewall=side(p,1);
    const rim=span.map(f=>[f*sidewall[0][0],h,p[0]]);
    loft([span.map(f=>roof(p,f)),rim],PAINT);
    loft([rim,...sidewall.slice(1).map(([x,y])=>span.map(f=>face(x*f,y)))],PAINT);
    function band(x1,x2,y1,y2,tone,lift=.009,skew=0) {
      loft([0,.25,.5,.75,1].map(t=>[face(mix(x1,x2,t),y1,lift),
        face(mix(x1,x2,t)+skew,y2,lift)]),tone);
    }
    band(-.724,.724,base+.014,base+.104,INK);
    for (const dir of [-1,1]) {
      const a=dir*(front?.418:.379), b=dir*(p[1]-.035), offset=front?.012:.048;
      band(a,b,h-.155,h-.031,front?INK:RED,.015,dir*.016);
      band(a,b,h-.071,h-.046,front?HEAD:LED,.022,dir*.006);
      band(b-dir*.065,b,h-.151,h-.076,front?AMBER:LED,.021);
      band(b-dir*.139,b-dir*.073,h-.136,h-.086,front?CHROME:ALLOY,.021);
      band(dir*.569,dir*.721,base+.128,base+.161,front?INK:RED,.016);
      if (front) band(dir*.591,dir*.68,base+.138,base+.15,HEAD,.02);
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
      band(-.431,.431,h-.207,h-.039,INK,.013);
      band(-.467,.467,h-.045,h-.028,CHROME,.018);
      for(let i=0;i<4;i++) band(-.41,.41,h-.087-i*.031,h-.082-i*.031,ALLOY,.02);
      band(-.511,.511,base+.065,base+.18,INK,.014);
      band(-.49,.49,base+.06,base+.073,ALLOY,.016);
    } else {
      band(-.371,.371,h-.158,h-.145,CHROME,.017);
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
  if(suv) block(0,1.628,1.974,1.524,.052,.205,PAINT);
  else block(0,1.031,2.075,1.491,.019,.067,PAINT);

  // Axle IDs let both front and rear wheels turn without additional draws.
  for(const center of [-hub,hub]) for (const sign of [-1,1]) {
    axle=center;
    const outer=suv?.944:.915;
    function polar(x,rad,a) {
      return [sign*(outer+x),r+rad*Math.cos(a),center+rad*Math.sin(a)];
    }
    function lathe(path,tone) {
      loft(Array.from({length:29},(_,i)=>path.map(([x,rad])=>polar(x,rad*r,TAU*i/28))),tone);
    }
    lathe([[-.218,.58],[-.224,.873],[-.203,.98],[-.157,1],[-.049,1],
           [-.013,.971],[.004,.891],[.008,.797],[0,.67]],RUBBER);
    lathe([[.004,.68],[.01,.689],[.008,.635],[-.018,.61]],CHROME);
    lathe([[-.021,.617],[-.021,.001]],SEAM);
    lathe([[-.018,.492],[-.018,.251]],ALLOY);
    for(let k=0;k<(suv?6:5);k++) {
      const a=TAU*k/(suv?6:5);
      for(const d of [-1,1]) {
        loft([[polar(.011,.055,a-.181),polar(.011,.055,a+.181)],
          [polar(.005,.64*r,a+d*.142-.059),polar(.005,.64*r,a+d*.142+.059)]],CHROME);
      }
    }
    lathe([[.016,.19],[.019,.001]],ALLOY);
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

function carFinish() {
  const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,
    roughness:.38,metalness:.1});
  // Retain the scene's shadow, fog and color pipeline. Simulate a broad
  // sky/treeline/road reflection in the clear coat without a cube capture.
  material.onBeforeCompile = shader => {
    shader.vertexShader = `
      attribute float surface;
      attribute float axle;
      attribute float spin;
      varying float vFinish;
    ` + shader.vertexShader
      .replace('#include <color_vertex>', `
        vColor = color;
        if(surface < .5) vColor *= instanceColor;
        vFinish = surface;
        mat2 turn = mat2(cos(spin),sin(spin),-sin(spin),cos(spin));
      `)
      .replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        if (axle != 0.) objectNormal.yz = turn * objectNormal.yz;
      `)
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        if (axle != 0.) {
          vec2 hub = vec2(${shader.uniforms.tireRadius.value},axle);
          transformed.yz = hub+turn*(transformed.yz-hub);
        }
      `);
    shader.fragmentShader = 'varying float vFinish;\n'+ shader.fragmentShader
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        if(vFinish < .5) {roughnessFactor=.28; metalnessFactor=.18;}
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
          float f = vFinish<.5 ? .081+edge*.39 : vFinish<2.5 ? .235+edge*.52 : .74;
          outgoingLight = outgoingLight * (1.-f*.53) + env*f;
        }
        if(vFinish>3.5) outgoingLight += diffuseColor.rgb*.86;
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

export function addTraffic(ctx) {
  const {scene,route,at,yaw,rand}=ctx;
  const urban=route.id==='urban', width=route.laneWidth, n=route.lanes;
  const inner=(1-n)*width/2, opposite=-width*n-route.median;
  const fleet=[[],[]];
  const span=route.length+100;
  function stream(offset, start, spacing, mph, direction) {
    const count=Math.max(1,Math.round(span/spacing));
    const step=span/count;
    for(let j=0;j<count;j++) {
      const type=rand()<.49 ? 1 : 0;
      fleet[type].push({offset:offset+(rand()-.5)*.23,
        origin:start+step*j+(j===0?0:(rand()-.5)*step*.37),
        v:direction*mph*.44704, scale:.964+rand()*.074,
        paint:new T.Color(colors[Math.floor(rand()*colors.length)])});
    }
  }
  // One-way traffic stays out of the right lane used in the experiment.
  // Every member of a stream moves together, preserving vehicle separation.
  if(n>1) stream(inner,urban?32:47,urban?94:141,route.speed+3,1);
  if(n>2) stream(inner+width,66,117,route.speed+1,1);
  stream(opposite-inner,urban?56:91,urban?82:121,route.speed,-1);
  if(n>1) stream(opposite+inner,urban?14:35,urban?103:154,route.speed-3,-1);
  if(n>2) stream(opposite,98,143,route.speed-1,-1);

  const ground = new T.InstancedMesh(new T.PlaneGeometry(3.44,6.4).rotateX(-Math.PI/2)
    .translate(0,.037,0),contactShadow(),fleet[0].length+fleet[1].length);
  ground.name='Chassis contact shadows';
  ground.frustumCulled=false;
  ground.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(ground);
  const batches=fleet.map((cars,type)=>{
    const geometry=vehicle(!!type), finish=carFinish(), radius=type?.368:.338;
    const hook=finish.onBeforeCompile;
    finish.onBeforeCompile=shader=>{
      shader.uniforms.tireRadius={value:radius};
      hook(shader);
    };
    finish.customProgramCacheKey=()=>'road-traffic-'+type;
    const spin=new T.InstancedBufferAttribute(new Float32Array(cars.length),1);
    spin.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('spin',spin);
    const mesh=new T.InstancedMesh(geometry,finish,cars.length);
    mesh.name=type?'Crossovers':'Sedans';
    mesh.castShadow=true;
    mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    if(cars.length) {
      mesh.setColorAt(0,cars[0].paint);
      mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    }
    scene.add(mesh);
    return {mesh,spin,cars,radius};
  });
  const transform=new T.Object3D();
  function update(s,t,speed) {
    let o=0;
    for (const {mesh,spin,cars,radius} of batches) {
      let k=0;
      for (const car of cars) {
        const d=car.v*t;
        const station=((car.origin+50+d)%span+span)%span-50;
        if(station<s-17 || station>s+390 || station<0 || station>route.length) continue;
        const a=station<1?0:station-1, b=Math.min(route.length,station+1);
        const pitch=Math.atan2(at(b,car.offset).y-at(a,car.offset).y,b-a);
        transform.position.copy(at(station,car.offset,.018));
        transform.rotation.set(pitch,yaw(station)+(car.v<0?Math.PI:0),0,'YXZ');
        if(car.v<0) transform.rotation.x=-pitch;
        transform.scale.setScalar(car.scale);
        transform.updateMatrix();
        mesh.setMatrixAt(k,transform.matrix);
        mesh.setColorAt(k,car.paint);
        spin.setX(k,(-Math.abs(d)/(radius*car.scale))%TAU);
        ground.setMatrixAt(o++,transform.matrix);
        k++;
      }
      mesh.count=k;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
      spin.needsUpdate=true;
    }
    ground.count=o;
    ground.instanceMatrix.needsUpdate=true;
  }
  update(0,0,0);
  return update;
}
