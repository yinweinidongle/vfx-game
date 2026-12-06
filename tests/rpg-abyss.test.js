import test from 'node:test';
import assert from 'node:assert/strict';
import { GameState, readSave } from '../src/game/GameState.js';
import { GameInput } from '../src/game/GameInput.js';
import { ENCOUNTERS, SAVE_KEY, distance, isLand } from '../src/game/GameData.js';
import { GameNavigation } from '../src/game/GameNavigation.js';
import { ABYSS_REALM } from '../src/game/RealmData.js';
import { ABYSS_BOOK, ABYSS_ENTRY_COST, buyAbyssBooks, dropAbyssBook } from '../src/game/AbyssTickets.js';
import { ABYSS_TAICHU_CHANCE, epicDropChance, lootRoll, TAICHU_RARITY } from '../src/game/GearData.js';
import { experienceToNext } from '../src/game/Progression.js';
import {encounterProfile,createEncounterEnemy} from '../src/game/EncounterDirector.js';
import {REINCARNATION_MODELS,reincarnationAssetIds,reincarnationStage} from '../src/game/ReincarnationForms.js';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {MeshoptDecoder} from 'meshoptimizer';

const idle = {dx:0,dz:0};
const tick = (state, seconds) => {
  for(let i=0;i<seconds*60;i++) state.update(1/60,idle);
};
const newSlot = () => {
  let value;
  return {getItem:()=>value, setItem:(_,data)=>{value=data;}};
};
const storeAndLoad = (state, slot=newSlot()) => {
  assert.ok(state.write(slot));
  return new GameState(state.kind,readSave(slot));
};
const leaveDock = state => {
  state.player.z -= 4;
  tick(state, .2);
};

test('crossing each hundredth reincarnation unlocks a saved roster with distinct role silhouettes',()=>{
  const state=new GameState();
  state.save.won=true;state.save.challenge=99;
  const restored=storeAndLoad(state.nextCycle());
  assert.equal(restored.save.challenge,100);
  const at=cycles=>['melee','caster','boss'].map((role,i)=>
    createEncounterEnemy(role,{x:-28,z:6},encounterProfile(ENCOUNTERS[0],cycles,120),'forest',i));
  assert.ok(at(99).every(enemy=>!enemy.reincarnationForm));
  assert.deepEqual(at(100).map(enemy=>enemy.reincarnationForm.id),reincarnationAssetIds(100));
  assert.deepEqual(at(199).map(enemy=>enemy.name),at(100).map(enemy=>enemy.name));
  assert.ok(at(200).every((enemy,i)=>enemy.reincarnationForm.id!==at(100)[i].reincarnationForm.id));
  assert.equal(new Set([100,200,300].flatMap(reincarnationAssetIds)).size,9);
  assert.ok(at(400).every((enemy,i)=>enemy.reincarnationForm.id===at(100)[i].reincarnationForm.id&&enemy.reincarnationForm.crest===1&&enemy.name!==at(100)[i].name));
  assert.equal(reincarnationStage(50999).next,51000);
  assert.ok(at(51000).every(enemy=>enemy.reincarnationForm.crest));
});

test('all downloadable evolution forms retain their rig and runtime animation clips after compression',async()=>{
  await MeshoptDecoder.ready;
  const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder});
  for(const [id,layout] of Object.entries(REINCARNATION_MODELS)){
    const document=await io.read(`public/game/models/creatures/reincarnation/${id}.glb`);
    const root=document.getRoot(),clips=new Set(root.listAnimations().map(clip=>clip.getName()));
    assert.ok(root.listSkins().length>0&&root.listMeshes().length>0,id);
    assert.ok(['idle','move','attack','death'].every(key=>clips.has(layout[key])),id);
  }
});

test('level 110 and later cycles grow enemy numbers, level, hit points, armor and silhouette on engagement', () => {
  const start = (level, cycle) => {
    const state=new GameState();
    state.save.level=level;
    state.save.challenge=cycle;
    state.recalculate();
    state.spawn(ENCOUNTERS[0]);
    return state;
  };
  const novice=start(1,0), veteran=start(110,0), reborn=start(110,5);
  assert.ok(veteran.enemies.length > novice.enemies.length && reborn.enemies.length > veteran.enemies.length);
  assert.ok(veteran.enemies[0].level >= 105);
  for(const key of ['level','maxHp','defense','damage','scale']) {
    assert.ok(veteran.enemies[0][key] > novice.enemies[0][key],key);
  }
  assert.ok(reborn.enemies[0].defense > veteran.enemies[0].defense);
  assert.notEqual(veteran.enemies[0].color,novice.enemies[0].color);
  const hp=veteran.enemies[0].hp;
  veteran.gainXP(experienceToNext(110));
  assert.equal(veteran.enemies[0].hp,hp);
  for(const key of ['hp','defense','energyMax','regen']) assert.ok(veteran.stats[key] > novice.stats[key],key);
  const before=veteran.player.hp;
  veteran.hurt(100);
  assert.ok(veteran.player.hp > before-100);
});

test('a paid entry, a partial wave and a cleared boss survive saves without another entry charge', () => {
  let state = new GameState();
  assert.equal(ABYSS_BOOK.price,50000);
  state.save.gold=50000*ABYSS_ENTRY_COST-1;
  assert.equal(state.realms.enter('abyss'),false);
  assert.equal(buyAbyssBooks(state,2),false);
  assert.equal(buyAbyssBooks(state,ABYSS_ENTRY_COST),false);
  state.save.gold+=2;
  assert.equal(buyAbyssBooks(state,ABYSS_ENTRY_COST),true);
  assert.equal(state.save.gold,1);
  assert.equal(state.realms.enter('abyss'),false,'the level gate still applies');
  state.save.level=110;
  state.recalculate();
  assert.equal(state.realms.enter('abyss'),true);
  assert.equal(state.save.abyssBooks,0);
  assert.equal(state.realms.enter('abyss'),false);
  tick(state,1);
  assert.equal(state.enemies.length,0,'the dock is safe');
  const path = new GameNavigation(state).find(state.player.x,state.player.z,ABYSS_REALM.altar.x,ABYSS_REALM.altar.z);
  assert.ok(path?.length);
  leaveDock(state);
  const initial=state.enemies.length,health=state.enemies[0].hp,armor=state.enemies[0].defense;
  assert.equal(initial,14);
  assert.ok(state.enemies.every(e=>e.elite && e.abyss && !e.keeper && isLand(e.x,e.z,1)));
  state.hit(state.enemies[0], 1e12, 'slash');
  state = storeAndLoad(state);
  assert.equal(state.save.abyssBooks,0);
  leaveDock(state);
  assert.equal(state.enemies.length,initial-1);
  for(const enemy of [...state.enemies]) state.hit(enemy,1e12,'slash');
  tick(state,1.7);
  assert.equal(state.realms.keeper,null);
  assert.equal(state.enemies.filter(e=>e.hp>0).length,initial);
  for(const enemy of [...state.enemies]) state.hit(enemy,1e12,'slash');
  tick(state,1.7);
  const keeper=state.realms.keeper;
  assert.ok(keeper.abyssBoss && keeper.hp>health && keeper.defense>armor && keeper.range>=18);
  keeper.targetX=state.player.x;keeper.targetZ=state.player.z;
  state.realms.attack(keeper, keeper.damage);
  assert.ok(state.projectiles.filter(shot=>shot.alive&&shot.owner==='enemy').length>=7);
  assert.equal(state.realms.strikes.filter(strike=>strike.active&&strike.kind==='line').length,2);
  state.hit(keeper,1e12,'slash');
  assert.ok(state.realms.progress.finished);
  assert.equal(state.projectiles.some(shot=>shot.alive&&shot.owner==='enemy'),false);
  const cleared=storeAndLoad(state);
  assert.equal(cleared.realms.progress.wins.abyss,1);
  leaveDock(cleared);
  assert.equal(cleared.enemies.length,0);
  assert.ok(cleared.realms.leave());
  assert.equal(cleared.realms.progress.abyss,null);
});

test('book rolls match the normal epic odds, retain a separate ground item and bank on reincarnation', () => {
  const state=new GameState(), normal={x:state.player.x,z:state.player.z};
  state.save.level=50;
  state.random=()=>0;
  dropAbyssBook(state,normal,0);
  assert.equal(state.drops.length,0);
  state.save.level=ABYSS_BOOK.level;
  state.random=()=>epicDropChance(normal,0,state.save.level);
  dropAbyssBook(state,normal,0);
  assert.equal(state.drops.length,0);
  state.random=()=>epicDropChance(normal,0,state.save.level)-1e-9;
  dropAbyssBook(state,normal,0);
  const restored=storeAndLoad(state);
  assert.equal(restored.drops.filter(drop=>drop.abyssBook).length,1);
  restored.save.won=true;
  const next=restored.nextCycle();
  assert.equal(next.save.abyssBooks,1);
  assert.equal(next.drops.some(drop=>drop.abyssBook),false);
  next.player.x=ENCOUNTERS[0].x;next.player.z=ENCOUNTERS[0].z+6;
  tick(next,.9);
  const enemy=next.aimTarget(ENCOUNTERS[0].x,ENCOUNTERS[0].z,24);
  assert.ok(enemy && distance(enemy,next.player)<24);
  assert.ok(next.attack(enemy.x,enemy.z));
  assert.ok(next.cast(0,enemy.x,enemy.z));
  tick(next,.6);
  assert.ok(next.events.some(event=>event.type==='hit'));
});

test('a complete left click between frames attacks once after loading a new reincarnation', t => {
  const old = new GameState();
  old.save.won=true;
  old.save.challenge=5;
  const state=storeAndLoad(old.nextCycle());
  assert.equal(state.save.challenge,6);
  const inputWindow=new EventTarget();
  const originalWindow=globalThis.window;
  globalThis.window=inputWindow;
  t.after(()=>{if(originalWindow===undefined)delete globalThis.window;else globalThis.window=originalWindow;});
  const canvas=new EventTarget();
  canvas.getBoundingClientRect=()=>({left:0,top:0,width:640,height:360});
  const game={state,aim:{x:state.player.x,z:state.player.z-6},ready:true,audio:{start(){}}};
  const input=new GameInput(game,canvas);
  t.after(()=>input.dispose());
  const mouse=type=>Object.assign(new Event(type),{button:0,clientX:320,clientY:180});
  function click() {
    canvas.dispatchEvent(mouse('pointerdown'));
    inputWindow.dispatchEvent(mouse('pointerup'));
  }
  click();
  assert.equal(input.attacking,false);
  input.updateAttack(1/60);
  assert.equal(state.events.filter(e=>e.type==='attack').length,1);
  assert.ok(state.projectiles.some(shot=>shot.alive&&shot.primary));
  state.player.attackCooldown=.05;
  click();
  input.updateAttack(1/60);
  assert.equal(state.events.filter(e=>e.type==='attack').length,1);
  state.player.attackCooldown=0;
  input.updateAttack(1/60);
  input.updateAttack(1/60);
  assert.equal(state.events.filter(e=>e.type==='attack').length,2);
  state.player.attackCooldown=0;
  click();
  inputWindow.dispatchEvent(new Event('blur'));
  input.updateAttack(1/60);
  assert.equal(state.events.filter(e=>e.type==='attack').length,2);
});

test('abyss loot gives an exact 15% Taichu chance and triples the marginal epic chance even with pity', () => {
  for(const enemy of [{elite:true,abyss:true},{elite:true,abyss:true,abyssBoss:true}]) {
    for(const misses of [0,11]) {
      const roll = (taichu, grade) => {
        const numbers=misses>=11 ? [taichu,grade,.5] : [taichu,0,grade,.5];
        return lootRoll(enemy,()=>numbers.shift(),misses,51);
      };
      const taichu = ABYSS_TAICHU_CHANCE;
      assert.equal(taichu,.15);
      const gearChance = misses>=11 || enemy.abyssBoss ? 1 : .72;
      const epic = epicDropChance(enemy,misses,51)*3/(gearChance*(1-taichu));
      assert.equal(roll(taichu-1e-8,.99).rarity,TAICHU_RARITY);
      assert.equal(roll(taichu,epic-1e-8).rarity,2);
      assert.equal(roll(taichu,epic+1e-8).rarity,1);
    }
  }
});
