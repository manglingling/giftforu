import * as T from './three.module.min.js';

export function buildCandy({model:island,scene,cached,group,mesh,prism,cylinder,reducedMotion},track){
  const TAU=Math.PI*2;
  const palette={cream:'#ffdfa9',snow:'#ffe8d7',cocoa:'#563047',dark:'#3c223d',cake:'#a96350',
   pink:'#d76992',berry:'#bd476f',mint:'#77cdb0',teal:'#3e897f',lilac:'#a58aca',gold:'#eab474'};
  const materials=new Map();
  const mat=(color,gloss=0)=>{
   const key=color+':'+gloss;
   if(!materials.has(key)) materials.set(key,new T.MeshStandardMaterial({color,roughness:.78-gloss,flatShading:true}));
   return materials.get(key);
  };
  function box(parent,x,y,z,w,h,d,color){
   const model=mesh(parent,cached('box',()=>new T.BoxGeometry(1,1,1)),color,x,y,z);
   model.scale.set(w,h,d);
   return model;
  }
  function ell(parent,x,y,z,rx,ry,rz,color,detail=1,shadow=true){
   const model=mesh(parent,cached('ball:'+detail,()=>new T.IcosahedronGeometry(1,detail)),color,x,y,z,shadow);
   model.scale.set(rx,ry,rz);return model;
  }
  function polygon(points){
   const path=new T.Shape();points.forEach(([x,z],i)=>i?path.lineTo(x,-z):path.moveTo(x,-z));path.closePath();return path;
  }
  function extrude(shape,h,bevel=0){
   return new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,curveSegments:4}).rotateX(-Math.PI/2);
  }
  function pillow(parent,x,y,z,w,h,d,color){
   const a=w/2,b=d/2,r=Math.min(a,b)*.46;
   const geo=cached(['pillow',w,h,d].join(),()=>{
    const form=new T.Shape();
    form.moveTo(-a+r,-b);form.lineTo(a-r,-b);form.quadraticCurveTo(a,-b,a,-b+r);
    form.lineTo(a,b-r);form.quadraticCurveTo(a,b,a-r,b);form.lineTo(-a+r,b);
    form.quadraticCurveTo(-a,b,-a,b-r);form.lineTo(-a,-b+r);form.quadraticCurveTo(-a,-b,-a+r,-b);
    return extrude(form,h,.062);
   });
   return mesh(parent,geo,color,x,y,z);
  }
  function loop(parent,x,y,z,r,t,color){
   return mesh(parent,cached(['torus',r,t].join(),()=>new T.TorusGeometry(r,t,5,32)),color,x,y,z,false);
  }
  function star(parent,x,y,z,r,color){
   const points=Array.from({length:10},(_,i)=>[Math.cos(i*TAU/10)*(i%2?r*.45:r),Math.sin(i*TAU/10)*(i%2?r*.45:r)]);
   return mesh(parent,cached(['star',r].join(),()=>extrude(polygon(points),.044,.013)),color,x,y,z);
  }
  function loaf(parent,x,y,z,size=1,colors=[palette.snow,palette.pink,palette.snow]){
   const stack=group(parent,x,y,z);stack.scale.setScalar(size);
   colors.forEach((color,i)=>{
    const item=pillow(stack,i%2?.07:-.05,i*.31,0,1.18-i*.14,.19,.83-i*.03,color);
    item.rotation.y=[.13,-.10,.19][i%3];
   });
   return stack;
  }
  function cookie(parent,x,y,z,r=.5,lean=.0){
   const c=group(parent,x,y,z);c.rotation.x=lean;
   cylinder(c,0,.065,0,r*.99,r,.13,'#ad6847',13);
   cylinder(c,0,.14,0,r*.94,r*.98,.075,'#e2a968',13);
   for(const [cx,cz] of [[.25,.24],[-.45,.25],[.16,-.48],[.51,-.18],[-.34,-.28],[-.05,.04]]){
    ell(c,cx*r,.185,cz*r,.088*r+.017,.026,.077*r+.013,palette.cocoa,0);
   }
   return c;
  }
  function spiral(parent,x,y,z,r,color,twist=.0){
   const pole=group(parent,x,y,z);pole.rotation.y=twist;
   const wandHeight=r*2.45;
   cylinder(pole,0,wandHeight*.5,0,r*.073,r*.084,wandHeight,palette.cream,8);
   const hub=group(pole,0,wandHeight+r*.44,0);
   cylinder(hub,0,0,0,r,r,.22*r,color,22).rotation.x=Math.PI/2;
   cylinder(hub,0,0,.11*r,r*.94,r*.97,.08*r,'#fff0d4',22).rotation.x=Math.PI/2;
   const points=Array.from({length:76},(_,i)=>{
    const t=i/75, a=.4+t*TAU*2.47, radius=r*(.056+.79*t);
    return new T.Vector3(Math.cos(a)*radius,Math.sin(a)*radius,.166*r);
   });
   const ribbon=new T.TubeGeometry(new T.CatmullRomCurve3(points),84,.076*r,6,false);
   mesh(hub,ribbon,color,0,0,0);
   return pole;
  }
  function candy(parent,x,y,z,size,color,angle=0){
   const sweet=group(parent,x,y,z);sweet.scale.setScalar(size);sweet.rotation.y=angle;
   ell(sweet,0,.15,0,.30,.165,.20,color,1);
   box(sweet,0,.304,0,.19,.026,.16,'#ffe4d4');
   for(const s of [-1,1]){
    cylinder(sweet,s*.32,.145,0,.052,.052,.13,palette.cream,7).rotation.z=Math.PI/2;
    const ends=cylinder(sweet,s*.44,.153,0,.16,.059,.22,color,6);
    ends.rotation.z=-s*Math.PI/2;
   }
   return sweet;
  }
  function gum(parent,x,y,z,size,color){
   const g=group(parent,x,y,z);g.scale.setScalar(size);
   cylinder(g,0,.062,0,.17,.21,.124,color,9);
   ell(g,0,.151,0,.18,.132,.177,color,1);
   ell(g,-.05,.252,.03,.029,.017,.029,palette.snow,0);
   return g;
  }
  function wafer(parent,x,y,z,size=1,angle=.1){
   const stack=group(parent,x,y,z);stack.scale.setScalar(size);stack.rotation.y=angle;
   for(let i=0;i<4;i++)prism(stack,0,i*.105,0,1.05-i*.026,.095,.66,.065,i%2?'#b97951':'#e4b373');
   const height=.435;
   for(let i=-3;i<=3;i++)box(stack,i*.128,height,0,.025,.017,.57,'#c38a55');
   for(let i=-2;i<=2;i++)box(stack,0,height,i*.11,.86,.017,.023,'#c38a55');
   return stack;
  }
  const {cream,snow,cocoa,dark,cake,pink,berry,mint,teal,lilac,gold}=palette;
  prism(island,0,-.49,0,16.92,.30,12.60,.93,pink);
  prism(island,0,-.76,0,17.04,.21,12.72,1.02,cream);
  prism(island,0,-1.01,0,16.90,.25,12.60,.95,cake);
  prism(island,0,-1.20,0,16.52,.13,12.24,1.07,pink);
  prism(island,0,-1.58,0,16.32,.32,12.06,1.03,cocoa);
  function rockHull(parent,w,d,top,color){
   const points=[],indices=[];
   const factors=[1,.82,.56,.31];
   for(let j=0;j<4;j++) for(let i=0;i<14;i++){
    const a=i*TAU/14;
    const roundDiff=1+(Math.sin(i*5.4+j*3.1)*.044);
    points.push(w*.5*Math.cos(a)*factors[j]*roundDiff,top-j*.33-Math.sin(i*5+j)*.19,d*.5*Math.sin(a)*factors[j]*roundDiff);
    if(j<3){
     const n=(i+1)%14,a0=i+j*14,b0=n+j*14;
     indices.push(a0,b0,a0+14,b0,b0+14,a0+14);
    }
   }
   const geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));geometry.setIndex(indices);geometry.computeVertexNormals();
   const material=mat(color).clone();material.side=T.DoubleSide;
   mesh(parent,geometry,material,0,0,0);
  }
  rockHull(island,16.25,11.93,-1.51,dark);
  for(let i=-6;i<=6;i++){
   prism(island,i*1.12,-1.56,5.99,.73,.22,.085,.037,i%2?'#754052':'#6a3b50');
   star(island,i*1.12,-.718,6.37,.09,cream).rotation.x=-Math.PI/2;
  }
  for(const side of [-1,1])for(let i=-4;i<=4;i++){
   prism(island,side*8.12,-1.53,1.2*i,.078,.21,.74,.028,'#754052');
  }
  const stream=z=>.36+.64*Math.sin(z*.63+.6)+.26*Math.sin(z*1.26+.9);
  const riverWidth=z=>.94+.14*Math.cos(z*.70);
  const left=z=>stream(z)-riverWidth(z)*.5;
  const right=z=>stream(z)+riverWidth(z)*.5;
  const steps=Array.from({length:34},(_,i)=>-6.19+i*12.38/33);
  const west=[[-7.48,-6.19],...steps.map(z=>[left(z),z]),[-7.48,6.19],[-8.32,5.28],[-8.32,-5.27]];
  const east=[[7.48,-6.19],[8.32,-5.27],[8.32,5.28],[7.48,6.19],...steps.slice().reverse().map(z=>[right(z),z])];
  for(const points of [west,east])mesh(island,extrude(polygon(points),.19), '#dbae96',0,-.195,0);
  const liquid=mat('#da6f98',.43);
  const rippleMesh=new T.BufferGeometry();
  const v=[],idx=[];
  steps.forEach((z,i)=>{
   v.push(left(z)-.03,-.112,z,right(z)+.03,-.112,z);
   if(i){const n=i*2;idx.push(n-2,n,n-1,n-1,n,n+1);}
  });
  rippleMesh.setAttribute('position',new T.Float32BufferAttribute(v,3));rippleMesh.setIndex(idx);rippleMesh.computeVertexNormals();
  mesh(island,rippleMesh,liquid,0,0,0,false);
  for(const bank of [left,right]){
   const points=steps.map(z=>new T.Vector3(bank(z),-.013,z));
   mesh(island,new T.TubeGeometry(new T.CatmullRomCurve3(points),45,.045,5,false),palette.cream,0,0,0,false);
  }
  const ripples=[];
  for(let i=0;i<36;i++){
   const z=-6.05+((i*1.139)%12.1),x=stream(z)+((i%5)-2)*.115;
   const ripple=mesh(island,new T.CapsuleGeometry(.013+(i%3)*.005,.11+(i%4)*.04,2,6),mat(i%3?'#f8adc4':'#a64170',.4),x,-.098,z,false);
   ripple.rotation.x=Math.PI/2;
   ripples.push(ripple);
  }
  for(const x of [-7.3,-6.3,-5.3,-4.3,-3.3,-2.3,-1.3,1.8,2.8,3.8,4.8,5.8,6.8,7.8]){
   for(let z=-5;z<=5;z++){
    const outside=x<left(z)-.45||x>right(z)+.44;
    if(outside&&!(Math.abs(x)>7.3&&Math.abs(z)>=5))
     prism(island,x,-.012,z-.25,.91,.024,.91,.036,((Math.round(x)+z)%3===0)?'#dfb3a6':'#d5a397');
   }
  }
  const waterfallCurve=new T.CatmullRomCurve3([new T.Vector3(stream(6.17),-.107,6.17),new T.Vector3(stream(6.17)+.03,-.34,6.47),new T.Vector3(stream(6.17)+.15,-1.02,6.55),new T.Vector3(stream(6.17)+.25,-2.45,6.62),new T.Vector3(stream(6.17)+.20,-3.46,6.67)]);
  const spillV=[],spillI=[];
  for(let i=0;i<=24;i++){
   const t=i/24,p=waterfallCurve.getPoint(t),w=.45*(1-.41*t);
   spillV.push(p.x-w,p.y,p.z,p.x+w,p.y,p.z);
   if(i){const n=i*2;spillI.push(n-2,n-1,n,n,n-1,n+1);}
  }
  const spill=new T.BufferGeometry();
  spill.setAttribute('position',new T.Float32BufferAttribute(spillV,3));spill.setIndex(spillI);spill.computeVertexNormals();
  const syrup=new T.MeshStandardMaterial({color:'#d76491',roughness:.35,side:T.DoubleSide,transparent:true,opacity:.88});
  mesh(island,spill,syrup,0,0,0,false);
  const spillStreaks=[];
  if(!reducedMotion) {
   const streakGeometry=new T.CapsuleGeometry(.016,.18,2,6);
   const streakMaterial=new T.MeshBasicMaterial({color:'#ffc6d9',transparent:true,opacity:.75,depthWrite:false});
   for(let i=0;i<10;i++) spillStreaks.push(mesh(island,streakGeometry,streakMaterial,0,0,0,false));
  }
  for(const side of [-1,1]){
   const curve=new T.CatmullRomCurve3(Array.from({length:18},(_,i)=>{
    const t=i/17,p=waterfallCurve.getPoint(t);
    return new T.Vector3(p.x+side*.35*(1-.39*t),p.y,p.z+.016);
   }));
   mesh(island,new T.TubeGeometry(curve,25,.023,5,false),'#f3a5c3',0,0,0,false);
  }
  function bridge(z,rise){
   const x=stream(z);
   prism(island,x,rise-.10,z,2.35,.135,1.22,.13,cake);
   for(const side of [-1,1]){
    box(island,x,rise+.03,z+side*.581,2.40,.13,.071,cream);
    for(const dx of [-1.06,-.76,.74,1.06]){
     cylinder(island,x+dx,rise+.125,z+side*.579,.032,.046,.25,pink,7);
     ell(island,x+dx,rise+.26,z+side*.585,.068,.056,.068,cream,0);
    }
   }
   for(const dx of [-.78,.78])if(Math.abs(x+dx-stream(z))>riverWidth(z)/2+.08)
    prism(island,x+dx,.02,z,.23,rise-.09,.80,.040,cocoa);
  }
  for(const row of [2,-3]) bridge(track.find(tile=>tile.row===row).z,.49+.124);

  const tileColors={
    ruby:['#e6a4bb','#ac567d','#a94873'], gold:['#edbe87','#ae744e','#cb734c'],
    blue:['#a7ddc0','#498e82','#58ad96'], violet:['#cfb8e8','#846da7','#9464aa'],
    start:['#aaddcb','#3f8b81','#3e897f']
  };
  function tile({x,z,rise,kind}){
   const [top,side,accent]=tileColors[kind];
   const base=group(island,x,.147+rise,z);
   const aboveSyrup=Math.abs(x-stream(z))<riverWidth(z)/2+.33;
   if(rise>0&&!aboveSyrup)prism(base,0,-rise-.10,0,1.025,rise+.10,1.025,.12,cocoa);
   prism(base,0,-.045,0,1.048,.277,1.048,.121,side);
   prism(base,0,.229,0,1.005,.031,1.005,.135,cream);
   prism(base,0,.261,0,.937,.059,.937,.121,top);
   const bit=group(base,0,.327,0);
   if(kind==='ruby')candy(bit,0,0,0,.64,accent,.4);
   if(kind==='gold')cookie(bit,0,0,0,.244);
   if(kind==='blue'){gum(bit,-.105,.02,0,1.06,teal);gum(bit,.13,.012,-.10,.62,'#fae3a9');}
   if(kind==='violet')loaf(bit,0,.045,0,.45,[snow,lilac]);
   if(kind==='start'){cylinder(bit,0,.063,0,.25,.30,.116,teal);star(bit,0,.145,0,.236,cream);}
  }

  function cottonCandy(parent,x,y,z,size,color,shade,lean){
   const tuft=group(parent,x,y,z);tuft.rotation.z=lean;tuft.scale.setScalar(size);
   cylinder(tuft,0,.53,0,.038,.054,1.06,'#fff0c6',8);
   for(const [px,py,pz,rx,ry,rz,tone] of [
    [0,1.14,0,.49,.52,.37,color],[-.31,1.14,.07,.28,.31,.28,color],
    [.27,1.25,.02,.28,.34,.29,shade],[.04,1.54,-.035,.35,.31,.33,color],
    [.03,.98,.26,.30,.23,.21,shade],[-.13,1.40,.20,.28,.27,.22,shade]
   ])ell(tuft,px,py,pz,rx,ry,rz,tone,1);
  }
  function donut(parent,x,y,z,size,icing,angle=0){
   const pastry=group(parent,x,y,z);pastry.scale.setScalar(size);pastry.rotation.y=angle;
   const base=loop(pastry,0,.14,0,.32,.147,'#b77949');
   base.rotation.x=-Math.PI/2;base.castShadow=true;
   const glaze=loop(pastry,0,.215,0,.32,.117,icing);
   glaze.rotation.x=-Math.PI/2;glaze.castShadow=true;
   for(let i=0;i<7;i++){
    const theta=i*TAU/7;
    const bit=box(pastry,Math.cos(theta)*.32,.327,Math.sin(theta)*.32,.081,.028,.024,[snow,lilac,mint][i%3]);
    bit.rotation.y=-theta+.37;
   }
  }
  function lantern(parent,x,y,z,color){
   const g=group(parent,x,y,z);
   cylinder(g,0,.42,0,.036,.065,.84,cocoa,8);
   cylinder(g,0,.05,0,.11,.13,.10,cream,8);
   ell(g,0,.84,0,.17,.18,.167,color,1);
   cylinder(g,0,1.02,0,.09,.11,.065,cocoa,8);
  }
  function booth(x,z,band){
   const g=group(island,x,.07,z);
   prism(g,0,0,0,2.37,.18,1.35,.13,cocoa);
   prism(g,0,.19,.04,2.24,.47,1.15,.15,band);
   prism(g,0,.66,.08,2.37,.095,1.26,.10,cream);
   for(const pole of [-1,1]){
    box(g,pole*.98,1.19,.58,.10,1.06,.11,cream);
    box(g,pole*.99,1.20,-.49,.105,1.11,.11,cake);
   }
   for(let i=0;i<7;i++){
    const b=box(g,(i-3)*.317,1.847,-.03,.323,.105,1.36,i%2?snow:band);
    b.rotation.x=.235;
    ell(g,(i-3)*.317,1.672,.66,.163,.138,.101,i%2?snow:band,1);
   }
   for(const [px,tone] of [[-.68,lilac],[0,mint],[.63,pink]])gum(g,px,.76,.32,.91,tone);
   const face=group(g,0,.42,.645);
   star(face,0,0,0,.17,cream).rotation.x=Math.PI/2;
   return g;
  }
  function gumballMachine(x,z){
   const g=group(island,x,.064,z);
   prism(g,0,0,0,1.55,.14,1.37,.188,cream);
   cylinder(g,0,.29,0,.50,.65,.38,berry,12);
   cylinder(g,0,.52,0,.58,.55,.09,gold,12);
   ell(g,0,1.18,0,.755,.775,.728,new T.MeshStandardMaterial({color:'#e4c9f2',transparent:true,opacity:.20,roughness:.25,flatShading:true,depthWrite:false}),2,false);
   for(let i=0;i<27;i++){
    const a=i*2.399,r=.16+(i%5)*.085;
    ell(g,Math.sin(a)*r,.72+Math.floor(i/9)*.22,Math.cos(a)*r,.126,.12,.123,[pink,mint,gold,lilac,snow][i%5],1);
   }
   cylinder(g,0,1.94,0,.29,.64,.16,berry,10);
   ell(g,0,2.14,0,.16,.14,.16,cream,1);
   box(g,0,.28,.566,.29,.145,.062,cocoa);
   box(g,0,.296,.611,.15,.026,.022,cream);
  }
  spiral(island,-6.68,.05,-4.80,1.07,'#cb5479',-.13);
  spiral(island,-7.38,.04,-3.64,.60,'#8f72bf',.22);
  spiral(island,6.56,.05,-4.80,.82,'#64bba2',-.04);
  booth(-3.50,-4.82,'#c66586');
  booth(1.76,-4.88,'#73b9a6');
  gumballMachine(5.02,-5.01);
  const cottonRack=group(island,-1.56,.08,-4.92);
  prism(cottonRack,0,0,0,.76,.25,.68,.13,'#a2547a');
  prism(cottonRack,0,.25,0,.72,.07,.64,.12,cream);
  cottonCandy(cottonRack,-.18,.32,0,.83,'#eca2bc','#dd80ac',.21);
  cottonCandy(cottonRack,.22,.32,-.16,.65,'#d3b5ea','#b79ad9',-.23);
  lantern(island,-5.03,.09,-5.43,cream);
  lantern(island,-.30,.09,-5.37,'#ffdbb7');
  lantern(island,3.45,.09,-5.12,cream);
  lantern(island,7.57,.09,-2.29,mint);

  function marshmallowStand(x,z){
   const g=group(island,x,.023,z);
   prism(g,0,0,0,2.71,.16,2.14,.34,cream);
   prism(g,0,.16,0,2.30,.055,1.82,.33,'#b76b92');
   loaf(g,-.52,.25,-.09,1.48);
   loaf(g,.58,.24,-.29,1.12,[lilac,snow,pink]);
   loaf(g,.47,.22,.48,.72,[snow,mint]);
   spiral(g,-.53,.22,-.62,.43,'#dda664',.15);
   return g;
  }
  marshmallowStand(-4.10,.02);
  const platter=group(island,3.68,.025,-.55);
  cylinder(platter,0,.095,0,1.39,1.52,.19,palette.cake,14);
  cylinder(platter,0,.201,0,1.36,1.42,.076,cream,14);
  cookie(platter,-.40,.274,-.29,.68,-.16);
  wafer(platter,.65,.279,.12,.98,-.5);
  gum(platter,.40,.29,-.78,1.24,'#d66f93');
  gum(platter,-.43,.30,.75,1.3,mint);
  candy(platter,-.12,.29,.42,.72,lilac,-.22);
  lantern(island,5.26,.025,1.05,'#ffdca5');

  const parcel=group(island,-4.24,.034,2.73);
  wafer(parcel,0,0,0,.73,.22);wafer(parcel,.77,0,.17,.60,-.30);
  loaf(island,4.66,.03,2.64,.72,[pink,snow]);
  candy(island,7.27,.035,2.93,1.05,'#c372a2',.65);
  candy(island,-7.39,.045,2.52,.99,'#77b7ab',-.38);
  cookie(island,-5.51,.04,5.45,.51);
  donut(island,-4.52,.03,5.35,.84,'#cf7eaa',.22);
  donut(island,3.42,.045,5.36,1.02,'#76b6a1',-.29);
  donut(island,4.21,.045,5.28,.72,'#ac85ca',.39);
  gum(island,-1.11,.04,4.92,1.1,mint);
  gum(island,-1.48,.04,5.35,.7,pink);
  loaf(island,1.64,.05,4.90,.68,[snow,lilac]);
  wafer(island,5.31,.04,5.43,.81,.43);
  lantern(island,7.58,.025,5.27,cream);
  lantern(island,-7.59,.025,4.74,cream);

  for(const [x,z,angle] of [[-5.1,-1.57,.7],[-3.2,-1.75,.3],[-1.88,-1.05,.96],[-2.54,1.1,.5],[1.88,-1.8,.7],[5.03,1.59,1.4],
   [-7.36,-.63,.6],[7.34,.12,1.6],[-5.62,2.37,.22],[5.37,3.25,1.45],[-2.46,5.21,.96],[3.04,5.33,.3]]){
   for(let i=0;i<4;i++){
    const a=angle+i*1.58, d=.09+(i%3)*.09;
    ell(island,x+Math.cos(a)*d,.045,z+Math.sin(a)*d,.055+(i%2)*.021,.038,.048,[pink,cream,teal,lilac][i],0);
   }
  }
  function sideIsland(x,y,z,size,topping){
   const g=group(scene,x,y,z);g.scale.setScalar(size);
   prism(g,0,-.51,0,2.28,.27,1.96,.36,cocoa);
   prism(g,0,-.26,0,2.38,.13,2.06,.40,cream);
   prism(g,0,-.13,0,2.40,.13,2.10,.40,'#b96b83');
   rockHull(g,2.19,1.92,-.47,cocoa);
   topping(g);
   return g;
  }
  sideIsland(-10.15,.05,2.02,.99,g=>{
   cookie(g,-.13,.08,0,.77,-.31);
   gum(g,.60,.025,.43,.66,mint);
  });
  sideIsland(9.76,1.32,-5.40,1.0,g=>{
   loaf(g,-.37,.07,.17,1.02,[snow,pink,snow,lilac]);
   cottonCandy(g,.39,.02,-.29,.74,'#eaa1c4','#d585ae',-.19);
   candy(g,.52,.024,.67,.56,mint,.3);
  });
  sideIsland(9.56,-.78,4.50,.72,g=>{
   candy(g,0,.09,0,1.53,'#856bbd',-.59);
   gum(g,-.52,.04,.63,.53,pink);
  });
  const clouds=[];
  const cloudMat=new T.MeshBasicMaterial({color:'#f7badd',transparent:true,opacity:.10,depthWrite:false});
  for(const [x,y,z,scale] of [[-10.2,-3.46,-6.5,1.8],[9,-3.47,-6.8,2.04],[-10.4,-3.54,4.0,1.25],[6.88,-3.88,6.80,1.32],[-2.6,-3.8,-8.7,1.6]]){
   const cluster=group(scene,x,y,z);cluster.scale.setScalar(scale);
   ell(cluster,-.62,0,.10,1.13,.47,.55,cloudMat,0,false);
   ell(cluster,.14,.12,-.08,1.21,.57,.70,cloudMat,1,false);
   ell(cluster,1.04,-.06,0,.94,.35,.56,cloudMat,0,false);clouds.push({cluster,y});
  }
  const dustMaterial=new T.MeshBasicMaterial({color:'#ffdeb0'});
  for(let i=0;i<39;i++){
   const a=(i*.618%1)*TAU,r=9.9+(i%9)*.39;
   ell(scene,Math.cos(a)*r,-2.70+(i%13)*.37,Math.sin(a)*r,.027+(i%5)*.008,.037,.027,dustMaterial,0,false);
  }
  const waterfallPoint=new T.Vector3();
  return {tile,animated:reducedMotion?[]:ripples,animate(time){
   ripples.forEach((ripple,i)=>{
    const z=-6.05+(i*1.139+time*.64)%12.1;
    ripple.position.set(stream(z)+((i%5)-2)*.115,-.096,z);
    ripple.rotation.z=-Math.atan2(stream(z+.05)-stream(z-.05),.10);
    ripple.scale.setScalar(.88+.12*Math.sin(time*2.4+i));
   });
   spillStreaks.forEach((streak,i)=>{
    const p=(time*.56+i*.381966)%1;
    waterfallCurve.getPoint(p,waterfallPoint);
    streak.position.set(waterfallPoint.x+((i%5)-2)*.125*(1-.41*p),waterfallPoint.y,waterfallPoint.z+.052);
    streak.scale.y=Math.min(1,p*10,(1-p)*6)*(.72+p*.82);
   });
   clouds.forEach(({cluster,y},i)=>{cluster.position.y=y+.10*Math.sin(time*.7+i);});
  }};
}
