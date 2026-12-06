import { ERASE_INDEX } from './GameData.js';

const ATTACK_BUFFER_TIME = .16;

export class GameInput {
  constructor(game, canvas) {
    this.game = game; this.canvas = canvas; this.keys = new Set(); this.dx = 0; this.dz = 0; this.attacking = false; this.clickTarget = null;
    this.attackBuffer = 0;
    this.mouse = { x: 0, y: 0 }; this.pointerKnown = false; this.abort = new AbortController(); const opts = { signal: this.abort.signal };
    window.addEventListener('keydown', e => {
      if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (game.lootReveal?.active && !game.paused) {
        e.preventDefault();
        if (e.code === 'Escape') game.lootReveal.skip();
        return;
      }
      if (game.ready && !game.paused && game.ui?.boonPicker?.handleKey(e)) return;
      if (e.code === 'Escape') { if (!game.ready || !game.ui || game.saveBlocked) return; if (!game.ui.dialog.open) { e.preventDefault(); game.ui.pause(); } return; }
      if (game.paused || !game.ready || game.state.erasure) return;
      if (['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys.add(e.code); if (e.repeat) return;
      if (e.code === 'Space') game.state.dodge(this.dx,this.dz);
      if (e.code === 'KeyQ') game.cast(0); if (e.code === 'KeyE') game.cast(1); if (e.code === 'KeyR') game.cast(2);
      if (e.code === 'KeyG') { e.preventDefault(); game.cast(3); }
      if(e.code==='KeyH')game.cast(4);if(e.code==='KeyJ')game.cast(5);
      if(e.code==='KeyK')game.cast(ERASE_INDEX);
      if (e.code === 'KeyV') game.ui.toggleRoute();
      if (e.code === 'KeyF') game.state.interact(); if (e.code === 'KeyC') game.heal();
      if(e.code==='KeyB')game.ui.shop();
      if (e.code === 'KeyI') game.ui.inventory(); if (e.code === 'KeyM') game.ui.map();
    }, opts);
    window.addEventListener('keyup', e => this.keys.delete(e.code), opts); window.addEventListener('blur', () => this.clear(), opts);
    canvas.addEventListener('pointermove', e => this.position(e), opts);
    canvas.addEventListener('pointerdown', e => {
      this.position(e);
      if (game.paused || !game.ready || game.lootReveal?.active || game.state.erasure) return;
      if (e.button === 0) {
        this.attacking = true;
        this.attackBuffer = ATTACK_BUFFER_TIME;
      }
      game.audio.start();
      if (e.button === 2) { game.updateAim();const p=game.state.player;this.path=game.navigation.find(p.x,p.z,game.aim.x,game.aim.z);this.pathIndex=0;this.clickTarget=this.path?.[0]||null;if(!this.path)game.ui.toast('此处暂时无法到达，试着沿石路前进。'); }
    }, opts);
    window.addEventListener('pointerup', e => { if (e.button === 0) this.attacking = false; }, opts);
    window.addEventListener('pointercancel', () => { this.attacking=false;this.attackBuffer=0; }, opts);
    canvas.addEventListener('contextmenu', e => e.preventDefault(), opts);
    canvas.addEventListener('wheel', e => { e.preventDefault(); if(game.state.erasure)return; game.skillCamera.cancel();game.zoom = Math.max(14,Math.min(28,game.zoom+e.deltaY*.015)); }, { ...opts, passive: false });
  }
  position(e) { const r = this.canvas.getBoundingClientRect(); this.mouse.x = (e.clientX-r.left)/r.width*2-1; this.mouse.y = -(e.clientY-r.top)/r.height*2+1; this.pointerKnown = true; }
  update() {
    const k = this.keys, x = Number(k.has('KeyD')||k.has('ArrowRight'))-Number(k.has('KeyA')||k.has('ArrowLeft')), y=Number(k.has('KeyW')||k.has('ArrowUp'))-Number(k.has('KeyS')||k.has('ArrowDown'));
    this.dx=x*Math.cos(this.game.cameraYaw)-y*Math.sin(this.game.cameraYaw); this.dz=-x*Math.sin(this.game.cameraYaw)-y*Math.cos(this.game.cameraYaw);
    if (x||y) this.clickTarget=null;
    else if (this.clickTarget) {
      const p=this.game.state.player;
      while(this.clickTarget&&Math.hypot(this.clickTarget.x-p.x,this.clickTarget.z-p.z)<.3)this.clickTarget=this.path?.[++this.pathIndex]||null;
      this.dx=this.clickTarget?this.clickTarget.x-p.x:0;this.dz=this.clickTarget?this.clickTarget.z-p.z:0;
    }
  }
  updateAttack(dt) {
    // A complete click can arrive between two animation frames.
    if (!this.attacking && this.attackBuffer<=0) return;
    const {aim,state}=this.game;
    if (state.attack(aim.x,aim.z)) this.attackBuffer=0;
    else this.attackBuffer=Math.max(0,this.attackBuffer-dt);
  }
  clear() { this.keys.clear(); this.dx=this.dz=0; this.attacking=false;this.attackBuffer=0;this.clickTarget=null; }
  dispose() { this.abort.abort(); }
}
