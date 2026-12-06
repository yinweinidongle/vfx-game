import {BOONS} from './GameData.js';
import {MAX_FERVOR} from './AttackGrowth.js';
import {itemIcon} from './GameIcons.js';

const NOTES=['攻击 · 追加灵锋','生命 · 长生护罩','灵力 · 强化技能'];

export class GameBoonPicker {
  constructor(game,hud) {
    this.game=game;
    this.open=false;
    this.selected=0;
    this.root=document.createElement('section');
    this.root.className='boon-picker';
    this.root.hidden=true;
    this.root.innerHTML=`
      <button type="button" class="boon-trigger" aria-expanded="false" aria-controls="boon-options">
        <span>修行点 <b aria-live="polite"></b></span><kbd>Tab</kbd>
      </button>
      <div id="boon-options" class="boon-options" role="group" aria-label="分配修行点" hidden>
        ${BOONS.map((boon,index)=>`
          <button type="button" class="boon-choice" title="${boon.description}" aria-keyshortcuts="${index+1}">
            <kbd>${index+1}</kbd>${itemIcon(boon.icon)}
            <span><strong>${boon.name}</strong><small>${NOTES[index]}</small></span>
            <b class="boon-preview"></b>
          </button>`).join('')}
        <div class="boon-shortcuts"><span><kbd>Tab</kbd> 切换</span><span><kbd>Enter</kbd> 加点</span><span><kbd>Esc</kbd> 收起</span></div>
      </div>`;
    hud.append(this.root);
    this.trigger=this.root.querySelector('.boon-trigger');
    this.count=this.trigger.querySelector('b');
    this.panel=this.root.querySelector('.boon-options');
    this.cards=[...this.panel.querySelectorAll('.boon-choice')].map(button=>({button,preview:button.querySelector('.boon-preview')}));
    this.trigger.onclick=()=>this.setOpen(!this.open);
    this.cards.forEach(({button},index)=>button.onclick=()=>this.choose(index));
    this.refresh();
  }

  setOpen(open) {
    this.open=open&&!this.root.hidden&&!this.game.paused;
    this.refresh();
  }

  refresh() {
    const s=this.game.state;
    const count=s.pendingBoons;
    const hidden=count<=0||s.dead;
    if(hidden)this.open=false;
    this.root.hidden=hidden;
    if(this.lastCount!==count){
      this.lastCount=count;
      this.count.textContent=count.toLocaleString();
    }
    if(this.panel.hidden===this.open){
      this.panel.hidden=!this.open;
      this.trigger.setAttribute('aria-expanded',String(this.open));
    }
    if(!this.open)return;
    if(s.save.boons[BOONS[this.selected].id]>=MAX_FERVOR)this.selectNext(1);
    this.cards.forEach(({button,preview},i)=>{
      const level=s.save.boons[BOONS[i].id];
      const disabled=level>=MAX_FERVOR,selected=String(i===this.selected);
      const description=disabled?'圆满':`${level} → ${level+1}`;
      if(button.disabled!==disabled)button.disabled=disabled;
      if(button.dataset.selected!==selected)button.dataset.selected=selected;
      if(preview.textContent!==description)preview.textContent=description;
    });
  }

  selectNext(direction) {
    const levels=this.game.state.save.boons;
    for(let i=0;i<BOONS.length;i++){
      this.selected=(this.selected+direction+BOONS.length)%BOONS.length;
      if(levels[BOONS[this.selected].id]<MAX_FERVOR)break;
    }
  }

  choose(index) {
    if(!this.open||this.game.paused||this.game.lootReveal?.active)return;
    const boon=BOONS[index];
    if(!boon||!this.game.state.chooseBoon(boon.id))return;
    this.selected=index;
    this.game.save();
    this.refresh();
  }

  handleKey(event) {
    const code=event.code;
    if(event.ctrlKey||event.metaKey||event.altKey||this.game.state.pendingBoons<=0||this.game.state.dead)return false;
    const number=/^(?:Digit|Numpad)([123])$/.exec(code);
    if(code!=='Tab'&&(!this.open||(code!=='Enter'&&code!=='Escape'&&!number)))return false;
    event.preventDefault();
    if(event.repeat)return true;
    if(code==='Tab'){
      if(this.open){this.selectNext(event.shiftKey?-1:1);this.refresh();}
      else this.setOpen(true);
    }else if(code==='Escape')this.setOpen(false);
    else this.choose(number ? Number(number[1])-1 : this.selected);
    return true;
  }
}
