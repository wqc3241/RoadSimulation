import * as T from 'three';

function face(type,value){
  const electronic=type==='led',c=document.createElement('canvas');
  c.width=640;c.height=800;
  const g=c.getContext('2d');
  function panel(x,y,w,h,r,color){
    g.fillStyle=color;g.beginPath();g.roundRect(x,y,w,h,r);g.fill();
  }
  g.fillStyle='#edece4';g.fillRect(0,0,640,800);
  panel(15,15,610,770,35,'#151716');
  panel(31,31,578,738,22,'#faf9ed');
  g.textAlign='center';g.fillStyle='#161716';
  g.font='bold 128px Arial, sans-serif';
  g.fillText('SPEED',320,171,513);
  g.fillText('LIMIT',320,307,421);
  if(electronic){
    panel(47,343,546,404,14,'#101416');
    const digits=['1111110','0110000','1101101','1111001','0110011',
                  '1011011','1011111','1110000','1111111','1111011'];
    const segments=[[30,0,158,0],[190,29,190,142],[190,205,190,318],[30,348,158,348],[0,205,0,318],[0,29,0,142],[30,174,158,174]];
    String(value).split('').forEach((digit,i)=>{
      const x=97+i*254,y=371;
      for(const [j,[x1,y1,x2,y2]] of segments.entries()){
        const lit=digits[digit][j]==='1';
        g.strokeStyle=lit?'#ffbd35':'#242728';
        g.lineWidth=42;g.lineCap='square';
        g.shadowColor='#ff8b0c';g.shadowBlur=lit?16:0;
        g.beginPath();g.moveTo(x+x1,y+y1);g.lineTo(x+x2,y+y2);g.stroke();
        g.shadowBlur=0;
      }
    });
    g.fillStyle='#30221155';
    for(let y=350;y<745;y+=8)g.fillRect(48,y,544,1.7);
  }else{
    g.fillStyle='#101313';g.font='bold 506px Arial, sans-serif';
    g.fillText(String(value),320,723,500);
  }
  for(const y of [49,755]){g.fillStyle='#999c96';g.beginPath();g.arc(320,y,5,0,Math.PI*2);g.fill();}
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=12;map.userData.studyPanel=true;
  return new T.MeshBasicMaterial({map});
}

export function addSigns({scene,at,yaw,route,signs}){
  const urban=route.id==='urban',w=urban?1.15:1.55,h=1.25*w;
  const x=route.laneWidth*route.lanes/2+route.shoulder+(urban?1.23:1.45);
  const panels=signs.map(({s,limit,type,previous})=>{
    const g=new T.Group();
    g.position.copy(at(s,x));g.rotation.y=yaw(s)-.1;
    const top=2.08+h/2;
    function part(W,H,D,X,Y,Z,color){
      const o=new T.Mesh(new T.BoxGeometry(W,H,D),new T.MeshLambertMaterial({color}));
      o.position.set(X,Y,Z);o.castShadow=true;g.add(o);
    }
    part(.093,top+.81,.094,0,(top+.78)/2,-.18,0xa0a29c);
    part(.043,2.14,.02,0,1,-.124,0x777b79);
    part(w+.019,h+.019,type==='led'?.18:.044,0,top,-.104,0x454949);
    const o=new T.Mesh(new T.PlaneGeometry(w,h),face(type,limit));
    o.position.set(0,top,0);g.add(o);g.visible=false;scene.add(g);
    let before;
    if(previous!==undefined){
      before=new T.Mesh(o.geometry,face('led',previous));
      before.position.copy(o.position);
      g.add(before);
    }
    return {g,o,before};
  });
  // Present the whole face on the same geometrical rule for both treatments.
  return s=>panels.forEach(({g,o,before},i)=>{
    const sign=signs[i];
    g.visible=(sign.practice||s>=(sign.prior??sign.onset))&&s<sign.s+242;
    o.visible=(!before&&sign.practice)||s>=sign.onset;
    if(before)before.visible=!o.visible;
  });
}
