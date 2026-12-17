import * as T from './three.module.min.js';
import {buildGrove} from './grove-scene.js';
import {buildKitchen} from './kitchen-scene.js';
import {buildCandy} from './candy-scene.js';
import {buildScrap} from './scrap-scene.js';
import {buildSkyEffects,buildDriftingLeaves} from './scene-effects.js';

const TAU = Math.PI * 2;
const STEP = 1.09;
const TILE_BASE = .13;
const PAWN_BASE = .50;

function playerMarker(market) {
  const themes={
    astral:{ink:'#392658',fill:'#a273e3',edge:'#ffe6a5',glyph:'M96 49 104 73 129 81 104 89 96 113 88 89 63 81 88 73Z'},
    kitchen:{ink:'#732f3b',fill:'#e37d53',edge:'#fff0ba',glyph:'M73 106V83C56 79 60 60 75 62C80 47 111 47 117 62C132 60 136 79 119 83V106ZM73 94H119'},
    scrap:{ink:'#49352e',fill:'#bd644f',edge:'#ffdfa0',glyph:'M96 110C77 97 61 82 62 70C63 52 84 51 96 68C108 51 129 52 130 70C131 82 115 97 96 110Z'},
    candy:{ink:'#673559',fill:'#d47da6',edge:'#ffe7ae',glyph:'M85 96A28 28 0 1 1 109 100A28 28 0 0 1 85 96ZM82 98 65 120M90 72C87 62 103 60 108 69C117 84 96 93 85 83'},
    grove:{ink:'#174c43',fill:'#68a366',edge:'#efffc4',glyph:'M125 52C119 60 120 84 107 95C92 108 71 101 72 85C73 61 95 67 125 52ZM65 111 109 69'}
  };
  const {ink,fill,edge,glyph}=themes[market]??themes.astral;
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=192;
  const ctx=canvas.getContext('2d');
  const pin=new Path2D('M96 169 65 133C36 120 24 98 30 71C36 38 64 20 96 20C128 20 156 38 162 71C168 98 156 120 127 133Z');
  ctx.shadowColor=edge;
  ctx.shadowBlur=14;
  ctx.fillStyle=ink;
  ctx.fill(pin);
  ctx.shadowBlur=0;
  ctx.strokeStyle=edge;
  ctx.lineWidth=6;
  ctx.lineJoin='round';
  ctx.stroke(pin);
  const enamel=ctx.createLinearGradient(0,31,0,132);
  enamel.addColorStop(0,fill);
  enamel.addColorStop(1,ink);
  ctx.beginPath();
  ctx.arc(96,81,48,0,TAU);
  ctx.fillStyle=enamel;
  ctx.fill();
  ctx.lineWidth=7;
  ctx.lineCap='round';
  ctx.stroke(new Path2D(glyph));

  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const marker=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}));
  marker.name='player-marker';
  marker.center.set(.5,.115);
  marker.position.y=1.06;
  marker.renderOrder=100;
  return marker;
}

function shuffle(items) {
  for(let i=items.length-1;i>0;i--) {
    const j=Math.floor(Math.random()*(i+1));
    [items[i],items[j]]=[items[j],items[i]];
  }
  return items;
}

export function tilesFor(market) {
  const rewards=['blue','violet','ruby','gold'];
  const tiles=market.track.map(([col,row,rise,kind])=>({col,row,x:col*STEP,z:row*STEP,rise,kind}));
  const cells=tiles.map((tile,index)=>({tile,index})).filter(({tile})=>tile.kind!=='start');
  for(const cell of cells) {
    cell.neighbors=cells.filter(other=>{
      if(other===cell) return false;
      const distance=Math.max(Math.abs(cell.tile.col-other.tile.col),Math.abs(cell.tile.row-other.tile.row));
      const steps=Math.abs(cell.index-other.index);
      return distance<=1||steps===1||steps===tiles.length-1;
    });
  }
  const perKind=Math.floor(cells.length/rewards.length), extra=cells.length%rewards.length;
  const remaining=Object.fromEntries(shuffle([...rewards]).map((kind,i)=>[kind,perKind+Number(i<extra)]));
  let budget;

  function place(left) {
    if(!left) return true;
    if(--budget<0) return false;
    let next, choices;
    for(const cell of cells) {
      if(cell.reward) continue;
      const available=rewards.filter(kind=>remaining[kind]>0&&!cell.neighbors.some(other=>other.reward===kind));
      if(!available.length) return false;
      if(!choices||available.length<choices.length) {
        next=cell;
        choices=available;
      }
    }
    for(const kind of shuffle(choices)) {
      if(budget<0) break;
      next.reward=kind;
      remaining[kind]--;
      if(place(left-1)) return true;
      remaining[kind]++;
    }
    next.reward=undefined;
    return false;
  }

  // Restart stalled searches so a difficult shuffle rarely delays the first frame.
  let complete=false;
  for(let attempt=0;attempt<8&&!complete;attempt++) {
    shuffle(cells).sort((a,b)=>b.neighbors.length-a.neighbors.length);
    budget=180;
    complete=place(cells.length);
  }
  budget=Infinity;
  if(!complete&&!place(cells.length)) throw new Error('No balanced reward layout for this market');
  for(const {tile,reward} of cells) tile.kind=reward;
  return tiles;
}

export function donationButton(label) {
  const button=document.createElement('button');
  button.type='button';
  button.className='donation-trigger';
  button.setAttribute('aria-label',label);
  return button;
}

export function createScene(host, {position, track, market, reducedMotion, donationLabels, onDonate}) {
  const forest=market==='grove';
  const kitchen=market==='kitchen';
  const candy=market==='candy';
  const scrap=market==='scrap';
  const astral=!forest&&!kitchen&&!candy&&!scrap;
  const renderer = new T.WebGLRenderer({antialias:true, alpha:true, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  host.append(renderer.domElement);
  const scene = new T.Scene();
  const model = new T.Group();
  scene.add(model);
  const camera = new T.OrthographicCamera(-10, 10, 10, -10, .1, 125);
  const geometry = new Map();
  const materials = new Map();
  const lights = new Map();
  let seed = 12325;
  function rand() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function mat(color, metalness = .17, roughness = .64) {
    if (typeof color !== 'string') return color;
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({color, metalness, roughness, flatShading:true}));
    return materials.get(color);
  }
  function lit(color, intensity = .7) {
    const key = `${color}/${intensity}`;
    if (!lights.has(key)) lights.set(key, new T.MeshStandardMaterial({color, emissive:color, emissiveIntensity:intensity, roughness:.52}));
    return lights.get(key);
  }
  function mesh(parent, geo, color, x = 0, y = 0, z = 0, shadow = true) {
    const obj = new T.Mesh(geo, Array.isArray(color) ? color : mat(color));
    obj.position.set(x, y, z);
    obj.castShadow = shadow;
    obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  function cached(key, make) {
    if (!geometry.has(key)) geometry.set(key, make());
    return geometry.get(key);
  }
  function box(parent, x,y,z, w,h,d, color, shadow = true) {
    const geo = cached(`b${w},${h},${d}`, () => new T.BoxGeometry(w,h,d));
    return mesh(parent, geo, color, x,y,z, shadow);
  }
  function cylinder(parent,x,y,z, top,bottom,h, color, sides = 12) {
    const geo = cached(`c${top},${bottom},${h},${sides}`, () => new T.CylinderGeometry(top,bottom,h,sides));
    return mesh(parent, geo, color, x,y,z);
  }
  function crystal(parent,x,y,z, rad,h, color, detail = 0) {
    const geo = cached(`o${detail}`, () => new T.OctahedronGeometry(1, detail));
    const obj = mesh(parent, geo, color, x,y,z);
    obj.scale.set(rad,h,rad);
    return obj;
  }
  function ring(parent,x,y,z, radius,thickness,color, horizontal = false, sides = 72) {
    const geo = cached(`r${radius},${thickness},${sides}`, () => new T.TorusGeometry(radius,thickness,8,sides));
    const obj = mesh(parent, geo, color, x,y,z,false);
    if (horizontal) obj.rotation.x = Math.PI / 2;
    return obj;
  }
  function group(parent,x=0,y=0,z=0) {
    const obj = new T.Group();
    obj.position.set(x,y,z);
    parent.add(obj);
    return obj;
  }
  function prism(parent,x,y,z,w,h,d,cut,color) {
    const geo = cached(`p${w},${h},${d},${cut}`, () => {
      const shape = new T.Shape();
      const u = w / 2, v = d / 2;
      const path = [[-u+cut,-v],[u-cut,-v],[u,-v+cut],[u,v-cut],[u-cut,v],[-u+cut,v],[-u,v-cut],[-u,-v+cut]];
      path.forEach(([a,b], i) => i ? shape.lineTo(a,b) : shape.moveTo(a,b));
      shape.closePath();
      return new T.ExtrudeGeometry(shape,{depth:h,bevelEnabled:false}).rotateX(-Math.PI/2);
    });
    return mesh(parent,geo,color,x,y,z);
  }
  function star(parent,x,y,z, radius, depth, color, tips = 4) {
    const geo = cached(`s${radius},${depth},${tips}`, () => {
      const shape = new T.Shape();
      for (let i=0; i<tips*2; i++) {
        const angle = Math.PI / 2 + i * Math.PI / tips;
        const r = i % 2 ? radius*.35 : radius;
        const px = Math.cos(angle)*r, py = Math.sin(angle)*r;
        if (i) shape.lineTo(px,py); else shape.moveTo(px,py);
      }
      shape.closePath();
      return new T.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelSize:depth*.55,bevelThickness:depth*.38,bevelSegments:1}).translate(0,0,-depth/2);
    });
    return mesh(parent,geo,color,x,y,z,false);
  }

  const brass = mat('#b77842', .63, .36);
  const brightBrass = mat('#ffc87b', .45, .37);
  const oldGold = mat('#76503e', .42, .56);
  const darkStone = mat('#332841');
  const warmDark = mat('#482f43');
  const warmStone = mat('#784e58');
  const warmLight = lit('#ffb85e',1.36);
  const ivory = lit('#ffdda0',.65);
  const aqua = lit('#82f5e8',.57);
  const violet = lit('#bd8aff',.75);

  scene.add(new T.HemisphereLight(forest?'#dff8ff':kitchen?'#fbe0bf':candy?'#fff0e9':scrap?'#efe9d9':'#eac9ff', forest?'#385736':kitchen?'#294b58':candy?'#6f4a65':scrap?'#798e94':'#4e274d', scrap?2.03:forest?2.32:2.18));
  const key = new T.DirectionalLight(forest?'#fff1bc':kitchen?'#ffe6bd':candy?'#fff0c8':scrap?'#ffdfae':'#ffe0b1', scrap?3.5:forest?3.4:3.12);
  key.position.set(scrap?-8:-7, scrap?15:14, scrap?10:8);
  key.castShadow = true;
  key.shadow.mapSize.set(1536,1536);
  key.shadow.camera.left = -13;
  key.shadow.camera.right = 13;
  key.shadow.camera.top = scrap?15:forest?14:12;
  key.shadow.camera.bottom = forest||scrap?-15:-12;
  key.shadow.normalBias = .035;
  key.shadow.bias = -.00018;
  key.shadow.intensity = scrap?.74:.65;
  scene.add(key);
  const rim = new T.DirectionalLight(forest?'#a1ffe6':kitchen?'#92dadd':candy?'#a9c8ff':scrap?'#a6e9ff':'#aa93ff', candy?1.15:forest||scrap?1.25:2.12);
  rim.position.set(10,6,-10);
  scene.add(rim);
  const arcade = new T.PointLight(forest?'#e7ffd0':candy?'#ffb395':'#ff994f', forest?13:candy?24:32, 11, 2);
  arcade.position.set(-.8, 4, -4.7);
  if(!scrap) scene.add(arcade);

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const brush = glowCanvas.getContext('2d');
  const gradient = brush.createRadialGradient(64,64,0,64,64,64);
  gradient.addColorStop(0,'rgba(255,255,255,1)');
  gradient.addColorStop(.12,'rgba(255,255,255,.72)');
  gradient.addColorStop(.35,'rgba(255,255,255,.24)');
  gradient.addColorStop(1,'rgba(255,255,255,0)');
  brush.fillStyle=gradient;
  brush.fillRect(0,0,128,128);
  const glowTexture = new T.CanvasTexture(glowCanvas);
  function glow(parent,x,y,z,size,color,opacity=.65, depthTest=true) {
    const sprite = new T.Sprite(new T.SpriteMaterial({map:glowTexture,color,opacity,transparent:true,depthWrite:false,depthTest,blending:T.AdditiveBlending}));
    sprite.position.set(x,y,z);
    sprite.scale.set(size,size,1);
    parent.add(sprite);
    return sprite;
  }

  function cloudTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    for (let i=0;i<185;i++) {
      const x = 55+rand()*402, y = 54+rand()*140;
      const fade = Math.sin((x/512)*Math.PI)**2 * Math.sin((y/256)*Math.PI)**2;
      const r = 11+rand()*43;
      const shade = 224 + Math.floor(rand()*31);
      const gr = ctx.createRadialGradient(x,y,0,x,y,r);
      gr.addColorStop(0, `rgba(${shade},${shade},255,${fade*.17})`);
      gr.addColorStop(.45, `rgba(${shade},${shade},255,${fade*.085})`);
      gr.addColorStop(1, `rgba(${shade},${shade},255,0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(x-r,y-r,r*2,r*2);
    }
    return new T.CanvasTexture(canvas);
  }
  const atmosphere = group(scene);
  const cloudMap = cloudTexture();
  const clouds = [];
  const cloudCount=forest?16:kitchen||candy||scrap?0:30;
  for (let i=0; i<cloudCount; i++) {
    const angle = i/cloudCount*TAU;
    const range = 11 + rand()*22;
    const size = 7 + rand()*16;
    const cloud = new T.Sprite(new T.SpriteMaterial({map:cloudMap,color:forest?'#e3f3ff':i%4===0?'#d69e9e':i%3===0?'#aba7ed':'#9d799e',opacity:forest?.20+rand()*.28:.17+rand()*.25,transparent:true,depthWrite:false}));
    cloud.position.set(Math.cos(angle)*range,-3-rand()*6.6,Math.sin(angle)*range);
    cloud.scale.set(size,size*.48,1);
    atmosphere.add(cloud);
    clouds.push({cloud, x:cloud.position.x, z:cloud.position.z, phase:rand()*TAU});
  }
  for (let i=0; i<(astral?13:0); i++) {
    const cloud = new T.Sprite(new T.SpriteMaterial({map:cloudMap,color:i%2?'#c5a7d6':'#b791a8',opacity:.28,transparent:true,depthWrite:false}));
    const size = 12+rand()*12;
    cloud.position.set((rand()-.5)*85, -1+rand()*11, -25-rand()*20);
    cloud.scale.set(size,size*.44,1);
    atmosphere.add(cloud);
  }
  const dustPositions = [], dustColors = [];
  const colors = ['#ffe2a6', '#c8a4ff', '#fff5d5', '#eeb094'].map(value => new T.Color(value));
  for (let i=0;i<420;i++) {
    const angle = rand()*TAU;
    const distance = 9 + rand()*46;
    dustPositions.push(Math.sin(angle)*distance,-14+rand()*40,Math.cos(angle)*distance);
    const color = colors[Math.floor(rand()*colors.length)].clone().multiplyScalar(.42 + rand()*.62);
    dustColors.push(color.r,color.g,color.b);
  }
  const dustGeo = new T.BufferGeometry();
  dustGeo.setAttribute('position', new T.Float32BufferAttribute(dustPositions,3));
  dustGeo.setAttribute('color', new T.Float32BufferAttribute(dustColors,3));
  atmosphere.add(new T.Points(dustGeo,new T.PointsMaterial({vertexColors:true,size:.20,map:glowTexture,blending:T.AdditiveBlending,transparent:true,depthWrite:false})));
  for (const [x,y,z,size] of [[-13,4,-8,.8],[12,5,-9,.9],[11,-1,4,.8],[-11,1,6,.7],[-7,8,-10,.9],[6,7,-13,.7]]) {
    glow(atmosphere,x,y,z,size,'#ffd794',.78);
    star(atmosphere,x,y,z,size*.13,.012,ivory);
  }

  function orb(parent,x,y,z,rx,ry,rz,color,detail=1) {
    const item=mesh(parent,cached(`orb-${detail}`,()=>new T.IcosahedronGeometry(1,detail)),color,x,y,z);
    item.scale.set(rx,ry,rz);
    return item;
  }
  function branch(parent,from,to,radius,color) {
    const a=new T.Vector3(...from), b=new T.Vector3(...to), delta=b.clone().sub(a);
    const limb=cylinder(parent,...a.clone().addScaledVector(delta,.5).toArray(),radius*.55,radius,delta.length(),color,7);
    limb.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),delta.normalize());
  }
  function bear(x,z,scale) {
    const toy=group(model,x,.14,z);
    toy.scale.setScalar(scale);
    toy.rotation.y=-.20;
    const fur='#ac6952', tan='#e2ad7f', eyes='#3b233b';
    orb(toy,0,.43,0,.40,.46,.33,fur);
    orb(toy,0,.48,.28,.24,.30,.09,tan);
    orb(toy,0,1.0,.04,.43,.37,.36,fur);
    for(const side of [-1,1]) {
      orb(toy,side*.32,1.27,0,.183,.181,.140,fur);
      orb(toy,side*.33,1.28,.105,.107,.114,.067,tan);
      orb(toy,side*.135,1.02,.350,.038,.042,.029,eyes);
      orb(toy,side*.31,.19,.20,.22,.17,.26,fur);
      orb(toy,side*.40,.47,0,.135,.31,.14,fur).rotation.z=side*.34;
      crystal(toy,side*.13,.73,.34,.14,.10,'#e65b89').rotation.z=side*.45;
    }
    orb(toy,0,.913,.337,.183,.125,.099,tan);
    orb(toy,0,.948,.421,.071,.046,.033,eyes);
    orb(toy,0,.73,.361,.075,.064,.043,'#ff8ba7');
  }
  function starMarketLollipop(x,z,scale,color) {
    const sweet=group(model,x,.14,z);
    sweet.scale.setScalar(scale);
    sweet.rotation.set(0,.15,.18);
    cylinder(sweet,0,.52,0,.033,.043,1.03,'#f9cfba',9);
    cylinder(sweet,0,1.12,0,.34,.34,.085,color,36).rotation.x=Math.PI/2;
    const dots=Array.from({length:55},(_,i)=>{
      const t=i/54, a=t*TAU*2.35, r=.286*t;
      return new T.Vector3(Math.cos(a)*r,1.12+Math.sin(a)*r,.053);
    });
    mesh(sweet,new T.TubeGeometry(new T.CatmullRomCurve3(dots),56,.018,5,false),'#fff1d1');
  }
  const diorama={model,box,prism,cylinder,ring,orb,group,glow,lit,cloudMap,glowTexture,reducedMotion};
  const sharedTheme={model,scene,cached,group,mesh,prism,cylinder,reducedMotion};
  const themedSet=forest?buildGrove({...diorama,scene,branch,rand},track):kitchen?buildKitchen(diorama):
    candy?buildCandy(sharedTheme,track):scrap?buildScrap({...sharedTheme,renderer,labels:donationLabels}):null;
  const donation=themedSet?.donation;
  let animateAmbience;
  if(!reducedMotion) {
    if(astral) animateAmbience=buildSkyEffects(scene,glowTexture);
    if(forest) animateAmbience=buildDriftingLeaves(scene);
  }
  if(astral) {
  prism(model,0,-.16,0,17.25,.24,12.25,.68,warmStone);
  prism(model,0,-.36,0,17.53,.19,12.53,.72,brass);
  prism(model,0,-.89,0,17.48,.54,12.48,.74,warmDark);
  prism(model,0,-1.04,0,17.24,.16,12.26,.78,brass);
  prism(model,0,-1.29,0,16.85,.25,11.86,.83,darkStone);
  prism(model,0,-1.57,0,16.21,.28,11.18,.89,oldGold);
  prism(model,0,-1.97,0,15.65,.40,10.61,1.02,'#41304d');
  prism(model,0,-2.38,0,13.9,.42,9.12,1.14,'#392b48');
  prism(model,0,-2.74,0,11.8,.36,7.55,1.30,'#2e233e');

  const stones = ['#765463','#6d4c59','#694653','#78545c','#5d4356','#835761'];
  const trim = ['#69435d','#976463','#8b5764','#744857'];
  for (let j=0;j<20;j++) {
    for (let i=0;i<25;i++) {
      const x = (i-12)*.655 + (j%2 ? .13 : -.05);
      const z = (j-9.5)*.575;
      if (Math.abs(x)>8.03 && Math.abs(z)>5.27) continue;
      box(model,x,.096,z,.636,.03,.557,stones[Math.floor(rand()*stones.length)],false);
    }
  }
  for (const side of [-1,1]) {
    for (let i=-10;i<=10;i++) {
      const x = i*.773;
      prism(model,x,.076,side*5.85,.723,.10,.52,.10,trim[(i+12)%4]);
      box(model,x,-.60,side*6.24,.67,.32,.045,warmStone);
      const inlay = star(model,x,-.595,side*6.27,.112,.014,i%4===0?warmLight:brass);
      if (side<0) inlay.rotation.y=Math.PI;
    }
    for (let i=-6;i<=6;i++) {
      const z = i*.83;
      prism(model,side*8.31,.076,z,.49,.10,.78,.10,trim[(i+8)%4]);
      box(model,side*8.73,-.60,z,.046,.33,.68,warmStone);
      star(model,side*8.77,-.60,z,.11,.013,brass).rotation.y=side*Math.PI/2;
    }
  }

  for (const x of [-7.9,-5.6,-2.9,2.9,5.6,7.9]) {
    for (const z of [-5.55,5.55]) {
      crystal(model,x,-1.6,z,.48,1.49,warmStone).rotation.y=.77;
      crystal(model,x,-2.09,z,.24,.76,brass).rotation.y=.77;
    }
  }
  for (let i=0;i<15;i++) {
    const edge = rand()>.5;
    const fragment = crystal(model,(rand()-.5)*(edge?15:6),-2.9-rand()*1.15,(rand()-.5)*(edge?11:8),.27+rand()*.36,.27+rand()*.60,trim[i%4]);
    fragment.rotation.set(rand(),rand()*3,rand());
  }
  bear(-7.51,3.32,.90);
  bear(6.72,5.20,.68);
  starMarketLollipop(-7.56,-.41,1.0,'#e874a1');
  starMarketLollipop(7.52,-2.98,1.14,'#b674d9');
  starMarketLollipop(-3.52,5.32,.75,'#f1a264');
  }

  const palettes = {
    violet:['#674181','#553462',violet], blue:['#354f78','#463c67',lit('#99d8ff',.68)], gold:['#98594e','#784658',warmLight],
    ruby:['#7d415e','#57354d',lit('#ffa3bb',.73)], start:['#477066','#405357',aqua]
  };
  const tileEdges=[];
  function treasure(parent, color, scale=1) {
    const chest = group(parent,0,0,0);
    chest.scale.setScalar(scale);
    prism(chest,0,.02,0,.58,.23,.42,.055,color);
    prism(chest,0,.235,0,.59,.052,.43,.055,brass);
    prism(chest,0,.281,0,.54,.075,.37,.09,color);
    box(chest,0,.325,0,.12,.071,.427,brightBrass);
    box(chest,0,.226,.222,.105,.11,.04,brightBrass);
    box(chest,0,.222,.246,.034,.053,.012,warmDark);
    for (const x of [-.24,.24]) box(chest,x,.151,.217,.045,.232,.028,brightBrass);
    return chest;
  }
  const terraceWall=mat('#75465d');
  const terraceStone=mat('#56394f');
  const terraceCap=mat('#9f645c');
  track.forEach(({x,z,rise,kind}, i) => {
    if(themedSet) {
      themedSet.tile(track[i],i);
      return;
    }
    const [color,side,edge] = palettes[kind];
    const tile=group(model,x,TILE_BASE+rise,z);
    if (rise>0) {
      // The crossing above the courtyard sits on piers. The outer stairways use solid walls.
      const isBridge=i>=8 && i<=11;
      prism(tile,0,-.14,0,1.08,.14,1.08,.15,terraceCap);
      if (isBridge) {
        prism(tile,0,-.18,0,1.035,.055,1.035,.14,brass);
        if (i===8 || i===11) {
          prism(tile,0,-rise,0,.81,.11,.81,.14,brass);
          prism(tile,0,-rise+.11,0,.61,rise-.25,.61,.13,terraceWall);
          prism(tile,0,-.29,0,.75,.12,.75,.12,brass);
        }
      } else {
        prism(tile,0,-rise,0,1.06,.10,1.06,.12,terraceStone);
        prism(tile,0,-rise+.08,0,1.025,rise-.21,1.025,.13,terraceWall);
        prism(tile,0,-.17,0,1.06,.055,1.06,.12,brass);
        if (rise>=.70) {
          for (const side of [-1,1]) {
            const badgeY=-rise*.53;
            star(tile,0,badgeY,side*.518,.13,.018,brightBrass).rotation.y=side<0?Math.PI:0;
            star(tile,side*.518,badgeY,0,.13,.018,brightBrass).rotation.y=side*Math.PI/2;
          }
        }
      }
    }
    prism(tile,0,0,0,1.04,.25,1.04,.125,side);
    prism(tile,0,.245,0,1.035,.04,1.035,.13,brass);
    tileEdges.push(mesh(tile,cached('tile-rim',()=>{
      const s = new T.Shape();
      function path(target,r,cut) {
        const p=[[-r+cut,-r],[r-cut,-r],[r,-r+cut],[r,r-cut],[r-cut,r],[-r+cut,r],[-r,r-cut],[-r,-r+cut]];
        p.forEach(([u,v],i)=>i ? target.lineTo(u,v):target.moveTo(u,v));
        target.closePath();
      }
      path(s,.476,.103);
      const hole=new T.Path();
      path(hole,.448,.100);
      s.holes.push(hole);
      return new T.ShapeGeometry(s).rotateX(-Math.PI/2);
    }),edge,0,.328,0,false));
    prism(tile,0,.286,0,.96,.038,.96,.12,color);
    const tileStar=star(tile,0,.331,0,.302,.006,side);
    tileStar.rotation.x=-Math.PI/2;
    const token=group(tile,0,.329,0);
    token.rotation.y=(i%5-2)*.095;
    if (kind==='gold') {
      treasure(token,'#b9613e',1.06);
      glow(token,0,.22,.14,.72,'#ffad65',.45);
    } else if (kind==='violet') {
      cylinder(token,0,.042,0,.16,.224,.084,brass,8);
      orb(token,0,.21,0,.133,.133,.133,violet,1);
      ring(token,0,.21,0,.209,.02,brightBrass,false,24).rotation.set(.74,-.36,.44);
      ring(token,0,.21,0,.201,.012,lit('#bd9fff',.68),true,24);
    } else if (kind==='blue') {
      cylinder(token,0,.026,0,.222,.26,.052,brass,8);
      crystal(token,0,.193,0,.136,.225,lit('#8bc8ee',.62)).rotation.y=.73;
      crystal(token,.157,.105,.079,.089,.128,lit('#84a7ff',.48));
      crystal(token,-.149,.09,.051,.081,.112,lit('#9ae7ed',.45));
    } else if (kind==='ruby') {
      const card=prism(token,0,.067,0,.33,.036,.48,.03,brightBrass);
      card.rotation.z=.12;
      prism(token,0,.106,0,.276,.025,.406,.025,'#a65083').rotation.z=.12;
      star(token,0,.143,0,.12,.013,ivory).rotation.x=-Math.PI/2;
    } else {
      ring(token,0,.04,0,.305,.026,aqua,true,24);
      star(token,0,.06,0,.205,.02,ivory).rotation.x=-Math.PI/2;
    }
  });

  let wheel, levitating, orbit;
  const floating=[];
  if(astral) {
  function lantern(parent,x,z,y=.15,h=.89) {
    const lamp=group(parent,x,y,z);
    cylinder(lamp,0,.074,0,.095,.148,.148,brass,8);
    cylinder(lamp,0,h*.51,0,.033,.039,h,oldGold,8);
    cylinder(lamp,0,h+.034,0,.14,.108,.069,brass,8);
    cylinder(lamp,0,h+.13,0,.112,.127,.14,warmLight,8);
    cylinder(lamp,0,h+.226,0,.036,.15,.071,brass,8);
    crystal(lamp,0,h+.284,0,.04,.07,brightBrass);
    glow(lamp,0,h+.133,.017,1.02,'#ffae6a',.74);
    return lamp;
  }
  for (const [x,z] of [[-7.84,4.84],[-7.62,1.93],[-7.64,-1.55],[-7.89,-4.98],[7.77,4.93],[7.75,1.63],[7.76,-1.76],[7.87,-4.83],[-4.57,-5.34],[4.58,-5.35],[-4.46,5.28],[4.68,5.33],[-1.78,4.9]]) {
    lantern(model,x,z);
  }
  function canopy(parent,x,z,kind,scale=1) {
    const stall=group(parent,x,.12,z);
    stall.scale.setScalar(scale);
    const [roof,panel]=kind==='red'?['#a34b61','#69445d']:['#5e658b','#4f466b'];
    prism(stall,0,0,0,2.31,.15,1.43,.16,brass);
    prism(stall,0,.145,0,2.16,.57,1.22,.15,panel);
    prism(stall,0,.60,0,2.24,.09,1.32,.14,brass);
    box(stall,0,.49,.62,1.38,.27,.025,oldGold);
    box(stall,0,.495,.638,1.29,.21,.025,warmLight);
    for (const x of [-.87,-.46,.46,.87]) box(stall,x,.6,.661,.075,1.09,.077,brass);
    box(stall,0,.91,-.492,1.97,.57,.083,panel);
    for (const x of [-.92,.92]) box(stall,x,1.0,-.50,.1,.85,.1,brass);
    prism(stall,0,1.165,0,2.42,.105,1.54,.13,brass);
    const roofBand = [-1.1,-.76,-.42,0,.42,.76,1.1];
    roofBand.forEach((pos,i)=>{
      const piece = box(stall,pos,1.345,.27,.325,.088,.84,i%2===0?roof:brightBrass);
      piece.rotation.x=.42;
      const back = box(stall,pos,1.345,-.27,.325,.088,.84,i%2===0?roof:brightBrass);
      back.rotation.x=-.42;
      box(stall,pos,1.16,.742,.319,.155,.063,i%2===0?roof:brightBrass);
    });
    box(stall,0,1.544,0,2.59,.074,.12,brass);
    const badge=star(stall,0,1.06,.79,.17,.027,ivory);
    badge.rotation.z=Math.PI/4;
    for (const x of [-.68,.67]) {
      cylinder(stall,x,.79,.40,.087,.10,.19,warmLight,6);
      glow(stall,x,.78,.5,.61,'#ffbc6b',.63);
    }
    return stall;
  }
  canopy(model,-6.27,-5.51,'red',.91);
  canopy(model,6.31,-5.48,'blue',.89);
  canopy(model,4.05,-.65,'red',1.12).rotation.y=-.66;
  canopy(model,-4.62,2.56,'blue',.75).rotation.y=.21;
  canopy(model,-2.98,-5.33,'blue',.75);
  canopy(model,3.04,-5.33,'red',.75);

  const arcadeRing=group(model,0,4.15,-5.42);
  arcadeRing.rotation.y=.04;
  wheel=group(arcadeRing);
  ring(wheel,0,0,0,2.70,.12,brass);
  ring(wheel,0,0,.019,2.54,.05,ivory);
  ring(wheel,0,0,-.09,2.17,.037,brightBrass);
  ring(wheel,0,0,.14,.76,.079,brass);
  ring(wheel,0,0,.18,.53,.048,ivory);
  for (let i=0;i<12;i++) {
    const arm=group(wheel);
    arm.rotation.z=i*TAU/12;
    box(arm,0,1.62,-.05,i%3===0?.15:.078,1.50,.12,i%3===0?brass:oldGold);
    crystal(arm,0,2.25,.075,i%3===0?.15:.085,.24,i%3===0?ivory:brightBrass);
    crystal(arm,0,2.71,.018,.085,.15,ivory);
    if (i%3===0) glow(arm,0,2.7,.10,.71,'#ffbb6a',.72);
  }
  star(wheel,0,0,.23,.56,.09,ivory);
  glow(wheel,0,0,.38,2.42,'#fbc371',.72);
  for (const x of [-1.05,1.05]) {
    box(model,x,1.63,-5.49,.30,3.05,.47,oldGold).rotation.z=x*.175;
    prism(model,x*1.14,.10,-5.49,.76,.25,.91,.13,brass);
  }

  const plaza=group(model,-2.18,.14,-.89);
  const plazaRays=group(plaza,0,0,0);
  cylinder(plaza,0,.084,0,1.64,1.72,.168,oldGold,12);
  cylinder(plaza,0,.19,0,1.57,1.62,.071,brightBrass,12);
  cylinder(plaza,0,.245,0,1.47,1.49,.059,'#51456f',32);
  ring(plaza,0,.28,0,1.28,.052,ivory,true);
  ring(plaza,0,.29,0,.90,.027,brightBrass,true);
  ring(plaza,0,.29,0,1.08,.02,violet,true);
  for (let i=0;i<12;i++) {
    const a=i*TAU/12;
    const dial=star(plaza,Math.cos(a)*1.41,.29,Math.sin(a)*1.41,.074,.014,ivory);
    dial.rotation.set(-Math.PI/2,0,-a);
    box(plazaRays,Math.cos(a)*.57,.286,Math.sin(a)*.57,.45,.03,.042,brass).rotation.y=-a;
  }
  cylinder(plaza,0,.375,0,.44,.57,.163,oldGold,8);
  cylinder(plaza,0,.488,0,.35,.45,.08,brightBrass,8);
  levitating=group(plaza,0,.97,0);
  crystal(levitating,0,0,0,.23,.45,lit('#ffd889',1.04)).rotation.y=.8;
  ring(levitating,0,0,0,.50,.025,brightBrass,true).rotation.z=.33;
  ring(levitating,0,0,0,.61,.019,violet,true).rotation.z=-.42;
  glow(levitating,0,0,.08,1.7,'#f7a65d',.65);

  function coin(parent,x,y,z,r,tilt) {
    const c=group(parent,x,y,z);
    cylinder(c,0,0,0,r,r,.069,brightBrass,12);
    ring(c,0,.039,0,r*.76,.016,oldGold,true,24);
    star(c,0,.044,0,r*.61,.012,brass).rotation.x=-Math.PI/2;
    c.rotation.x=tilt;
    c.rotation.z=rand()-.5;
    return c;
  }
  for (const [x,z] of [[-7.51,3.8],[7.52,3.82],[-6.2,5.32],[6.1,5.26],[1.5,4.81],[.2,-2.97],[-4.9,-3.0],[7.62,-3.12],[-3.19,4.48]]) {
    coin(model,x,.17,z,.2+rand()*.13,0);
    coin(model,x+.14,.23,z+.09,.20+rand()*.09,rand()*.28);
    if (rand()>.48) coin(model,x-.21,.36,z-.02,.263,.95);
  }
  for (const [x,z] of [[-7.5,-3.14],[-7.56,2.94],[7.54,2.88],[7.4,-2.61],[2.7,.1],[-4.55,-2.53]]) {
    const crate=prism(model,x,.14,z,.52,.38,.47,.068,'#62415b');
    crate.rotation.y=.2;
    prism(model,x,.52,z,.50,.05,.46,.065,brass).rotation.y=.2;
    star(model,x,.578,z,.143,.012,brightBrass).rotation.x=-Math.PI/2;
  }

  for (const [x,y,z,s] of [[-13,-2,-5,1.5],[12,-3,1,1.19],[13,1,-9,.86],[-12,-2,5,.98],[-17,1,-13,.63],[18,-2,-11,.73]]) {
    const isle=group(scene,x,y,z);
    floating.push({obj:isle,y,phase:rand()*TAU});
    isle.scale.setScalar(s);
    isle.rotation.y=rand();
    prism(isle,0,-.30,0,2.16,.28,1.91,.30,'#63475e');
    prism(isle,0,-.44,0,2.25,.13,2.00,.28,oldGold);
    crystal(isle,0,-.75,0,1.28,1.05,'#4a3b59').rotation.y=.75;
    crystal(isle,0,-.96,0,.51,1.14,'#593d65').rotation.y=.75;
    prism(isle,0,-.031,0,1.68,.13,1.44,.25,'#845b65');
    const obelisk=group(isle,0,.10,0);
    prism(obelisk,0,0,0,.72,.13,.72,.12,oldGold);
    cylinder(obelisk,0,.40,0,.18,.31,.72,'#7b5669',4).rotation.y=Math.PI/4;
    crystal(obelisk,0,.94,0,.23,.39,ivory).rotation.y=.75;
    glow(obelisk,0,.93,.15,1.72,'#ffb678',.51);
    lantern(isle,.68,.65,.097,.52);
  }

  orbit=group(scene,0,-.33,0);
  orbit.rotation.z=-.10;
  orbit.rotation.x=.16;
  function arc(radius, from, length, width, color) {
    const vertices=[], indices=[], vertexColors=[];
    const tone=new T.Color(color);
    for (let i=0;i<=65;i++) {
      const t=i/65, angle=from+t*length;
      const fade=Math.sin(t*Math.PI)**.7;
      const wave=width*fade*(.72+.28*Math.cos(t*Math.PI*3));
      for (const edge of [-.52,.52]) {
        vertices.push(Math.cos(angle)*(radius+wave*edge),.15*Math.sin(angle*2),Math.sin(angle)*(radius+wave*edge));
        const tint=tone.clone().multiplyScalar(.16+fade*(edge>0?.65:.44));
        vertexColors.push(tint.r,tint.g,tint.b);
      }
      if (i<65) { const a=i*2; indices.push(a,a+2,a+1,a+1,a+2,a+3); }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(vertexColors,3));
    geo.setIndex(indices);
    mesh(orbit,geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.78,depthWrite:false,blending:T.AdditiveBlending}),0,0,0,false);
  }
  for(let i=0;i<5;i++) {
    arc(10.65,i*TAU/5,.73,.42,'#ffb971');
    arc(11.10,i*TAU/5+.10,.57,.117,'#ffe2a0');
    arc(10.26,i*TAU/5-.13,.46,.067,'#d79cf5');
  }
  }

  const player=group(model);
  ring(player,0,.025,0,.38,.035,ivory,true,32);
  cylinder(player,0,.074,0,.26,.33,.12,brass,12);
  cylinder(player,0,.15,0,.17,.225,.09,'#486f75',10);
  const cloak=cylinder(player,0,.33,0,.12,.22,.33,forest?'#83a747':kitchen?'#b15145':candy?'#b36293':scrap?'#b6713d':'#519197',7);
  cloak.rotation.y=.25;
  crystal(player,0,.60,0,.174,.17,ivory,1);
  if(kitchen) {
    cylinder(player,0,.750,0,.141,.143,.112,'#ffe1ae',9);
    for(const dx of [-.092,0,.092]) orb(player,dx,.854,0,.097,.115,.102,'#ffe6b9',1);
  } else if(candy) {
    cylinder(player,0,.70,0,.125,.17,.10,'#bb648f',10);
    orb(player,0,.82,0,.147,.11,.137,'#ffd0db',1);
    orb(player,-.069,.87,0,.085,.07,.075,'#ffe5e7',1);
  } else if(scrap) {
    cylinder(player,0,.72,0,.146,.174,.11,'#866b4d',9);
    cylinder(player,0,.815,0,.083,.134,.084,'#e3a656',9);
    box(player,0,.781,.140,.286,.031,.095,'#f0ba68');
  } else {
    cylinder(player,0,.71,0,.022,.19,.125,'#21495d',6);
    crystal(player,0,.766,0,.073,.14,aqua);
  }
  glow(player,0,.37,.08,1.06,'#83e8e2',.57);
  const pointer=playerMarker(market);
  player.add(pointer);

  function dieFace(pips) {
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=128;
    const ctx=canvas.getContext('2d');
    const gr=ctx.createLinearGradient(0,0,128,128);
    gr.addColorStop(0,forest?'#eaf9a8':kitchen?'#fff1be':candy?'#ffdfec':scrap?'#ffdfa3':'#fadcaa');gr.addColorStop(1,forest?'#5e9d64':kitchen?'#e6a063':candy?'#df97bd':scrap?'#ba774e':'#b46254');
    ctx.fillStyle=gr;ctx.fillRect(0,0,128,128);
    ctx.strokeStyle='#ffecbd';ctx.lineWidth=6;ctx.strokeRect(6,6,116,116);
    const dots=[[[64,64]],[[37,37],[91,91]],[[37,37],[64,64],[91,91]],[[37,37],[37,91],[91,37],[91,91]],[[37,37],[37,91],[64,64],[91,37],[91,91]],[[37,34],[37,64],[37,94],[91,34],[91,64],[91,94]]];
    ctx.fillStyle=forest?'#204935':kitchen?'#694741':candy?'#773959':scrap?'#3b4f4d':'#6f3f58';
    dots[pips-1].forEach(([x,y])=>{ctx.beginPath();ctx.arc(x,y,10,0,TAU);ctx.fill();});
    const map=new T.CanvasTexture(canvas);
    map.colorSpace=T.SRGBColorSpace;
    return new T.MeshStandardMaterial({map,roughness:.63,emissive:'#d68261',emissiveIntensity:.35});
  }
  const die=mesh(model,new T.BoxGeometry(.71,.71,.71),[3,4,1,6,2,5].map(dieFace),0,0,0,false);
  die.visible=false;
  const dieLight=glow(model,0,0,0,2.4,'#ffac67',.72);
  dieLight.visible=false;

  const animated = new Set([wheel, levitating, player, die, ...tileEdges, ...(donation?.animated||[]), ...(themedSet?.animated||[])]);
  const batches = new Map();
  model.updateMatrixWorld(true);
  function collect(object) {
    if(animated.has(object)) return;
    if(object.isMesh && !Array.isArray(object.material) && !object.material.transparent) {
      const key=`${object.geometry.id}/${object.material.id}/${object.castShadow}`;
      if(!batches.has(key)) batches.set(key,[]);
      batches.get(key).push(object);
    }
    object.children.forEach(collect);
  }
  collect(model);
  for(const copies of batches.values()) {
    if(copies.length<3) continue;
    const {geometry, material, castShadow}=copies[0];
    const batch = new T.InstancedMesh(geometry,material,copies.length);
    batch.castShadow=castShadow;
    batch.receiveShadow=true;
    copies.forEach((piece,i)=>{
      batch.setMatrixAt(i,piece.matrixWorld);
      piece.removeFromParent();
    });
    model.add(batch);
  }

  const landingColors={C:'#a0edbd',B:'#82ddff',A:'#dba0ff',S:'#ffcb72'};
  const burst=group(model);
  burst.visible=false;
  const energy=()=>new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  const haloMaterial=energy(), waveMaterial=energy(), sparkMaterial=energy();
  const halo=ring(burst,0,.025,0,.50,.038,haloMaterial,true,48);
  const wave=ring(burst,0,.032,0,.52,.022,waveMaterial,true,48);
  const landingGlow=glow(burst,0,.22,0,2.3,'#ffffff',0);
  // Reuse the same glints for each landing, including a ten-draw run.
  const glints=Array.from({length:10},(_,i)=>{
    const light=glow(burst,0,0,0,.42,'#fff5cf',0);
    return {light,angle:TAU*i/10,delay:(i%4)*.052};
  });
  const trail=Array.from({length:5},()=>glow(model,0,0,0,.48,'#ffe6ac',0));
  trail.forEach(light=>{light.visible=false;});
  const beamMaterial=new T.ShaderMaterial({
    uniforms:{color:{value:new T.Color()},strength:{value:0}},
    vertexShader:'varying vec2 tex; void main(){ tex=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader:'varying vec2 tex; uniform vec3 color; uniform float strength; void main(){ float ray=.54+.46*cos(tex.x*37.699); float fade=pow(1.0-tex.y,1.75)*smoothstep(0.0,.15,tex.y); gl_FragColor=vec4(color,fade*ray*strength); }',
    transparent:true, depthWrite:false, blending:T.AdditiveBlending
  });
  mesh(burst,new T.CylinderGeometry(.26,.46,1.9,24,1,true),beamMaterial,0,.96,0,false);
  const sparks=Array.from({length:16},(_,i)=>({
    angle:i*TAU/16+(i%3)*.1,
    speed:.52+(i%5)*.18,
    height:.60+(i%6)*.26,
    model:crystal(burst,0,0,0,.06,.11,sparkMaterial)
  }));
  sparks.forEach(({model})=>{ model.castShadow=false; });

  let activePosition=position;
  const initial=track[position];
  player.position.set(initial.x,PAWN_BASE+initial.rise,initial.z);
  const views={
    overview:{azimuth:.22,pole:.87,wide:1,portrait:candy?1.27:1},
    closeup:{azimuth:.26,pole:.94,wide:2.38,portrait:2.85},
    detail:{azimuth:.30,pole:.90,wide:4.42,portrait:5.25}
  };
  let view=views.overview;
  let {azimuth,pole}=view;
  let zoom=1;
  let smoothAzimuth=azimuth, smoothPole=pole, smoothZoom=1;
  const aim=new T.Vector3();
  const touchScreen=matchMedia('(pointer: coarse)');
  const entrance=reducedMotion?null:{start:null,duration:920};
  let entering=Boolean(entrance), firstFrame=true;
  const desiredAim=new T.Vector3();
  const right=new T.Vector3();
  const events=new AbortController();
  const trigger=donation?donationButton(donationLabels.action):null;
  const corner=new T.Vector3();
  function activateDonation() {
    if(onDonate?.()===false) return;
    donation.activate(performance.now());
  }
  if(trigger) {
    trigger.hidden=true;
    trigger.addEventListener('click',event=>{
      if(event.detail===0) activateDonation();
    },{signal:events.signal});
    host.append(trigger);
  }
  function placeDonationTrigger() {
    const {min,max}=donation.bounds;
    let left=1,right=-1,top=1,bottom=-1;
    camera.updateMatrixWorld();
    for(const x of [min.x,max.x]) for(const y of [min.y,max.y]) for(const z of [min.z,max.z]) {
      corner.set(x,y,z).project(camera);
      left=Math.min(left,corner.x);right=Math.max(right,corner.x);
      top=Math.min(top,-corner.y);bottom=Math.max(bottom,-corner.y);
    }
    const centerX=(left+right)*.5, centerY=(top+bottom)*.5;
    trigger.hidden=centerX<-1||centerX>1||centerY<-1||centerY>1;
    if(trigger.hidden) return;
    trigger.style.left=(centerX+1)*.5*width+'px';
    trigger.style.top=(centerY+1)*.5*height+'px';
    trigger.style.width=Math.max(44,(right-left)*.5*width)+'px';
    trigger.style.height=Math.max(44,(bottom-top)*.5*height)+'px';
  }
  let frameId;
  let width=host.clientWidth, height=host.clientHeight;
  const resize=new ResizeObserver(()=>{
    width=host.clientWidth;
    height=Math.max(1,host.clientHeight);
    renderer.setSize(width,height,false);
  });
  resize.observe(host);
  renderer.setSize(width,height,false);

  const pointers=new Map();
  function adjustZoom(multiplier) {
    entering=false;
    zoom=T.MathUtils.clamp(zoom*multiplier,.64,view===views.detail?1.37:1.72);
  }
  function pinchDistance() {
    const [a,b]=pointers.values();
    return Math.hypot(a.x-b.x,a.y-b.y);
  }
  host.addEventListener('pointerdown',event=>{
    if(pointers.size>=2 || event.button!==0) return;
    for(const pointer of pointers.values()) pointer.donation=false;
    pointers.set(event.pointerId,{
      x:event.clientX,y:event.clientY,moved:0,donation:pointers.size===0&&Boolean(trigger?.contains(event.target))
    });
    host.setPointerCapture(event.pointerId);
    host.classList.add('dragging');
  },{signal:events.signal});
  host.addEventListener('pointermove',event=>{
    const previous=pointers.get(event.pointerId);
    if(!previous) return;
    const distance=pointers.size===2 ? pinchDistance() : 0;
    const dx=event.clientX-previous.x, dy=event.clientY-previous.y;
    previous.x=event.clientX;previous.y=event.clientY;
    previous.moved+=Math.hypot(dx,dy);
    if(pointers.size===2) {
      if(distance>8) adjustZoom(pinchDistance()/distance);
      return;
    }
    if(previous.donation&&previous.moved<=7) return;
    entering=false;
    azimuth-=dx*.006;
    pole=T.MathUtils.clamp(pole-dy*.005,.36,1.2);
  },{signal:events.signal});
  host.addEventListener('pointerup',event=>{
    const gesture=pointers.get(event.pointerId);
    if(gesture?.donation&&gesture.moved<=7) activateDonation();
  },{signal:events.signal});
  host.addEventListener('lostpointercapture',event=>{
    pointers.delete(event.pointerId);
    if(!pointers.size) host.classList.remove('dragging');
  },{signal:events.signal});
  host.addEventListener('wheel',event=>{
    event.preventDefault();
    adjustZoom(Math.exp(-event.deltaY*.001));
  },{passive:false,signal:events.signal});

  let movement, roll, landing;
  const upAngles={1:[0,0,0],2:[-Math.PI/2,0,0],3:[0,0,Math.PI/2],4:[0,0,-Math.PI/2],5:[Math.PI/2,0,0],6:[Math.PI,0,0]};
  function animate(now) {
    const t=now*.001;
    if (!reducedMotion) {
      themedSet?.animate?.(t);
      animateAmbience?.(t);
      if(wheel) {
        wheel.rotation.z=-t*.082;
        orbit.rotation.y=t*.11;
        levitating.position.y=.97+Math.sin(t*1.9)*.08;
        levitating.rotation.y=t*.46;
      }
      floating.forEach(({obj,y,phase})=>{obj.position.y=y+Math.sin(t*.77+phase)*.22;});
      clouds.forEach(({cloud,x,z,phase})=>{cloud.position.x=x+Math.sin(t*.16+phase)*.8;cloud.position.z=z+Math.cos(t*.13+phase)*.5;});
      pointer.position.y=1.06+Math.sin(t*3.5)*.063;
    }
    if (movement) {
      const {from,to,start,duration,resolve}=movement;
      const p=T.MathUtils.clamp((now-start)/duration,0,1);
      const height=T.MathUtils.lerp(from.rise,to.rise,p);
      const hop=Math.sin(p*Math.PI)*(.23+Math.abs(from.rise-to.rise)*.50);
      player.position.set(T.MathUtils.lerp(from.x,to.x,p),PAWN_BASE+height+hop,T.MathUtils.lerp(from.z,to.z,p));
      trail.forEach((light,i)=>{
        const progress=Math.max(0,p-.11*(i+1));
        light.visible=p<1;
        light.position.set(T.MathUtils.lerp(from.x,to.x,progress),
          PAWN_BASE+T.MathUtils.lerp(from.rise,to.rise,progress)+.16+Math.sin(progress*Math.PI)*.32,
          T.MathUtils.lerp(from.z,to.z,progress));
        light.material.opacity=(1-i*.17)*Math.sin(p*Math.PI)*.83;
      });
      if (p>=1) { movement=null;resolve(); }
    }
    if (roll) {
      const p=T.MathUtils.clamp((now-roll.start)/roll.duration,0,1);
      const tumbled=Math.min(1,p/.73);
      const {x,y,z}=player.position;
      const toss=view===views.detail?1.02:1.55;
      const bounce=Math.sin(Math.PI*Math.max(0,p-.73)/.27);
      const reach=.64+.20*Math.sin(tumbled*Math.PI);
      die.position.set(x+Math.cos(smoothAzimuth)*reach,y+1.16+4*tumbled*(1-tumbled)*toss+.13*bounce,z-Math.sin(smoothAzimuth)*reach);
      dieLight.position.copy(die.position);
      dieLight.material.opacity=.46+.52*bounce+.22*Math.sin(tumbled*Math.PI);
      const [rx,ry,rz]=upAngles[roll.value];
      const spin=1-(1-tumbled)**1.55;
      die.rotation.set((TAU*2+rx)*spin,(TAU*2+ry)*spin,(TAU+rz)*spin);
      if (p>=1) { const {resolve}=roll;roll=null;die.visible=dieLight.visible=false;resolve(); }
    }
    if(landing) {
      const {start,duration,resolve}=landing;
      const p=T.MathUtils.clamp((now-start)/duration,0,1);
      const phase=reducedMotion?.22:p;
      const falloff=1-T.MathUtils.smoothstep(phase,.12,1);
      const outward=1-(1-phase)**2;
      halo.scale.setScalar(.85+.48*outward);
      wave.scale.setScalar(.72+2.35*outward);
      haloMaterial.opacity=.88*falloff;
      waveMaterial.opacity=.64*falloff;
      sparkMaterial.opacity=.94*falloff;
      beamMaterial.uniforms.strength.value=1.18*falloff;
      landingGlow.material.opacity=(.5+.42*Math.cos(phase*Math.PI*2)**2)*falloff;
      glints.forEach(({light,angle,delay})=>{
        const u=Math.max(0,(phase-delay)/(1-delay));
        const radius=.32+1.08*Math.sin(u*2);
        light.position.set(Math.cos(angle+u)*radius,.26+1.26*u,Math.sin(angle+u)*radius);
        light.material.opacity=Math.sin(u*Math.PI)*(.64+.36*Math.cos(18*u+angle));
      });
      sparks.forEach(({angle,speed,height,model})=>{
        const radius=.35+speed*outward;
        model.position.set(Math.cos(angle)*radius,.10+height*(outward-.74*phase**3),Math.sin(angle)*radius);
        model.rotation.z=angle+phase*5;
        model.rotation.y=angle+phase*4;
      });
      if(p>=1) { landing=null;burst.visible=false;resolve(); }
    }
    if(trigger) trigger.dataset.active=String(donation.update(now,reducedMotion));
    const aspect=width/height;
    const desktop=aspect>1.08;
    const fitWidth=forest?(desktop?25.6:19.6):kitchen?(desktop?23.8:20.35):candy?(desktop?24.3:25.1):scrap?(desktop?25.2:22.3):(desktop?24.5:20.65);
    const baseHeight=Math.max(forest?20.1:candy?18.45:scrap?17.8:19.5,fitWidth/Math.max(aspect,.28));
    const compactLandscape=(candy||scrap)&&desktop&&height<=500&&touchScreen.matches&&view===views.overview;
    const scale=compactLandscape?1.14:desktop?view.wide:view.portrait;
    const easing=reducedMotion?1:.085;
    smoothAzimuth=T.MathUtils.lerp(smoothAzimuth,azimuth,easing);
    smoothPole=T.MathUtils.lerp(smoothPole,pole,easing);
    smoothZoom=firstFrame?scale*zoom:T.MathUtils.lerp(smoothZoom,scale*zoom,easing);
    let arrivalOffset=0;
    if(entering) {
      const elapsed=entrance.start===null?0:now-entrance.start;
      const progress=T.MathUtils.clamp(elapsed/entrance.duration,0,1);
      arrivalOffset=(1-progress)**3;
      entering=progress<1;
    }
    const angle=smoothAzimuth-.17*arrivalOffset;
    const tilt=smoothPole-.19*arrivalOffset;
    const span=baseHeight/(smoothZoom*(1-.19*arrivalOffset));
    const markerPixels=T.MathUtils.clamp(width*.135,43,52);
    pointer.scale.setScalar(markerPixels*span/Math.max(1,height));
    camera.left=-span*aspect/2;
    camera.right=span*aspect/2;
    camera.top=span/2;
    camera.bottom=-span/2;
    camera.updateProjectionMatrix();
    if(view===views.overview) {
      desiredAim.set(forest?-.48:0,forest?.36:candy?.42:scrap?.54:1.34,forest?.29:0);
      if(desktop&&astral) {
        right.set(Math.cos(smoothAzimuth),0,-Math.sin(smoothAzimuth));
        desiredAim.addScaledVector(right,-Math.min(2.05,span*aspect*.063));
      }
    } else {
      desiredAim.copy(player.position);
      desiredAim.y+=view===views.detail?.62:.48;
    }
    if(firstFrame) aim.copy(desiredAim);
    else aim.lerp(desiredAim,easing);
    const radius=39;
    camera.position.set(aim.x+radius*Math.sin(tilt)*Math.sin(angle),aim.y+radius*Math.cos(tilt),aim.z+radius*Math.sin(tilt)*Math.cos(angle));
    camera.lookAt(aim);
    if(trigger) placeDonationTrigger();
    renderer.render(scene,camera);
    if(entering&&entrance.start===null) entrance.start=performance.now();
    firstFrame=false;
    frameId=requestAnimationFrame(animate);
  }
  renderer.shadowMap.needsUpdate=true;
  frameId=requestAnimationFrame(animate);

  return {
    setView(next) {
      entering=false;
      view=views[next];
      ({azimuth,pole}=view);
      zoom=1;
    },
    moveTo(next,duration) {
      const from=track[activePosition],to=track[next];
      activePosition=next;
      if(reducedMotion||!duration) {
        player.position.set(to.x,PAWN_BASE+to.rise,to.z);
        return Promise.resolve();
      }
      return new Promise(resolve=>{movement={from,to,start:performance.now(),duration,resolve};});
    },
    rollDie(value,duration) {
      if(reducedMotion) return Promise.resolve();
      die.visible=dieLight.visible=true;
      return new Promise(resolve=>{roll={value,start:performance.now(),duration,resolve};});
    },
    celebrateLanding(grade,duration) {
      const color=landingColors[grade];
      haloMaterial.color.set(color);
      waveMaterial.color.set(color);
      sparkMaterial.color.set(color);
      landingGlow.material.color.set(color);
      const spread=grade==='S'?1.32:grade==='A'?1.14:1;
      burst.scale.setScalar(spread);
      glints.forEach(({light},i)=>light.material.color.set(i%2?color:'#fff5cf'));
      beamMaterial.uniforms.color.value.set(color);
      burst.position.copy(player.position);
      burst.visible=true;
      return new Promise(resolve=>{landing={start:performance.now(),duration,resolve};});
    },
    dispose() {
      cancelAnimationFrame(frameId);
      movement?.resolve();
      movement=null;
      resize.disconnect();
      events.abort();
      host.classList.remove('dragging');
      const disposed=new Set();
      const dispose=resource=>{
        if(resource&&!disposed.has(resource)) { disposed.add(resource); resource.dispose(); }
      };
      scene.traverse(node=>{
        if(node.isInstancedMesh) dispose(node);
        dispose(node.geometry);
        for(const material of [].concat(node.material||[])) {
          dispose(material.map);
          dispose(material.alphaMap);
          dispose(material);
        }
      });
      geometry.forEach(dispose);
      materials.forEach(dispose);
      lights.forEach(dispose);
      renderer.dispose();
      renderer.domElement.remove();
      trigger?.remove();
    }
  };
}
