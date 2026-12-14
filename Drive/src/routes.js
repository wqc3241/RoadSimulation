// Right-handed map coordinates in metres. [s, x east, y up, z south].
// s follows the centre of the *travelled carriageway*, starting at zero.
// Side is -1 on driver's left, +1 right, 0 both. A landmark's offset is
// the positive distance to its near facade. Median spans the gap between
// the two sets of travel lanes. See GEOGRAPHY.md before editing stations.

// Survey substitutes: traced image x/y and authored relative elevation (m).
// Keep sparse control points in original units so changes are reviewable.
const grandRiver = [
  [126,149,0], [270,203.4,-.95], [413,257,-1.15], [474,280.5,-.65],
  [520,301.8,-.12], [560,321.7,.19], [605,339,.48], [686,371,.92],
  [774,401,1.15], [868,434,1.3], [981,477,1.04], [1095,519,1.53],
  [1207,561,1.92],
];

const us127 = [
  [211,551.94,0], [202,526,1.27], [190,506,2.83], [177,488,4.4],
  [164,472,5.54], [154.6,458,6.45], [147.1,438.5,6.91], [144.3,416,6.75],
  [144.9,373.1,6.0], [146,314,6.38], [146.5,280,6.48], [147,241,6.23],
  [147.6,215,4.14], [150,196.5,1.8], [155.2,175,.35], [163,152,.08],
  [169,128,.3], [171,107,.66], [171.3,79,.42], [171.6,54,.1],
];

// Parametrize by cumulative chord length, using a natural cubic spline to
// avoid a heading or curvature discontinuity at a control station.
function sample(knots, scale) {
  const p=knots.map(([u,v,h])=>[(u-knots[0][0])*scale,h,(v-knots[0][1])*scale]);
  const n=p.length;
  const chord=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  const d=p.slice(1).map((b,i)=>chord(p[i],b));
  const q=Array(n).fill(0), m=p.map(()=>[0,0,0]);
  for(let i=1;i<n-1;i++){
    const a=d[i-1], b=d[i], pivot=2*(a+b)-a*q[i-1];
    q[i]=b/pivot;
    for(let k=0;k<3;k++){
      const slopeChange=(p[i+1][k]-p[i][k])/b-(p[i][k]-p[i-1][k])/a;
      m[i][k]=(6*slopeChange-a*m[i-1][k])/pivot;
    }
  }
  for(let i=n-2;i>0;i--)
    for(let k=0;k<3;k++) m[i][k]-=q[i]*m[i+1][k];

  let s=0, previous=p[0];
  const points=[[0,...p[0]]];
  for(let i=0;i<n-1;i++){
    const steps=Math.ceil(d[i]/8);
    for(let j=1;j<=steps;j++){
      const b=j/steps, a=1-b;
      const v=p[i].map((v,k)=>a*v+b*p[i+1][k]+d[i]*d[i]/6*
        ((a*a*a-a)*m[i][k]+(b*b*b-b)*m[i+1][k]));
      s+=chord(previous,v);
      points.push([s,...v]);
      previous=v;
    }
  }
  return {points,length:s};
}

// 'overpass' crosses ABOVE the driver. 'underpass' and 'river' pass BELOW.
// angle is in radians from the road's right vector toward the forward vector.
// A side-only street terminates on the named side, not across the median.
const crossing=(s,name,type,angle=0,side=0,width=11)=>({s,name,type,angle,side,width});
const landmark=(s,name,side,offset,type)=>({s,name,side,offset,type});
// For exits s is the divergence point, for entries it is the merge point.
const ramp=(s,name,type,side,length,number='')=>({s,name,type,side,length,number});

export const routes=[
  {
    id:'urban', name:'Grand River Ave', subtitle:'East Lansing  ·  MSU',
    direction:'EB', speed:25, lanes:3, laneWidth:3.4, median:9.75, shoulder:.4,
    ...sample(grandRiver,1.55),
    crossings:[
      crossing(0,'N Harrison Rd','signal',.36,0,19),
      crossing(132,'Center St','street',.34,1,9),
      crossing(184,'Beal St','street',.39,0,10),
      crossing(279,'Rosewood Ave','street',.35,-1,8),
      crossing(366,'Hillcrest Ave','signal',.32,0,10),
      crossing(490,'Delta St','street',.39,0,11),
      crossing(693,'Michigan Ave','signal',-.76,1,17),
      crossing(729,'Evergreen Ave','street',.4,-1,10),
      crossing(853,'Abbot Rd','signal',.36,0,20),
      crossing(1114,'M.A.C. Ave','signal',.34,-1,12),
      crossing(1195,'Charles St','street',.02,-1,10),
      crossing(1338,'Division St','street',.36,-1,10),
      crossing(1485,'Bailey St','street',.37,-1,10),
      crossing(1604,'Farm Ln','signal',.04,1,15),
      crossing(1620,'Collingwood Dr','street',.35,-1,11),
    ],
    landmarks:[
      landmark(530,"Crunchy's",-1,35,'shop'),
      landmark(620,'Peoples Church',-1,43,'church'),
      landmark(762,'Graduate East Lansing',-1,34,'hotel'),
      landmark(790,'Landon Hall',1,118,'hall'),
      landmark(822,'Michigan State University',1,12,'gate'),
      landmark(875,'Alice B. Cowles House',1,194,'house'),
      landmark(948,'MSU Union',1,42,'hall'),
      landmark(1036,'Beaumont Tower',1,238,'tower'),
      landmark(1050,"Raising Cane's",-1,32,'shop'),
      landmark(1070,'Marriott East Lansing',-1,145,'hotel'),
      landmark(1140,'MSU Museum',1,235,'hall'),
      landmark(1152,'Buffalo Wild Wings',-1,106,'shop'),
      landmark(1360,'The Peanut Barrel',-1,35,'shop'),
      landmark(1472,'Eli and Edythe Broad Art Museum',1,20,'broad'),
      landmark(1547,'Five Guys',-1,32,'shop'),
    ],
    ramps:[],
  },
  {
    id:'freeway', name:'US-127', subtitle:'Lansing  ·  I-496 to M-43',
    direction:'NB', speed:65, lanes:2, laneWidth:3.66, median:6, shoulder:3,
    ...sample(us127,4.8),
    crossings:[
      crossing(480,'I-496 Ramp V','underpass',-.3,0,10),
      crossing(530,'Red Cedar River','river',.25,0,43),
      crossing(947,'E Kalamazoo St','underpass',.02,0,17),
      crossing(1231,'E Michigan Ave','underpass',.016,0,28),
      crossing(1355,'Vine St','underpass',.02,0,10),
      crossing(1530,'Sellers Ave','underpass',.02,0,12),
      crossing(1797,'E Saginaw St','overpass',.17,0,16),
      crossing(1919,'E Grand River Ave','overpass',-.03,0,17),
    ],
    landmarks:[
      landmark(1010,'Municipal Park',1,115,'park'),
      landmark(1175,'Hyatt House Lansing',1,130,'hotel'),
      landmark(1510,'Frandor Shopping Center',1,115,'mall'),
      landmark(1910,'Quality Inn University',1,125,'hotel'),
      landmark(2310,'Groesbeck Golf Course',-1,140,'park'),
    ],
    ramps:[
      ramp(227,'I-496 West','exit',-1,330,'8'),
      ramp(596,'Kalamazoo St / Michigan Ave','exit',1,292,'76'),
      ramp(766,'From I-496 East','entry',-1,275),
      ramp(1390,'Saginaw St / Grand River Ave','exit',1,337,'78'),
      ramp(2295,'From Grand River Ave','entry',1,302),
    ],
  },
];
