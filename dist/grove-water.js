import {BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Mesh, MeshStandardMaterial, ShaderMaterial} from './three.module.min.js';

const front=5.96, rear=-6.20, turf=.12, water=.045;
const palette=['#94ab72','#819e67','#8da56c'];

function surface(parent,steps,sample,material,name) {
  const positions=[],indexes=[],uv=[];
  for(let i=0;i<=steps;i++) {
    const t=i/steps;
    positions.push(...sample(t,-1),...sample(t,1));
    uv.push(0,t,1,t);
    if(i<steps) indexes.push(2*i,2*i+2,2*i+1,2*i+1,2*i+2,2*i+3);
  }
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geo.setIndex(indexes);
  geo.computeVertexNormals();
  const mesh=new Mesh(geo,material);
  mesh.name=name;
  mesh.receiveShadow=true;
  parent.add(mesh);
}

function makeRock(parent,rivers) {
  const corners=[[-6.79,rear],[6.79,rear],[8.4,-4.59],[8.4,4.35],[6.79,front],
    [-6.79,front],[-8.4,4.35],[-8.4,-4.59]];
  const edge=[];
  corners.forEach(([x,z],i)=>{
    const [bx,bz]=corners[(i+1)%corners.length];
    const divisions=Math.ceil(Math.hypot(x-bx,z-bz)/.58);
    for(let n=0;n<divisions;n++) edge.push([x+(bx-x)*n/divisions,z+(bz-z)*n/divisions]);
  });
  for(const z of [rear,front]) for(const river of rivers) {
    const x=river.center(z), half=river.outer(z);
    for(const p of [x-half-.008,x-half,x+half,x+half+.008]) edge.push([p,z]);
  }
  edge.sort(([ax,az],[bx,bz])=>Math.atan2(az+.12,ax)-Math.atan2(bz+.12,bx));
  const positions=[],colors=[],indices=[];
  const rings=[[1,.12],[.974,-.51],[.91,-1.13],[.72,-1.99],[.51,-3.04],[.24,-4.26],[.035,-4.97]];
  const tones=['#7e8c75','#718779','#5d796f','#526c64','#47645e','#3f5653','#334b4c'].map(v=>new Color(v));
  rings.forEach(([scale,y],j)=>{
    edge.forEach(([ex,ez],i)=>{
      const z=ez+.12;
      const open=(ez===front||ez===rear)&&rivers.some(r=>Math.abs(ex-r.center(ez))<=r.outer(ez)+.001);
      const fraction=(j>0&&j<6)?.016*Math.sin(i*2.04+j):0;
      const vertical=j>0&&j<6?.13*Math.sin(i*1.91+j*1.4):0;
      positions.push(ex*(scale+fraction)+j*.047, j===0&&open?.019:y+vertical,z*(scale+fraction)-.12-j*.116);
      const tone=tones[j].clone().multiplyScalar(.90+.085*Math.sin(i*1.276+j*1.9));
      colors.push(tone.r,tone.g,tone.b);
      if(j<rings.length-1) {
        const a=j*edge.length+i,b=j*edge.length+(i+1)%edge.length,c=a+edge.length,d=b+edge.length;
        indices.push(a,b,c,b,d,c);
      }
    });
  });
  indices.push(...Array.from({length:edge.length-2},(_,i)=>[positions.length/3-edge.length,positions.length/3-edge.length+i+1,positions.length/3-edge.length+i+2]).flat());
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const cliff=new Mesh(geo,new MeshStandardMaterial({vertexColors:true,flatShading:true,roughness:1,side:DoubleSide}));
  cliff.name='continuous-grove-cliff';
  cliff.castShadow=cliff.receiveShadow=true;
  parent.add(cliff);
}

function profile(points,width) {
  function center(z) {
    const end=points.findIndex(p=>p[1]>z);
    if(end<0) return points.at(-1)[0];
    if(end===0) return points[0][0];
    const [x1,z1]=points[end-1],[x2,z2]=points[end];
    const p=points[end-2]||points[end-1],q=points[end+1]||points[end];
    const t=(z-z1)/(z2-z1),t2=t*t,t3=t2*t;
    const before=(x2-p[0])/(z2-p[1]),after=(q[0]-x1)/(q[1]-z1);
    return (2*t3-3*t2+1)*x1+(t3-2*t2+t)*before*(z2-z1)+(-2*t3+3*t2)*x2+(t3-t2)*after*(z2-z1);
  }
  const outer=z=>width*(.59+.055*Math.sin(z*1.73));
  return {center,outer,inner:z=>outer(z)-.092};
}

function fluid(clock,fall,phase) {
  return new ShaderMaterial({
    uniforms:{clock,isFall:{value:fall?1:0},phase:{value:phase}},
    vertexShader:`varying vec2 tex;
    void main(){ tex=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader:`varying vec2 tex;
    uniform float clock,isFall,phase;
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    float noise(vec2 p){
      vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);
      return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),a.x),a.y);
    }
    void main() {
      float flow=tex.y-clock*mix(.21,.72,isFall)+phase;
      float t=noise(vec2(tex.x*15.+4.*sin(flow*18.),flow*38.));
      float lines=noise(vec2(tex.x*mix(9.,29.,isFall),flow*mix(54.,15.,isFall)));
      float white=smoothstep(.53,.84,t*.53+lines*.47);
      float banks=smoothstep(.70,1.,abs(2.*tex.x-1.));
      vec3 base=mix(vec3(.034,.33,.34),vec3(.11,.55,.52),lines);
      vec3 tint=mix(base,vec3(.73,.94,.87),max(white*.77,banks*.57));
      if(isFall>.5) tint=mix(tint,vec3(.68,.91,.87),.48+.34*lines);
      float alpha=isFall>.5?(.72+.22*lines)*(1.-smoothstep(.63,1.,tex.y))*smoothstep(0.,.12,tex.x)*smoothstep(0.,.12,1.-tex.x):1.;
      gl_FragColor=vec4(tint,alpha);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    side:DoubleSide,transparent:fall,depthWrite:!fall
  });
}

function buildBridges(kit,track,rivers) {
  const {model,group,box}=kit;
  const crossings=[];
  const close=(tile,x,z,w,d)=>Math.abs(tile.x-x)<.508+w*.5&&Math.abs(tile.z-z)<.476+d*.5;
  for(const river of rivers) for(let i=0;i<track.length;i++) {
    const a=track[i], b=track[(i+1)%track.length];
    const offset=p=>p.x-river.center(p.z);
    if(offset(a)*offset(b)>0) continue;
    const dx=b.x-a.x,dz=b.z-a.z;
    let low=0,high=1;
    for(let iter=0;iter<14;iter++) {
      const t=(low+high)*.5;
      if(offset(a)*offset({x:a.x+dx*t,z:a.z+dz*t})>0) low=t;
      else high=t;
    }
    const t=(low+high)*.5,x=a.x+dx*t,z=a.z+dz*t;
    if(crossings.some(p=>Math.hypot(x-p.x,z-p.z)<.72)) continue;
    crossings.push({x,z,t,a,b,angle:Math.atan2(dx,dz),length:Math.min(1.68,river.outer(z)*2+.42)});
  }
  const decks=[];
  for(const {x,z,t,a,b,angle,length} of crossings) {
    const deck=group(model,x,0,z);
    deck.name='grove-bridge';
    deck.rotation.y=angle;
    const dz=Math.cos(angle),dx=Math.sin(angle);
    const riseAt=s=>a.rise+(b.rise-a.rise)*Math.max(0,Math.min(1,t+s/1.09));
    const fit=(u,s,w,d)=>{
      const wx=x+dz*u+dx*s,wz=z-dx*u+dz*s;
      const ww=Math.abs(dz)*w+Math.abs(dx)*d,dd=Math.abs(dx)*w+Math.abs(dz)*d;
      return track.filter(tile=>close(tile,wx,wz,ww,dd));
    };
    const count=Math.ceil(length/.153),slat=length/count;
    for(let n=0;n<count;n++) {
      const s=(n+.5)*slat-length*.5;
      // The top of every plank lies below each stone it meets.
      const limit=Math.min(.129+riseAt(s),...fit(0,s,1.26,slat).map(tile=>.129+tile.rise));
      const plank=box(deck,0,limit-.026,s,1.26,.052,slat-.008,n%2?'#a7784b':'#b78e5f');
      plank.name='grove-plank';
    }
    for(const side of [-1,1]) {
      const u=side*.637;
      const postY=s=>.129+riseAt(s);
      if(!fit(u,0,.071,length+.03).length) {
        const rail=box(deck,u,postY(0)+.205,0,.071,.071,length+.03,'#886546');
        rail.rotation.x=-Math.atan2(b.rise-a.rise,1.09);
        rail.name='grove-rail';
      }
      for(const end of [-1,1]) {
        const s=end*length*.44;
        if(fit(u,s,.105,.105).length) continue;
        const post=box(deck,u,postY(s)+.110,s,.105,.230,.105,'#ccab75');
        post.name='grove-rail-post';
      }
    }
    decks.push({x,z,dx,dz,length});
  }
  return tile=>decks.some(d=>{
    const x=tile.x-d.x,z=tile.z-d.z;
    return Math.abs(x*d.dz-z*d.dx)<.57&&Math.abs(x*d.dx+z*d.dz)<d.length*.5+.30;
  });
}

export function groveWaters(kit,track) {
  const {model,glow}=kit;
  const rivers=[
    profile([[-2.70,rear],[-2.55,-4.10],[-3.06,-2.85],[-3.23,-1.31],[-3.72,.56],[-3.19,1.98],[-3.57,3.81],[-3.85,front]],.72),
    profile([[1.25,rear],[1.85,-4.01],[2.23,-2.57],[2.72,-1.23],[3.50,.13],[3.23,1.44],[3.66,2.84],[3.42,4.33],[4.01,front]],.78)
  ];
  makeRock(model,rivers);
  const edge=z=>8.40-Math.max(0,1.61-Math.min(z-rear,front-z));
  const along=t=>rear+(front-rear)*t;
  const verge=(i,z,d)=>rivers[i].center(z)+rivers[i].outer(z)*d;
  const shores=[[(z)=>-edge(z),z=>verge(0,z,-1)],[z=>verge(0,z,1),z=>verge(1,z,-1)],[z=>verge(1,z,1),edge]];
  shores.forEach(([left,right],i)=>surface(model,86,(t,u)=>{
    const z=along(t);
    return [u<0?left(z):right(z),turf,z];
  },new MeshStandardMaterial({color:palette[i],roughness:1,side:DoubleSide}),'grove-land'));
  const clock={value:0},animated=[];
  for(const [i,river] of rivers.entries()) {
    for(const side of [-1,1]) surface(model,86,(t,u)=>{
      const z=along(t),outer=u===side;
      return [river.center(z)+(outer?river.outer(z):river.inner(z))*side,outer?turf:.014,z];
    },new MeshStandardMaterial({color:'#778a6c',side:DoubleSide,roughness:1}),'grove-bank');
    surface(model,86,(t,u)=>{
      const z=along(t);
      return [river.center(z)+u*(river.inner(z)+.024),water,z];
    },fluid(clock,false,i*.43),'grove-stream');
    const x=river.center(front),width=river.inner(front)+.024,height=i?5.35:5.82;
    function fall(t,u) {
      const forward=.81*(1-Math.exp(-t*12))+.34*t;
      return [x+u*width*(1-.19*t+.35*t*t)+.15*t,water-height*(.13*t+.87*t*t),front+forward];
    }
    surface(model,42,fall,fluid(clock,true,i*.18),'grove-waterfall');
    const mist=glow(model,x+.11,-height*.86,front+1.07,2.48,'#d0f5eb',.35);
    mist.scale.y=.72;
    for(let n=0;n<12;n++) {
      const drop=glow(model,x,water,front,.14,'#e6fff7',.28);
      animated.push(t=>{
        const p=(t*.51+n/12)%1;
        drop.position.set(...fall(p,Math.sin(n*2.64)*.72));
        drop.position.z+=.046+p*.08;
        drop.material.opacity=Math.sin(p*Math.PI)*.47;
      });
    }
    animated.push(t=>{
      mist.material.opacity=.30+.071*Math.sin(t*2.1+i);
      mist.scale.x=2.52+Math.sin(t*1.8+i)*.39;
    });
  }
  const overBridge=buildBridges(kit,track,rivers);
  return {
    wet(x,z,padding=0){return rivers.some(r=>Math.abs(x-r.center(z))<r.outer(z)+padding);},
    overBridge,
    animate(t){clock.value=t;for(const update of animated) update(t);}
  };
}