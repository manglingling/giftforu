import * as T from './three.module.min.js';

export function buildScrap({model:yard,scene,cached,group,mesh,prism,cylinder:cyl,renderer,labels,reducedMotion}) {
  const TAU=Math.PI*2;
  const colors={
    steel:'#5b797a', pale:'#aaae94', concrete:'#566b68', teal:'#2d666a', grim:'#34404a',
    oil:'#202934', charcoal:'#2d3a46', frame:'#465a63', edge:'#79928a', ivory:'#ffe5b2',
    rust:'#8e513d', brick:'#a35342', red:'#c34c45', brightRed:'#ee6b54', yellow:'#d79443',
    amber:'#ffc775', brass:'#b87c46', olive:'#6c8261', sage:'#a8b18b', bottle:'#5eaca2',
  };
  const {steel,pale,concrete,teal,grim,oil,charcoal,frame,edge,ivory,rust,brick,red,brightRed,yellow,amber,brass,olive,sage,bottle}=colors;
  function box(parent,x,y,z,w,h,d,color,shadow=true){
    const object=mesh(parent,cached('box',()=>new T.BoxGeometry(1,1,1)),color,x,y,z,shadow);
    object.scale.set(w,h,d);
    return object;
  }
  function orb(parent,x,y,z,sx,sy,sz,color,detail=0){
    const obj=mesh(parent,cached('ico'+detail,()=>new T.IcosahedronGeometry(1,detail)),color,x,y,z);
    obj.scale.set(sx,sy,sz);
    return obj;
  }
  function ring(parent,x,y,z,radius,tube,color,flat=true,sides=16){
    const shape=cached(['ring',radius,tube,sides].join('_'),()=>new T.TorusGeometry(radius,tube,6,sides));
    const obj=mesh(parent,shape,color,x,y,z);
    if(flat) obj.rotation.x=Math.PI/2;
    return obj;
  }
  function link(parent,from,to,thickness,color,round=false){
    const start=new T.Vector3(...from),end=new T.Vector3(...to);
    const size=start.distanceTo(end);
    const center=start.clone().lerp(end,.5);
    const part=round
      ? cyl(parent,...center,thickness/2,thickness/2,size,color,6)
      : box(parent,...center,thickness,size,thickness,color);
    part.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
    return part;
  }
  function glow(color,strength){
    return new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:strength,flatShading:true,roughness:.57});
  }
  function ink(label,{front='#26343b',paper='#f0d09a',border='#755c50',color=front}={}){
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=160;
    const art=canvas.getContext('2d');
    art.fillStyle=paper;art.fillRect(0,0,512,160);
    art.strokeStyle=border;art.lineWidth=8;art.strokeRect(12,12,488,136);
    art.fillStyle=color;art.textAlign='center';art.textBaseline='middle';
    art.font='bold 94px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
    art.fillText(label,256,82,432);
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    map.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());
    return new T.MeshStandardMaterial({map,roughness:.75});
  }
  let seed=9171;
  const random=()=>{
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  };
  const pick=items=>items[Math.floor(random()*items.length)];

  const bulb=glow('#fff3bf',1.08);
  const edgeLight=glow('#ffaa67',.65);
  const redLed=glow('#fc7953',.7);
  const mintLed=glow('#98e1bd',.53);

  prism(yard,0,-.24,0,18.34,.24,12.56,.76,'#687771');
  prism(yard,0,-.42,0,18.52,.18,12.72,.79,'#3e4b53');
  prism(yard,0,-.72,0,18.35,.30,12.53,.82,rust);
  prism(yard,0,-.94,0,18.20,.21,12.40,.84,'#49545a');
  prism(yard,0,-1.34,0,17.97,.42,12.18,.89,oil);
  prism(yard,0,-1.66,0,17.37,.34,11.49,1.05,charcoal);
  prism(yard,0,-1.99,0,16.25,.35,10.36,1.23,'#243440');
  prism(yard,0,-2.32,0,14.53,.34,8.71,1.32,'#1d2b38');

  const paving=['#788176','#75827a','#717d76','#808578','#6d7a76','#747f71'];
  for(let row=-5;row<=5;row++){
    for(let col=-8;col<=8;col++){
      if(Math.abs(col)===8&&Math.abs(row)===5) continue;
      box(yard,col*1.066,.009,row*1.061,1.044,.026,1.039,pick(paving),false);
    }
  }
  for(const side of [-1,1]){
    for(let x=-8;x<=8;x++){
      box(yard,x*.99,-.65,side*6.278,.84,.335,.10,x%3===0?'#8a6350':'#4f6264');
      box(yard,x*.99,-.557,side*6.337,.65,.048,.026,x%4===0?yellow:'#667975');
      for(const n of [-.30,.30]) cyl(yard,x*.99+n,-.713,side*6.334,.04,.04,.028,pale,6).rotation.x=Math.PI/2;
      if(x%3===0){
        box(yard,x*.99,-1.325,side*6.02,.38,.97,.24,frame).rotation.x=side*.21;
        box(yard,x*.99,-.945,side*6.171,.23,.13,.14,rust);
      }
    }
    for(let z=-4;z<=4;z++){
      box(yard,side*9.16,-.71,z*1.20,.115,.32,.85,z%3===0?'#836455':'#4b6063');
      box(yard,side*9.22,-.61,z*1.20,.037,.068,.39,z%3===0?yellow:steel);
      if(z%3===0) box(yard,side*9.03,-1.33,z*1.2,.28,.84,.29,frame).rotation.z=-side*.2;
    }
  }
  for(const x of [-6.15,-2,2,6.15]){
    box(yard,x,-1.61,5.45,.73,.43,.68,frame);
    box(yard,x,-1.59,5.815,.46,.32,.115,rust);
    box(yard,x,-1.563,5.886,.26,.093,.035,edgeLight);
  }
  function barrier(parent,x,z,width,rotation=0){
    const b=group(parent,x,.035,z);
    b.rotation.y=rotation;
    for(const dir of [-1,1]){
      box(b,dir*(width*.5-.12),.066,0,.22,.12,.32,grim);
      box(b,dir*(width*.5-.12),.32,0,.115,.56,.12,brass);
    }
    box(b,0,.48,0,width,.17,.13,yellow);
    const count=Math.floor(width/.26);
    for(let i=0;i<count;i++){
      const ribbon=box(b,(i-(count-1)*.5)*.26,.48,.075,.095,.17,.016,oil);
      ribbon.rotation.z=-.37;
    }
  }
  function pipe(parent,points,radius,color){
    const curves=points.map(point=>new T.Vector3(...point));
    const shape=new T.TubeGeometry(new T.CatmullRomCurve3(curves),28,radius,8,false);
    return mesh(parent,shape,color);
  }
  function floodlight(parent,x,z,height,angle=0){
    const lamp=group(parent,x,.025,z);
    lamp.rotation.y=angle;
    cyl(lamp,0,.085,0,.19,.23,.17,oil,8);
    cyl(lamp,0,height*.5,0,.065,.095,height,frame,8);
    link(lamp,[0,height-.17,0],[0,height+.01,.37],.101,steel);
    const lantern=group(lamp,0,height,.38);
    lantern.rotation.x=.40;
    box(lantern,0,0,0,.49,.28,.22,oil);
    box(lantern,0,0,.122,.39,.19,.037,bulb);
    box(lantern,0,.138,.045,.54,.065,.35,steel);
    box(lamp,0,.43,.055,.19,.27,.16,teal);
  }
  for(const settings of [[-8.46,-3.32,2.32,-.18],[-3.74,-5.79,2.08,.42],[3.82,-5.80,2.22,-.28],[8.54,3.92,1.98,-1.66],[-8.45,3.16,1.68,.90]]){
    floodlight(yard,...settings);
  }
  for(const [x,z] of [[-8.77,5.28],[8.78,5.31],[-8.78,-5.35],[8.78,-5.34]]){
    cyl(yard,x,.25,z,.084,.119,.45,brass,8);
    cyl(yard,x,.421,z,.113,.111,.087,ivory,8);
  }
  barrier(yard,-5.60,-5.62,2.1,.05);
  barrier(yard,1.86,-5.63,1.80,-.05);
  barrier(yard,7.97,4.64,1.38,-Math.PI/2);
  barrier(yard,-8.47,5.75,1.04);
  barrier(yard,-6.07,5.67,1.36);
  barrier(yard,4.03,5.78,1.55);

  function fracture(parent,x,z,rot,scale=.9){
    const seg=group(parent,x,.029,z);
    seg.rotation.y=rot;
    seg.scale.setScalar(scale);
    for(const [a,b] of [[[-.34,0,-.22],[-.15,0,-.09]],[[-.15,0,-.09],[.07,0,-.14]],[[.07,0,-.14],[.23,0,.13]],[[.23,0,.13],[.46,0,.24]],[[.23,0,.13],[.12,0,.29]]]){
      link(seg,a,b,.026,'#4d5c58');
    }
  }
  for(const [x,z,angle,scale] of [[-3.666,2.14,.2,.85],[5.12,2.95,1.5,.62],[-7.02,3.23,-.36,.75],[3.74,3.79,.65,.65],[-6.95,-.34,.68,1.05],[-.47,4.21,-.7,1.02],[7.48,-2.86,.32,.87]]){
    fracture(yard,x,z,angle,scale);
  }
  function weeds(parent,x,z,scale){
    const g=group(parent,x,.03,z);
    g.scale.setScalar(scale);
    for(let i=0;i<5;i++){
      const angle=i*TAU/5;
      const blade=box(g,Math.cos(angle)*.07,.113+random()*.06,Math.sin(angle)*.08,.036,.26+random()*.14,.077,i%2?sage:olive);
      blade.rotation.set(Math.sin(angle)*.43,angle,Math.cos(angle)*.52);
    }
  }
  for(const [x,z,scale] of [[-8.6,-4.86,.63],[-6.9,5.41,.59],[8.64,4.80,.66],[7.59,5.30,.57],[-8.55,-.56,.55],[-1.79,5.95,.67],[6.67,-5.94,.58],[-.24,-5.95,.64]]){
    weeds(yard,x,z,scale);
  }


  function heartGeometry(){
    const heart=new T.Shape();
    heart.moveTo(0,-.49);
    heart.bezierCurveTo(-.18,-.29,-.61,-.04,-.61,.25);
    heart.bezierCurveTo(-.61,.59,-.20,.66,0,.35);
    heart.bezierCurveTo(.20,.66,.61,.59,.61,.25);
    heart.bezierCurveTo(.61,-.04,.18,-.29,0,-.49);
    return new T.ExtrudeGeometry(heart,{depth:.023,bevelEnabled:true,bevelSegments:1,bevelSize:.019,bevelThickness:.012,curveSegments:7});
  }
  function heart(parent,x,y,z,scale,tone){
    const h=mesh(parent,cached('heart',heartGeometry),tone,x,y,z);
    h.scale.setScalar(scale);
    return h;
  }
  function coin(parent,x,y,z,size=.13,angle=.35){
    const g=group(parent,x,y,z);
    g.rotation.set(.16,angle,-.12);
    cyl(g,0,0,0,size*.985,size,.042,brass,12);
    cyl(g,0,.025,0,size*.87,size*.91,.018,amber,12);
    ring(g,0,.038,0,size*.65,.009,brass,true,12);
    if(size>.16) cyl(g,0,.039,0,size*.28,size*.29,.013,ivory,5);
    return g;
  }
  function donationPlaza(parent){
    const plaza=group(parent,.06,.025,1.06);
    prism(plaza,0,-.015,0,4.62,.11,3.61,.58,'#3c5a5d');
    prism(plaza,0,.096,0,4.52,.064,3.53,.53,'#d1b18a');
    for(let i=-2;i<=2;i++){
      for(let j=-1;j<=1;j++){
        box(plaza,i*.79,.174,j*.84,.758,.03,.806,(i+j)%2===0?'#c8baa1':'#bcb49b',false);
      }
    }
    prism(plaza,0,.18,-.10,2.41,.14,1.72,.26,brass);
    prism(plaza,0,.32,-.10,2.17,.09,1.54,.23,red);
    const cabinet=group(plaza,0,.41,-.10);
    prism(cabinet,0,0,0,1.83,1.58,1.32,.18,'#a93437');
    prism(cabinet,0,.04,0,1.87,.113,1.34,.19,'#be4b42');
    box(cabinet,0,.858,.627,1.48,1.30,.10,'#e05148');
    box(cabinet,0,.835,.692,1.35,1.19,.028,'#be3e42');
    box(cabinet,0,.845,.710,1.26,1.13,.025,'#d9564a');
    for(const x of [-.75,.75]){
      box(cabinet,x,.90,.537,.071,1.28,.042,brass);
      for(const y of [.396,1.40]) cyl(cabinet,x,y,.576,.059,.059,.028,amber,6).rotation.x=Math.PI/2;
    }
    heart(cabinet,0,1.018,.756,.62,ivory);
    const badge=heart(cabinet,0,1.021,.79,.46,glow('#e3504e',.18));
    box(cabinet,0,.45,.721,1.205,.394,.067,rust);
    box(cabinet,0,.45,.761,1.105,.324,.016,ink(labels.sign,{front:'#842e37',paper:'#ffe3a6',border:'#b86b58'}));
    for(const x of [-.465,.465]) cyl(cabinet,x,.453,.779,.020,.020,.012,'#bc955a',6).rotation.x=Math.PI/2;

    prism(cabinet,0,1.52,0,2.04,.203,1.47,.22,red);
    prism(cabinet,0,1.70,0,1.91,.095,1.36,.21,brightRed);
    for(const x of [-.672,.672]) box(cabinet,x,1.790,-.044,.052,.013,.885,amber);
    prism(cabinet,0,1.758,.086,1.17,.064,.243,.095,yellow);
    prism(cabinet,0,1.818,.086,.91,.018,.104,.045,oil);
    for(const x of [-.516,.516]) cyl(cabinet,x,1.827,.086,.031,.031,.015,ivory,6);
    box(cabinet,-.16,1.817,-.385,.54,.031,.174,ivory,false).rotation.y=.13;
    box(cabinet,-.143,1.836,-.386,.40,.013,.088,red,false).rotation.y=.13;

    const smallBase=[[-1.7,-.88],[1.7,-.88],[-1.65,1.02],[1.65,1.02]];
    for(const [x,z] of smallBase){
      cyl(plaza,x,.227,z,.136,.173,.13,brass,8);
      cyl(plaza,x,.307,z,.097,.106,.08,bulb,8);
      cyl(plaza,x,.366,z,.12,.105,.042,rust,8);
    }
    for(const [x,z] of [[-.69,.895],[.49,.914],[.67,.95],[-1.02,.86]]) coin(plaza,x,.224,z,.109,.1);
    const spinning=coin(cabinet,.267,1.99,.13,.188);
    spinning.rotation.x=Math.PI/2-.36;

    const sheen=new T.PointLight('#ffb47f',9.5,5.5,1.65);
    sheen.position.set(.18,2.9,1.7);
    plaza.add(sheen);
    cabinet.updateWorldMatrix(true,true);
    const bounds=new T.Box3().setFromObject(cabinet);
    const effect=group(plaza,0,2.26,.02);
    const light=new T.MeshBasicMaterial({color:'#ffbd7f',transparent:true,opacity:0,depthWrite:false});
    const hearts=Array.from({length:5},(_,i)=>{
      const item=heart(effect,0,0,0,.18,light);
      item.castShadow=false;
      return {item,angle:i*TAU/5};
    });
    effect.visible=false;
    let activated=-Infinity;
    return {bounds,animated:[spinning,badge,effect],
      activate(now){activated=now;},
      update(now,reduced){
        const p=(now-activated)/1050;
        const active=p>=0&&p<1;
        const wave=active?(reduced?.7:Math.sin(Math.PI*p)**.7):0;
        badge.material.emissiveIntensity=.18+1.80*wave;
        sheen.intensity=9.5+12*wave;
        spinning.visible=!active||reduced||p<.32||p>.86;
        const idle=reduced?0:Math.sin(now*.0032)*.04;
        spinning.position.y=active&&!reduced&&p<.32?2.04-.21*(p/.32)**2:2.035+idle;
        if(!reduced) spinning.rotation.y=.32+(active?p*TAU:Math.sin(now*.0021)*.55);
        effect.visible=active;
        light.opacity=active?(reduced?.74:Math.min(1,p*8)*(1-p)**.65):0;
        if(active) for(const {item,angle} of hearts){
          const spread=reduced?.67:.31+1.15*p;
          item.position.set(Math.cos(angle)*spread,(reduced?.32:p*.81)+Math.sin(angle)*.19,Math.sin(angle)*spread*.52);
          item.scale.setScalar(reduced?.16:.14+.11*Math.sin(Math.PI*p));
        }
        return active;
      }
    };
  }
  const donation=donationPlaza(yard);

  function bottleModel(parent,x,y,z,size,color=bottle,angle=0){
    const g=group(parent,x,y,z);
    g.scale.setScalar(size);g.rotation.z=angle;
    cyl(g,0,.174,0,.111,.117,.320,color,8);
    cyl(g,0,.349,0,.057,.111,.077,color,8);
    cyl(g,0,.410,0,.055,.054,.080,color,8);
    cyl(g,0,.458,0,.061,.063,.052,ivory,8);
    cyl(g,0,.169,0,.119,.119,.110,'#91af8c',8);
    return g;
  }
  function tin(parent,x,y,z,size,tone,tilt=.08){
    const g=group(parent,x,y,z);
    g.scale.setScalar(size);g.rotation.z=tilt;
    cyl(g,0,.105,0,.117,.132,.215,tone,9);
    cyl(g,0,.222,0,.116,.115,.026,pale,9);
    cyl(g,0,.017,0,.134,.135,.025,pale,9);
    box(g,.028,.236,0,.064,.019,.038,oil,false);
    return g;
  }
  function gear(parent,x,y,z,radius,tone){
    const g=group(parent,x,y,z);
    g.scale.setScalar(radius);
    ring(g,0,.021,0,.60,.22,tone,true,10);
    ring(g,0,.166,0,.50,.066,pale,true,10);
    for(let i=0;i<8;i++){
      const a=i*TAU/8;
      const tooth=box(g,Math.cos(a)*.855,.015,Math.sin(a)*.855,.352,.26,.289,tone);
      tooth.rotation.y=-a;
    }
    return g;
  }
  function tire(parent,x,y,z,radius,tread,hub=true){
    const g=group(parent,x,y,z);
    g.scale.setScalar(radius/.38);
    ring(g,0,0,0,.273,.105,tread);
    ring(g,0,.071,0,.273,.046,'#495054');
    if(hub){
      cyl(g,0,.032,0,.207,.216,.101,steel,10);
      ring(g,0,.088,0,.145,.018,oil);
      cyl(g,0,.111,0,.062,.073,.065,pale,8);
      for(let i=0;i<5;i++){
        const a=TAU*i/5;
        cyl(g,Math.cos(a)*.102,.097,Math.sin(a)*.102,.024,.024,.027,oil,5);
      }
    }
    return g;
  }
  function board(parent,x,y,z,size=.55,angle=0){
    const g=group(parent,x,y,z);
    g.scale.setScalar(size);g.rotation.y=angle;
    prism(g,0,0,0,1.03,.098,.66,.081,'#467e76');
    prism(g,0,.085,0,.86,.027,.50,.050,'#60a196');
    box(g,-.03,.136,-.01,.293,.092,.264,'#333c50');
    for(const px of [-.414,.417]){
      for(const pz of [-.173,.01,.173]){
        box(g,px,.134,pz,.065,.049,.045,amber);
        box(g,px*.55,.117,pz,.29,.016,.019,'#c1bd86',false);
      }
    }
    cyl(g,.254,.179,-.028,.052,.049,.123,pale,6);
    return g;
  }
  function pressed(parent,x,y,z,scale=1,angle=0){
    const g=group(parent,x,y,z);
    g.scale.setScalar(scale);g.rotation.y=angle;
    prism(g,0,0,0,1.24,.55,.91,.135,'#606c69');
    prism(g,0,.48,0,1.21,.14,.87,.15,'#7a867a');
    for(const [nx,nz,w,d,tone] of [[-.25,.17,.28,.18,brick],[.19,.19,.29,.19,bottle],[.25,-.21,.35,.20,'#b39886'],[-.28,-.24,.27,.17,pale]]){
      const plate=box(g,nx,.620,nz,w,.09,d,tone);
      plate.rotation.y=nx*.6;
      box(g,nx,.557,.453,w*.78,.081,.036,tone);
    }
    for(const px of [-.34,.30]){
      box(g,px,.676,0,.055,.033,.91,oil);
      box(g,px,.301,.466,.051,.565,.037,oil);
    }
    return g;
  }

  const tileStyles=[
    {base:'#28555e', face:'#73a8a2', edge:'#8dd5bc'},
    {base:'#6f4a3d', face:'#c58d5b', edge:'#ffcf8a'},
    {base:'#3d505d', face:'#98a196', edge:'#d6ddbb'},
    {base:'#644851', face:'#b68587', edge:'#edb8a3'},
  ];
  function tile({x,z,rise,kind:reward}){
    const kind={start:-1,blue:0,gold:1,violet:2,ruby:3}[reward];
    const palette=kind<0?{base:'#1f594e',face:'#67a784',edge:'#c4edb5'}:tileStyles[kind];
    const tile=group(yard,x,.145+rise,z);
    if(rise>0){
      prism(yard,x,.024,z,1.065,rise+.124,.999,.12,'#425e62');
      box(yard,x,.071+rise*.35,z+.485,.55,.067,.032,brass);
    } else {
      prism(yard,x,.024,z,1.040,.122,1.020,.12,palette.base);
    }
    prism(tile,0,0,0,1.062,.23,1.061,.142,palette.base);
    prism(tile,0,.218,0,1.011,.041,1.011,.13,palette.edge);
    prism(tile,0,.252,0,.920,.048,.921,.118,palette.face);
    for(const [px,pz] of [[-.339,-.33],[.339,-.33]]){
      cyl(tile,px,.31,pz,.029,.033,.020,oil,6);
    }
    if(kind===0){
      bottleModel(tile,-.21,.401,.048,.65,bottle,-1.13);
      tin(tile,.185,.358,.10,.72,'#dc8a64',-.85);
    } else if(kind===1){
      gear(tile,0,.381,.015,.245,brass);
    } else if(kind===2){
      board(tile,.027,.304,0,.56,.22);
    } else if(kind===3){
      pressed(tile,.003,.302,.023,.51,.12);
    } else {
      box(tile,-.087,.333,.076,.297,.038,.099,ivory).rotation.y=.65;
      box(tile,-.087,.333,-.076,.298,.038,.10,ivory).rotation.y=-.65;
      box(tile,-.29,.33,0,.22,.039,.078,ivory);
    }
  }


  function drum(parent,x,y,z,color,lean=0){
    const g=group(parent,x,y,z);
    g.rotation.z=lean;
    cyl(g,0,.365,0,.274,.28,.69,color,12);
    for(const h of [.056,.244,.50,.685]){
      ring(g,0,h,0,.270,.022,h===.244?oil:'#b39b83',true,12);
    }
    cyl(g,0,.718,0,.265,.271,.044,steel,12);
    cyl(g,.086,.747,.061,.036,.038,.025,oil,6);
    box(g,0,.373,.278,.234,.116,.016,yellow);
    return g;
  }
  function debrisBag(parent,x,y,z,size,color){
    const bag=group(parent,x,y,z);
    bag.scale.setScalar(size);bag.rotation.y=random()*TAU;
    orb(bag,0,.31,0,.41,.38,.35,color,1);
    cyl(bag,.025,.665,0,.067,.12,.12,color,7);
    const knot=orb(bag,.06,.756,.026,.137,.061,.071,'#91938a');
    knot.rotation.z=.35;
    return bag;
  }
  function pallet(parent,x,y,z,size=1,turn=0){
    const stack=group(parent,x,y,z);
    stack.rotation.y=turn;
    stack.scale.setScalar(size);
    for(const at of [-.36,0,.36]){
      box(stack,0,.054,at,1.25,.109,.12,'#795948');
    }
    for(let j=-2;j<=2;j++){
      box(stack,j*.207,.125,0,.172,.079,.892,'#b18964');
    }
    return stack;
  }

  function sortingBay(parent,x,z){
    const g=group(parent,x,.025,z);
    prism(g,0,0,0,3.50,.18,2.25,.20,oil);
    prism(g,0,.17,0,3.36,.064,2.16,.18,brass);
    box(g,0,.914,-.946,3.16,1.54,.22,brick);
    box(g,0,.905,-.821,2.48,1.19,.058,'#3c4446');
    for(const dir of [-1,1]){
      box(g,dir*1.43,.948,0,.110,1.48,1.73,steel);
      box(g,dir*1.53,1.045,.756,.18,1.71,.18,oil);
      box(g,dir*1.481,1.04,.861,.068,1.50,.064,yellow);
      box(g,dir*1.18,.921,.56,.29,1.0,.29,teal);
      box(g,dir*1.179,1.197,.715,.171,.226,.045,pale);
      box(g,dir*1.179,1.217,.742,.094,.067,.011,dir<0?mintLed:redLed);
    }
    box(g,0,1.803,.69,3.16,.121,.44,brass);
    box(g,0,1.66,.441,1.48,.082,.117,bulb);
    box(g,0,.396,.38,1.52,.211,1.215,oil);
    const spacing=.098;
    const span=12*spacing;
    const slats=Array.from({length:12},(_,i)=>box(g,0,.516,-.20+i*spacing,1.44,.032,.073,'#677d79'));
    for(const side of [-1,1]) box(g,side*.704,.546,.375,.071,.075,1.38,steel);
    const can=tin(g,-.35,.53,.31,.92,brick,-.19);
    const flask=bottleModel(g,.436,.611,.306,.74,bottle,-Math.PI/2);
    const scrap=board(g,-.07,.536,-.12,.44,.38);
    const roof=group(g,0,1.93,-.16);
    roof.rotation.x=.125;
    box(roof,0,0,0,3.55,.167,1.99,'#37696d');
    for(let i=-7;i<=7;i++){
      box(roof,i*.224,.086,0,.071,.052,1.98,i%4===0?pale:'#738681');
    }
    box(roof,0,-.001,1.015,3.66,.139,.071,rust);
    box(g,0,2.039,.878,1.31,.36,.096,oil);
    box(g,0,2.038,.934,1.235,.289,.020,ink(labels.sort,{front:'#304244',paper:'#eac38a',border:'#806151'}));
    pipe(g,[[-1.69,.29,-.80],[-1.69,.91,-.80],[-1.69,1.56,-.80],[-1.67,1.91,-.74],[-1.48,2.02,-.56]],.044,brass);
    cyl(g,-1.41,2.09,-.55,.112,.065,.19,steel,8);
    const parcels=[can,flask,scrap].map(part=>({part,scale:part.scale.x}));
    g.name='sorting-conveyor';
    function animate(time) {
      slats.forEach((slat,i)=>{slat.position.z=-.20+(i*spacing+span-time*.48%span)%span;});
      parcels.forEach(({part,scale},i)=>{
        const p=(time*.39+i*.34)%1;
        part.position.z=.89-p*1.13;
        part.scale.setScalar(scale*Math.min(1,p*9,(1-p)*9));
      });
    }
    return {animated:[...slats,can,flask,scrap],animate};
  }
  const conveyor=sortingBay(yard,-.03,-4.72);

  function salvageCar(parent,x,z,angle){
    const car=group(parent,x,.24,z);
    car.rotation.y=angle;
    prism(car,0,.065,0,2.12,.22,1.15,.20,'#64554a');
    prism(car,0,.25,0,2.14,.33,1.21,.22,'#b46b49');
    prism(car,0,.48,0,2.08,.122,1.18,.20,yellow);
    for(const side of [-1,1]){
      box(car,0,.373,side*.596,1.17,.173,.046,side>0?'#9d8052':'#c17844');
      box(car,-.19,.511,side*.587,.34,.056,.025,brass);
      for(const end of [-1,1]){
        const missing=end<0&&side>0;
        if(!missing){
          const wheel=tire(car,end*.646,.165,side*.581,.282,oil,true);
          wheel.rotation.x=side*Math.PI/2;
        } else {
          cyl(car,end*.646,.173,side*.54,.148,.181,.053,oil,12).rotation.x=Math.PI/2;
          cyl(car,end*.647,.176,side*.582,.107,.111,.021,brass,10).rotation.x=Math.PI/2;
        }
      }
    }
    const roof=group(car,.09,.568,0);
    prism(roof,0,0,0,1.02,.35,.88,.16,'#314e54');
    prism(roof,0,.33,0,.88,.078,.90,.13,'#c27f4d');
    for(const side of [-1,1]){
      box(roof,.045,.25,side*.438,.70,.079,.027,'#749a97');
      box(roof,0,.157,side*.460,.050,.333,.035,rust);
      box(car,1.024,.389,side*.37,.074,.114,.191,side>0?ivory:'#777b70');
      box(car,-1.031,.417,side*.35,.044,.081,.137,brick);
    }
    box(car,1.05,.192,0,.114,.109,1.04,steel);
    box(car,1.10,.323,0,.045,.149,.524,oil);
    for(let i=-2;i<=2;i++) box(car,1.129,.339,i*.092,.020,.104,.025,steel);
    box(car,.60,.613,0,.35,.107,.71,rust).rotation.z=-.055;
    box(car,-.447,.579,.33,.26,.035,.16,brick).rotation.y=.14;
  }
  pallet(yard,-4.86,-.35,1.77,.17);
  salvageCar(yard,-4.99,-.54,-.15);
  const tires=group(yard,-4.44,.12,-1.98);
  for(let i=0;i<3;i++){
    const item=tire(tires,i*.073,i*.187,0,.39-i*.024,oil,i===2);
    item.rotation.z=.07*i;
  }
  const spare=tire(yard,-5.60,.383,.69,.342,oil,true);
  spare.rotation.x=Math.PI*.49;spare.rotation.z=-.20;
  drum(yard,-6.45,.021,-2.48,teal);
  drum(yard,-6.42,.021,-1.80,brick,.08);
  drum(yard,-3.74,.021,-1.31,'#777e61',-.13);
  debrisBag(yard,-6.23,.025,.69,.83,'#424d48');
  debrisBag(yard,-5.72,.025,1.01,.58,oil);
  barrier(yard,-4.75,1.29,1.94,.04);
  tin(yard,-4.14,.025,1.69,1.3,red,-.8);
  bottleModel(yard,-3.88,.14,.80,1.02,bottle,-1.43);
  gear(yard,-6.64,.093,.36,.275,brass);
  pressed(yard,-5.96,.029,-3.46,.72,-.11);
  board(yard,-4.16,.024,-3.42,.71,.31);

  function dumpster(parent,x,z,rotation=0){
    const g=group(parent,x,.034,z);
    g.rotation.y=rotation;
    prism(g,0,0,0,1.68,.82,.94,.14,'#396e67');
    prism(g,0,.72,0,1.77,.15,1.05,.13,'#445d5c');
    box(g,0,.785,.03,1.48,.082,.79,oil);
    const lid=box(g,0,.88,-.105,1.68,.104,.87,'#557f74');
    lid.rotation.x=-.235;
    box(g,0,.89,.294,.45,.04,.091,pale);
    for(const side of [-1,1]){
      box(g,side*.535,.402,.482,.11,.60,.065,'#628b7a');
      box(g,side*.555,.075,.427,.211,.128,.161,oil);
    }
    box(g,0,.425,.492,.56,.264,.024,ink(labels.recycle,{front:'#244c41',paper:'#a6bd95',border:'#668172'}));
  }
  dumpster(yard,5.71,.29,-.06);
  debrisBag(yard,5.91,.025,.94,.90,'#41564e');
  debrisBag(yard,4.94,.025,.92,.68,'#3d474c');
  tin(yard,4.08,.025,1.33,1.21,'#78a395',-.87);

  function scrapBin(parent,x,z,rotation){
    const g=group(parent,x,.027,z);
    g.rotation.y=rotation;
    prism(g,0,0,0,2.62,.15,1.61,.17,oil);
    box(g,0,.334,-.737,2.44,.43,.17,steel);
    box(g,-1.16,.289,0,.16,.38,1.41,steel);
    box(g,1.16,.289,0,.16,.38,1.41,steel);
    box(g,0,.223,.739,2.44,.15,.14,brass);
    for(let i=0;i<5;i++) box(g,-1+.49*i,.23,.820,.20,.09,.027,oil).rotation.z=.2;
    pressed(g,-.47,.144,-.24,1.10,-.21);
    pressed(g,.48,.15,.17,.82,.21);
    pressed(g,.32,.658,-.23,.71,-.23);
    tire(g,-.81,.40,.401,.35,oil,true).rotation.z=.51;
    tin(g,.77,.274,-.39,1.05,brick,.6);
    bottleModel(g,-.23,.38,.45,1.08,'#88b681',1.07);
    pipe(g,[[.84,.26,.44],[.91,.34,.07],[.78,.61,-.22],[.68,.61,-.51]],.073,rust);
    for(const side of [-1,1]) cyl(g,side*1.16,.44,.65,.055,.055,.02,yellow,6);
  }
  scrapBin(yard,4.93,2.49,-.092);
  pallet(yard,3.66,0,2.04,.67,.37);
  debrisBag(yard,3.41,.025,1.42,.58,'#55624f');
  tin(yard,3.44,.076,3.23,.86,'#b77758',-.69);
  bottleModel(yard,2.46,.088,3.43,.87,bottle,-1.45);
  pressed(yard,.36,.026,4.18,.60,.12);
  board(yard,-1.08,.024,3.21,.86,.25);
  gear(yard,-1.85,.057,3.92,.275,rust);

  const bentCardboard=group(yard,-5.61,.035,2.63);
  bentCardboard.rotation.y=-.38;
  box(bentCardboard,0,.04,0,.66,.061,.49,'#9b775d');
  box(bentCardboard,.085,.087,-.106,.33,.044,.39,'#ba9970').rotation.y=.22;
  box(bentCardboard,-.14,.11,.125,.27,.045,.38,'#bb8a62').rotation.z=-.15;
  box(bentCardboard,.155,.119,-.046,.079,.015,.24,'#d1b48b',false).rotation.y=.22;
  function bentSheet(parent,x,z){
    const metal=group(parent,x,.040,z);
    metal.rotation.y=.27;
    box(metal,0,.067,0,.51,.069,.37,'#746b60').rotation.x=-.17;
    box(metal,.114,.106,-.09,.31,.064,.40,steel).rotation.set(.38,-.28,.17);
    for(const k of [-1,0,1]){
      box(metal,.089+k*.072,.149,-.076,.024,.021,.22,edge,false).rotation.y=-.28;
    }
  }
  bentSheet(yard,-5.67,2.10);
  for(const [x,z,w,d] of [[-5.43,1.79,.47,.32],[-5.24,1.93,.30,.19],[-5.52,1.94,.19,.14]]){
    const stain=cyl(yard,x,.030,z,.26,.26,.006,'#5f665c',8);
    stain.scale.set(w/.52,1,d/.52);
    stain.rotation.y=.29;
  }

  function crane(parent,x,z){
    const g=group(parent,x,.03,z);
    g.rotation.y=2.93;
    prism(g,0,0,0,1.63,.21,1.85,.24,oil);
    prism(g,0,.19,0,1.50,.09,1.74,.22,yellow);
    cyl(g,0,.34,0,.54,.58,.18,steel,12);
    cyl(g,0,.47,0,.44,.49,.19,brass,12);
    box(g,0,.79,-.005,.86,.52,.82,teal);
    box(g,-.09,.793,.429,.43,.302,.026,'#8eb4ab');
    box(g,-.11,.925,.447,.405,.031,.017,pale);
    box(g,0,1.066,.044,1.01,.133,.94,yellow);
    for(const side of [-1,1]){
      const z0=side*.27;
      link(g,[-.33,1.09,z0],[-.33,2.71,z0],.114,brass);
      link(g,[.31,1.09,z0],[.31,2.72,z0],.115,yellow);
      for(let i=0;i<4;i++){
        const y=1.15+i*.39;
        link(g,[-.28,y,z0],[.27,y+.366,z0],.066,steel);
        link(g,[-.35,y,z0],[.34,y,z0],.079,brass);
      }
      link(g,[-.42,2.67,z0],[3.23,3.00,z0],.115,yellow);
      link(g,[-.40,3.21,z0],[3.25,3.12,z0],.123,brass);
      for(let i=0;i<6;i++){
        const left=-.34+i*.59;
        link(g,[left,2.69+.05*left,z0],[left+.58,3.19-.02*left,z0],.057,i%2?brick:yellow);
      }
    }
    for(const x of [-.40,.40,1.17,1.9,2.62,3.23]){
      box(g,x,3.15-.029*x,0,.089,.072,.59,steel);
    }
    cyl(g,3.21,3.033,0,.132,.13,.34,oil,10).rotation.x=Math.PI/2;
    link(g,[3.22,2.94,0],[3.22,1.73,0],.028,'#555159',true);
    cyl(g,3.22,1.78,0,.10,.15,.17,steel,8);
    cyl(g,3.22,1.61,0,.275,.34,.19,red,10);
    cyl(g,3.22,1.499,0,.376,.39,.065,yellow,10);
    ring(g,3.22,1.464,0,.23,.032,oil);
    cyl(g,-.37,3.32,0,.093,.087,.17,redLed,10);
  }
  crane(yard,7.27,-4.95);
  pallet(yard,4.59,0,-4.93,.94,.15);
  pressed(yard,4.68,.20,-4.86,.89,.32);
  pressed(yard,4.14,.04,-4.37,.54,.08);
  drum(yard,8.47,.022,-3.49,brick);
  barrier(yard,8.67,-1.17,1.25,Math.PI/2);
   
  const paint='#ddae69';
  for(const [x,z] of [[3.63,-.99],[3.37,-.56],[-2.98,-.80],[-3.07,-.36],[-.51,3.54],[.05,3.54],[.63,3.54]]){
    box(yard,x,.034,z,.24,.010,.043,paint,false);
  }
  for(const [x,z] of [[-2.88,-2.63],[2.62,3.49],[-6.52,3.59],[8.11,3.27],[-7.03,-5.41]]){
    const plate=box(yard,x,.032,z,.34,.016,.27,frame,false);
    plate.rotation.y=.24;
    for(let i=0;i<3;i++){
      const scratch=box(yard,x+i*.066-.068,.047,z,.021,.012,.16,pale,false);
      scratch.rotation.y=.24;
    }
  }


  function sideBase(parent,x,y,z,w,d,tone){
    const stand=group(parent,x,y,z);
    prism(stand,0,-.19,0,w,.20,d,.23,tone);
    prism(stand,0,-.42,0,w-.08,.22,d-.08,.24,rust);
    prism(stand,0,-.76,0,w-.20,.33,d-.28,.20,oil);
    prism(stand,0,-.92,0,w-.51,.18,d-.55,.23,frame);
    for(const side of [-1,1]) box(stand,side*(w*.31),-.41,d*.49,.18,.28,.08,brass);
    return stand;
  }
  const spareDock=sideBase(scene,-10.53,-1.07,1.56,1.7,1.58,'#596d63');
  spareDock.rotation.y=.25;
  const spareStack=tire(spareDock,-.16,.14,.12,.40,oil,true);
  spareStack.rotation.z=.11;
  tire(spareDock,-.04,.27,.04,.36,grim,false).rotation.z=-.23;
  drum(spareDock,.38,0,-.25,teal,.10).scale.setScalar(.76);
  const supplies=sideBase(scene,10.37,-1.48,-3.63,1.98,1.68,'#596e6a');
  supplies.rotation.y=-.25;
  for(const [px,pz,h] of [[-.53,.08,.35],[.27,-.28,.49],[.43,.38,.30]]){
    cyl(supplies,px,h*.5,pz,.24,.24,.68,steel,10).rotation.z=Math.PI/2-.12;
    cyl(supplies,px+.335,h*.5+.015,pz,.177,.177,.012,oil,10).rotation.z=Math.PI/2-.12;
    ring(supplies,px+.34,h*.5+.015,pz,.192,.017,pale,false,10).rotation.y=Math.PI/2;
  }
  const drift=sideBase(scene,9.75,-2.4,5.20,1.06,.86,'#65776d');
  pressed(drift,0,.01,0,.55,-.39);

  const fogCanvas=document.createElement('canvas');
  fogCanvas.width=256;fogCanvas.height=128;
  const fogContext=fogCanvas.getContext('2d');
  for(const [cx,cy,radius,opacity] of [[76,65,56,.24],[129,56,53,.27],[175,68,45,.22]]){
    const glow= fogContext.createRadialGradient(cx,cy,0,cx,cy,radius);
    glow.addColorStop(0,'rgba(174,205,204,'+opacity+')');
    glow.addColorStop(.39,'rgba(174,205,204,'+opacity*.51+')');
    glow.addColorStop(1,'rgba(174,205,204,0)');
    fogContext.fillStyle=glow;
    fogContext.fillRect(0,0,256,128);
  }
  const fogMap=new T.CanvasTexture(fogCanvas);
  fogMap.colorSpace=T.SRGBColorSpace;
  for(const [x,y,z,scale] of [[-10.7,-3.49,-5,8.7],[-11.3,-3.7,5,8.4],[9.4,-3.84,2.7,10.6],[10.9,-3.91,-7,9.8],[2.8,-4.1,7.6,8.1]]){
    const cloud=new T.Sprite(new T.SpriteMaterial({map:fogMap,color:'#aec7c2',transparent:true,opacity:.60,depthWrite:false}));
    cloud.position.set(x,y,z);
    cloud.scale.set(scale,scale*.437,1);
    scene.add(cloud);
  }
  const grains=[];
  for(let i=0;i<60;i++){
    const radius=10.2+random()*6;
    const angle=TAU*random();
    grains.push(Math.cos(angle)*radius,(random()-.64)*8.7,Math.sin(angle)*radius);
  }
  const grainsGeometry=new T.BufferGeometry();
  grainsGeometry.setAttribute('position',new T.Float32BufferAttribute(grains,3));
  scene.add(new T.Points(grainsGeometry,new T.PointsMaterial({
    color:'#ffe0a8',size:.061,transparent:true,opacity:.56,depthWrite:false
  })));
  return {tile,donation,...(reducedMotion?{}:conveyor)};
}
