import * as T from './three.module.min.js';

function glints(parent,name,count,size,glowTexture) {
  const geometry=new T.BufferGeometry();
  const positions=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  const colors=new T.BufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',colors);
  const material=new T.PointsMaterial({size,map:glowTexture,vertexColors:true,toneMapped:false,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false});
  const points=new T.Points(geometry,material);
  points.name=name;
  points.frustumCulled=false;
  parent.add(points);
  return {positions,colors};
}

export function buildSkyEffects(parent,glowTexture) {
  const {positions,colors}=glints(parent,'star-glints',16,.42,glowTexture);
  const gold=new T.Color('#ffd696'), violet=new T.Color('#cf9aff');
  const headColors=[gold,violet];
  const tails=new T.BufferGeometry();
  const tailPositions=new T.BufferAttribute(new Float32Array(12),3).setUsage(T.DynamicDrawUsage);
  const tailColors=new T.BufferAttribute(new Float32Array(12),3).setUsage(T.DynamicDrawUsage);
  tails.setAttribute('position',tailPositions);
  tails.setAttribute('color',tailColors);
  const streaks=new T.LineSegments(tails,new T.LineBasicMaterial({vertexColors:true,toneMapped:false,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false}));
  streaks.frustumCulled=false;
  parent.add(streaks);

  return time=>{
    for(let i=0;i<2;i++) {
      const phase=(time*.27+i*.5)%1;
      const flight=Math.min(1,phase/.54);
      const shine=Math.sin(Math.PI*flight)*.95;
      const x=-8.7+i*.55+flight*16.0, y=7.15+i*1.22-flight*1.72, z=-7.15-i*.66;
      const tint=headColors[i];
      positions.setXYZ(i,x,y,z);
      colors.setXYZ(i,tint.r*shine,tint.g*shine,tint.b*shine);
      tailPositions.setXYZ(i*2,x-1.34*shine,y+.15*shine,z);
      tailPositions.setXYZ(i*2+1,x,y,z);
      tailColors.setXYZ(i*2,0,0,0);
      tailColors.setXYZ(i*2+1,tint.r*shine,tint.g*shine,tint.b*shine);
    }
    for(let i=2;i<positions.count;i++) {
      const a=i*2.39996+time*.38, r=2.84+(i%4)*.12;
      const shine=.24+.59*Math.pow(.5+.5*Math.sin(time*2.8+i*1.7),2);
      const tint=headColors[i%2];
      positions.setXYZ(i,Math.cos(a)*r,4.15+Math.sin(a)*r,-5.21+.29*Math.sin(i+time));
      colors.setXYZ(i,tint.r*shine,tint.g*shine,tint.b*shine);
    }
    positions.needsUpdate=colors.needsUpdate=true;
    tailPositions.needsUpdate=tailColors.needsUpdate=true;
  };
}

export function buildStoveSparks(parent,stove,glowTexture) {
  const {positions,colors}=glints(parent,'stove-embers',18,.32,glowTexture);
  const warm=[new T.Color('#ffd078'),new T.Color('#ff794c')];
  const burners=[-1.05,0,1.05];
  return time=>{
    for(let i=0;i<positions.count;i++) {
      const p=(time*(.57+i%4*.12)+i*.37)%1;
      const a=i*2.39996+time*1.4;
      const r=.20+.16*p;
      const shine=.86*Math.sin(Math.PI*p);
      const tint=warm[i%2];
      positions.setXYZ(i,stove.position.x+burners[i%3]+Math.cos(a)*r,
        stove.position.y+1.12+p*.82,stove.position.z+.25+Math.sin(a)*r);
      colors.setXYZ(i,tint.r*shine,tint.g*shine,tint.b*shine);
    }
    positions.needsUpdate=colors.needsUpdate=true;
  };
}

export function buildDriftingLeaves(parent) {
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute([
    -.11,0,0,0,.052,.021,.12,0,0,0,-.055,.021,0,.006,.046
  ],3));
  shape.setIndex([0,4,1,1,4,2,2,4,3,3,4,0]);
  shape.computeVertexNormals();
  const material=new T.MeshStandardMaterial({color:'#ffffff',side:T.DoubleSide,roughness:.88,flatShading:true});
  const leaves=new T.InstancedMesh(shape,material,19);
  leaves.name='drifting-leaves';
  leaves.frustumCulled=false;
  leaves.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const shades=['#62994f','#91b941','#c3d463','#e5bb60'].map(color=>new T.Color(color));
  for(let i=0;i<leaves.count;i++) leaves.setColorAt(i,shades[i%shades.length]);
  parent.add(leaves);
  const leaf=new T.Object3D();
  return time=>{
    for(let i=0;i<leaves.count;i++) {
      const p=(time*(.14+i%5*.011)+i*.381966)%1;
      const a=time*(1.2+i%3*.22)+i*2.39996;
      const x=-7.72+(i%7)*.34+p*3.3+.28*Math.sin(a);
      const y=5.55-(i%4)*.2-p*3.4;
      const z=-5.75+(i%5)*.41+p*.82+.21*Math.cos(a*.8);
      const edge=Math.min(1,p*11,(1-p)*11);
      leaf.position.set(x,y,z);
      leaf.rotation.set(a*.72,a*.44,Math.sin(a)*.84);
      leaf.scale.setScalar((.79+(i%4)*.20)*edge);
      leaf.updateMatrix();
      leaves.setMatrixAt(i,leaf.matrix);
    }
    leaves.instanceMatrix.needsUpdate=true;
  };
}
