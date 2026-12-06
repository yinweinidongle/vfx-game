import {Color} from 'three';
import {enhancementStyle} from './GearData.js';

// Share the equipped weapon's color progression. Store per-level balances
// once, so a salvo reads its original enhancement without allocating colors.
const profiles=Array.from({length:21},(_,level)=>{
  const forge=enhancementStyle(level);
  const amount=level/20;
  return {
    amount,
    tier:forge.tier,
    tint:new Color(forge.from).lerp(new Color(forge.to),forge.mix),
    blend:level>0 ? .24+amount*.71 : 0,
    glow:1+level*.042,
    width:1+level*.057,
    length:1+level*.046,
  };
});

export const projectileForge=level=>profiles[level]||profiles[0];

export function projectileTint(target,base,level,strength=1){
  const forge=projectileForge(level);
  return target.set(base).lerp(forge.tint,forge.blend*strength);
}
