// Driver-side controls and horn module, in wheel-local coordinates. The trim,
// keys, emblems and leather pad are separate relief surfaces, not a wheel decal.
// The outer rim, column tilt, steering rotation and resource lifetime belong to
// the host cabin. All dimensions are relative to the 436-unit rim centreline.
export function mountWheel({T,wheel,leather,obsidian,plastic,satin,mat,image,mesh}) {
  const tau = 2 * Math.PI;
  const batches = new Map();
  const batchesFor = m => {
    if (!batches.has(m)) batches.set(m,{p:[],uv:[],ids:[]});
    return batches.get(m);
  };
  const black = mat({color:0x08090a,roughness:.75},true);
  const piano = mat({color:0x101316,roughness:.23,metalness:.1},true);
  const chrome = mat({vertexColors:true});
  const insetMetal = mat({color:0x484b4e,roughness:.29,metalness:.15},true);
  const inlay = mat({color:0x161719,roughness:.55},true);
  const mix = (a,b,t)=>a+(b-a)*t;
  const bound = (x,lo,hi)=>Math.max(lo,Math.min(hi,x));
  const sample = (shape,N) => {
    const pts = shape.getSpacedPoints(N);
    if (pts[0].distanceToSquared(pts[pts.length-1])<1e-6) pts.pop();
    return pts.map(v=>[v.x,v.y]);
  };
  function rounded(cx,cy,w,h,r,steps=6) {
    const pts=[];
    r=Math.min(w*.499,h*.499,r);
    for(let quadrant=0;quadrant<4;quadrant++){
      const x=cx+(quadrant===0||quadrant===3?1:-1)*(w/2-r);
      const y=cy+(quadrant<2?1:-1)*(h/2-r);
      for(let i=0;i<=steps;i++){
        const a=(quadrant+i/steps)*tau*.25;
        pts.push([x+r*Math.cos(a),y+r*Math.sin(a)]);
      }
    }
    return pts;
  }
  function contour(points,sx,sy=sx,cx=0,cy=0) {
    return points.map(([x,y])=>[cx+(x-cx)*sx,cy+(y-cy)*sy]);
  }
  const mirror=(points,s)=>points.map(([x,y])=>[x*s,y]);
  const position=(p,cx,cy)=>p.map(([x,y])=>[x+cx,y+cy]);
  function ring(m,paths,uv=(x,y)=>[x/400+.5,y/400+.5],seal=true) {
    const b=batchesFor(m),N=paths[0][0].length;
    const clockwise=T.ShapeUtils.isClockWise(paths[0][0].map(([x,y])=>new T.Vector2(x,y)));
    let offset=b.p.length/3;
    for(let k=0;k<paths.length;k++) {
      const [outline,depth]=paths[k];
      for(let i=0;i<N;i++) {
        const [x,y]=outline[clockwise?N-1-i:i];
        b.p.push(x,y,typeof depth==='function'?depth(x,y):depth);
        b.uv.push(...uv(x,y));
        if(k){
          const a=offset+i,c=offset+(i+1)%N;
          b.ids.push(a-N,c-N,c,a-N,c,a);
        }
      }
      offset+=N;
    }
    if(seal) {
      const p=[];
      for(let i=offset-N;i<offset;i++)p.push(new T.Vector2(b.p[i*3],b.p[i*3+1]));
      const triangles=T.ShapeUtils.triangulateShape(p,[]);
      for(const tri of triangles)for(const i of tri)b.ids.push(offset-N+i);
    }
  }
  function cap(m,p,z,depth,bevel,cx=0,cy=0,uv) {
    const low=1-bevel, high=1-bevel*.32;
    ring(m,[[p,z-depth],[p,z-depth*.32],[contour(p,high,high,cx,cy),z-depth*.10],
      [contour(p,low,low,cx,cy),z]],uv);
  }
  function rim(m,p,inside,z,width) {
    const lerp=t=>p.map(([x,y],i)=>[mix(x,inside[i][0],t),mix(y,inside[i][1],t)]);
    ring(m,[[p,z-width],[lerp(.12),z-width*.34],[lerp(.27),z-width*.08],
      [lerp(.48),z],[lerp(.76),z-width*.12],[lerp(.94),z-width*.46],[inside,z-width]],undefined,false);
  }

  // The lower spoke has a genuine opening through the two forks. A broad
  // polished black bridge surrounds a narrow, recessed satin U-shaped reveal.
  function fork(a,b,c,d,e,g) {
    return [[-a,b],[a,b],[a-4,b-34],[c+5,d+18],[c,d+6],[c-11,d],
      [e,g],[-e,g],[-c+11,d],[-c,d+6],[-c-5,d+18],[-a+4,b-34]];
  }
  const base=fork(140,-88,87,-393,45,-407);
  const mouth=fork(97,-152,58,-339,42,-341);
  const opening=fork(72,-174,42,-312,31,-313);
  ring(plastic,[[base,-36],[base,8],[mouth,16],[opening,11],[opening,-39]],undefined,false);
  const insert=fork(112,-145,68,-358,43,-360);
  rim(satin,base,insert,29,12);
  rim(piano,insert,mouth,33,6);
  rim(chrome,mouth,opening,33,9);
  const toe=rounded(0,-383,153,46,16);
  cap(piano,toe,33,15,.14,0,-383);
  // The lateral arms lie on the 9 and 3 o'clock axis. Each pod has its own
  // tapered molding, a thin piano-black reveal and a continuous metallic lip.
  const armPath=new T.Shape();
  armPath.moveTo(91,90);
  armPath.bezierCurveTo(167,125,333,122,401,102);
  armPath.quadraticCurveTo(425,11,405,-91);
  armPath.bezierCurveTo(331,-78,292,-137,127,-150);
  armPath.lineTo(91,90);
  const arm=sample(armPath,72);
  const podPath=new T.Shape();
  podPath.moveTo(137,92);
  podPath.bezierCurveTo(187,107,297,110,344,104);
  podPath.quadraticCurveTo(366,101,364,64);
  podPath.bezierCurveTo(361,-58,337,-72,256,-91);
  podPath.bezierCurveTo(218,-99,176,-100,143,-102);
  podPath.quadraticCurveTo(166,0,137,92);
  const pod=sample(podPath,80);
  const backdrop=contour(pod,1.115,1.135,247,4);
  for(const s of [-1,1]) {
    cap(plastic,mirror(arm,s),9,63,.135,237*s,0);
    cap(black,mirror(backdrop,s),28,48,.065,247*s,4);
    rim(satin,mirror(backdrop,s),mirror(pod,s),39,16);
    rim(insetMetal,mirror(pod,s),mirror(contour(pod,.96,.96,247,4),s),38,6);
    cap(obsidian,mirror(contour(pod,.965,.97,247,4),s),40,18,.055,247*s,4);
    const rail=rounded(267*s,98,160,4.4,2);
    cap(chrome,rail,41,3,.07,267*s,98);
    const ankle=rounded(267*s,-16,145,5.4,2.5);
    cap(satin,ankle,45,4,.09,267*s,-16);
  }

  // The pad has a broad crown, rounded shoulders and a narrower, lower skirt.
  // A small grain height map carries the recessed SRS embossing and horn mark.
  let seed=1811;
  function noise(){return ((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;}
  const skin=image(1024,1024,(c,w,h)=>{
    const pix=c.createImageData(w,h);
    for(let k=0;k<pix.data.length;k+=4) {
      const v=38+Math.round(13*(noise()-.5));
      pix.data[k]=v-2;pix.data[k+1]=v;pix.data[k+2]=v+2;pix.data[k+3]=255;
    }
    c.putImageData(pix,0,0);
    for(let i=0;i<34600;i++){
      const x=w*noise(),y=h*noise(),r=1+noise()*2.6;
      c.fillStyle='rgba(7,9,12,.3)';c.beginPath();c.arc(x,y+1,r,0,tau);c.fill();
      c.fillStyle='rgba(72,74,73,.26)';c.beginPath();c.arc(x,y,r,0,tau);c.fill();
    }
    c.translate(512,512);c.scale(2.56,2.56);
    c.textAlign='center';c.textBaseline='middle';
    c.lineWidth=1.25;c.lineJoin='round';c.lineCap='round';
    for(const [dy,ink] of [[1.22,'#505356'],[0,'#101215']]){
      c.save();c.translate(0,dy);c.fillStyle=c.strokeStyle=ink;
      c.font='bold 11.5px Arial,sans-serif';c.fillText('S R S',0,82);
      c.font='bold 9.1px Arial,sans-serif';c.fillText('A I R B A G',0,94);
      c.beginPath();c.moveTo(-9,-111);c.lineTo(-4,-111);c.lineTo(2,-114);
      c.lineTo(2,-104);c.lineTo(-4,-107);c.lineTo(-9,-107);c.closePath();c.stroke();
      for(const r of [4.6,7.8]) {c.beginPath();c.arc(1,-109,r,-.72,.72);c.stroke();}
      c.restore();
    }
  });
  const airbag=mat({map:skin,bumpMap:skin,bumpScale:2.1,roughness:.77},true);
  const hornPath=new T.Shape();
  hornPath.moveTo(0,158);
  hornPath.bezierCurveTo(142,158,195,138,189,50);
  hornPath.bezierCurveTo(184,-7,160,-116,110,-159);
  hornPath.bezierCurveTo(74,-191,-74,-191,-110,-159);
  hornPath.bezierCurveTo(-160,-116,-184,-7,-189,50);
  hornPath.bezierCurveTo(-195,138,-142,158,0,158);
  const horn=sample(hornPath,120);
  cap(black,contour(horn,1.056),53,89,.095);
  rim(plastic,contour(horn,1.044),contour(horn,1.013),62,10);
  rim(black,contour(horn,1.013),horn,57,6);
  const crown=[[1,39],[1,61],[.993,73],[.97,84],[.93,94],[.88,101],
    [.8,108],[.68,113],[.54,117],[.39,119],[.27,120],[.15,120.5]];
  ring(airbag,crown.map(([scale,z])=>[contour(horn,scale),z]));

  // A raised chrome badge on a satin black inset. Bevel rings carry distinct
  // highlight bands, including the narrow concave sides of the horizontal bar.
  const surround=new T.Shape();
  surround.moveTo(0,52);
  surround.bezierCurveTo(61,52,69,48,68,24);
  surround.bezierCurveTo(67,-17,63,-36,50,-43);
  surround.bezierCurveTo(38,-49,-38,-49,-50,-43);
  surround.bezierCurveTo(-63,-36,-67,-17,-68,24);
  surround.bezierCurveTo(-69,48,-61,52,0,52);
  const badge=position(sample(surround,104),0,7);
  cap(black,contour(badge,1.052,1.052,0,7),123,12,.045,0,7);
  cap(obsidian,contour(badge,.96,.96,0,7),124.5,5,.055,0,7);
  rim(chrome,badge,contour(badge,.898,.874,0,7),131,8);
  const glyph=new T.Shape();
  glyph.moveTo(-42,48);glyph.lineTo(-32,48);
  glyph.bezierCurveTo(-22,14,-21,12,-13,12);
  glyph.lineTo(13,12);glyph.bezierCurveTo(21,12,22,14,32,48);
  glyph.lineTo(42,48);glyph.bezierCurveTo(38,22,35,-7,32,-37);
  glyph.lineTo(21,-38);glyph.bezierCurveTo(16,-7,16,-3,8,-3);
  glyph.lineTo(-8,-3);glyph.bezierCurveTo(-16,-3,-16,-7,-21,-38);
  glyph.lineTo(-32,-37);glyph.bezierCurveTo(-35,-7,-38,22,-42,48);
  // Preserve sharp letter corners through the bevel with extrusion.
  const letter=new T.ExtrudeGeometry(glyph,{depth:3.8,bevelThickness:2.4,
    bevelSize:1.8,bevelSegments:4,curveSegments:15});
  letter.translate(0,0,125.8);

  // Legends occupy one texture atlas. Each is mapped to the front of its
  // actual concave switch face, with a molded rim and a separable rocker.
  const keys=[
    [-304,39,62,93,'volume'],[-222,62,80,45,'home'],[-222,13,80,45,'voice'],
    [-305,-42,36,39,'prev'],[-209,-42,42,42,'next'],
    [213,37,47,95,'cruise'],[270,37,61,95,'resume'],[326,37,43,95,'gap'],
    [216,-45,58,42,'lanes'],[311,-42,39,37,'page']
  ];
  const atlas=image(1024,768,c=>{
    c.textAlign='center'; c.textBaseline='middle';c.lineCap='round';c.lineJoin='round';
    function path(p,fill=false){
      c.beginPath();c.moveTo(...p[0]);for(const pt of p.slice(1))c.lineTo(...pt);
      if(fill){c.closePath();c.fill();}else c.stroke();
    }
    function arc(x,y,r,a=0,b=tau){c.beginPath();c.arc(x,y,r,a,b);c.stroke();}
    function car(y) {
      path([[-9,y+4],[-8,y],[-5,y-5],[5,y-5],[8,y],[9,y+4],[-9,y+4]]);
      c.fillRect(-8.5,y,17,3.6);
    }
    for(const [i,[,,w,h,id]] of keys.entries()){
      c.save();c.translate(128+256*(i%4),128+256*Math.floor(i/4));c.scale(238/w,238/h);
      const g=c.createLinearGradient(0,-h/2,0,h/2);
      for(const [at,color] of [[0,'#55595c'],[.08,'#34373b'],[.33,'#24272a'],[.64,'#1e2022'],[.90,'#171a1d'],[1,'#0e1013']])g.addColorStop(at,color);
      c.fillStyle=g;c.fillRect(-w*.54,-h*.54,w*1.08,h*1.08);
      c.fillStyle=c.strokeStyle='#f4f5f3';c.lineWidth=2.2;
      c.font='bold 13px Arial,sans-serif';
      switch(id) {
        case 'volume':
          c.fillText('VOL',0,1);path([[-6,-28],[6,-28]]);path([[0,-34],[0,-22]]);path([[-6,29],[6,29]]);break;
        case 'home':
          path([[-11,-1],[0,-10],[11,-1]]);path([[-8,-1],[-8,8],[-2,8],[-2,2],[2,2],[2,8],[8,8],[8,-1]]);break;
        case 'voice':
          arc(-6,-4,5);path([[-14,8],[-11,3],[-6,1],[0,3],[1,8]],true);
          for(const r of [6,10,14])arc(-1,-3,r,-.71,.71);break;
        case 'prev':case 'next':
          if(id==='prev')c.scale(-1,1);
          path([[-7,-6],[3,0],[-7,6]],true);path([[6,-6],[6,6]]);break;
        case 'cruise':
          arc(0,3,12,-3.2,.06);path([[-2,3],[5,-4]]);car(-14);break;
        case 'resume':
          c.font='bold 11.5px Arial,sans-serif';c.fillText('RES +',0,-29);
          c.font='bold 10.5px Arial,sans-serif';c.fillText('CANCEL',0,0);
          c.font='bold 11.5px Arial,sans-serif';c.fillText('SET −',0,29);break;
        case 'gap':
          car(-10);for(let j=0;j<3;j++)c.fillRect(-6-j*2,j*5,12+j*4,2.5);break;
        case 'lanes':
          path([[-15,8],[-9,-9]]);path([[15,8],[9,-9]]);car(1);break;
        case 'page':
          path([[-6,-7],[7,-7],[7,7],[-6,7],[-6,-7]]);path([[-2,-2],[4,-2]]);path([[-2,2],[4,2]]);break;
      }
      c.restore();
    }
  });
  const engraved=mat({map:atlas});
  for(const [i,[x,y,w,h,id]] of keys.entries()){
    const shape=rounded(x,y,w,h,7);
    cap(black,shape,50,13,.06,x,y);
    const surface=contour(shape,.934,.934,x,y);
    const uv=(a,b)=>[(128+256*(i%4)+238*(a-x)/w)/1024,
      1-(128+256*Math.floor(i/4)-238*(b-y)/h)/768];
    ring(engraved,[[surface,50.2]],uv);
    if(id==='volume'||id==='resume'){
      for(const dir of [-1,1]){
        const lip=rounded(x,y+dir*14,w*.87,3.6,1.7);
        cap(chrome,lip,54.3,5,.10,x,y+dir*14);
      }
    }
  }
  // Knurled rolling selectors below the two switch banks.
  for(const x of [-257,270]){
    const y=-43;
    cap(black,rounded(x,y,53,44,9),50,12,.09,x,y);
    cap(insetMetal,rounded(x,y,45,35,6),54,7,.08,x,y);
    cap(piano,rounded(x,y,43,31,6),56,5,.06,x,y);
    for(let i=-5;i<=5;i++) {
      const ry=y+i*2.45;
      cap(i%3===0?satin:insetMetal,rounded(x,ry,38,1.3,.6,2),
        57+3.5*Math.cos(i*.26),2,.08,x,ry);
    }
  }
  // Bake the cabin light bands into the metal's vertex colors so changing the
  // driver's view does not require new environment probes or extra render passes.
  function finishAlloy(geometry) {
    const vertex=geometry.attributes.position,normal=geometry.attributes.normal;
    const colors=new Float32Array(vertex.count*3);
    const color=new T.Color();
    for(let i=0;i<vertex.count;i++) {
      const x=vertex.getX(i),y=vertex.getY(i),nx=normal.getX(i),ny=normal.getY(i);
      const band=.0105*x+.019*y+ny*2.11+nx*.34;
      const reflection=bound(.74+.23*Math.sin(band*1.8)+.14*Math.sin(band*3.3)+.14*ny-.18*nx,.18,1);
      color.setRGB(reflection*.982,reflection*.997,reflection,T.SRGBColorSpace);
      color.toArray(colors,3*i);
    }
    geometry.setAttribute('color',new T.BufferAttribute(colors,3));
  }
  finishAlloy(letter);mesh(letter,chrome,wheel);
  for(const [m,b] of batches){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(b.p,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2));
    geometry.setIndex(b.ids);geometry.computeVertexNormals();
    if(m===chrome)finishAlloy(geometry);
    mesh(geometry,m,wheel);
  }
}
