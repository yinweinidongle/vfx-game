import * as T from 'three';
import { MeteorStorm } from '../vfx/cultivator/MeteorStorm.js';

const vertexShader=`
 attribute vec3 aPhase;
 varying vec2 vMark;
 varying vec3 vPhase;
 void main(){
   vMark=uv*2.-1.;vPhase=aPhase;
   vec4 world=modelMatrix*instanceMatrix*vec4(position.x,0.,position.y,1.);
   world.y=.203+sin(world.x*.11)*.18+cos(world.z*.13)*.16;
   gl_Position=projectionMatrix*viewMatrix*world;
 }
`;
const fragmentShader=`
 varying vec2 vMark;
 varying vec3 vPhase;
 float line(float d,float w){return 1.-smoothstep(w,w+max(.0015,fwidth(d)*.9),abs(d));}
 void main(){
   float r=length(vMark),a=atan(vMark.y,vMark.x),t=vPhase.x;
   if(r>1.)discard;
   vec3 ink=vec3(.065,1.20,.73),white=vec3(2.85,3.45,2.18);
   float marker,heat,alpha,crust=0.;
   if(vPhase.z<.5){
     float dash=smoothstep(.18,.58,cos(a*16.+vPhase.y));
     float outer=line(r-.92,.005)*(.40+.60*dash);
     float inner=line(r-.42,.007)*smoothstep(-.34,.2,cos(a*6.));
     float gather=line(r-mix(.91,.025,t*t),.016)*.69;
     float cross=line(sin(a*4.),.060)*smoothstep(.36,.45,r)*(1.-smoothstep(.56,.66,r));
     heat=gather*.6+exp(-r*17.)*(.76+.24*sin(t*10.));
     marker=outer*.67+inner*.5+cross*.51+heat;
     alpha=smoothstep(0.,.18,t)*(.22+.68*t);
   }else{
     float life=1.-smoothstep(.15,1.,t);
     float bend=sin(r*22.+vPhase.y)*.16+sin(r*59.+a*2.)*.047;
     float broken=r+cos(a*11.)*.13+sin(a*21.+vPhase.y)*.027;
     float fissure=cos((a+bend)*8.)+.22;
     float vein=line(fissure,.071)*(1.-smoothstep(.29,.82,broken));
     float branch=line(fissure*.74+sin(r*39.+a*2.)*.28,.052)*smoothstep(.29,.43,r)*(1.-smoothstep(.55,.94,broken));
     float breaks=smoothstep(-.4,.43,sin(a*16.+r*29.));
     float rim=line(r-(.39+.075*sin(a*8.)+.032*sin(a*34.)),.011)*breaks;
     float movingRing=mix(.08,.97,1.-exp(-t*8.));
     float wave=line(broken*.11+r*.89-movingRing,.009)*exp(-t*3.7);
     float wake=line(r-movingRing*.73,.003)*breaks*exp(-t*4.1);
     heat=exp(-r*7.)*exp(-t*7.5)+vein*.34*exp(-t*4.)+wave*.41;
     marker=vein*.76+branch*.38+rim*.36+heat*.6+wave*1.18+wake*.52;
     alpha=life*(.48+.46*exp(-t*12.));
     crust=life*.79*(1.-smoothstep(.17,.76,broken));
   }
   float glow=marker*alpha;
   float opacity=clamp(glow+crust,0.,1.);
   if(opacity<.008)discard;
   vec3 color=mix(vec3(.018,.06,.05),mix(ink,white,clamp(heat+.10,0.,1.)),min(1.,glow/opacity));
   gl_FragColor=vec4(color,opacity);
 }
`;

const plumeVertex=`
 attribute vec3 aPhase;
 varying vec2 vCoord;
 varying vec3 vPhase;
 void main(){
   vCoord=uv*2.-1.;vPhase=aPhase;
   gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
 }
`;
const plumeFragment=`
 varying vec2 vCoord;
 varying vec3 vPhase;
 void main(){
   float age=vPhase.x, seed=vPhase.y, h=vCoord.y*.5+.5;
   float x=vCoord.x, glow=0., edge=0.;
   for(int i=0;i<7;i++){
     float n=float(i)-3.;
     float reach=1.-abs(n)*.14+.095*sin(n*8.3+seed);
     float top=reach*mix(.14,1.,1.-pow(1.-age,5.4));
     float p=h/max(.015,top);
     float center=n*.017+n*h*.27+sin(seed+n*3.1+h*7.)*h*.066;
     float width=(.089-abs(n)*.010)*max(0.,1.-p)*(.66+.38*sin(p*10.+n));
     float distance=abs(x-center);
     float end=1.-smoothstep(.88,1.,p);
     float facet=1.-smoothstep(width*.61,width+.007,distance);
     glow+=facet*end*(.66+.34*sin(p*22.-age*28.+n*3.));
     edge+=exp(-abs(distance-width*.69)*130.)*end;
   }
   float erosion=smoothstep(0.,.2,h+sin(x*46.+seed)*.08+.29-age*.63);
   float life=pow(1.-age,1.7)*erosion;
   float halo=exp(-abs(x)*9.-h*5.)*pow(1.-age,3.);
   vec3 jade=vec3(.085,1.12,.82);
   vec3 core=vec3(1.85,2.95,2.19);
   vec3 color=jade*(glow*1.05+halo)+core*edge*.72;
   gl_FragColor=vec4(color,life);
 }
`;

export class TaichuMeteorVFX {
  constructor(parent,camera,set) {
    this.events=set.events;
    this.group=new T.Group();this.group.name='Taichu meteor impacts';parent.add(this.group);
    this.storm=new MeteorStorm(this.group,camera,{jade:true,impactRadius:2.45,particleDensity:2.65},this.events);
    const geometry=new T.PlaneGeometry(2,2,10,10);
    this.phase=new T.InstancedBufferAttribute(new Float32Array(this.events.length*3),3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('aPhase',this.phase);
    this.marks=new T.InstancedMesh(geometry,new T.ShaderMaterial({vertexShader,fragmentShader,depthWrite:false,
      transparent:true,side:T.DoubleSide,forceSinglePass:true}),this.events.length);
    this.marks.count=0;this.marks.frustumCulled=false;this.marks.renderOrder=2;
    this.marks.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const plumeGeometry=new T.PlaneGeometry(2,2);
    this.plumePhase=new T.InstancedBufferAttribute(new Float32Array(this.events.length*2*3),3).setUsage(T.DynamicDrawUsage);
    plumeGeometry.setAttribute('aPhase',this.plumePhase);
    this.plumes=new T.InstancedMesh(plumeGeometry,new T.ShaderMaterial({
      vertexShader:plumeVertex,fragmentShader:plumeFragment,transparent:true,depthWrite:false,
      side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
    }),this.events.length*2);
    this.plumes.count=0;this.plumes.frustumCulled=false;this.plumes.renderOrder=9;
    this.plumes.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.group.add(this.marks,this.plumes);this.group.visible=false;this.transform=new T.Object3D();
  }

  update(time) {
    let count=0,plumes=0;
    for(const e of this.events)if(e.active&&time>=e.born){
      const hit=time>=e.hit;
      this.transform.position.set(e.end.x,e.groundY,e.end.z);
      this.transform.scale.setScalar(e.blast*(hit?.87:1.06));
      this.transform.rotation.set(0,0,0);
      this.transform.updateMatrix();
      this.marks.setMatrixAt(count,this.transform.matrix);
      const phase=hit?Math.min(1,(time-e.hit)/1.35):(time-e.born)/(e.hit-e.born);
      this.phase.setXYZ(count++,phase,e.i*1.372,Number(hit));
      const age=time-e.hit;
      if(hit&&age<.48){
        const height=e.radius*(1.52+Math.min(1,age/.18)*.43);
        this.transform.position.y=e.groundY+height;
        this.transform.scale.set(e.radius*2.72,height,1);
        for(let side=0;side<2;side++){
          this.transform.rotation.y=e.i*1.372+side*Math.PI*.5;
          this.transform.updateMatrix();
          this.plumes.setMatrixAt(plumes,this.transform.matrix);
          this.plumePhase.setXYZ(plumes++,age/.48,e.i*1.372+side*3.19,0);
        }
      }
    }
    this.group.visible=count>0;this.marks.count=count;
    this.plumes.count=plumes;
    if(plumes)this.plumePhase.needsUpdate=this.plumes.instanceMatrix.needsUpdate=true;
    if(!count)return;
    this.phase.needsUpdate=this.marks.instanceMatrix.needsUpdate=true;
    this.storm.update(time);
  }

  dispose() {
    this.storm.dispose();
    for(const mesh of [this.marks,this.plumes]){mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();}
    this.group.removeFromParent();
  }
}
