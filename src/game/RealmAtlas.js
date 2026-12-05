import { ABYSS_REALM, REALMS, realmReward } from './RealmData.js';
import { ABYSS_BOOK, ABYSS_ENTRY_COST } from './AbyssTickets.js';
import { ABYSS_TAICHU_CHANCE } from './GearData.js';
import { encounterProfile } from './EncounterDirector.js';

function returnToCamp(ui) {
  if(!ui.state.realms.leave()) return;
  ui.game.handleEvents();
  ui.game.save();
  ui.close();
}

export function openRealmAtlas(ui) {
  const state=ui.state, journey=state.realms;
  if(state.dead || ui.game.lootReveal?.active || state.awakening.active) return;
  const canEnter=!journey.realm && state.gear.canTrade();
  const cards=REALMS.map(realm=>{
    const victories=journey.progress.wins[realm.id];
    const reward=realmReward(realm,!victories,state.save.challenge);
    const saved=realm.nodes.filter((_,index)=>journey.progress.marks[realm.id]&(1<<index)).length;
    const status=journey.realm===realm?'当前秘境':saved?'机关 '+saved+'/'+realm.nodes.length:victories?'已通关 '+victories+' 次':'';
    const action=journey.realm===realm?'查看境内地图':journey.realm?'从灯台启程':canEnter?(saved?'继续挑战':'进入秘境'):'引路至灯台';
    return `<article class="realm-card" style="--realm-color:${realm.color}">
      <div class="realm-cover"><img src="${import.meta.env.BASE_URL}game/art/realms/${realm.id}.webp" alt=""><span>敌境 Lv.${encounterProfile(realm,state.save.challenge,state.save.level).level}</span>${status?`<small>${status}</small>`:''}</div>
      <div class="realm-card-body"><h2>${realm.name}</h2><p>${realm.summary}</p>
        <div class="realm-reward"><span>${victories?'再临':'首通'}</span> ${reward.gold} 灵石 · ${reward.xp} 历练</div>
        <button data-enter-realm="${realm.id}" aria-label="${action} · ${realm.name}" ${journey.realm&&journey.realm!==realm?'disabled':''}>${action}<span aria-hidden="true">↗</span></button>
      </div></article>`;
  }).join('');
  const abyss = journey.realm === ABYSS_REALM;
  const locked = state.save.level < ABYSS_BOOK.level, short = state.save.abyssBooks < ABYSS_ENTRY_COST;
  const abyssAction = abyss ? '查看深渊进度' : journey.realm ? '从灯台启程' :
    locked ? `Lv.${ABYSS_BOOK.level} 解锁` : !canEnter ? '引路至灯台' : short ? '挑战书不足' : '进入深渊';
  const abyssCard = `<article class="realm-abyss">
    <div><h2>${ABYSS_REALM.name}</h2><p>${ABYSS_REALM.summary} 51 级起，每次击杀有 ${ABYSS_TAICHU_CHANCE*100}% 概率掉落尚未拥有的太初装备。史诗掉率 ×3。</p>
    <small>${ABYSS_BOOK.name} <b>${state.save.abyssBooks.toLocaleString()} / ${ABYSS_ENTRY_COST}</b>
    ${journey.progress.wins.abyss ? ` · 已通关 ${journey.progress.wins.abyss} 次` : ''}</small></div>
    <button data-enter-realm="abyss" ${!abyss&&(journey.realm||locked||(canEnter&&short))?'disabled':''}>${abyssAction}</button></article>`;
  const detail=abyss?'可返回灯台。主动离开会结束本次深渊挑战。':journey.realm?'已完成的机关会保留，返回灯台即可选择另一处秘境。':canEnter?'选择一处秘境，自灯台渡行。完成机关后，将迎战此境镇守。':'从安全灯台进入。可选择下方引路，返回最近已解锁的灯台。';
  ui.open(`<div class="realm-heading"><h1>山海秘境</h1><p>${detail}</p></div><div class="realm-cards">${cards}</div>
    ${abyssCard}${journey.realm?'<div class="realm-actions"><button data-realm-return>返回灯台</button></div>':''}`,'realm-dialog');
  for(const button of ui.dialog.querySelectorAll('[data-enter-realm]')){
    button.onclick=()=>{
      if(journey.realm){openRealmMap(ui);return;}
      if(!state.gear.canTrade()){
        journey.guideCamp=journey.nearestCamp();
        ui.game.configure({route:true});ui.game.guide.update(state.time);
        ui.close();return;
      }
      if(button.dataset.enterRealm === 'abyss') {
        ui.open(`<h1>开启裂星狱？</h1><p>消耗 ${ABYSS_ENTRY_COST} 张${ABYSS_BOOK.name}。倒下后可在本境重生，主动返回灯台会结束本次挑战。</p>
          <div class="dialog-buttons"><button class="primary" data-abyss-confirm>消耗 ${ABYSS_ENTRY_COST} 张并进入</button><button data-abyss-cancel>返回秘境</button></div>`);
        ui.dialog.querySelector('[data-abyss-cancel]').onclick=()=>openRealmAtlas(ui);
        ui.dialog.querySelector('[data-abyss-confirm]').onclick=()=>{
          if (journey.enter('abyss')) {
            ui.game.handleEvents();ui.game.save();ui.close();
          } else openRealmAtlas(ui);
        };
      } else if(journey.enter(button.dataset.enterRealm)){
        ui.game.handleEvents();ui.game.save();ui.close();
      }
    };
  }
  const back=ui.dialog.querySelector('[data-realm-return]');
  if(back)back.onclick=()=>returnToCamp(ui);
}

export function openRealmMap(ui) {
  const journey=ui.state.realms, realm=journey.realm, progress=journey.progress;
  const first=progress.wins[realm.id]===1;
  const reward=realmReward(realm,first,ui.state.save.challenge);
  const nodes=realm.nodes.map((node,index)=>{
    const done=progress.finished||journey.marked(index);
    return `<li data-done="${done}"><b aria-hidden="true">${done?'◆':'◇'}</b> ${node.name}<small>${done?'已完成':realm.id==='stars'&&index!==journey.nextIndex()?'待接续':'待完成'}</small></li>`;
  }).join('');
  const objective = journey.abyss && !progress.finished ? journey.abyss.objective() : null;
  ui.open(`<h1>${realm.name}</h1><div class="atlas-content realm-map" style="--realm-color:${realm.color}">
    <div><canvas id="large-map" width="1440" height="920" aria-label="${realm.name}境内地图"></canvas>
    <div class="map-legend"><span>◈ 当前位置</span><span>◇ 机关</span><span>✦ 返程渡口</span></div></div>
    <section><h2>${progress.finished?'秘境已通关':realm.action}</h2><p>${realm.tactic}</p>${nodes?`<ul>${nodes}</ul>`:''}
    <p>${progress.finished?`${first?'首通':'再临'}奖励已领取 · ${reward.gold} 灵石 · ${reward.xp} 历练`:objective?objective.text:'机关进度随旅途自动保存。'}</p>
    <button data-realm-return>返回灯台</button><button data-realm-resume>继续探索</button></section></div>`,'wide-dialog atlas-dialog');
  ui.drawMap(ui.dialog.querySelector('canvas'));
  ui.dialog.querySelector('[data-realm-return]').onclick=()=>returnToCamp(ui);
  ui.dialog.querySelector('[data-realm-resume]').onclick=()=>ui.close();
}
