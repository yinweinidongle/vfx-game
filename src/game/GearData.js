import { cleanLootMotion } from './LootMotion.js';
import { equipmentProfile, TAICHU_RARITY, weaponKind } from './EquipmentCatalog.js';
export { TAICHU_RARITY } from './EquipmentCatalog.js';
import { TAICHU_UNLOCK_LEVEL } from './Progression.js';
export const EPIC_RARITY = 2;
export const ABYSS_TAICHU_CHANCE = .03;
export const HIGH_FORGE_DELAY_MS = 3000;
/** Persistent, renderer-independent equipment rules. Values are never read from saved descriptions. */
export const GEAR_CAPACITY=150;
export const GEAR_SLOTS={
  armor:{name:'护甲',base:'玄玉战甲',stat:'生命',asset:'armor'},
  boots:{name:'战靴',base:'踏云战靴',stat:'移动速度',asset:'boots'},
  wings:{name:'翅膀',base:'琉光之翼',stat:'攻击速度',asset:'wings'},
  cloak:{name:'披风',base:'归墟披风',stat:'回灵与灵力上限',asset:'cloak'},
  weapon:{name:'武器',base:'斩星灵兵',stat:'攻击力',asset:'weapon'},
};
export const TAICHU_SET_SIZE=Object.keys(GEAR_SLOTS).length;
export const GEAR_RARITIES=[
  {name:'普通',prefix:'青霜',color:'#eef5ff',multiplier:1,value:1},
  {name:'稀有',prefix:'星渊',color:'#b482ff',multiplier:1.7,value:2.4},
  {name:'史诗',prefix:'天工',color:'#ffcb66',multiplier:2.8,value:6},
  {name:'太初',prefix:'太初',color:'#6be1c8',multiplier:4.4,value:20},
];
const finite=(v,fallback=0)=>Number.isFinite(Number(v))?Number(v):fallback;
const int=(v,a,b)=>Math.max(a,Math.min(b,Math.floor(finite(v))));
export function cleanGear(raw,kind){
  if(!raw||!/^g[1-9]\d{0,8}$/.test(raw.uid)||!Object.hasOwn(GEAR_SLOTS,raw.slot))return null;
  return {uid:raw.uid,slot:raw.slot,rarity:int(raw.rarity,0,TAICHU_RARITY),level:int(raw.level,1,Number.MAX_SAFE_INTEGER),enhance:int(raw.enhance,0,20),...(raw.locked===true?{locked:true}:{}),...(raw.slot==='weapon'?{weaponKind:weaponKind(raw,kind)}:{})};
}
export function readGearSave(raw,target){
  const inputs=Array.isArray(raw.gearBag)?raw.gearBag:[],equipped=raw.gearEquipped,ground=raw.groundGear;const ids=new Set();target.gearBag=[];
  for(const input of inputs){const g=cleanGear(input,raw.kind);if(g&&!ids.has(g.uid)&&(target.gearBag.length<GEAR_CAPACITY||g.rarity===TAICHU_RARITY)){ids.add(g.uid);target.gearBag.push(g);}}
  target.gearEquipped={};for(const slot of Object.keys(GEAR_SLOTS)){const g=target.gearBag.find(g=>g.uid===equipped?.[slot]&&g.slot===slot);if(g)target.gearEquipped[slot]=g.uid;}
  target.nextGearId=Math.max(1,int(raw.nextGearId,1,99999999),...target.gearBag.map(g=>Number(g.uid.slice(1))+1));
  target.gearPity=int(raw.gearPity,0,11);
  target.groundGear=[];const groundIds=new Set();for(const d of Array.isArray(ground)?ground:[]){if(!d||typeof d!=='object')continue;const g=cleanGear({...d.gear,uid:'g1'},raw.kind),id=int(d.lootId,1,999999999);if(!g||groundIds.has(id)||!Number.isFinite(d.x)||!Number.isFinite(d.z)||Math.abs(d.x)>100||Math.abs(d.z)>100||target.groundGear.length>=96)continue;groundIds.add(id);const {uid,...gear}=g;target.groundGear.push({lootId:id,x:d.x,z:d.z,age:Math.max(0,Math.min(119,finite(d.age))),...cleanLootMotion(d),gear});}
  target.nextLootId=Math.max(1,int(raw.nextLootId,1,99999999),...target.groundGear.map(d=>d.lootId+1));
  target.shopEpoch=int(raw.shopEpoch,0,1000000);target.shopBought=(Array.isArray(raw.shopBought)?raw.shopBought:[]).filter(v=>typeof v==='string'&&/^\d+-[a-z]+-[012](?:-(?:dao|jian|bow))?$/.test(v)).slice(0,21);
}
export const gearName=g=>`${GEAR_RARITIES[g.rarity].prefix}·${equipmentProfile(g).name}${g.enhance?' +'+g.enhance:''}`;
export function gearStats(g){
  const m=GEAR_RARITIES[g.rarity].multiplier*(1+g.enhance*.08+g.enhance*g.enhance*.007),l=g.level;
  if(g.slot==='armor')return {hp:Math.round((35+l*7)*m)};
  if(g.slot==='boots')return {speed:(.025+l*.0009)*m};
  if(g.slot==='wings')return {attackSpeed:(.04+l*.0013)*m};
  if(g.slot==='cloak')return {regen:(.2+l*.03)*m,energyMax:Math.round((8+l*1.2)*m)};
  return {damage:Math.round((6+l*1.7)*m)};
}
export function equippedGearStats(save,equipped=save.gearEquipped){
  const total={hp:0,speed:0,attackSpeed:0,regen:0,energyMax:0,damage:0,taichuCount:0};
  for(const slot of Object.keys(GEAR_SLOTS)){
    const g=(save.gearBag||[]).find(g=>g.uid===equipped?.[slot]&&g.slot===slot);
    if(!g)continue;
    if(g.rarity===TAICHU_RARITY)total.taichuCount++;
    for(const [key,n]of Object.entries(gearStats(g)))total[key]+=n;
  }
  return total;
}
export function enhancementInfo(g){
  const capped=g.enhance>=20;return {max:capped,next:Math.min(20,g.enhance+1),waitMs:!capped&&g.enhance>=10?HIGH_FORGE_DELAY_MS:0,chance:capped?0:Math.max(.12,1-g.enhance*.046),cost:capped?0:Math.round((24+g.level*3)*GEAR_RARITIES[g.rarity].value*Math.pow(1.22,g.enhance)*(1+g.enhance*.1))};
}
export const gearSellValue=g=>Math.round((15+g.level*4)*GEAR_RARITIES[g.rarity].value*(1+g.enhance*.12));
export function enhancementStyle(level){
  const stops=[[0,'#b9ecff',.10],[5,'#399bff',.75],[10,'#a561ff',1.45],[15,'#ff3d65',2.28],[20,'#ffc85c',3.35]];
  const n=int(level,0,20),index=Math.min(3,Math.floor(n/5)),t=(n-stops[index][0])/5;
  return {from:stops[index][1],to:stops[index+1][1],mix:t,power:stops[index][2]+(stops[index+1][2]-stops[index][2])*t,width:.105+n*.012,tier:Math.floor(n/5)};
}
export function taichuDropChance(enemy) {
  return enemy.type === 'boss' || enemy.abyssBoss ? .0035 : enemy.elite ? .0008 : .00025;
}
const gearChance = enemy => enemy.type === 'boss' || enemy.abyssBoss ? 1 : enemy.elite ? .72 : .28;
const epicWithinGear = enemy => enemy.type === 'boss' || enemy.abyssBoss ? .18 : enemy.elite ? .09 : .025;
export function epicDropChance(enemy, misses = 0, playerLevel = 1) {
  const taichu = playerLevel >= TAICHU_UNLOCK_LEVEL ? taichuDropChance(enemy) : 0;
  return (1 - taichu) * (misses >= 11 ? 1 : gearChance(enemy)) * epicWithinGear(enemy);
}

export function lootRoll(enemy,random,misses=0,playerLevel=1,taichuPool){
  const slots = Object.keys(GEAR_SLOTS);
  const pickSlot = () => slots[Math.min(slots.length - 1, Math.floor(random() * slots.length))];
  const taichu = playerLevel >= TAICHU_UNLOCK_LEVEL ? taichuDropChance(enemy) : 0;
  const boost = enemy.abyss ? 3 : 1;
  const taichuChance = taichuPool?.length === 0 ? 0 : enemy.abyss && taichu ? ABYSS_TAICHU_CHANCE : taichu;
  if (taichuChance && random() < taichuChance) {
    const spec = taichuPool ? taichuPool[Math.min(taichuPool.length - 1, Math.floor(random() * taichuPool.length))] : {slot:pickSlot()};
    return {...spec, rarity:TAICHU_RARITY};
  }
  if(misses<11&&random()>=gearChance(enemy))return null;
  const baseEpic = epicWithinGear(enemy);
  // Keep the marginal epic drop chance even when the preceding Taichu roll changes.
  const epic = baseEpic * boost * (1 - taichu) / (1 - taichuChance);
  const baseRare = enemy.type==='boss' ? .34 : enemy.elite ? .29 : .18;
  const rare = baseRare * (1 - epic) / (1 - baseEpic);
  const roll = random();
  return {slot:pickSlot(),rarity:roll<epic?EPIC_RARITY:roll<epic+rare?1:0};
}
export const cultivationCost=(id,n)=>Math.round((id==='power'?100:id==='vitality'?85:95)+n*(id==='power'?65:55));

/** Stock is a pure function of character level and the persisted, five-minute stock epoch. */
export function shopStock(save){
  const stock=[];for(const slot of Object.keys(GEAR_SLOTS))for(let rarity=0;rarity<TAICHU_RARITY;rarity++)for(const family of slot==='weapon'?(save.kind==='ice'?['bow']:['dao','jian']):['']){
    const item={slot,rarity,level:Math.max(1,save.level),enhance:0,...(family?{weaponKind:family}:{})};
    const id=`${save.shopEpoch||0}-${slot}-${rarity}${family?'-'+family:''}`;
    const bought=save.shopBought||[],legacyId=`${save.shopEpoch||0}-${slot}-${rarity}`;
    stock.push({...item,stockId:id,sold:bought.includes(id)||(family!=='jian'&&bought.includes(legacyId)),price:Math.round((60+save.level*10)*GEAR_RARITIES[rarity].value*(rarity===2?1.8:1))});
  }return stock;
}
