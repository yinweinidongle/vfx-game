import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt, isLand } from './GameData.js';
import { landscapeRandom } from './ReincarnationLandscape.js';

function hewnStone(radius,height,lean,random) {
  const vertices = [];
  const rings = [[0,.8],[.19,1],[.68,.88],[.92,.64],[1,.10]];
  const facets = Array.from({length:6},()=>.76+random()*.48);
  const points = rings.map(([t,width],index)=>facets.map((f,i)=>{
    const a = i*Math.PI/3+index*.045, y = t*height;
    return [Math.cos(a)*radius*width*f+lean*t,y+Math.sin(a*2)*radius*t*.24,
      Math.sin(a)*radius*width*f+lean*t*.22];
  }));
  const face = (a,b,c) => vertices.push(...a,...b,...c);
  for(let r=1;r<points.length;r++)for(let i=0;i<6;i++){
    const j=(i+1)%6, lower=points[r-1], upper=points[r];
    face(lower[i],upper[i],lower[j]);
    face(lower[j],upper[i],upper[j]);
  }
  for(let i=1;i<5;i++)face(points.at(-1)[0],points.at(-1)[i+1],points.at(-1)[i]);
  const g = new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.computeVertexNormals();
  return g;
}

function brokenArc(radius, start, end) {
  const shape=new T.Shape();
  for(let i=0;i<=16;i++){
    const a=start+(end-start)*i/16;
    const r=radius*(1+.035*Math.sin(a*11));
    const x=Math.cos(a)*r,y=Math.sin(a)*r*1.3;
    if(i===0)shape.moveTo(x,y);else shape.lineTo(x,y);
  }
  for(let i=16;i>=0;i--){
    const a=start+(end-start)*i/16,r=radius*(.73+.045*Math.sin(a*7));
    shape.lineTo(Math.cos(a)*r,Math.sin(a)*r*1.3);
  }
  shape.closePath();
  return new T.ExtrudeGeometry(shape,{depth:radius*.33,bevelEnabled:true,bevelSegments:2,
    bevelThickness:radius*.10,bevelSize:radius*.08,curveSegments:3});
}

function weathered(world,color,tint,roughness,metalness,glaze) {
  const m=new T.MeshStandardMaterial({color,roughness,metalness,flatShading:true});
  m.onBeforeCompile=shader=>{
    shader.uniforms.uHero=world.hero;
    shader.uniforms.uWeather={value:new T.Color(tint)};
    shader.uniforms.uGlaze={value:glaze};
    shader.vertexShader='varying vec3 vWeatherPos,vWeatherNormal;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>',`#include <begin_vertex>
        vWeatherPos=(modelMatrix*vec4(position,1.)).xyz;
        vWeatherNormal=mat3(modelMatrix)*normal;`);
    shader.fragmentShader='varying vec3 vWeatherPos,vWeatherNormal;uniform vec3 uHero,uWeather;uniform float uGlaze;\n'+
      shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        vec3 p=vWeatherPos;vec3 worldUp=normalize(vWeatherNormal);
        float strata=.57+.43*sin(p.y*5.1+sin(p.x*1.3+p.z*.87)*1.65);
        float grain=fract(sin(dot(floor(p*27.),vec3(12.989,78.233,23.17)))*43758.545);
        float plate=smoothstep(.37,.82,worldUp.y);
        diffuseColor.rgb*=.73+strata*.24+grain*.085;
        diffuseColor.rgb=mix(diffuseColor.rgb,uWeather,(plate*.78+strata*.16)*uGlaze);
        vec3 ray=uHero-cameraPosition,frag=p-cameraPosition;
        float along=dot(frag,ray)/max(dot(ray,ray),.01);
        if(along>0.&&along<.96&&p.y>1.22){
          float clear=smoothstep(.88,1.75,length(frag-ray*along));
          if(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.54)>clear)discard;
        }`);
  };
  m.customProgramCacheKey=()=> 'reincarnation-weathered-rock';
  world.materials.push(m);
  return m;
}

/** Exactly one landscape is constructed per journey, from shared geometry / materials. */
export function buildLandscape(world) {
  const landscape=world.landscape;
  if(!landscape.index)return;
  const random=landscapeRandom(landscape.seed^0x2c1b3c6d);
  const m=weathered(world,landscape.rock,landscape.accent,landscape.id==='glacier'?.57:.83,.09,.30);
  const detail=weathered(world,landscape.accent,landscape.trail,.53,.18,.36);
  const glacial=landscape.id==='glacier', ember=landscape.id==='ember', tidal=landscape.id==='tide';
  const bodies=[], highlights=[], shore=[], floating=[];
  const stamp=(geometry,collection,x,y,z,yaw=0)=>{
    geometry.rotateY(yaw).translate(x,y,z);
    geometry.deleteAttribute('uv');
    collection.push(geometry);
  };
  for(const [i,site] of landscape.landmarks.entries()){
    const {x,z,r}=site, y=heightAt(x,z)-.17, yaw=(random()-.5)*1.85+i*.6;
    world.colliders.push(site);
    if(glacial){
      stamp(hewnStone(r,1.24,.5,random),bodies,x,y,z,yaw);
      for(let j=0;j<6;j++){
        const a=j*2.4+yaw, h=j===0?5.5+i*.62:1.52+random()*3.5;
        const d=j===0?0:r*(.26+random()*.36);
        stamp(hewnStone(.48+random()*.72,h,random()*1.15-.5,random),highlights,
          x+Math.cos(a)*d,y+.48,z+Math.sin(a)*d,a);
      }
    }else if(ember){
      for(let j=0;j<6;j++){
        const side=j%2 ? -1 : 1, p=(Math.floor(j/2)-1)*r*.65;
        const lean=(.45+random()*.7)*side;
        stamp(hewnStone(.71+random()*.44,1.85+random()*2.6+(j===2?1.7:0),lean,random),bodies,
          x+p,y,z+side*r*.4,yaw+j*.41);
      }
      for(let j=0;j<4;j++){
        const a=1.5*j+yaw;
        stamp(hewnStone(.24,.56+random()*.54,.22,random),highlights,x+Math.cos(a)*r*.8,y,z+Math.sin(a)*r*.8,a);
      }
    }else{
      const size=r*(tidal?1.05:1.18);
      stamp(brokenArc(size,.12,tidal?1.28:1.13),bodies,x,y-.14,z,yaw);
      stamp(brokenArc(size,tidal?1.67:1.85,3.02),bodies,x,y-.14,z,yaw-.04);
      const arc=brokenArc(size*.94,.29,1.01);arc.scale(.94,1.02,.22);
      stamp(arc,highlights,x,y+.14,z+.28,yaw);
      for(let j=0;j<4;j++){
        const a=j*2.4,d=r*(.66+random()*.35);
        stamp(hewnStone(.38+random()*.27,.55+random()*1.07,.43,random),bodies,
          x+Math.sin(a)*d,y,z+Math.cos(a)*d,yaw+a);
      }
      if(!tidal)for(let j=0;j<5;j++){
        const h=1.4+random()*2.65;
        const shard=world.mesh(hewnStone(.19+random()*.32,.57+random()*.87,.2,random),detail,
          x+Math.sin(j*2.4)*r,h,z+Math.cos(j*2.4)*r);
        shard.castShadow=false;
        shard.rotation.z=(random()-.5)*.71;
        floating.push({mesh:shard,height:h,phase:random()*Math.PI*2});
      }
    }
    for(let j=0;j<8;j++){
      const a=j*2.4+yaw, d=r*(.7+random()*.48);
      stamp(hewnStone(.18+random()*.4,.13+random()*.39,.21,random),j%3?bodies:highlights,
        x+Math.cos(a)*d,y,z+Math.sin(a)*d,a);
    }
  }
  for(const [x,z] of [[-47,35],[-54,-23],[-2,30],[21,26],[29,-42],[79,30],[70,-11]]){
    for(let i=0;i<9;i++){
      const a=random()*Math.PI*2, d=2+random()*6, sx=x+Math.cos(a)*d,sz=z+Math.sin(a)*d;
      if(isLand(sx,sz,-3))continue;
      const h=4+random()*9;
      stamp(hewnStone(2+random()*3.3,h,(random()-.5)*3.8,random),shore,sx,-9.9,sz,a);
    }
  }
  for(const [group,material,castShadow] of [[bodies,m,true],[highlights,detail,true],[shore,m,false]]){
    if(!group.length)continue;
    const mesh=world.mesh(mergeGeometries(group),material,0,0,0);
    mesh.castShadow=castShadow;
    group.forEach(g=>g.dispose());
  }
  world.landscapeDrift=floating;

  const haze=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{uTime:world.clock,uNight:world.night,uFogTint:{value:new T.Color(landscape.sky)},
      uStrength:{value:tidal?.38:glacial?.28:.18}},
    vertexShader:`varying vec2 vBasin;void main(){vec4 p=modelMatrix*vec4(position,1.);
      vBasin=p.xz;gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`varying vec2 vBasin;uniform float uTime,uNight,uStrength;uniform vec3 uFogTint;
      float hash(vec2 p){return fract(sin(dot(p,vec2(101.7,297.5)))*43758.54);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return
        mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
      void main(){vec2 p=vBasin*vec2(.045,.074),w=vec2(uTime*.027,-uTime*.016);
        float cloud=n(p+w)*.59+n(p*2.07-w*.7)*.28+n(p*4.8+w*.2)*.13;
        float density=smoothstep(.40,.76,cloud);
        gl_FragColor=vec4(uFogTint*(.63+cloud*.29)*(1.-uNight*.46),density*uStrength);}`,
  });
  world.materials.push(haze);
  const fog=world.mesh(new T.PlaneGeometry(212,164),haze,5,-4.2,0);
  fog.rotation.x=-Math.PI/2;
  fog.castShadow=false;fog.receiveShadow=false;fog.renderOrder=2;
}
