import {heightAt,isLand} from './GameData.js';
const hash=n=>{const x=Math.sin(n*127.1+17.7)*43758.5453;return x-Math.floor(x);};
/** True parabola followed by grounded attraction. Drop coordinates and visuals share this state. */
export function createLootMotion(x,z,id,rarity){
 const a=hash(id)*Math.PI*2;let r=.8+hash(id*7)*1.35,landX=x+Math.cos(a)*r,landZ=z+Math.sin(a)*r;
 for(let i=0;i<4&&!isLand(landX,landZ,.15);i++){r*=.45;landX=x+Math.cos(a)*r;landZ=z+Math.sin(a)*r;}
 if(!isLand(landX,landZ,.15)){landX=x;landZ=z;}
 return {birthX:x,birthZ:z,landX,landZ,flight:.66+rarity*.07,arc:1.2+rarity*.18,landed:false,seed:id*31.371,y:heightAt(x,z)+.9};
}
export function advanceLoot(d,dt,p,hold=.24){
 const flight=d.flight||.7,t=Math.min(1,d.age/flight);
 if(t<1){d.x=d.birthX+(d.landX-d.birthX)*t;d.z=d.birthZ+(d.landZ-d.birthZ)*t;d.y=heightAt(d.birthX,d.birthZ)* (1-t)+heightAt(d.landX,d.landZ)*t+.9*(1-t)+.14*t+4*(d.arc||1.2)*t*(1-t);return false;}
 const landed=!d.landed;if(landed){d.x=d.landX;d.z=d.landZ;}d.landed=true;d.y=heightAt(d.x,d.z)+.14;
 if(p&&d.age>flight+hold&&Math.hypot(d.x-p.x,d.z-p.z)<7){const k=1-Math.exp(-dt*(3+(d.age-flight)*3));d.x+=(p.x-d.x)*k;d.z+=(p.z-d.z)*k;d.y=heightAt(d.x,d.z)+.14;}
 return landed;
}

export const LOOT_LIFT_TIME = .15;
export const LOOT_TRAIL_SAMPLES = 16;
const TRAIL_INTERVAL = .018;
const LIFT_HEIGHT = .50;

export function startLootPickup(drop,player) {
 const dx=player.x-drop.x,dz=player.z-drop.z;
 const distance=Math.hypot(dx,dz);
 if(distance>=7)return false;
 const bend=(drop.lootId%2 ? 1 : -1)*Math.min(1.1,distance*.26)/(distance||1);
 drop.pickup={
  x:drop.x,y:drop.y,z:drop.z,originX:drop.x,originY:drop.y,originZ:drop.z,
  bendX:-dz*bend,bendZ:dx*bend,apex:.75+distance*.18,age:0,flight:.32+distance*.026,
  progress:0,flying:false,trail:new Float32Array(LOOT_TRAIL_SAMPLES*3),trailCount:0,trailHead:-1,lastSample:0,
 };
 return true;
}

export function advanceLootPickup(motion,dt,player) {
 const previousAge=motion.age;
 motion.age+=dt;
 if(motion.age<LOOT_LIFT_TIME){
  const lift=motion.age/LOOT_LIFT_TIME;
  motion.y=motion.originY+LIFT_HEIGHT*lift*(2-lift);
  return false;
 }
 const u=Math.min(1,(motion.age-LOOT_LIFT_TIME)/motion.flight);
 const t=u*u*(.72+.28*u), a=1-t;
 const y0=motion.originY+LIFT_HEIGHT,y1=heightAt(player.x,player.z)+1.24;
 const previousX=motion.x,previousY=motion.flying?motion.y:y0,previousZ=motion.z;
 motion.x=a*motion.originX+t*player.x+2*a*t*motion.bendX;
 motion.y=a*y0+t*y1+2*a*t*motion.apex;
 motion.z=a*motion.originZ+t*player.z+2*a*t*motion.bendZ;
 if(!motion.flying)motion.lastSample=LOOT_LIFT_TIME-TRAIL_INTERVAL;
 const from=Math.max(LOOT_LIFT_TIME,previousAge);
 while(motion.lastSample+TRAIL_INTERVAL<=motion.age){
  motion.lastSample+=TRAIL_INTERVAL;
  const mix=Math.max(0,(motion.lastSample-from)/(motion.age-from||1));
  const head=(motion.trailHead+1)%LOOT_TRAIL_SAMPLES;
  motion.trail[head*3]=previousX+(motion.x-previousX)*mix;
  motion.trail[head*3+1]=previousY+(motion.y-previousY)*mix;
  motion.trail[head*3+2]=previousZ+(motion.z-previousZ)*mix;
  motion.trailHead=head;
  motion.trailCount=Math.min(LOOT_TRAIL_SAMPLES,motion.trailCount+1);
 }
 motion.flying=true;
 motion.progress=u;
 return u>=1;
}

export function serializeLootMotion(d) {
 return {lootId:d.lootId,x:d.x,z:d.z,age:d.age,birthX:d.birthX,birthZ:d.birthZ,landX:d.landX,landZ:d.landZ,flight:d.flight,arc:d.arc,landed:d.landed,seed:d.seed};
}
export function cleanLootMotion(raw){
 const valid=k=>Number.isFinite(raw[k])&&Math.abs(raw[k])<150;
 return {birthX:valid('birthX')?raw.birthX:raw.x,birthZ:valid('birthZ')?raw.birthZ:raw.z,landX:valid('landX')?raw.landX:raw.x,landZ:valid('landZ')?raw.landZ:raw.z,flight:Math.max(.5,Math.min(1.2,Number(raw.flight)||.7)),arc:Math.max(.5,Math.min(2,Number(raw.arc)||1.2)),landed:raw.landed===true,seed:Number.isFinite(raw.seed)?raw.seed:raw.lootId*31.371};
}
