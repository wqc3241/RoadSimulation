// US left-hand-drive Touring. Coordinates are in the driver's projected
// instrument-panel space. All parts use the cockpit's material/mesh batches.
export function mountConsole({mat,image,panel,strip,front,surface,gradient,
  basic,black,trim,shell,gunmetal,bright,silver,shadow,clamp}) {
  const pi=Math.PI,tau=2*pi;
  const axis=x=>1100-.019*(x-960)-.0000052*(x-960)**2;
  const at=y=>x=>axis(x)+y;
  const slope=x=>-.019-.0000104*(x-960);
  const dark=basic(0x08090a);
  const lacquer=gradient(['#53595b','#202528','#111416','#0b0e10','#111416','#191b1b','#080a0b'],3);
  const satin=gradient(['#343534','#777d7f','#e8e9e3','#c7caca','#85898c','#505657','#17191a'],5,true);
  const undercut=gradient(['#050607','#07080a','#0c0e0e','#191b1c','#212427','#25282b'],6);

  // The lower moulding is recessed beneath a thin brightwork return.
  strip(undercut,350,2430,at(42),at(90),2036,2010,5,3);
  strip(black,348,2430,at(-55),at(55),2036,2033,6,3);
  strip(lacquer,350,2428,at(-49),at(49),2031,2028,4,4);
  for(const side of [-1,1]) {
    const line=side*44;
    strip(satin,354,2424,at(line-2.55),at(line+2.55),2008,2004,4,2);
    strip(trim,356,2422,at(line-1.05),at(line+.21),2001,1999,4);
    strip(shadow,355,2423,at(side*49-1),at(side*49+1),2006);
  }
  strip(shadow,358,2420,at(-39),at(39),2022);
  // Air vanes are set back from the chrome mesh. Their reflected edges
  // appear intermittently through the perforations at oblique angles.
  for(let i=-3;i<=3;i++) {
    const y=i*10.5;
    strip(gunmetal,361,2417,at(y-1.3),at(y+1.3),2017,2013,4);
  }
  for(const x of [358,2420]) {
    panel(shell,x,axis(x),17,105,6,1995,{skew:x===358?15:-13});
    panel(satin,x,axis(x),3,89,1.5,1988,{skew:x===358?14:-12});
  }

  // The honeycomb is open geometry with actual inner walls. The angular
  // texture bakes six different lip reflections, not black dots on a plane.
  const lip=mat({map:image(768,96,(c,w,h)=>{
    const edge=['#6e7479','#454c50','#242a2d','#303638','#474b4d','#7a8084'];
    for(let i=0;i<6;i++){
      const g=c.createLinearGradient(0,0,0,h);
      for(const [t,col] of [[0,'#1a1e21'],[.25,edge[i]],[.51,edge[i]],[.92,'#141618'],[1,'#0b0d0f']])
        g.addColorStop(t,col);
      c.fillStyle=g;c.fillRect(128*i,0,128,h);
    }
  })});
  const cavity=gradient(['#0b0d0e','#141719','#080a0c','#050708'],1);
  const size=6.03, pitch=Math.sqrt(3)*size;
  const hex=Array.from({length:7},(_,i)=>[Math.cos(pi*(i-1.5)/3),Math.sin(pi*(i-1.5)/3)]);
  for(let row=-4;row<=4;row++) {
    const Y=row*size*1.5;
    for(let x=358+pitch*.5*(1+Math.abs(row%2));x<2420;x+=pitch) {
      if(x>627&&x<1277)continue;
      const ring=(outer,inner,depth,back,m)=>surface(m,6,1,(u,v)=>{
        const [tx,ty]=hex[Math.round(6*u)],r=outer+v*(inner-outer);
        const X=clamp(x+r*tx+v*(back-depth)*.092,359,2419);
        const y=clamp(Y+r*ty+v*(back-depth)*.12,-38.8,38.8);
        return front(X,axis(X)+y,depth+(back-depth)*v);
      });
      ring(size+.022,size-.91,1994,1996,lip);
      ring(size-.91,size-1.37,1996,2009,cavity);
    }
  }
  for(const i of [-1,1]){
    strip(lacquer,358,2422,at(i*39-1.76),at(i*39+1.76),1989);
    strip(silver,358,2422,at(i*40-.54),at(i*40+.54),1987,1986,3);
  }

  // Four protruding directional tabs with plated caps and grip fluting.
  for(const x of [505,1405,1698,2310]) {
    const y=axis(x),angle=slope(x),k={slope:angle,skew:1.1};
    panel(shadow,x+1,y+2,56,27,11,1984,k);
    panel(gunmetal,x,y,49,22,9,1980,k);
    panel(trim,x-2,y,43,18,7,1974,k);
    panel(black,x-3,y+2,37,14,4,1962,k);
    panel(satin,x-4,y-1.3,40,12.3,4,1948,k);
    panel(shadow,x-4,y+.6,34,6.2,2.2,1942,k);
    panel(bright,x-4,y-2.2,33,2.3,1,1937,k);
    for(let j=-5;j<=5;j++)
      panel(trim,x-4+j*2.6,y+.93+j*angle*2.6,.92,4.35,.3,1935,k);
  }

  const cx=1550,hy=axis(cx);
  for(const [m,w,h,d] of [[shadow,72,79,1980],[trim,69,76,1974],[shell,65,73,1968],
    [dark,57,46,1961],[black,54,42,1956],[lacquer,50,37,1949]])
    panel(m,cx,hy,w,h,7,d,{slope:slope(cx),taper:4.5,skew:-.8});
  const hazard=image(200,168,c=>{
    c.lineJoin='round';
    for(const [w,col] of [[23,'#271010'],[15,'#8a2e28'],[9,'#f0695b']]){
      c.strokeStyle=col;c.lineWidth=w;c.beginPath();
      c.moveTo(100,17);c.lineTo(184,152);c.lineTo(16,152);c.closePath();c.stroke();
    }
  });
  panel(mat({map:hazard,transparent:true,depthWrite:false}),cx,hy-1,23,19,0,1942,{slope:slope(cx)});

  const bezel={taper:18,skew:-2,slope:-.014,arch:2};
  for(const [m,y,w,h,r,d] of [[shadow,1254,456,211,31,2021],[gunmetal,1252,449,207,28,2016],
    [trim,1250,445,196,25,2009],[shell,1249,439,193,23,2003],[black,1247,432,183,22,1999],
    [lacquer,1245,428,180,22,1996]])panel(m,cx,y,w,h,r,d,bezel);
  panel(satin,cx,1159,405,3.2,1,1993,bezel);
  panel(dark,cx,1290,405,4,1.2,1988,bezel);
  panel(satin,cx,1331,393,2.4,1.1,1981,bezel);

  // Dual-zone readouts and pilot lights sit behind a common smoked lens.
  const data=image(1360,128,(c,w,h)=>{
    const grad=c.createLinearGradient(0,0,0,h);
    grad.addColorStop(0,'#080a0b');grad.addColorStop(.42,'#171d20');grad.addColorStop(1,'#080a0b');
    c.fillStyle=grad;c.fillRect(0,0,w,h);
    c.textAlign='center';c.textBaseline='middle';
    c.font='500 77px Arial, sans-serif';c.fillStyle='#dce7e6';
    c.fillText('70°',173,64);c.fillText('70°',1187,64);
    c.font='600 38px Arial, sans-serif';
    c.fillStyle='#d8e4e2';c.fillText('A/C',443,63);c.fillText('AUTO',881,63);
    for(let i=0;i<7;i++) {
      c.fillStyle=i<3?'#d7e3e2':'#394145';
      c.fillRect(560+i*27,88-6*i,18,8+i*6);
    }
    c.fillStyle='#8ac79f';c.fillRect(479,47,22,8);
  });
  panel(mat({map:data}),cx,1177,385,27,5,1987,{slope:-.014});
  const face=image(1200,400,c=>{
    for(let i=0;i<3;i++) {
      c.save();c.translate(200+i*400,200);
      const g=c.createRadialGradient(-40,-70,5,0,0,202);
      for(const [t,color] of [[0,'#2b3033'],[.49,'#1e2226'],[.91,'#101316'],[.94,'#1c2023'],[.98,'#070809'],[1,'#080a0b']])g.addColorStop(t,color);
      c.fillStyle=g;c.beginPath();c.arc(0,0,199,0,tau);c.fill();
      c.fillStyle='#e1e6e8';c.textAlign='center';c.textBaseline='middle';
      c.font='600 63px Arial, sans-serif';
      if(i!==1) {
        c.fillText(i===0?'AUTO':'SYNC',0,10);
        c.shadowColor='#7dc698';c.shadowBlur=9;c.fillStyle='#a5d8ac';
        c.fillRect(-32,-82,64,11);
      }else{
        c.fillStyle='#e5e9e9';c.beginPath();c.arc(0,-37,10,0,tau);c.fill();
        for(let j=0;j<4;j++) {
          c.save();c.translate(0,-37);c.rotate(j*pi/2);
          c.beginPath();c.moveTo(-2,-14);c.bezierCurveTo(-58,-67,14,-98,18,-61);
          c.bezierCurveTo(22,-39,7,-33,3,-14);c.fill();c.restore();
        }
        c.font='600 54px Arial, sans-serif';c.fillText('ON/OFF',0,75);
      }
      c.restore();
    }
  });
  const dial=mat({map:face,alphaTest:.48});
  // Cylindrical diamond-cut rings. Radial highlights vary with azimuth.
  const chrome=mat({map:image(1536,128,(c,w,h)=>{
    for(let i=0;i<w;i++) {
      const a=i*tau/w;
      const reflect=.37+.14*Math.cos(2*a+.3)+.22*Math.cos(5*a-.8)+.13*Math.sin(11*a+.7);
      const g=c.createLinearGradient(0,0,0,h);
      for(const [y,level] of [[0,.1],[.1,.63],[.24,.94],[.37,.24],[.58,.56],[.76,.93],[.88,.44],[1,.09]]){
        const v=clamp(Math.round(148*reflect+153*level),16,245);
        g.addColorStop(y,'rgb('+v+','+(v+3)+','+(v+5)+')');
      }
      c.fillStyle=g;c.fillRect(i,0,1,h);
    }
    for(const direction of [1,-1])for(let j=-5;j<102;j++) {
      c.beginPath();c.moveTo(j*16,24);c.lineTo(j*16+direction*46,98);
      c.strokeStyle='rgba(22,24,26,.51)';c.lineWidth=4;c.stroke();
      c.strokeStyle='rgba(251,253,255,.51)';c.lineWidth=1.5;c.stroke();
    }
  })});
  const cool=basic(0x70abc8),hot=basic(0xc85142);
  for(const [i,x] of [1410,1550,1690].entries()) {
    const y=1230-(x-cx)*.014;
    const ring=(m,outer,inner,z0,z1,from=0,to=tau,flutes=0)=>{
      surface(m,flutes?flutes*3:88,flutes?6:2,(u,v)=>{
        const a=from+u*(to-from);
        const r=outer+(inner-outer)*v+(flutes?.47*Math.cos(tau*u*flutes)*Math.sin(pi*v):0);
        return front(x+Math.cos(a)*r*.983-v*.48,y+Math.sin(a)*r+1.55*(1-v),z0+(z1-z0)*v);
      });
    };
    ring(shadow,47.3,32,1982,1978);
    ring(trim,44.6,36.5,1976,1971);
    if(i!==1) {
      ring(cool,44,42.2,1970,1969,pi*.92,pi*1.36);
      ring(hot,44,42.2,1970,1969,pi*1.64,pi*2.08);
    }
    ring(shadow,41.7,30.9,1968,1966);
    ring(chrome,40.2,33.5,1964,1936,0,tau,96);
    ring(trim,33.8,29.7,1934,1930);
    ring(satin,32.4,31.1,1928,1926);
    panel(dial,x-.47,y,62.3,63.7,0,1923,{crop:[i/3,0,1/3,1]});
  }

  // Separate moulded keys with an etched pictogram strip below the dials.
  const keys=image(1536,128,(c,w,h)=>{
    c.fillStyle='#0b0d0f';c.fillRect(0,0,w,h);
    const labels=['MODE','A/C','','','','MAX'];
    for(let i=0;i<labels.length;i++){
      c.save();c.translate(128+i*256,64);
      const edge=c.createLinearGradient(0,-61,0,61);
      for(const [t,col] of [[0,'#55595b'],[.09,'#292d31'],[.79,'#1a1d20'],[.94,'#15181b'],[1,'#34383c']])edge.addColorStop(t,col);
      c.fillStyle=edge;c.beginPath();c.roundRect(-125,-60,250,120,13);c.fill();
      c.fillStyle='#d7e0e2';c.textAlign='center';c.textBaseline='middle';
      c.font='600 40px Arial, sans-serif';c.fillText(labels[i],0,4);
      c.strokeStyle='#dfebeb';c.lineWidth=5;c.lineCap='round';c.lineJoin='round';
      if(i===2){
        c.beginPath();c.moveTo(-59,20);c.lineTo(-59,-6);c.lineTo(-29,-31);c.lineTo(22,-31);
        c.lineTo(44,-8);c.lineTo(62,-3);c.lineTo(62,21);c.closePath();c.stroke();
        c.beginPath();c.arc(0,-2,15,.65*pi,pi*2.3);c.stroke();
        c.beginPath();c.moveTo(18,0);c.lineTo(10,11);c.lineTo(24,13);c.stroke();
      }
      if(i===3||i===4) {
        c.beginPath();
        if(i===3){c.moveTo(-40,31);c.lineTo(-61,-21);c.quadraticCurveTo(0,-49,61,-21);c.lineTo(40,31);c.quadraticCurveTo(0,20,-40,31);}
        else c.rect(-57,-31,114,62);
        c.stroke();
        for(const x of [-22,0,22]) {
          c.beginPath();c.moveTo(x,19);c.bezierCurveTo(x+12,2,x-8,0,x,-17);c.lineTo(x-7,-10);
          c.moveTo(x,-17);c.lineTo(x+6,-10);c.stroke();
        }
      }
      if(i===1){c.fillStyle='#85c397';c.fillRect(-20,-44,40,6);}
      c.restore();
    }
  });
  panel(mat({map:keys}),cx,1310,386,32,6,1978,{slope:-.014,taper:4});
}
