import * as T from 'three';
import { GEAR_RARITIES } from './GearData.js';
import { LOOT_LIFT_TIME, LOOT_TRAIL_SAMPLES } from './LootMotion.js';

const CAP = 24;
const SPARKS = 5;
const PALETTE = GEAR_RARITIES.map(({color}, rarity) =>
  new T.Color(color).lerp(new T.Color('#f3fffb'), rarity===0 ? .65 : .24));
const HDR = [.95, 1.38, 1.85, 2.43];
const LIFT = 0, COLUMN = 1, RIPPLE = 2, FLASH = 3;

const planeVertex = `
 attribute vec4 aColorPhase;
 varying vec2 vCoord;
 varying vec4 vColorPhase;
 void main(){
   vCoord=uv*2.-1.;
   vColorPhase=aColorPhase;
   gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }
`;
const planeFragment = `
 varying vec2 vCoord;
 varying vec4 vColorPhase;
 float line(float d,float width){
   return 1.-smoothstep(width,width+max(.006,fwidth(d)),abs(d));
 }
 void main(){
   vec2 p=vCoord;
   float mode=floor(vColorPhase.w*.5), age=fract(vColorPhase.w*.5)*2.;
   float r=length(p), a=atan(p.y,p.x), core=0., glow=0.;
   if(mode<.5){
     float wave=mix(.93,.20,pow(age,1.35));
     core=line(r-wave,.013)*(.65+.35*smoothstep(-.2,.7,cos(a*12.+age*3.)));
     core+=line(r-.88,.008)*smoothstep(.45,.92,cos(a*24.))*.55;
     glow=exp(-abs(r-wave)*19.)*.44;
     core*=sin(3.14159*age);
     glow*=sin(3.14159*age);
   }else if(mode<1.5){
     float y=p.y*.5+.5;
     float width=mix(.20,.032,y);
     float taper=(1.-y)*(1.-smoothstep(.63,1.,abs(p.x)));
     core=exp(-abs(p.x)/width*3.)*taper*age*.72;
     glow=exp(-abs(p.x)/width*.85)*taper*age*.51;
   }else if(mode<2.5){
     float wave=mix(.12,.91,1.-pow(1.-age,2.6));
     float dash=.57+.43*smoothstep(-.2,.54,cos(a*14.-age*4.));
     core=line(r-wave,.013)*dash*pow(1.-age,1.4);
     glow=exp(-abs(r-wave)*16.)*pow(1.-age,2.)*.58;
   }else{
     float horizontal=exp(-abs(p.y)*48.-abs(p.x)*4.1);
     float vertical=exp(-abs(p.x)*52.-abs(p.y)*5.3);
     core=(horizontal+vertical*.74+exp(-r*21.)*.8)*pow(1.-age,2.8);
     glow=exp(-r*6.)*pow(1.-age,1.8)*.72;
   }
   float mask=1.-smoothstep(.82,1.,max(abs(p.x),abs(p.y)));
   vec3 tint=vColorPhase.xyz;
   gl_FragColor=vec4(tint*(.48*glow+1.9*core)+vec3(.58,.72,.79)*core,mask);
 }
`;

const ribbonVertex = `
 attribute vec3 aTint;
 varying vec3 vTint;
 varying vec2 vUv;
 void main(){
   vTint=aTint; vUv=uv;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }
`;
const ribbonFragment = `
 uniform float uTime;
 varying vec3 vTint;
 varying vec2 vUv;
 void main(){
   float age=vUv.x, width=abs(vUv.y*2.-1.);
   float light=pow(1.-width,5.), shoulder=pow(1.-width,1.9);
   float wave=.65+.35*sin(age*45.+uTime*22.+vUv.y*5.);
   float dissolve=smoothstep(0.,.13,1.-age)*(1.-age);
   vec3 core=mix(vTint,vec3(2.1,2.48,2.58),.25);
   gl_FragColor=vec4((vTint*shoulder*.71+core*light*1.15)*wave,dissolve);
 }
`;
const sparkVertex = `
 attribute vec4 aLight;
 uniform float uSize;
 varying vec4 vLight;
 void main(){
   vec4 view=modelViewMatrix*vec4(position,1.);
   vLight=aLight;
   gl_PointSize=clamp(uSize*(.56+aLight.w)/-view.z,2.,13.);
   gl_Position=projectionMatrix*view;
 }
`;
const sparkFragment = `
 varying vec4 vLight;
 void main(){
   vec2 p=abs(gl_PointCoord-.5)*2.;
   float r=length(p);
   float shape=exp(-r*5.)+.85*exp(-min(p.x,p.y)*15.-max(p.x,p.y)*2.);
   gl_FragColor=vec4(vLight.rgb*shape,(1.-smoothstep(.68,1.,r))*vLight.w);
 }
`;

function dynamic(array, size) {
 return new T.BufferAttribute(array,size).setUsage(T.DynamicDrawUsage);
}

export class LootPickupVFX {
 constructor(parent,camera) {
   this.camera=camera;
   this.pulses=Array.from({length:CAP},()=>({age:Infinity}));
   this.nextPulse=0;
   this.transform=new T.Object3D();
   this.worldUp=new T.Vector3(0,1,0);
   this.current=new T.Vector3();
   this.previous=new T.Vector3();
   this.next=new T.Vector3();
   this.side=new T.Vector3();
   this.tangent=new T.Vector3();
   this.eye=new T.Vector3();
   const additive={transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,forceSinglePass:true};

   const planes=new T.PlaneGeometry(2,2);
   this.phase=new T.InstancedBufferAttribute(new Float32Array(CAP*4*4),4).setUsage(T.DynamicDrawUsage);
   planes.setAttribute('aColorPhase',this.phase);
   this.planes=new T.InstancedMesh(planes,new T.ShaderMaterial({...additive,vertexShader:planeVertex,fragmentShader:planeFragment}),CAP*4);
   this.planes.instanceMatrix.setUsage(T.DynamicDrawUsage);
   this.planes.count=0;
   this.planes.frustumCulled=false;
   this.planes.renderOrder=11;

   const vertices=CAP*(LOOT_TRAIL_SAMPLES+1)*2;
   const geometry=new T.BufferGeometry(), indices=new Uint16Array(CAP*LOOT_TRAIL_SAMPLES*6);
   for(let j=0;j<LOOT_TRAIL_SAMPLES*CAP;j++){
     const i=(j+Math.floor(j/LOOT_TRAIL_SAMPLES))*2;
     indices.set([i,i+1,i+2,i+2,i+1,i+3],j*6);
   }
   this.position=dynamic(new Float32Array(vertices*3),3);
   this.tint=dynamic(new Float32Array(vertices*3),3);
   this.uv=dynamic(new Float32Array(vertices*2),2);
   geometry.setAttribute('position',this.position);
   geometry.setAttribute('aTint',this.tint);
   geometry.setAttribute('uv',this.uv);
   geometry.setIndex(new T.BufferAttribute(indices,1));
   geometry.setDrawRange(0,0);
   this.ribbon=new T.Mesh(geometry,new T.ShaderMaterial({
     ...additive,uniforms:{uTime:{value:0}},vertexShader:ribbonVertex,fragmentShader:ribbonFragment,
   }));
   this.ribbon.frustumCulled=false;
   this.ribbon.renderOrder=10;

   const stars=new T.BufferGeometry();
   this.sparkPosition=dynamic(new Float32Array(CAP*SPARKS*3),3);
   this.sparkLight=dynamic(new Float32Array(CAP*SPARKS*4),4);
   stars.setAttribute('position',this.sparkPosition);
   stars.setAttribute('aLight',this.sparkLight);
   stars.setDrawRange(0,0);
   this.stars=new T.Points(stars,new T.ShaderMaterial({
     ...additive,uniforms:{uSize:{value:86}},vertexShader:sparkVertex,fragmentShader:sparkFragment,
   }));
   this.stars.frustumCulled=false;
   this.stars.renderOrder=12;
   parent.add(this.planes,this.ribbon,this.stars);
 }

 handle(event) {
   if(event.type==='gearAbsorb'){
     const pulse=this.pulses[this.nextPulse];
     this.nextPulse=(this.nextPulse+1)%CAP;
     Object.assign(pulse,event,{age:0});
   }
   if(event.type==='realmTravel'||event.type==='revive'||event.type==='defeat'){
     for(const pulse of this.pulses)pulse.age=Infinity;
   }
 }

 plane(x,y,z,sx,sy,rarity,mode,age,ground=false) {
   const o=this.transform;
   o.position.set(x,y,z);
   if(ground)o.rotation.set(-Math.PI/2,0,0);
   else o.quaternion.copy(this.camera.quaternion);
   o.scale.set(sx,sy,1);
   o.updateMatrix();
   const color=PALETTE[rarity], power=HDR[rarity];
   this.phase.setXYZW(this.planeCount,color.r*power,color.g*power,color.b*power,mode*2+age);
   this.planes.setMatrixAt(this.planeCount++,o.matrix);
 }

 trailPoint(motion,index,target) {
   if(index===0)return target.set(motion.x,motion.y,motion.z);
   const sample=(motion.trailHead-index+1+LOOT_TRAIL_SAMPLES)%LOOT_TRAIL_SAMPLES;
   return target.fromArray(motion.trail,sample*3);
 }

 drawRibbon(drop) {
   const m=drop.pickup, rarity=drop.gear.rarity, color=PALETTE[rarity], power=HDR[rarity];
   const end=m.trailCount, first=this.ribbonCount++*(LOOT_TRAIL_SAMPLES+1)*2;
   for(let j=0;j<=LOOT_TRAIL_SAMPLES;j++){
     const sample=Math.min(j,end), age=end ? sample/end : 1;
     this.trailPoint(m,sample,this.current);
     this.trailPoint(m,Math.max(0,sample-1),this.previous);
     this.trailPoint(m,Math.min(end,sample+1),this.next);
     this.tangent.subVectors(this.previous,this.next);
     this.eye.subVectors(this.camera.position,this.current);
     this.side.crossVectors(this.tangent,this.eye);
     if(this.side.lengthSq()<1e-8)this.side.copy(this.worldUp);
     this.side.normalize().multiplyScalar((.084+rarity*.023)*(1-age)*(.35+.65*Math.min(1,m.progress*3.)));
     const i=first+j*2;
     this.previous.copy(this.current).sub(this.side).toArray(this.position.array,i*3);
     this.next.copy(this.current).add(this.side).toArray(this.position.array,(i+1)*3);
     this.uv.setXY(i,age,0);
     this.uv.setXY(i+1,age,1);
     for(let k=i;k<i+2;k++)this.tint.setXYZ(k,color.r*power,color.g*power,color.b*power);
   }
   for(let j=0;j<SPARKS;j++){
     if(end<j+3)break;
     const offset=j*2.39996+drop.lootId, age=(j+1)/(SPARKS+1);
     this.trailPoint(m,Math.min(end,Math.floor(end*age)+1),this.current);
     const spread=.08+age*.24;
     this.sparkPosition.setXYZ(this.sparkCount,
       this.current.x+Math.cos(offset)*spread,this.current.y+(Math.sin(offset*.7)+.35)*spread,this.current.z+Math.sin(offset)*spread);
     const flicker=.65+.35*Math.sin(m.age*25.+offset);
     this.sparkLight.setXYZW(this.sparkCount++,color.r*power*1.9,color.g*power*1.9,color.b*power*1.9,(1-age*.8)*flicker);
   }
 }

 update(drops,dt,time) {
   if(!this.camera)return;
   this.planeCount=this.ribbonCount=this.sparkCount=0;
   let lifts=0;
   for(const drop of drops) {
     const m=drop.pickup;
     if(!m||!drop.alive)continue;
     const rarity=drop.gear.rarity;
     if(m.flying){
       if(this.ribbonCount<CAP)this.drawRibbon(drop);
     }else if(lifts<CAP){
       lifts++;
       const age=m.age/LOOT_LIFT_TIME;
       this.plane(m.x,m.originY-.105,m.z,.60+rarity*.10,.60+rarity*.10,rarity,LIFT,age,true);
       this.plane(m.x,m.originY+.52,m.z,.95,.65+rarity*.11,rarity,COLUMN,age);
     }
   }
   for(const pulse of this.pulses) {
     if(pulse.age<.38){
       this.plane(pulse.x,pulse.y-.10,pulse.z,1.17+pulse.rarity*.15,1.17+pulse.rarity*.15,pulse.rarity,RIPPLE,pulse.age/.38,true);
       if(pulse.age<.21)this.plane(pulse.x,pulse.y,pulse.z,1.18+pulse.rarity*.14,.88+pulse.rarity*.16,pulse.rarity,FLASH,pulse.age/.21);
       pulse.age+=dt;
     }
   }
   this.planes.count=this.planeCount;
   if(this.planeCount)this.planes.instanceMatrix.needsUpdate=this.phase.needsUpdate=true;
   this.ribbon.geometry.setDrawRange(0,this.ribbonCount*LOOT_TRAIL_SAMPLES*6);
   this.stars.geometry.setDrawRange(0,this.sparkCount);
   this.ribbon.material.uniforms.uTime.value=time;
   if(this.ribbonCount)this.position.needsUpdate=this.uv.needsUpdate=this.tint.needsUpdate=true;
   if(this.sparkCount)this.sparkPosition.needsUpdate=this.sparkLight.needsUpdate=true;
 }
}
