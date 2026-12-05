import { ABYSS_REALM } from './RealmData.js';
import { encounterProfile } from './EncounterDirector.js';
import { distance } from './GameData.js';

const squads = [
  ['abyssScorpion','abyssRay','abyssSentry','abyssRay','abyssScorpion','abyssSentry','abyssRay','abyssSentry'],
  ['abyssSentry','abyssScorpion','abyssSentry','abyssRay','abyssScorpion','abyssSentry','abyssScorpion','abyssRay'],
];
const bossWave = squads.length;
const halfSquadSize = level => Math.min(8, 4 + Math.floor((level - ABYSS_REALM.level) / 18));

const squadSize = level => halfSquadSize(level) * 2;

export function readAbyssRun(raw, fallbackLevel = ABYSS_REALM.level) {
  const level = Math.max(ABYSS_REALM.level, Number.isSafeInteger(raw?.level) ? raw.level : fallbackLevel);
  const wave = Number.isInteger(raw?.wave) ? Math.max(0, Math.min(bossWave, raw.wave)) : 0;
  const limit = wave === bossWave ? 0 : (1 << squadSize(level)) - 1;
  const mask = Number.isInteger(raw?.mask) && raw.mask >= 0 && raw.mask < limit ? raw.mask : 0;
  return {level, wave, mask};
}

export class AbyssRun {
  constructor(journey) {
    this.journey = journey;
    this.deployed = false;
    this.nextIn = 0;
  }

  get progress() { return this.journey.progress.abyss; }
  get isBossWave() { return this.progress.wave === bossWave; }
  get size() { return squadSize(this.progress.level); }
  get remaining() {
    const {wave, mask} = this.progress;
    if (this.isBossWave) return 0;
    let count = (bossWave - wave) * this.size;
    for (let i=0; i<this.size; i++) if (mask & (1 << i)) count--;
    return count;
  }

  objective() {
    const {state, keeper} = this.journey;
    if (this.isBossWave) return {
      x:keeper?.x ?? ABYSS_REALM.altar.x, z:keeper?.z ?? ABYSS_REALM.altar.z,
      title:keeper ? '裂星狱 · 狱主现身' : '裂星狱 · 狱门将开',
      text:keeper ? ABYSS_REALM.tactic : '精英已清剿，准备迎战狱主。',
    };
    let point = ABYSS_REALM;
    let best = Infinity;
    for (const enemy of state.enemies) if (enemy.abyss && enemy.hp > 0) {
      const length = distance(enemy, state.player);
      if (length < best) { best = length; point = enemy; }
    }
    return {x:point.x, z:point.z, title:`裂星狱 · 清剿精英 ${this.progress.wave+1}/${bossWave}`,
      text:`剩余 ${this.remaining} 名精英 · 全部击败后狱主现身`};
  }

  update(dt) {
    if (this.deployed) return;
    this.nextIn = Math.max(0, this.nextIn - dt);
    if (this.nextIn > 0) return;
    this.deployed = true;
    const {state} = this.journey, {level, wave, mask} = this.progress;
    const profile = encounterProfile({level:this.isBossWave ? 5 : 4}, state.save.challenge, level);
    profile.level = level + state.save.challenge * 2 + (this.isBossWave ? 6 : 2 + wave);
    profile.health *= this.isBossWave ? 1.25 : 1.07;
    profile.defense += this.isBossWave ? 65 : 22;
    profile.size = this.isBossWave ? 1.35 : 1.18 + profile.rank * .045;
    profile.rank = 3;
    if (this.isBossWave) {
      this.journey.keeper = this.journey.spawn('abyssKeeper', ABYSS_REALM.altar, -1, profile);
      state.emit('toast', {text:'蚀曜 · 裂星狱主现身'});
      return;
    }
    for (let i=0; i<this.size; i++) {
      if (mask & (1 << i)) continue;
      const half = halfSquadSize(level), lane = i % half, outer = i >= half;
      const sector = 2 * Math.PI / half;
      const angle = .58 + (lane + (outer ? .5 : 0)) * sector + wave * .37;
      const radius = (outer ? 13.9 : 8.5) + lane % 2 * (outer ? .75 : 2.5);
      const squad = squads[wave];
      this.journey.spawn(squad[(lane + (outer ? 3 : 0)) % squad.length], {
        x:ABYSS_REALM.x+Math.sin(angle)*radius,
        z:ABYSS_REALM.z+Math.cos(angle)*radius - 2,
      }, i, profile);
    }
    state.emit('wave', {text:`裂星狱 · 第 ${wave+1} / ${bossWave} 批精英`});
  }

  onDeath(enemy) {
    if (enemy.abyssBoss) { this.journey.complete(); return; }
    this.progress.mask |= 1 << enemy.node;
    if (this.progress.mask !== (1 << this.size) - 1) return;
    this.progress.wave++;
    this.progress.mask = 0;
    this.deployed = false;
    this.nextIn = 1.65;
  }

  attack(enemy, damage) {
    const {state} = this.journey, x=enemy.targetX, z=enemy.targetZ;
    const yaw = Math.atan2(x-enemy.x, z-enemy.z);
    if (enemy.abyssBoss || enemy.family === 'astral') {
      const count = enemy.abyssBoss ? (enemy.hp < enemy.maxHp*.5 ? 4 : 3) : 1;
      for (let i=-count; i<=count; i++) {
        state.launch('enemy','enemy',enemy.x,enemy.z,yaw+i*.15,damage*.82,
          {color:enemy.color,speed:14,life:2.1,scale:enemy.abyssBoss?1.35:.85,delay:Math.abs(i)*.07});
      }
      if (!enemy.abyssBoss) return;
      const axis = yaw + (enemy.sequence%2)*Math.PI/4;
      for (let i=0; i<2; i++) this.journey.strike(enemy, {
        kind:'line', x, z, yaw:axis+i*Math.PI/2, length:16, width:2.15, delay:1.16+i*.29, damage,
      });
    } else if (enemy.family === 'scorpion') {
      const length = Math.min(14, Math.hypot(x-enemy.x,z-enemy.z)+2);
      const dx = Math.sin(yaw)*length, dz = Math.cos(yaw)*length;
      this.journey.strike(enemy, {kind:'line',x:enemy.x+dx*.5,z:enemy.z+dz*.5,yaw,length,width:1.4,
        delay:.85,damage,lunge:true,endX:enemy.x+dx*.87,endZ:enemy.z+dz*.87});
    } else {
      this.journey.strike(enemy, {kind:'ring',x,z,radius:3.15,delay:1.1,damage});
    }
  }
}
