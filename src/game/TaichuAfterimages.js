import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { heightAt } from './GameData.js';

const LIFETIME=.86;
const RUN_SPACING=1.36;
const DASH_SPACING=1.68;
const WAKE_SAMPLES=32;
const WAKE_LIFE=.49;
const separation=distance=>T.MathUtils.smoothstep(distance,.32,1.08);
const vertexShader=`
 #include <common>
 #include <skinning_pars_vertex>
 varying vec3 vEye,vNormal;
 varying vec3 vLocal;
 void main(){
   vec3 objectNormal=normal, transformed=position;
   #include <skinbase_vertex>
   #include <skinnormal_vertex>
   #include <skinning_vertex>
   vec4 viewPos=modelViewMatrix*vec4(transformed,1.);
   vNormal=normalize(normalMatrix*objectNormal);
   vEye=-viewPos.xyz;
   vLocal=transformed*length(modelMatrix[1].xyz);
   gl_Position=projectionMatrix*viewPos;
 }
`;
const fragmentShader=`
 uniform float uAge,uTrailAge,uSeparation,uDash;
 varying vec3 vEye,vNormal;
 varying vec3 vLocal;
 float hash(vec3 p){return fract(sin(dot(p,vec3(83.17,51.83,19.91)))*13758.5453);}
 float noise(vec3 p){
   vec3 i=floor(p), f=fract(p);
   f=f*f*(3.-2.*f);
   return mix(mix(mix(hash(i),hash(i+vec3(1.,0.,0.)),f.x),mix(hash(i+vec3(0.,1.,0.)),hash(i+vec3(1.,1.,0.)),f.x),f.y),
     mix(mix(hash(i+vec3(0.,0.,1.)),hash(i+vec3(1.,0.,1.)),f.x),mix(hash(i+vec3(0.,1.,1.)),hash(i+vec3(1.)),f.x),f.y),f.z);
 }
 void main(){
   vec3 facing=normalize(vNormal);
   float edge=clamp(1.-abs(dot(facing,normalize(vEye))),0.,1.);
   float rim=pow(edge,1.55);
   float filament=pow(edge,5.);
   float n=noise(vLocal*vec3(6.,4.,7.));
   float cut=uAge*uAge*.94;
   float dissolve=smoothstep(cut-.024,cut+.081,n+.09);
   float fringe=(1.-smoothstep(.018,.097,abs(n+.09-cut)))*smoothstep(.48,.82,uAge);
   float hold=(1.-smoothstep(.29,1.,uAge))*(1.-smoothstep(.76,1.,uTrailAge));
   float alpha=(.34+.48*rim+.12*filament+.14*fringe)*hold*uSeparation*dissolve;
   if(alpha<.005)discard;
   float tintAge=max(uAge,uTrailAge*.86);
   float blue=smoothstep(.14,.54,tintAge);
   float violet=smoothstep(.50,.84,tintAge);
   float phase=vLocal.y*.88+vLocal.x*.52-uAge*2.45+n*.16;
   float vein=pow(.5+.5*cos(phase*6.283185),8.);
   vein=mix(vein,.196,smoothstep(.17,.46,fwidth(phase)));
   float facingLight=.65+.35*max(0.,dot(facing,vec3(-.38,.80,.46)));
   vec3 body=mix(vec3(.009,.12,.105),vec3(.021,.036,.20),blue)*facingLight;
   vec3 bevel=mix(mix(vec3(.044,1.46,1.08),vec3(.083,.80,1.63),blue),vec3(.42,.21,1.23),violet);
   vec3 hot=mix(mix(vec3(.52,2.85,2.42),vec3(.46,1.66,2.66),blue),vec3(1.15,.49,2.62),violet);
   vec3 color=mix(body,bevel,rim)+(hot-bevel)*filament*(.95+.32*uDash);
   color+=bevel*(vein*(.14+.31*rim)+fringe*.67);
   gl_FragColor=vec4(color,alpha);
 }
`;

const wakeVertex=`
 attribute vec3 aWake;
 varying vec2 vUV;
 varying vec3 vWake;
 void main(){
   vUV=uv;vWake=aWake;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
`;
const wakeFragment=`
 uniform float uTime;
 varying vec2 vUV;
 varying vec3 vWake;
 float line(float x,float width){return 1.-smoothstep(width,width+max(.013,fwidth(x)),abs(x));}
 void main(){
   float x=vUV.y*2.-1., age=vWake.x, path=vWake.y, dash=vWake.z;
   float breakup=.64+.36*sin(path*5.2-uTime*18.+x*6.);
   float bend=sin(path*2.8-uTime*10.)*.16*age;
   float core=exp(-pow((x-bend)*14.,2.));
   float sheath=exp(-pow((x-bend)*3.2,2.));
   float split=mix(.26,.81,age);
   float left=line(x+split+sin(path*4.1-uTime*13.)*.055,.018);
   float right=line(x-split+sin(path*3.7-uTime*15.)*.093,.017);
   float nodes=pow(.5+.5*sin(path*15.-uTime*8.),12.)*(left+right);
   float life=(1.-smoothstep(.13,1.,age))*smoothstep(.28,.88,path);
   float fade=life*(1.-smoothstep(.89,1.,abs(x)));
   if(fade<.005)discard;
   vec3 tint=mix(mix(vec3(.045,1.58,1.16),vec3(.048,.78,1.69),smoothstep(.03,.48,age)),vec3(.56,.16,1.34),smoothstep(.48,.96,age));
   vec3 color=tint*(sheath*.28+(.23+.24*dash)*(left+right)*breakup+nodes*.48);
   color+=mix(tint,vec3(1.1,2.35,2.1),.34)*core*(.40+.42*dash)*breakup;
   gl_FragColor=vec4(color,fade);
 }
`;

/** Pose snapshots leave the live model and its skeleton under the actor's control. */
export class TaichuAfterimages {
  constructor(parent,model) {
    this.group=new T.Group();this.group.name='Taichu Fresnel echoes';parent.add(this.group);
    this.model=model;this.lastX=NaN;this.lastZ=NaN;this.distance=0;this.idleTime=LIFETIME;this.next=0;
    this.clock={value:0};
    this.wakeSamples=Array.from({length:WAKE_SAMPLES},()=>({x:0,z:0,time:0,dash:0}));
    this.wakeHead=0;this.wakeCount=0;
    this.wake=this.createWake();this.group.add(this.wake);
    this.bones=[];model.traverse(o=>{if(o.isBone)this.bones.push(o);});
    this.slots=Array.from({length:4},()=>{
      const root=clone(model),bones=[],skeletons=new Set();
      const age={value:0},trailAge={value:0},clearance={value:0},dash={value:0};
      const material=new T.ShaderMaterial({uniforms:{uAge:age,uTrailAge:trailAge,uSeparation:clearance,uDash:dash},vertexShader,fragmentShader,transparent:true,
        depthTest:true,depthWrite:false,toneMapped:false});
      root.traverse(o=>{
        if(o.isBone)bones.push(o);
        if(!o.isMesh)return;
        if(o.isSkinnedMesh)skeletons.add(o.skeleton);
        o.material=material;o.castShadow=false;o.receiveShadow=false;o.frustumCulled=false;o.renderOrder=3;
      });
      root.visible=false;this.group.add(root);
      return {root,bones,skeletons,material,age,trailAge,clearance,dash};
    });
  }

  createWake(){
    const geometry=new T.BufferGeometry(),indices=[],uv=[];
    for(let i=0;i<WAKE_SAMPLES;i++){
      uv.push(i/(WAKE_SAMPLES-1),0,i/(WAKE_SAMPLES-1),1);
      const a=i*2;
      if(i<WAKE_SAMPLES-1)indices.push(a,a+1,a+2,a+2,a+1,a+3);
    }
    geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(WAKE_SAMPLES*6),3).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute('aWake',new T.BufferAttribute(new Float32Array(WAKE_SAMPLES*6),3).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);geometry.setDrawRange(0,0);
    const mesh=new T.Mesh(geometry,new T.ShaderMaterial({uniforms:{uTime:this.clock},
      vertexShader:wakeVertex,fragmentShader:wakeFragment,transparent:true,depthWrite:false,
      side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending}));
    mesh.renderOrder=2;mesh.frustumCulled=false;
    return mesh;
  }

  updateWake(x,z,moving,dashing) {
    const t=this.clock.value, points=this.wakeSamples, current=points[this.wakeHead];
    if(moving&&(this.wakeCount===0||Math.hypot(x-current.x,z-current.z)>.16||t-current.time>.032)){
      this.wakeHead=(this.wakeHead+1)%WAKE_SAMPLES;
      const point=points[this.wakeHead];
      point.x=x;point.z=z;point.time=t;point.dash=Number(dashing);
      this.wakeCount=Math.min(WAKE_SAMPLES,this.wakeCount+1);
    }
    const {geometry}=this.wake, {position,aWake}=geometry.attributes;
    let kept=0,path=0;
    for(let i=0;i<this.wakeCount;i++){
      const point=points[(this.wakeHead-i+WAKE_SAMPLES)%WAKE_SAMPLES];
      const age=(t-point.time)/WAKE_LIFE;
      if(age>=1)break;
      const newer=points[(this.wakeHead-Math.max(0,i-1)+WAKE_SAMPLES)%WAKE_SAMPLES];
      const older=points[(this.wakeHead-Math.min(this.wakeCount-1,i+1)+WAKE_SAMPLES)%WAKE_SAMPLES];
      path+=Math.hypot(point.x-newer.x,point.z-newer.z);
      const dx=newer.x-older.x,dz=newer.z-older.z;
      const width=(.37+point.dash*.57)*(1-.46*age)*Math.min(1,.32+path*.69)/(Math.hypot(dx,dz)||1);
      const y=heightAt(point.x,point.z)+.19+Math.sin(Math.PI*age)*(.31+.50*point.dash);
      const vertex=i*2;
      position.setXYZ(vertex,point.x-dz*width,y,point.z+dx*width);
      position.setXYZ(vertex+1,point.x+dz*width,y,point.z-dx*width);
      aWake.setXYZ(vertex,age,path,point.dash);aWake.setXYZ(vertex+1,age,path,point.dash);
      kept++;
    }
    this.wakeCount=kept;
    geometry.setDrawRange(0,Math.max(0,kept-1)*6);
    if(kept>1)position.needsUpdate=aWake.needsUpdate=true;
  }

  update(dt, enabled, x, z, dashing=false) {
    const dx=x-this.lastX,dz=z-this.lastZ,travel=Math.hypot(dx,dz);
    this.lastX=x;this.lastZ=z;
    if(!enabled||!Number.isFinite(travel)||travel>Math.max(1.4,dt*38)){
      for(const slot of this.slots)slot.root.visible=false;
      this.distance=0;this.idleTime=LIFETIME;
      this.wakeCount=0;this.wake.geometry.setDrawRange(0,0);
      return;
    }
    if(dt<=0)return;
    this.clock.value+=dt;
    const moving=travel>=.003,spacing=dashing?DASH_SPACING:RUN_SPACING;
    this.updateWake(x,z,moving,dashing);
    const trailLength=spacing*this.slots.length,advance=moving?travel/trailLength:0;
    for(const slot of this.slots)if(slot.root.visible){
      slot.age.value=Math.min(1,slot.age.value+dt/LIFETIME);
      slot.trailAge.value=Math.min(1,slot.trailAge.value+advance);
      slot.root.visible=slot.age.value<1&&slot.trailAge.value<1;
      slot.clearance.value=separation(Math.hypot(x-slot.root.position.x,z-slot.root.position.z));
    }
    if(!moving){this.idleTime+=dt;return;}
    const starting=this.idleTime>=LIFETIME;
    this.idleTime=0;
    this.distance+=travel;
    if(!starting&&this.distance<spacing)return;
    const overshoot=starting?travel:Math.min(this.distance-spacing,travel);
    this.distance=overshoot;
    const fraction=overshoot/travel;
    const side=(this.next%2===0 ? 1 : -1)*(dashing ? .37 : .24)/travel;
    const sampleX=x-dx*fraction-dz*side,sampleZ=z-dz*fraction+dx*side;
    const slot=this.slots[this.next++%this.slots.length];
    this.model.updateWorldMatrix(true,false);
    this.model.matrixWorld.decompose(slot.root.position,slot.root.quaternion,slot.root.scale);
    slot.root.position.x+=sampleX-x;
    slot.root.position.y+=heightAt(sampleX,sampleZ)-heightAt(x,z);
    slot.root.position.z+=sampleZ-z;
    for(let index=0;index<this.bones.length;index++){
      const bone=this.bones[index],dest=slot.bones[index];
      dest.position.copy(bone.position);dest.quaternion.copy(bone.quaternion);dest.scale.copy(bone.scale);
    }
    slot.age.value=dt*fraction/LIFETIME;
    slot.trailAge.value=overshoot/trailLength;
    slot.clearance.value=separation(Math.hypot(x-sampleX,z-sampleZ));
    slot.dash.value=Number(dashing);
    slot.root.visible=true;
  }

  dispose() {
    this.wake.geometry.dispose();this.wake.material.dispose();
    for(const slot of this.slots){
      slot.material.dispose();
      for(const skeleton of slot.skeletons)skeleton.dispose();
    }
    this.group.removeFromParent();
  }
}
