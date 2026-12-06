import {JourneyStorage} from './JourneyStorage.js';
import {GEAR_RARITIES} from './GearData.js';
import { warmVFX } from './VFXWarmup.js';
import './gear-ui.css';
import './boon-picker.css';
import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GameState } from './GameState.js';
import { WorldLighting } from './WorldLighting.js';
import { GameWorld } from './GameWorld.js';
import { GameActors } from './GameActors.js';
import { GameFX } from './GameFX.js';
import { ERASE_ASH_DURATION } from './GameEraseVFX.js';
import { GameAudio } from './GameAudio.js';
import { GameInput } from './GameInput.js';
import { GameNavigation } from './GameNavigation.js';
import { GameRouteGuide } from './GameRouteGuide.js';
import { GameSkillCamera } from './GameSkillCamera.js';
import { GameUI } from './GameUI.js';
import { AwakeningPresentation } from './AwakeningPresentation.js';
import { ErasurePresentation } from './ErasurePresentation.js';
import { TaichuReveal, TAICHU_REVEAL_TIME } from './TaichuReveal.js';
import { TAICHU_RARITY } from './EquipmentCatalog.js';
import { ERASE_INDEX, SAVE_KEY, SETTINGS_KEY, heightAt } from './GameData.js';

export class RPGGame {
  constructor(kind, save, settings, storage) {
    try { this.storage = storage === undefined ? new JourneyStorage(localStorage) : storage; }
    catch { this.storage = null; }
    this.saveAgainAfter = 0;
    this.state = new GameState(kind,save); this.settings=settings; this.container=document.querySelector('#game-world');
    this.scene=new T.Scene();this.scene.background=new T.Color('#8ca9af');this.scene.fog=new T.FogExp2('#8ca9af',.013);
    this.camera=new T.PerspectiveCamera(44,1,.12,260);this.cameraYaw=.65;this.zoom=20;this.cameraTarget=new T.Vector3();this.cameraEye=new T.Vector3();this.cameraSnap=true;this.skillCamera=new GameSkillCamera(this);
    this.eraseFrustum = new T.Frustum();
    this.eraseProjection = new T.Matrix4();
    this.eraseBounds = new T.Box3();
    this.eraseAim = new T.Vector3();
    this.renderer=new T.WebGLRenderer({antialias:false,powerPreference:'high-performance'});this.renderer.outputColorSpace=T.SRGBColorSpace;this.renderer.toneMapping=T.ACESFilmicToneMapping;this.renderer.toneMappingExposure=.94;
    this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=T.PCFSoftShadowMap;this.container.append(this.renderer.domElement);
    this.renderer.info.autoReset=false;this.renderer.setClearColor('#8ca9af');this.composer=new EffectComposer(this.renderer);this.composer.addPass(new RenderPass(this.scene,this.camera));
    this.bloom=new UnrealBloomPass(new T.Vector2(1,1),.42,.45,1.1);this.composer.addPass(this.bloom);this.antialias=new SMAAPass();this.composer.addPass(this.antialias);this.composer.addPass(new OutputPass());
    const pmrem=new T.PMREMGenerator(this.renderer);this.environment=pmrem.fromScene(new RoomEnvironment(),.04);this.scene.environment=this.environment.texture;this.scene.environmentIntensity=.38;pmrem.dispose();
    this.sky=new T.HemisphereLight('#e0f2f0','#344c50',1.15);this.scene.add(this.sky);
    this.sun=new T.DirectionalLight('#fff1d2',2.4);this.sun.position.set(-20,35,18);this.sun.castShadow=true;this.sun.shadow.mapSize.set(2048,2048);Object.assign(this.sun.shadow.camera,{left:-28,right:28,top:28,bottom:-28,near:1,far:90});this.sun.shadow.bias=-.0003;this.sun.shadow.normalBias=.035;this.scene.add(this.sun,this.sun.target);
    const rim=this.rim=new T.DirectionalLight('#7ec6ed',.7);rim.position.set(20,12,-30);this.scene.add(rim);
    this.daylight=new WorldLighting(this);
    this.world=new GameWorld(this.scene,this.state);this.actors=new GameActors(this.scene,this.state);this.audio=new GameAudio(settings.volume);this.audio.start();
    this.raycaster=new T.Raycaster();this.groundPlane=new T.Plane(new T.Vector3(0,1,0),-.25);this.aim=new T.Vector3(-28,.25,10);this.input=new GameInput(this,this.renderer.domElement);
    this.targetRing=new T.Mesh(new T.RingGeometry(.22,.27,40),new T.MeshBasicMaterial({color:'#c6f6ed',transparent:true,opacity:.65,depthWrite:false}));this.targetRing.rotation.x=-Math.PI/2;this.scene.add(this.targetRing);
    this.ready=false;this.paused=true;this.accumulator=0;this.saveClock=0;this.shake=0;this.hitStop=0;this.fps=60;this.frames=0;this.frameTime=0;this.lowFrames=0;this.dpr=1;
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(this.container);this.configure(settings);
    this.onStorageChange = event => {
      if (!this.ready || !this.storage || event.storageArea !== localStorage || (event.key !== SAVE_KEY && event.key !== null)) return;
      if (this.storage.getItem(SAVE_KEY) !== this.storage.lastSave) {
        this.storage.conflict = true;
        this.saveProblem();
      }
    };
    window.addEventListener('storage', this.onStorageChange);
    this.onVisibility=()=>{this.input.clear();if(document.hidden&&this.ready&&!this.paused){this.ui.pause();this.audio.pause();}this.lastTime=performance.now();};document.addEventListener('visibilitychange',this.onVisibility);
    this.renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();this.paused=true;document.querySelector('#game-loading').hidden=false;document.querySelector('#game-loading-text').textContent='图形上下文中断。进度已保存，请刷新页面继续。';this.save();});
    this.lastTime=performance.now();this.tick=this.tick.bind(this);this.raf=requestAnimationFrame(this.tick);
  }
  async load() {
    const loadingLabel=document.querySelector('#game-loading-text');
    const progress=text=>{if(loadingLabel?.isConnected)loadingLabel.textContent=text;};
    await Promise.all([this.world.loadNature(progress),this.actors.load(progress),this.world.loadShrines(),this.world.loadRuins()]);
    this.navigation=new GameNavigation(this.state);
    this.guide=new GameRouteGuide(this.scene,this.state,this.navigation);this.guide.update(0);this.guide.group.visible=this.settings.route!==false;await this.guide.loadTexture(`${import.meta.env.BASE_URL}game/art/route-silk-v1.webp`);
    progress('编织技能与光影…');this.fx=new GameFX(this.scene,this.camera,this.state,this.actors);await this.fx.ready;
    this.ui = new GameUI(this);
    this.awakeningView = new AwakeningPresentation(this);
    this.erasureView = new ErasurePresentation();
    this.lootReveal = new TaichuReveal(this);
    await Promise.all([this.awakeningView.ready,this.erasureView.ready,this.audio.loadAwakening(this.state.kind),
      this.audio.loot.load(`${import.meta.env.BASE_URL}game/audio/loot/treasure-chimes-v2.wav`),
      this.audio.loot.loadForge(`${import.meta.env.BASE_URL}game/audio/forge/`)]);
    this.cameraSnap=true;this.updateCamera(0);this.world.update(0,0);this.actors.update(0);this.fx.update(0);
    progress('准备战斗演出…');
    await warmVFX(this.renderer,this.scene,this.camera,[this.fx.group,this.fx.thunder.group,this.fx.ascendant.group,
      this.fx.loot.group,this.lootReveal.group,this.actors.afterimages.group,this.actors.warmActor.group]);
    this.ready=true;this.paused=false;this.lastTime=performance.now();document.querySelector('#game-loading').hidden=true;
    document.querySelector('#game-hud').hidden=false;
    if (this.save() === false && this.storage) { this.saveProblem(); return this; }
    if(this.state.save.playTime<1)this.ui.tutorial();
    return this;
  }
  updateAim() {
    if(this.input.pointerKnown){this.raycaster.setFromCamera(this.input.mouse,this.camera);this.raycaster.ray.intersectPlane(this.groundPlane,this.aim);}
    else {const p=this.state.player;this.aim.set(p.x+Math.sin(p.yaw)*8,.25,p.z+Math.cos(p.yaw)*8);}
    this.targetRing.position.set(this.aim.x,heightAt(this.aim.x,this.aim.z)+.08,this.aim.z);
    const target=this.state.aimTarget(this.aim.x,this.aim.z,26);this.state.lockedTarget=target;
    if(target){this.targetRing.position.set(target.x,heightAt(target.x,target.z)+.09,target.z);this.targetRing.scale.setScalar(2.5*target.scale);this.targetRing.material.color.set('#f3c77f');}else{this.targetRing.scale.setScalar(1);this.targetRing.material.color.set('#c6f6ed');}
  }
  onscreenEnemies(firstOnly = false) {
    const targets = firstOnly ? null : [];
    this.eraseProjection.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse);
    this.eraseFrustum.setFromProjectionMatrix(this.eraseProjection);
    for (const [id, view] of this.actors.enemies) {
      if (this.state.enemies[id] !== view.enemy || view.enemy.hp <= 0 || !view.group.visible) continue;
      if (!this.eraseFrustum.intersectsBox(this.eraseBounds.setFromObject(view.group))) continue;
      if (firstOnly) return true;
      const aim = this.eraseBounds.getCenter(this.eraseAim);
      aim.y += (this.eraseBounds.max.y-this.eraseBounds.min.y)*.12;
      aim.project(this.camera);
      targets.push({id,x:(1+aim.x)*.5,y:(1-aim.y)*.5});
    }
    return firstOnly ? false : targets;
  }
  cast(index) {
    if(this.paused||!this.ready||this.lootReveal?.active||this.state.erasure)return false;
    this.audio.start();
    if (index === ERASE_INDEX) return this.state.cast(index, 0, 0, this.onscreenEnemies());
    this.updateAim();
    return this.state.cast(index,this.aim.x,this.aim.z);
  }
  heal() { if(!this.paused&&!this.lootReveal?.active)this.state.heal(); }
  configure(changes) {
    Object.assign(this.settings,changes);this.audio?.setVolume(this.settings.volume);this.audio?.setMusicMuted(this.settings.musicMuted===true);
    const q=this.settings.quality;this.dpr=Math.min(window.devicePixelRatio||1,q==='high'?1.75:q==='low'?.8:q==='medium'?1.1:1.35);
    this.renderer.shadowMap.enabled=q!=='low';this.sun.shadow.mapSize.setScalar(q==='high'||q==='auto'?2048:1024);
    this.bloom.enabled=q!=='low';this.antialias.enabled=q!=='low';this.resize();try{localStorage.setItem(SETTINGS_KEY,JSON.stringify(this.settings));}catch{}
    if(this.guide)this.guide.group.visible=this.settings.route!==false;
  }
  resize() {
    const w=this.container.clientWidth,h=this.container.clientHeight;if(!w||!h)return;
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.renderer.setPixelRatio(this.dpr);this.renderer.setSize(w,h);this.composer.setPixelRatio(this.dpr);this.composer.setSize(w,h);this.needsRender=true;
  }
  updateCamera(dt) {
    const p=this.state.player,age=this.fx?.divineAge??100,framing=age<4.7?Math.min(1,age*3)*Math.min(1,(4.7-age)*.8):0;
    this.daylight?.update(this.state.cycle,framing);
    const reveal = this.lootReveal?.active;
    const thunder = reveal ? .57 : this.awakeningView?.darkness||0;
    if(thunder>0){this.sun.intensity*=1-thunder*.55;this.sky.intensity*=1-thunder*.35;this.scene.environmentIntensity*=1-thunder*.35;this.scene.background.lerp(this.daylight.colors.night,thunder*.56);this.scene.fog.color.copy(this.scene.background);}
    const realm=this.state.realms.realm;
    const revealAge=realm?this.state.time-(this.realmArrival??-10):10;
    const arrival=realm && !this.input.dx && !this.input.dz && !p.dash ? 1-T.MathUtils.smoothstep(revealAge, .18,1.65) : 0;
    const atThreshold=realm && !this.state.realms.started;
    const cx=p.x+((this.fx?.divineTargetX??p.x)-p.x)*framing*.2;
    const cz=p.z+((this.fx?.divineTargetZ??p.z)-p.z)*framing*.2-arrival*2.3-(atThreshold?2.2:0);
    const zoom=this.zoom+framing*3.8+arrival*3+(atThreshold?1.1:0);
    this.cameraTarget.set(cx,heightAt(p.x,p.z)+1.2+framing*1.2,cz);
    const x=cx+Math.sin(this.cameraYaw)*zoom,y=heightAt(p.x,p.z)+zoom*.85,z=cz+Math.cos(this.cameraYaw)*zoom;
    this.cameraEye.set(x,y,z);this.skillCamera.update(reveal ? 0 : dt,this.cameraEye,this.cameraTarget);
    this.lootReveal?.frame(this.cameraEye,this.cameraTarget);
    this.targetRing.visible = !reveal;
    const alpha=this.cameraSnap?1:1-Math.exp(-dt*9);
    this.camera.position.lerp(this.cameraEye,alpha);
    if(!reveal&&this.settings.shake&&this.shake>0){this.camera.position.x+=Math.sin(this.state.time*91)*this.shake;this.camera.position.y+=Math.cos(this.state.time*77)*this.shake*.65;}
    this.camera.lookAt(this.cameraTarget);this.camera.updateMatrixWorld();this.cameraSnap=false;this.shake=Math.max(0,this.shake-dt*1.5);

  }
  handleEvents() {
    const events=this.state.events.splice(0);
    this.audio.loot.handle(events,this.state.player,this.camera);
    const abyssVisit = this.state.realms.progress.abyss;
    if (events.some(e => e.type==='realmTravel'||e.type==='defeat')) this.pendingEraseLoot = null;
    const eraseHit = events.some(e => e.type==='eraseStrike');
    if (eraseHit) this.ui.lootRevealTime = Math.max(this.ui.lootRevealTime || 0, ERASE_ASH_DURATION+.2);
    // Frequent Abyss drops keep their ground flare. Use the full cut-in once per visit.
    let taichu = (!abyssVisit || this.abyssRevealed !== abyssVisit) &&
      events.find(e => e.type==='gearDrop' && e.rarity===TAICHU_RARITY);
    if (eraseHit || this.state.erasure || this.fx.erasure.points.visible) {
      this.pendingEraseLoot ||= taichu;
      taichu = null;
    } else if (this.pendingEraseLoot) {
      taichu ||= this.pendingEraseLoot;
      this.pendingEraseLoot = null;
    }
    if (taichu && this.lootReveal?.begin(taichu)) {
      this.abyssRevealed = abyssVisit;
      this.accumulator = 0;
      this.ui.lootRevealTime = TAICHU_REVEAL_TIME + .13;
      this.awakeningView.root.classList.add('covered-by-loot');
    } else if (events.some(e => e.type === 'gearDrop')) {
      this.ui.lootRevealTime = Math.max(this.ui.lootRevealTime || 0, .25);
    }
    for(const e of events){
      if(e.type==='realmTravel'){
        this.erasureView.reset();
        this.skillCamera.cancel();this.cameraSnap=true;this.realmArrival=this.state.time;
        this.input.clear();this.input.pointerKnown=false;this.input.path=null;this.input.pathIndex=0;
      }
      if (e.type==='eraseStart') {
        this.input.clear();
        this.accumulator = 0;
        this.targetRing.visible = false;
        this.actors.attack(true);
        this.erasureView.begin(this.state.kind,e.sequence);
        this.audio.awaken(this.state.kind,ERASE_INDEX);
      }
      if(e.type==='eraseStrike')this.audio.eraseStrike(e.final);
      if(e.type==='spawn')this.actors.spawn(e.enemy);
      if(e.type==='attack'||e.type==='cast')this.actors.attack(e.index>=2);
      if(e.type==='cast'&&e.index!==ERASE_INDEX)this.skillCamera.begin(e.index);
      if(e.type==='awakening'){this.awakeningView.begin(e);this.audio.awaken(this.state.kind,e.index);}
      if(e.type==='revive'||e.type==='defeat'){this.erasureView.reset();this.awakeningView.reset();this.audio.stopAwakening();this.state.awakening.reset();this.skillCamera.cancel();}
      if(e.type==='heavenCleave'){this.shake=e.wave===0?.28:.13;this.hitStop=.045;this.audio.thunder(true);}
      if(e.type==='glacialPulse'){this.shake=e.final?.2:.045;this.audio.play('frost');}
      if(e.type==='thunderStrike'){
        if(this.state.time-(this.lastThunderSound??-10)>.13){this.audio.thunder(e.wave===3);this.lastThunderSound=this.state.time;}
        this.shake=Math.max(this.shake,e.wave===3?.16:.055);
      }
      if(e.type==='hit'&&e.element==='slash'){this.shake=Math.max(this.shake,.09);this.hitStop=.025;}
      if(e.type==='taichuMeteorImpact')this.shake=Math.max(this.shake,.24);
      if(e.type==='gearAbsorb')this.actors.flashPickup(GEAR_RARITIES[e.rarity].color,e.rarity);
      if(e.type==='gearAttract'||e.type==='gearFly'||e.type==='gearAbsorb')this.audio.playPickup(e);
      if(e.type==='hurt')this.shake=.16;if(e.type==='divine')this.shake=.1;
      this.fx.handle(e);
      const quietEcho=e.fervor&&(e.fervorSplash||this.state.time-(this.lastFervorSound??-1)<.09);
      if(!e.banked&&!quietEcho&&!(e.type==='cast'&&e.index===ERASE_INDEX)&&e.element!=='awakening'&&e.element!=='taichu'&&(e.element!=='halo'||this.state.time-(this.lastHaloSound??-1)>.09)){this.audio.play(['fervorUpgrade','vitalityUpgrade','spiritUpgrade'].includes(e.type)?'level':e.type);if(e.element==='halo')this.lastHaloSound=this.state.time;if(e.fervor)this.lastFervorSound=this.state.time;}this.ui.handle(e);
    }
  }
  tick(now) {
    this.raf=requestAnimationFrame(this.tick);const rawDt=Math.max(0,(now-this.lastTime)/1000),dt=Math.min(rawDt,.05);this.lastTime=now;
    if(this.ready&&!this.paused){
      let simDt = 0;
      const erasing = !!this.state.erasure;
      if (erasing) this.state.advanceErasure(rawDt);
      else if (!this.lootReveal.active) {
        this.input.update();
        if(this.input.dx||this.input.dz||this.state.player.dash>0)this.skillCamera.cancel();
        simDt=dt*this.skillCamera.timeScale*this.awakeningView.timeScale;
        this.updateAim();
        this.accumulator+=simDt;
        this.hitStop=Math.max(0,this.hitStop-dt);
        this.input.updateAttack(dt);
        let steps=0;
        while(this.accumulator>=1/60&&steps<4){
          if(this.hitStop<=0)this.state.update(1/60,this.input);
          this.accumulator-=1/60;steps++;
        }
      }
      this.handleEvents();
      const revealing = this.lootReveal.active;
      const motionDt = revealing || this.hitStop > 0 ? 0 : simDt;
      if (!revealing&&!erasing) this.awakeningView.update(dt);
      this.erasureView.update();
      this.lootReveal.update(dt);
      if (!erasing) this.updateCamera(dt);
      this.actors.update(motionDt);
      this.world.update(this.state.time,revealing ? 0 : simDt);
      if(this.skillCamera.weight>0)this.world.hero.value.lerp(this.cameraTarget,this.skillCamera.weight);
      this.fx.update(motionDt, revealing ? dt : motionDt,revealing,erasing ? dt : motionDt);
      this.guide.update(this.state.time);
      this.saveClock+=dt;if((this.saveClock>5||this.state.saveDirty) && now>=this.saveAgainAfter){this.save();this.saveClock=0;}
    }else if(!this.ready)this.updateCamera(dt);
    if(this.ready&&(!this.paused||this.needsRender)){this.renderer.info.reset();this.composer.render();this.needsRender=false;this.frames++;this.frameTime+=rawDt;}
    if(this.frameTime>1){this.fps=this.frames/this.frameTime;this.frames=0;this.frameTime=0;if(this.settings.quality==='auto'&&this.ready&&!this.paused){if(this.fps<48)this.lowFrames++;else this.lowFrames=0;if(this.lowFrames>=3&&this.dpr>.75){this.dpr=Math.max(.75,this.dpr-.15);this.resize();this.lowFrames=0;}}}
    if(this.ready&&!this.paused)this.ui.update(dt,this.fps,this.renderer.info.render.calls);this.audio.update();
  }
  save() {
    if (this.cycleTransition) return true;
    if (!this.ready || this.saveBlocked || this.storage?.conflict) return false;
    const ok = this.state.write(this.storage);
    if (!ok) {
      this.saveAgainAfter = performance.now() + 10000;
      if (this.storage?.conflict && !this.paused) this.saveProblem();
    }
    return ok;
  }
  saveProblem() {
    if (this.saveBlocked) return;
    this.saveBlocked = true;
    const changed = this.storage?.conflict;
    this.ui.open(`<h1>${changed ? '另一页已更新旅途' : '存档暂时无法写入'}</h1><p>${changed ? '请返回标题读取最新进度。' : '请检查浏览器的存储空间与站点存储权限，再返回标题重试。'}</p><div class="dialog-buttons"><a class="primary" href="game.html">返回标题</a></div>`);
    this.ui.dialog.querySelector('.dialog-close').hidden = true;
  }
  challenge() {
    if (!this.ready || this.cycleTransition || this.saveBlocked) return;
    const next = this.state.nextCycle();
    if (!next) return;
    if (!next.write(this.storage)) {
      this.saveProblem();
      return;
    }
    // Keep every live subsystem on the old simulation until navigation completes.
    // The unload handler must not save that simulation over the committed next round.
    this.cycleTransition = true;
    this.paused = true;
    this.input.clear();
    window.location.replace(`game.html?continue=${next.save.challenge}`);
  }
  dispose() { if(this.ready)this.save();window.removeEventListener('storage',this.onStorageChange);cancelAnimationFrame(this.raf);this.input.dispose();this.resizeObserver.disconnect();document.removeEventListener('visibilitychange',this.onVisibility);this.lootReveal?.dispose();this.awakeningView?.dispose();this.erasureView?.dispose();this.ui?.gearUI?.dispose();this.ui?.lootLabels?.dispose();this.fx?.dispose();this.guide?.dispose();this.actors.dispose();this.daylight.dispose();this.world.dispose();this.audio.dispose();this.targetRing.geometry.dispose();this.targetRing.material.dispose();for(const pass of this.composer.passes)pass.dispose();this.composer.dispose();this.environment.dispose();this.sun.shadow.dispose();this.renderer.dispose(); }
}
