// Reconstructed centre display. The inactive home page stays static through
// both conditions. No timing, reaction, map or speed data appears here.
export function mountDisplay({T,mat,image,panel,mesh,front,gradient,black,trim,shell,silver,shadow}){
  const screen=image(1280,666,(g,w,h)=>{
    const base=g.createLinearGradient(0,0,0,h);
    base.addColorStop(0,'#323b42');base.addColorStop(.18,'#1a2025');
    base.addColorStop(.6,'#11161a');base.addColorStop(1,'#0b0d10');
    g.fillStyle=base;g.fillRect(0,0,w,h);
    const ink='#e8eeef';
    function drawPath(d,stroke=ink,size=4){
      g.lineWidth=size;g.strokeStyle=stroke;g.lineJoin='round';g.lineCap='round';g.stroke(new Path2D(d));
    }
    function text(s,x,y,size=22,align='center',tone=ink){
      g.font='500 '+size+'px Arial, sans-serif';g.textAlign=align;g.fillStyle=tone;g.fillText(s,x,y);
    }
    function rect(x,y,w,h,r,c){g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();}
    function circle(x,y,r,c){g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fillStyle=c;g.fill();}
    text('Audio',221,53,23);text('Source',221,79,21);
    text('Audio Off',339,67,33,'left','#c7d2d7');text('11:12',1212,71,54,'right');
    drawPath('M964 49h29v17h-29z M997 53v9 M1020 71v-7m10 7V57m10 14V50m10 21V43',ink,4);
    rect(174,99,1035,2,1,'#7a838b');
    rect(28,119,101,78,15,'#303538');
    rect(28,212,101,78,15,'#282d32');
    drawPath('M59 156l20-18 20 18m-34-4v14h11v-8h7v8h10v-14 M96 254c0-19-18-17-34-17l10-10m-10 10 10 10');
    text('HOME',79,186,16); text('BACK',79,279,16);
    text('VOL',79,362,19);text('AUDIO',79,387,18);
    text('◀◀    ▶▶',79,555,17);text('TUNE',79,587,16);
    const labels=['All Apps','Navigation','Phone','FM','Bluetooth','Audio','Trip Computer','Settings'];
    const tints=['#c2b492','#b76e65','#8ca96b','#93aac2','#738fb0','#ad94bd','#af985d','#7b93b0'];
    const icons=[
      'M-27-27h12v12h-12z M-6-27H6v12H-6z M15-27h12v12H15z M-27-6h12V6h-12z M-6-6H6V6H-6z M15-6h12V6H15z M-27 15h12v12h-12z M-6 15H6v12H-6z M15 15h12v12H15z',
      'M0-34 25 27 0 14-25 27Z',
      'M-30-23l11-7 12 16-8 9q10 15 21 20l10-8 15 11-8 12q-44-3-53-53Z',
      'M0 30V0 M-12 30h24 M-13-17Q-24-3-13 9M13-17Q24-3 13 9 M-23-25Q-42-3-23 18M23-25Q42-3 23 18',
      'M-21-21 18 16 0 32V-32L18-16-21 21',
      'M-14 16v-37l38-8v37m-38 8a10 8 0 1 1-1-1m39-7a10 8 0 1 1-1-1',
      'M-24 29v-54h30v54m-36 0h43m-32-45h20v16h-20zM6 1q9 0 9 13t10 0v-27l-9-10',
      'M0-30v60M-30 0h60M-21-21l42 42M-21 21l42-42'
    ];
    for(let i=0;i<8;i++){
      let x=344+(i%4)*198,y=135+Math.floor(i/4)*187;
      const tile=g.createLinearGradient(x,y,x+130,y+169);
      tile.addColorStop(0,i<4?'#2e3439':'#40505e');tile.addColorStop(1,'#232932');
      rect(x,y,184,168,9,tile);rect(x+3,y+1,178,7,3,tints[i]);
      g.save();g.translate(x+92,y+68);
      circle(0,0,47,'#9aa9b04f');circle(0,0,44,'#27323c');drawPath(icons[i]);
      if(i===7){circle(0,0,23,ink);circle(0,0,13,'#29323c');}
      g.restore();text(labels[i],x+92,y+144,i===6?21:24);
    }
    drawPath('M1160 294l18 24-18 24','#a8b1b3',7);
    for(let i=0;i<3;i++)circle(704+i*24,519,i===0?6:4,i===0?ink:'#748081');
    rect(178,548,1044,2,1,'#646b70');
    ['Navigation','Phone','FM','Audio','Bluetooth','Settings'].forEach((s,i)=>{
      const x=203+i*173;circle(x,595,14,'#96a2a8');circle(x,595,10,'#202832');text(s,x+26,603,20,'left');
    });
    const light=g.createLinearGradient(0,0,150,h);
    light.addColorStop(0,'#e3f6ff32');light.addColorStop(.42,'#d2e2ee05');light.addColorStop(1,'#d6e3e700');
    g.fillStyle=light;g.fillRect(0,0,w,h);
  });
  const face=mat({map:screen});
  const opts={slope:.009,skew:-14,taper:5,dz:105,arch:1};
  panel(shadow,1556,992,448,26,11,2150,{slope:-.013,skew:12});
  panel(trim,1557,986,432,24,8,2120,{slope:-.009,skew:11});
  panel(black,1556,875,428,241,18,2118,opts);
  panel(silver,1554,873,424,236,17,2108,opts);
  panel(shell,1553,875,422,235,16,2102,opts);
  panel(face,1553,875,401,214,8,2092,opts);
  const knurl=gradient(['#a5aeb2','#fdfcf0','#555e65','#17181e','#abb5b7'],8,true);
  const rubber=mat({color:0x1c2023,roughness:.62},true);
  const satin=mat({color:0xd3d0c7,metalness:.39,roughness:.24},true);
  for(const [r,d,z,m] of [[22,10,2014,rubber],[18,18,2001,satin],[16,7,1988,rubber]]){
    const o=mesh(new T.CylinderGeometry(r*1.9,r*1.9,d,56),m);
    o.position.copy(front(1372,911,z));o.rotation.x=Math.PI/2;
  }
  const trimRing=mesh(new T.TorusGeometry(33,2.1,6,56),knurl);
  trimRing.position.copy(front(1372,911,1983));
}
