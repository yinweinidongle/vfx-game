export const REINCARNATION_FORM_INTERVAL=100;

const flying={
  idle:'Flying_Idle',move:'Fast_Flying',attack:'Headbutt',heavy:'Punch',hit:'HitReact',death:'Death',
};
export const REINCARNATION_MODELS={
  stonekin:{...flying,height:1.48,hover:.28,pitch:.14},
  thornwing:{...flying,length:2.30,hover:.65,pitch:.28},
  'stone-titan':{...flying,height:2.08,hover:.28,pitch:.17},
  'frost-wolf':{length:2.20,idle:'Idle',move:'Gallop',attack:'Attack',hit:'Idle_HitReact_Left',death:'Death'},
  'skull-wraith':{...flying,height:1.67,hover:.51,pitch:.17},
  'spore-king':{height:2.14,idle:'Idle',move:'Run',attack:'Weapon',heavy:'Punch',hit:'HitReact',death:'Death'},
  'rift-beast':{...flying,height:1.53,hover:.33,pitch:.21},
  'rift-squid':{...flying,height:1.72,hover:.62,pitch:.19},
  'rift-dragon':{...flying,height:2.30,hover:.43,pitch:.23},
};

const LINEAGES=[
  {name:'玄岩异变',roles:[
    ['stonekin','岩棘精魄','#8b7957'],
    ['thornwing','熔翎猎蜂','#b77043'],
    ['stone-titan','玄岩巨魁','#9b7d4f'],
  ]},
  {name:'寒庭异变',roles:[
    ['frost-wolf','寒脊霜狼','#7a99bd'],
    ['skull-wraith','霜骨幽魂','#607dc1'],
    ['spore-king','霜冠菌王','#607f94'],
  ]},
  {name:'虚渊异变',roles:[
    ['rift-beast','虚鳞邪兽','#697e68'],
    ['rift-squid','潜星魇乌','#8064a0'],
    ['rift-dragon','裂空渊龙','#7a568e'],
  ]},
];
const RENEWALS=['玄角','裂脊','星冕','渊翎'];
const tierOf=cycles=>Math.floor(cycles/REINCARNATION_FORM_INTERVAL);

export function reincarnationStage(cycles) {
  const tier=tierOf(cycles);
  if(tier<=0)return {tier:0,next:REINCARNATION_FORM_INTERVAL,name:''};
  const lineage=LINEAGES[(tier-1)%LINEAGES.length];
  const cycle=Math.floor((tier-1)/LINEAGES.length);
  const crest=cycle>0 ? (cycle-1)%RENEWALS.length+1 : 0;
  return {tier,cycle,crest,next:(tier+1)*REINCARNATION_FORM_INTERVAL,
    name:crest ? RENEWALS[crest-1]+' · '+lineage.name : lineage.name,roles:lineage.roles};
}

export function reincarnationAssetIds(cycles) {
  return reincarnationStage(cycles).roles?.map(([id])=>id)||[];
}

export function reincarnationForm(cycles,type,spec,encounter,ordinal) {
  const stage=reincarnationStage(cycles);
  if(!stage.roles || spec.family==='core')return null;
  const boss=type==='boss'||Boolean(spec.keeper);
  // Keep part of each expedition's endemic fauna alongside its new invaders.
  if(spec.family&&!boss&&ordinal%3===2)return null;
  const ranged=spec.family==='ray'||spec.family==='astral'||(!spec.family&&spec.range>=8);
  const role=boss ? 2 : ranged ? 1 : 0;
  const [id,baseName,dye]=stage.roles[role];
  const name=stage.crest ? RENEWALS[stage.crest-1]+'·'+baseName : baseName;
  return {id,name,dye,role,boss,crest:stage.crest,tier:stage.tier,
    hue:stage.crest ? ((stage.cycle*.381966+role*.14)%1-.5)*.22 : 0,
    emblem:stage.crest ? (stage.cycle+encounter.length+role)%3 : 0};
}
