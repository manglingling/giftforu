import {groveWaters} from './grove-water.js';

const wood='#84624a';
const cream='#d9bd8b';
const moss='#6d935a';
const dark='#475e55';

export function buildGrove(kit, track) {
  const {model,scene,group,prism,box,cylinder,orb,branch,ring,glow,lit,rand}=kit;
  const lanterns=[], fireflies=[];
  const warm=lit('#ffcb83',.53);
  const waters=groveWaters(kit,track);

  const floorTint=['#88a76f','#82a36a','#8ba96e'];
  for(let j=-4;j<=4;j++) for(let i=-6;i<=6;i++) {
    const x=i*1.18,z=j*1.18;
    if((Math.abs(i)===6&&Math.abs(j)>=4)||waters.wet(x,z,.53)) continue;
    prism(model,x,.1205,z,1.169,.006,1.169,.064,floorTint[(i+j+21)%3]);
  }
  function tree(parent,x,y,z,size=1) {
    const root=group(parent,x,y,z);
    root.scale.setScalar(size);
    branch(root,[0,0,0],[-.13,1.42,.035],.32,'#785b45');
    branch(root,[-.12,1.16,.03],[.02,2.16,-.10],.23,'#7e644a');
    for(const [a,dx,dz] of [[-.52,-.05,.19],[.48,.07,.23],[.11,-.18,-.46]]) {
      branch(root,[0,.30,0],[a,.038,dx+dz],.166,'#695744');
    }
    for(const [x,y,z] of [[-.62,1.78,.14],[.60,1.95,-.12],[.17,2.23,-.39]]) {
      branch(root,[-.09,1.18,0],[x,y,z],.123,'#7d6145');
    }
    for(const [i,[x,y,z,r]] of [[-.64,1.86,.13,.63],[.65,2.02,-.13,.62],[-.23,2.26,-.30,.71],[.29,2.42,-.24,.56],
      [.04,2.04,.36,.57],[-.46,2.25,.12,.49]].entries()) {
      orb(root,x,y,z,r,r*.69,r*.91,['#739553','#829d59','#607d48'][i%3],1).rotation.y=i*.74;
    }
  }
  tree(model,-6.36,.105,-4.08,1.55);
  tree(model,-6.67,.102,1.72,.64);
  tree(model,6.53,.103,-.64,.59);
  tree(model,6.23,.104,4.33,.65);
  tree(model,-3.78,.101,-5.25,.45);

  function basket(parent,x,y,z,kind,size=.76) {
    const tub=group(parent,x,y,z);
    tub.scale.setScalar(size);
    cylinder(tub,0,.097,0,.188,.150,.186,'#a87954',9);
    ring(tub,0,.178,0,.173,.015,cream,true,18);
    for(const [bx,bz] of [[-.065,.056],[.061,.043],[0,-.062]]) {
      orb(tub,bx,.196,bz,.047,.048,.047,kind,0);
    }
  }
  function lamp(parent,x,z,height=.72) {
    box(parent,x,height*.5,z,.065,height,.067,wood);
    prism(parent,x,height-.004,z,.145,.040,.146,.021,cream);
    prism(parent,x,height+.035,z,.122,.113,.123,.017,warm);
    prism(parent,x,height+.145,z,.163,.052,.161,.026,dark);
    const light=glow(parent,x,height+.092,z,.79,'#ffc36f',.37);
    lanterns.push({light,phase:lanterns.length*1.63});
  }
  function hut(x,z) {
    const stand=group(model,x,.116,z);
    prism(stand,0,0,0,1.72,.12,.85,.094,cream);
    prism(stand,0,.117,0,1.58,.35,.73,.087,wood);
    for(const side of [-1,1]) box(stand,side*.69,.613,.255,.081,.62,.082,cream);
    box(stand,0,.629,-.29,1.53,.57,.068,'#6b7051');
    const left=box(stand,0,1.0,.21,1.87,.080,.51,'#789156');
    const right=box(stand,0,1.0,-.21,1.87,.080,.51,'#5f7c48');
    left.rotation.x=.33;
    right.rotation.x=-.33;
    box(stand,0,1.095,0,1.92,.058,.075,cream);
    basket(stand,-.38,.478,.063,'#a36353',.81);
    basket(stand,.31,.478,.045,'#9eab60',.77);
    lamp(stand,1.14,.21,.71);
  }
  hut(3.71,-5.17);

  const rest=group(model,.03,.111,-.29);
  prism(rest,0,0,0,1.78,.13,1.20,.20,'#a9ad80');
  for(const side of [-1,1]) {
    box(rest,side*.48,.273,-.15,.30,.090,.53,cream);
    box(rest,side*.48,.178,-.15,.12,.154,.39,wood);
  }
  cylinder(rest,0,.264,-.13,.202,.172,.265,'#8a7254',10);
  basket(rest,.04,.395,-.124,'#9a6054',.69);
  lamp(rest,-.77,.33,.59);

  const packing=group(model,-.09,.11,-5.15);
  prism(packing,0,0,0,1.25,.13,.64,.11,'#a8a26d');
  for(const x of [-.40,.40]) box(packing,x,.29,-.015,.084,.33,.213,wood);
  prism(packing,0,.432,0,1.05,.09,.47,.083,cream);
  basket(packing,-.29,.524,-.052,'#ba7854',.64);
  basket(packing,.24,.523,.042,'#8a9c55',.81);
  lamp(packing,-.72,.095,.58);

  for(const [x,z] of [[-6.95,3.62],[6.83,2.35],[-1.49,-.54]]) {
    const supplies=group(model,x,.107,z);
    prism(supplies,0,0,0,.66,.086,.56,.085,'#a8a26d');
    basket(supplies,-.17,.088,-.04,'#c38854',.76);
    basket(supplies,.17,.088,.08,'#8e9f59',.60);
  }
  function garden(x,z,angle,palette) {
    const bed=group(model,x,.121,z);
    bed.rotation.y=angle;
    prism(bed,0,0,0,1.30,.119,.71,.085,'#a58560');
    prism(bed,0,.115,0,1.16,.042,.61,.069,'#64754e');
    for(const [i,[u,v]] of [[-.40,.12],[-.20,-.13],[.03,.135],[.19,-.142],[.42,.10]].entries()) {
      const h=.11+(i%3)*.028;
      cylinder(bed,u,.15+h*.5,v,.015,.021,h,'#5b8854',5);
      orb(bed,u,.15+h,v,.071,.054,.068,palette[i%palette.length],0);
      orb(bed,u-.065,.18+h*.47,v,.068,.023,.049,'#88a75b',0).rotation.z=.31;
    }
  }
  garden(-6.52,3.06,.19,['#d48572','#e1bf71','#bd92ae']);
  garden(6.69,.79,-.12,['#e5ba6c','#d99387','#dbb6cb']);
  garden(-1.69,1.20,-.29,['#c08ba0','#edcb91','#d98c77']);

  const post=group(model,.38,.119,-2.42);
  prism(post,0,0,0,.80,.102,.53,.09,'#a6aa82');
  for(const x of [-.27,.27]) box(post,x,.372,0,.059,.62,.064,wood);
  box(post,0,.534,.017,.72,.246,.084,cream);
  box(post,0,.674,.017,.74,.058,.096,'#78985d');
  for(const x of [-.19,0,.19]) orb(post,x,.533,.076,.042,.035,.026,'#75995d',0);
  lamp(post,.59,-.05,.54);
  basket(post,-.53,.02,.135,'#bd8959',.62);

  for(const [x,z,tone] of [[-5.96,-.25,'#b69b74'],[6.20,-2.53,'#aaba8a'],[2.63,4.92,'#ba9f79']]) {
    const marker=group(model,x,.12,z);
    prism(marker,0,0,0,.56,.081,.48,.087,tone);
    for(let i=0;i<2;i++) {
      const dx=i*.21-.13;
      cylinder(marker,dx,.156,0,.041,.047,.150,'#d5bd95',6);
      orb(marker,dx,.246+i*.04,0,.087-i*.018,.063,.091,i?'#c69171':'#b77c6e',0);
    }
  }
  for(const [x,z] of [[-4.05,1.39],[2.75,.87],[-5.22,-3.18],[5.70,4.72]]) {
    for(let i=0;i<3;i++) {
      const y=.32+i*.13;
      fireflies.push({glint:glow(model,x,y,z,.24,'#ffdd91',.46),x:x+i*.18,y,z:z-i*.14,phase:i*1.45+x});
    }
  }
  for(let i=0;i<145;i++) {
    const x=(rand()-.5)*15.70,z=(rand()-.5)*10.58;
    if(Math.max(0,Math.abs(x)-6.79)+Math.max(0,Math.abs(z+.12)-4.47)>1.52) continue;
    if(Math.abs(x)<6.55&&Math.abs(z)<4.57&&i%3) continue;
    if(track.some(t=>Math.hypot(t.x-x,t.z-z)<.74)||waters.wet(x,z,.16)) continue;
    if(Math.hypot(x,z)<1.45||Math.hypot(x-3.71,z+5.17)<1.18) continue;
    const tuft=orb(model,x,.127,z,.135+rand()*.15,.055+rand()*.11,.135+rand()*.10,
      i%5?'#658950':'#c5a87b',0);
    tuft.rotation.y=rand()*6.28;
  }

  function satellite(x,y,z,w,d,tint,features) {
    const ledge=group(scene,x,y,z);
    prism(ledge,0,-.21,0,w,.23,d,.18,tint);
    prism(ledge,0,-.66,0,w*.86,.45,d*.82,.13,'#61796c');
    prism(ledge,.13,-1.06,0,w*.58,.44,d*.56,.09,'#475e59');
    features(ledge);
  }
  satellite(-11.05,-2.28,2.8,2.06,1.41,moss,ledge=>{
    tree(ledge,-.23,.014,0,.58);
    orb(ledge,.53,.106,.36,.18,.16,.20,'#8b9984',0);
  });
  satellite(10.48,-1.47,-1.83,2.91,1.58,'#86a363',ledge=>{
    const pool=cylinder(ledge,.34,.041,.03,.52,.53,.052,'#69aeb0',12);
    pool.scale.z=.63;
    basket(ledge,-.59,.042,.27,'#bc865b',.72);
    lamp(ledge,-.71,-.18,.55);
  });
  satellite(9.48,1.50,-9.11,1.47,1.16,'#73925b',ledge=>{
    orb(ledge,0,.46,0,.36,.59,.27,'#8ca18e',0).rotation.z=.15;
  });

  function tile({x,z,rise,kind}) {
    const stone=group(model,x,.13+rise,z);
    const rare=kind==='gold'||kind==='ruby';
    stone.name='grove-tile';
    if(rise>.045&&!waters.overBridge({x,z})&&!waters.wet(x,z,.12)) prism(stone,0,-rise,0,.94,rise,.875,.13,dark);
    prism(stone,0,0,0,1.015,.24,.950,.130,rare?'#9a784f':'#57776b');
    prism(stone,0,.234,0,.955,.065,.888,.120,rare?'#dab481':'#b5c4a2');
    prism(stone,0,.298,0,.84,.026,.782,.105,rare?'#ccaa74':'#a0b98e');
    if(kind==='start') {
      cylinder(stone,0,.361,0,.196,.163,.080,'#7a945b',9);
      ring(stone,0,.406,0,.158,.026,lit('#d3eba4',.52),true,20);
    } else if(kind==='gold') {
      basket(stone,0,.324,0,'#d3a25f',1.10);
    } else if(kind==='ruby') {
      cylinder(stone,0,.348,0,.165,.199,.048,'#997355',7);
      for(let i=0;i<5;i++) {
        const angle=i*Math.PI*.4;
        orb(stone,Math.cos(angle)*.093,.414,Math.sin(angle)*.093,.074,.045,.074,'#c57d94',0);
      }
      orb(stone,0,.433,0,.051,.052,.051,'#e3bb66',0);
    } else if(kind==='blue') {
      for(const [x,z] of [[-.086,.039],[.078,.038],[.009,-.064]]) orb(stone,x,.382,z,.070,.064,.069,'#648ead',0);
    } else {
      orb(stone,-.072,.380,0,.095,.041,.112,'#699b58',0).rotation.z=.40;
      orb(stone,.082,.385,-.021,.101,.044,.107,'#8cb062',0).rotation.z=-.41;
    }
  }

  function animate(time) {
    lanterns.forEach(({light,phase})=>{light.material.opacity=.36+.081*Math.sin(time*2.4+phase);});
    waters.animate(time);
    fireflies.forEach(({glint,x,y,z,phase})=>{
      glint.position.set(x+.18*Math.sin(time*.95+phase),y+.18*Math.cos(time*1.3+phase),z+.15*Math.cos(time*.81+phase));
      glint.material.opacity=.36+.17*Math.sin(time*2.1+phase);
    });
  }
  animate(.6);
  return {tile,animate};
}

