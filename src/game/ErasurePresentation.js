import { ERASE_CUT_IN } from './GameData.js';
import './erasure.css';

const clamp = (x,min=0,max=1) => Math.min(max,Math.max(min,x));
const ease = t => t*t*(3-2*t);
const panels = {sword:'0%',ice:'-100%',cultivator:'-200%'};

/** The painted cut-in and optics follow the same clock as the kills. */
export class ErasurePresentation {
  constructor() {
    const root = this.root = document.createElement('div');
    root.className = 'erasure-screen';
    root.hidden = true;
    root.setAttribute('aria-hidden','true');
    root.innerHTML = `
      <div class="erasure-intro">
        <div class="erasure-portrait"><img alt="" draggable="false"></div><div class="erasure-wipe"></div>
        <div class="erasure-title"><div>抹杀</div><span>万象，归尘！</span></div>
      </div>
      <div class="erasure-optics">
        <div class="erasure-lens"></div>
        <div class="erasure-hit"></div>
        <div class="erasure-scope"><i></i><span></span></div>
      </div>`;
    document.querySelector('#game-screen').append(root);
    this.portrait = root.querySelector('.erasure-portrait');
    this.image = this.portrait.querySelector('img');
    this.scope = root.querySelector('.erasure-scope');
    this.counter = this.scope.querySelector('span');
    this.hit = root.querySelector('.erasure-hit');
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.image.src = `${import.meta.env.BASE_URL}game/art/awakening/erase-cutin-v1.webp`;
    this.ready = this.image.decode().catch(() => {this.image.hidden=true;});
  }

  begin(kind,sequence) {
    this.sequence = sequence;
    this.image.style.left = panels[kind] || panels.sword;
    this.root.hidden = false;
    this.update();
  }

  update() {
    if (!this.sequence) return;
    const {age,targets,cursor,end} = this.sequence;
    if (age >= end) { this.reset(); return; }
    if (age < ERASE_CUT_IN) {
      const enter = ease(clamp(age/.22));
      const exit = ease(clamp((age-1.08)/(ERASE_CUT_IN-1.08)));
      this.root.dataset.phase = 'intro';
      this.root.style.setProperty('--intro-alpha',String(Math.min(1,age*18)*(1-exit)));
      this.root.style.setProperty('--art-shift',this.reduced?'0%':`${(1-enter)*17-exit*12}%`);
      this.root.style.setProperty('--wipe',this.reduced?'0':String(Math.max(0,1-Math.abs(age-.11)/.095)));
      return;
    }

    this.root.dataset.phase = 'optics';
    const last = targets[cursor-1];
    const next = targets[Math.min(cursor,targets.length-1)];
    const fromX = last?.x ?? next.x-.17;
    const fromY = last?.y ?? next.y+.025;
    const start = last?.at ?? ERASE_CUT_IN;
    const transit = ease(clamp((age-start)/Math.max(.001,(next.at-start)*.68)));
    this.position(this.scope,fromX+(next.x-fromX)*transit,fromY+(next.y-fromY)*transit);
    this.scope.classList.toggle('is-locked',transit>.92);
    const remaining = end-age;
    this.scope.style.opacity = String(clamp(remaining/.15));
    this.counter.textContent = targets.length===1?'':`${Math.min(cursor+1,targets.length)} / ${targets.length}`;
    const flash = last ? clamp(1-(age-last.at)/.18) : 0;
    if(last) this.position(this.hit,last.x,last.y);
    this.hit.style.setProperty('--impact',String(this.reduced?flash*.55:flash));
    this.hit.style.setProperty('--radius',`${.75+(1-flash)*1.25}`);
    this.root.style.setProperty('--lens',String(.7*clamp((age-ERASE_CUT_IN)*10)*clamp(remaining*8)));
  }

  position(element,x,y) {
    element.style.left = `${clamp(x,.043,.957)*100}%`;
    element.style.top = `${clamp(y,.085,.91)*100}%`;
  }

  reset() {
    this.sequence = null;
    this.root.hidden = true;
  }

  dispose() { this.root.remove(); }
}
