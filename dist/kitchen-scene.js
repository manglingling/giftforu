import {Sprite, SpriteMaterial} from './three.module.min.js';
import {buildStoveSparks} from './scene-effects.js';

const TAU=Math.PI*2;
const ink='#323b44', steel='#627587', cream='#e8caa0';
const mint='#40766d', coral='#a94e46', brass='#d89e58';

export function buildKitchen(kit) {
  const {model,box,prism,cylinder,ring,orb,group,glow,lit,cloudMap,glowTexture,reducedMotion}=kit;
  const white=lit('#ffe1a2',.6);
  const burner=lit('#ff7b45',1.1);
  const steam=[];

  prism(model,0,-.13,-.14,17.35,.23,12.3,.71,'#947757');
  prism(model,0,-.42,-.14,17.6,.28,12.55,.69,'#cd8762');
  prism(model,0,-1.12,-.14,17.35,.70,12.30,.73,'#31454c');
  prism(model,0,-1.32,-.14,17.11,.20,12.04,.79,steel);
  prism(model,0,-1.61,-.14,16.71,.29,11.68,.92,ink);
  for(let row=-6;row<=6;row++) for(let col=-9;col<=9;col++) {
    if(Math.abs(row)===6&&Math.abs(col)===9) continue;
    box(model,col*.897,.103,-.14+row*.884,.88,.035,.866,(col+row)%2===0?'#c2a78a':'#7d9c98',false);
  }
  for(let col=-8;col<=8;col++) {
    box(model,col*.96,-.75,6.018,.88,.43,.065,col%2===0?'#375f66':'#3d6970');
    box(model,col*.96,-.71,6.061,.26,.073,.029,brass,false);
  }

  function counter(x,z,w,d,front,top=cream,height=.88) {
    const stand=group(model,x,.12,z);
    prism(stand,0,.03,0,w-.11,height,d-.10,.09,front);
    prism(stand,0,height,0,w,.12,d,.12,top);
    const doors=Math.max(1,Math.round(w/.84));
    for(let i=0;i<doors;i++) {
      const dx=(i-(doors-1)*.5)*w/doors;
      box(stand,dx,height*.5,d*.5-.035,w/doors-.10,height*.65,.066,front===coral?'#b65848':'#4e8178');
      box(stand,dx,height*.69,d*.5+.011,.24,.043,.045,brass);
    }
    return stand;
  }

  function food(parent,x,y,z,kind,size=1) {
    const plate=group(parent,x,y,z);
    plate.scale.setScalar(size);
    cylinder(plate,0,.026,0,.234,.181,.053,'#f3d5a2',12);
    if(kind==='pizza') {
      cylinder(plate,0,.07,0,.168,.177,.064,'#bb6839',10);
      cylinder(plate,0,.109,0,.155,.165,.026,'#eea64e',10);
      for(const [sx,sz] of [[-.07,.05],[.071,.053],[.014,-.075]]) cylinder(plate,sx,.128,sz,.036,.038,.024,'#a04441',7);
    } else if(kind==='cake') {
      cylinder(plate,0,.104,0,.13,.155,.13,'#dca96c',8);
      cylinder(plate,0,.177,0,.137,.145,.041,'#e99183',8);
      orb(plate,0,.224,0,.045,.05,.045,'#ae4049',0);
    } else if(kind==='sandwich') {
      prism(plate,0,.052,0,.292,.072,.229,.053,'#dfaa6a');
      prism(plate,0,.124,0,.299,.023,.234,.047,'#7c9a52');
      prism(plate,0,.149,0,.282,.074,.221,.063,'#eab56c');
    } else if(kind==='berries') {
      for(const [bx,bz] of [[-.079,.045],[.066,.048],[0,-.061]]) orb(plate,bx,.114,bz,.065,.066,.066,'#bc5157',0);
    } else {
      for(const i of [-1,0,1]) orb(plate,i*.076,.12,Math.abs(i)*.042,.079,.073,.076,i?'#ce8f53':'#f1af60',1);
    }
    return plate;
  }

  function crock(parent,x,y,z,size,tint,filling) {
    const bowl=group(parent,x,y,z);
    bowl.scale.setScalar(size);
    cylinder(bowl,0,.077,0,.167,.111,.145,tint,10);
    ring(bowl,0,.145,0,.154,.016,'#efd1a5',true,20);
    cylinder(bowl,0,.141,0,.139,.139,.022,'#bc9576',10);
    if(filling) for(const [bx,bz,grade] of [[-.057,.040,0],[.065,.029,1],[.002,-.06,0]]) {
      orb(bowl,bx,.168,bz,.046,.052,.052,filling[grade],0);
    }
    return bowl;
  }
  function stackPlates(parent,x,y,z,size,count) {
    const dishes=group(parent,x,y,z);
    dishes.scale.setScalar(size);
    for(let i=0;i<count;i++) {
      cylinder(dishes,0,.022+i*.035,0,.166,.118,.032,i%2===0?'#e5cda4':'#c4d1bd',12);
    }
  }
  function produce(parent,x,y,z,tints) {
    const crate=group(parent,x,y,z);
    prism(crate,0,0,0,.47,.105,.34,.041,'#a87b55');
    for(let i=0;i<2;i++) {
      const sign=i?1:-1;
      box(crate,sign*.215,.118,0,.041,.11,.34,'#d19d69');
      box(crate,0,.118,sign*.155,.47,.11,.034,'#d19d69');
    }
    for(const [i,dx,dz] of [[0,-.125,.078],[1,.005,.07],[2,.134,.080],[1,-.066,-.066],[0,.091,-.066]]) {
      orb(crate,dx,.153,dz,.062,.071,.061,tints[i],0);
      if(i===0) box(crate,dx,.216,dz,.048,.031,.044,'#68864d').rotation.y=.45;
    }
  }
  function steamSource(x,y,z,density,scale) {
    for(let i=0;i<density;i++) {
      const cloud=new Sprite(new SpriteMaterial({map:cloudMap,color:'#fff0db',transparent:true,depthWrite:false,opacity:0}));
      cloud.position.set(x,y,z);
      model.add(cloud);
      steam.push({cloud,x,y,z,scale,phase:i/density+x*.08});
    }
  }

  function pot(parent,x,y,z,small=false) {
    const scale=small?.77:1;
    const pan=group(parent,x,y,z);
    pan.scale.setScalar(scale);
    cylinder(pan,0,.149,0,.33,.262,.287,'#b95449',12);
    ring(pan,0,.285,0,.31,.034,steel,true,24);
    cylinder(pan,0,.294,0,.29,.31,.042,'#b6a592',12);
    cylinder(pan,0,.339,0,.061,.068,.068,ink,10);
    for(const side of [-1,1]) box(pan,side*.37,.197,0,.19,.066,.13,ink);
    steamSource(parent.position.x+x,parent.position.y+y+.36*scale,parent.position.z+z+.085,5,scale);
  }

  // Open-back cooking line. The tall pieces sit behind the route, away from the camera.
  const rear=group(model,0,.11,-5.61);
  box(rear,0,1.13,0,14.92,2.23,.32,'#4f7777');
  box(rear,0,2.30,.035,15.2,.12,.40,cream);
  for(let i=-15;i<=15;i++) {
    box(rear,i*.464,1.42,.174,.448,.48,.045,i%3===0?'#b6a68f':'#adbbb0',false);
  }
  for(const x of [-7.9,7.9]) {
    box(model,x,.47,-4.89,.17,.77,1.57,mint);
    box(model,x,.892,-4.89,.26,.09,1.65,cream);
  }
  const stove=counter(-4.03,-4.66,3.36,1.25,coral,'#556670',.91);
  const animateSparks=reducedMotion?null:buildStoveSparks(model,stove,glowTexture);
  const oven=counter(2.19,-4.61,2.66,1.22,coral,'#63717a',.94);
  for(const x of [-1.05,0,1.05]) {
    cylinder(stove,x,1.04,.06,.32,.34,.058,ink,12);
    ring(stove,x,1.078,.06,.245,.024,burner,true,24);
    box(stove,x,.52,.644,.78,.31,.035,'#2d4149');
    box(stove,x,.74,.682,.38,.067,.064,steel);
  }
  pot(stove,-1.08,1.088,.04);
  pot(stove,1.03,1.088,.02,true);
  const skillet=group(stove,0,1.09,.07);
  cylinder(skillet,0,.048,0,.265,.22,.085,ink,12);
  ring(skillet,0,.086,0,.247,.020,steel,true,24);
  box(skillet,.313,.060,.05,.234,.047,.071,ink).rotation.y=-.22;
  orb(skillet,-.03,.093,0,.138,.032,.095,'#efe1a6',0);
  orb(skillet,.013,.117,0,.053,.043,.051,'#d88d3d',0);
  steamSource(stove.position.x,stove.position.y+1.23,stove.position.z+.16,4,.66);
  prism(stove,0,1.92,-.25,2.52,.17,.61,.12,'#7a9897');
  prism(stove,0,2.09,-.40,1.33,.28,.40,.085,steel);
  box(stove,0,1.958,.080,1.98,.041,.038,white,false);
  for(const x of [-.58,.58]) {
    box(oven,x,.54,.64,.98,.42,.064,'#34464b');
    box(oven,x,.53,.679,.80,.26,.055,lit('#ea9c4d',.54));
    box(oven,x,.76,.705,.52,.059,.086,cream);
    food(oven,x,1.08,.11,'pizza',1.18);
  }
  stackPlates(oven,.06,1.069,-.27,.77,4);

  const cold=group(model,4.81,.12,-4.81);
  prism(cold,0,.05,0,1.30,1.71,1.17,.13,mint);
  prism(cold,0,1.68,0,1.37,.15,1.24,.10,'#6c9a8a');
  for(const y of [.46,1.20]) {
    box(cold,0,y,.581,1.11,.68,.081,'#588e81');
    box(cold,.356,y,.628,.078,.25,.117,cream);
  }
  const pantry=counter(-6.65,-4.63,1.42,1.25,mint);
  for(const [x,z,tint] of [[-.37,.12,'#cf8b54'],[.02,-.12,'#728b58'],[.37,.16,'#bf5952']]) {
    cylinder(pantry,x,1.15,z,.146,.15,.28,tint,9);
    cylinder(pantry,x,1.30,z,.162,.16,.045,cream,9);
  }
  const rack=group(model,.09,.12,-5.35);
  prism(rack,0,1.59,.18,1.54,.085,.45,.055,cream);
  for(let i=0;i<4;i++) {
    const x=(i-1.5)*.32;
    cylinder(rack,x,1.75,.21,.105,.119,.15,i%2?'#b85d4c':'#78918a',8);
    cylinder(rack,x,1.831,.21,.113,.114,.037,'#d7bc92',8);
  }
  prism(rack,0,2.04,.14,1.43,.073,.39,.061,cream);
  stackPlates(rack,-.41,2.11,.17,.69,5);
  crock(rack,-.01,2.11,.14,.75,'#6e9894');
  crock(rack,.35,2.11,.15,.91,'#b7705f');
  box(rack,0,1.40,.24,1.43,.052,.055,steel);
  for(const [x,s] of [[-.44,.14],[.04,.17],[.47,.11]]) {
    box(rack,x,1.26,.24,.053,.260,.055,steel);
    cylinder(rack,x,1.07,.242,s,s,.063,'#495f68',12).rotation.x=Math.PI/2;
  }

  const cutting=counter(.08,.025,2.82,1.06,mint,'#d5a375',.66);
  const pass=counter(0,4.73,4.87,.93,coral,cream,.65);
  const side=counter(4.83,-.18,1.45,1.01,mint,cream,.63);
  const sink=counter(-4.81,-.04,1.50,1.02,mint,'#98a6a3',.72);
  prism(sink,0,.844,0,.84,.035,.52,.12,'#546e76');
  box(sink,0,.978,-.29,.071,.25,.067,steel);
  box(sink,0,1.102,-.164,.074,.061,.27,steel);
  prism(cutting,-.73,.790,0,.67,.044,.54,.060,'#bc8a60');
  box(cutting,-.65,.835,0,.36,.017,.105,steel).rotation.y=-.32;
  box(cutting,-.41,.849,.078,.15,.039,.08,ink).rotation.y=-.32;
  food(cutting,.50,.789,.055,'sandwich',1.38);
  food(side,0,.79,0,'berries',1.42);
  const greens=['#6e9850','#a1a556','#c49a57'];
  const orchard=['#bd5447','#cd7750','#dea85e'];
  produce(cutting,1.10,.788,-.16,greens);
  crock(cutting,-.12,.789,-.22,.79,'#7d9c89',orchard);
  stackPlates(sink,-.54,.853,-.20,.76,4);
  crock(sink,.54,.85,-.17,.75,'#6d9399');
  produce(side,0,.783,-.31,greens);
  for(const [x,kind] of [[-1.69,'bread'],[-.79,'cake'],[.08,'pizza'],[.94,'sandwich'],[1.79,'berries']]) food(pass,x,.78,0,kind,1.16);
  stackPlates(pass,-2.16,.78,-.10,.92,5);
  stackPlates(pass,2.22,.78,-.09,.84,4);
  crock(pass,-1.21,.78,-.26,.64,'#6d9993',greens);
  crock(pass,1.39,.78,-.27,.61,'#b76e5d');

  for(const x of [-5.97,-.94,6.51]) {
    const lamp=group(model,x,2.52,-4.49);
    box(lamp,0,.03,-.51,.071,.071,1.01,ink);
    cylinder(lamp,0,-.106,0,.13,.29,.21,coral,10);
    cylinder(lamp,0,-.218,0,.25,.26,.045,white,10);
    glow(lamp,0,-.25,0,1.21,'#ffc88a',.60);
  }
  for(const [x,z,top] of [[-7.46,4.53,coral],[7.43,4.53,mint],[-.4,-2.35,mint]]) {
    const crate=group(model,x,.14,z);
    prism(crate,0,0,0,.91,.56,.71,.093,'#a88160');
    for(const y of [.13,.40]) box(crate,0,y,.37,.85,.107,.057,'#cdab7d');
    prism(crate,0,.557,0,.85,.08,.65,.068,top);
    food(crate,.04,.65,.01,'bread',1.34);
  }
  const supplies=group(model,7.77,.129,-1.02);
  produce(supplies,0,0,0,orchard);
  produce(supplies,.16,.015,.55,greens);
  const wash=group(model,-7.65,.129,1.71);
  stackPlates(wash,.07,.03,0,1.30,6);
  crock(wash,0,.045,.49,1.22,'#719694');

  function tile({x,z,rise,kind},i) {
    const tray=group(model,x,.13+rise,z);
    const rare=kind==='gold'||kind==='ruby';
    const color=rare?'#bb644e':kind==='start'?'#466a64':'#536d73';
    prism(tray,0,0,0,1.02,.24,.95,.125,color);
    prism(tray,0,.234,0,.958,.066,.89,.119,rare?'#f0b071':'#a2bab1');
    prism(tray,0,.299,0,.845,.022,.787,.105,rare?'#e7ad7e':'#c0cdc1');
    if(kind==='start') {
      cylinder(tray,0,.359,0,.19,.165,.11,cream,10);
      for(const u of [-1,0,1]) orb(tray,u*.091,.447,0,.088,.098,.093,'#f2d6ad',0);
    } else {
      const dish={gold:'pizza',ruby:'cake',blue:'sandwich',violet:'bread'}[kind];
      food(tray,0,.322,0,dish,1.30).rotation.y=(i%4-1.5)*.21;
    }
  }
  function animate(time) {
    animateSparks?.(time);
    steam.forEach(({cloud,x,y,z,scale,phase})=>{
      const drift=((time*.48+phase)%1+1)%1;
      cloud.position.x=x+(.10+.18*drift)*Math.sin(drift*6.5+phase*TAU);
      cloud.position.y=y+drift*.91*scale;
      cloud.position.z=z+.15*drift;
      cloud.scale.set((.36+drift*.65)*scale,(.47+drift*.23)*scale,1);
      cloud.material.opacity=Math.sin(drift*Math.PI)*.65;
    });
    burner.emissiveIntensity=1.06+.21*Math.sin(time*3.4);
  }
  animate(.4);
  return {tile,animate};
}
