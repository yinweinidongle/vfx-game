import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Sculpture, realmMaterials } from './RealmSculpture.js';
import { REINCARNATION_MODELS, reincarnationAssetIds } from './ReincarnationForms.js';

const layouts = {
  manta: {length:3.8, hover:.64, idle:'Swim', pitch:.23},
  whale: {length:4.7, hover:.55, idle:'Swim', pitch:.18},
  scorpion: {length:3.2, idle:'idle', move:'walk', attack:'attack', heavy:'attack_02', death:'die'},
  bat: {length:3.7, hover:.75, idle:'Bat_Flying', attack:'Bat_Attack', hit:'Bat_Hit', death:'Bat_Death'},
  ghost: {height:2.15, hover:.40, idle:'Flying_Idle', move:'Fast_Flying', attack:'Headbutt', heavy:'Punch', hit:'HitReact', death:'Death'},
  demon: {height:2.58, idle:'Idle', move:'Run', attack:'Weapon', heavy:'Punch', hit:'HitReact', death:'Death'},
};

const variants = {
  skate: ['manta','#5cbaa9'], moonray: ['whale','#4f7e9e'],
  cinderling: ['scorpion','#aa5731'], crucible: ['scorpion','#d07939'],
  astrolabe: ['ghost','#9c99d0'], orrery: ['ghost','#b2a4d2'],
  abyssRay: ['bat','#7b487f'], abyssScorpion: ['scorpion','#8a5079'],
  abyssSentry: ['ghost','#7772aa'], abyssKeeper: ['demon','#96688d'],
};

function materialFor(original, dye, grade, evolved) {
  const m = original.clone();
  m.transparent = true;
  m.userData.creatureEye = /^eye$/i.test(original.name) || evolved && /^eyes?_black$/i.test(original.name);
  if(evolved&&!m.userData.creatureEye){
    m.roughness=.79;
    m.metalness=Math.min(.22,m.metalness);
  }
  const tint = m.userData.creatureEye ? dye.clone().multiplyScalar(.12) : dye;
  if (m.userData.creatureEye) {
    m.color.set('#33252d');
    m.roughness = .27;
    m.metalness = .45;
  }
  m.forceSinglePass = true;
  m.onBeforeCompile = shader => {
    shader.uniforms.uCreatureDye = {value:tint};
    shader.uniforms.uCreatureGrade = {value:grade};
    shader.uniforms.uCreatureEvolved = {value:Number(evolved)};
    shader.vertexShader='varying vec3 vCreatureSurface;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vCreatureSurface=position*length(modelMatrix[1].xyz);`);
    shader.fragmentShader = 'varying vec3 vCreatureSurface;uniform vec3 uCreatureDye;uniform float uCreatureGrade,uCreatureEvolved;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float pigment = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      vec3 dyed=uCreatureDye*mix(.24+1.23*pigment,.11+1.52*pigment,uCreatureEvolved);
      diffuseColor.rgb = mix(diffuseColor.rgb,dyed,mix(.66,.74,uCreatureEvolved));
      float fault=0.;
      if(uCreatureEvolved>.5){
        vec3 p=vCreatureSurface;
        float strata=p.y*12.+p.z*3.2+sin(p.x*11.+p.y*4.8)*.82+sin(p.z*22.+p.x*17.)*.23;
        float trace=sin(strata);
        float mask=smoothstep(-.32,.32,sin(p.x*17.+p.z*18.+p.y*4.));
        fault=(1.-smoothstep(.025,max(.102,fwidth(trace)*.85),abs(trace)))*mask;
        diffuseColor.rgb*=.80+.23*abs(trace)-fault*.22;
      }`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),3.2);
      outgoingLight += uCreatureDye * edge * uCreatureGrade;
      outgoingLight += uCreatureDye*min(.23,fault*(.14+edge*.14));
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'realm-creature-dye-v2';
  return m;
}

function findClip(clips, name) {
  if (!name) return null;
  return clips.find(clip=>clip.name === name || clip.name.endsWith('|' + name)) || null;
}

function buildKeeperVisor() {
  const sculpture = new Sculpture(), materials = realmMaterials(), root = new T.Group();
  const outline = [
    [-.61,1.99,.68],[-.67,2.39,.54],[-.31,2.49,.63],[0,2.54,.64],
    [.31,2.49,.63],[.67,2.39,.54],[.61,1.99,.68],[.37,1.75,.65],
    [0,1.62,.53],[-.37,1.75,.65],
  ];
  const center = [0,2.19,.90];
  for (let i=0;i<outline.length;i++) {
    const next = outline[(i+1)%outline.length];
    const panel = new T.BufferGeometry();
    panel.setAttribute('position',new T.Float32BufferAttribute([...center,...next,...outline[i]],3));
    sculpture.add(panel,i%3===0?'#634968':'#32263c');
    sculpture.rod(outline[i],next,.017,.014,'#a4668d');
  }
  for (const side of [-1,1]) {
    const outer=[side*.45,2.25,.78], inner=[side*.12,2.16,.89];
    sculpture.rod(outer,inner,.013,.022,'#ff318d',2.6);
    sculpture.rod([side*.51,2.38,.50],[side*.28,2.61,.63],.050,.016,'#71506c');
  }
  sculpture.facet([0,2.38,.83],[.064,.145,.049],'#f259b2',[0,.20,0],1.9);
  sculpture.build(root,materials);
  return {root,materials};
}

function buildEvolutionCrest(mode,emblem,materials) {
  const sculpture=new Sculpture(), root=new T.Group();
  const shell='#6b7483',edge='#d9b47b';
  const core='#dae5fc';
  const drift=(emblem-1)*.14;
  if(mode===1){
    for(const sign of [-1,1]){
      const socket=[sign*.24,-.18,.11], knee=[sign*.55,.22,.19],tip=[sign*(.57+drift),.67,-.12];
      sculpture.facet(socket,[.22,.23,.29],shell);
      sculpture.rod(socket,knee,.19,.114,shell);
      sculpture.rod(knee,tip,.12,.009,edge);
      sculpture.rod([sign*.29,-.10,.23],[sign*.54,.38,.19],.027,.008,core,1.16);
    }
  }else if(mode===2){
    for(let i=0;i<5;i++){
      const z=.28-i*.23, rise=.33+.30*Math.sin(i*.7)+drift;
      sculpture.plate([[-.16,-.21,z],[0,-.21,z+.24],[.16,-.21,z],[0,-.21,z-.23]],[0,rise,z-.21],i%2?shell:edge,.09);
      sculpture.rod([0,.04,z+.10],[0,rise,z-.21],.018,.004,core,1.32);
    }
  }else if(mode===3){
    sculpture.ring([0,.14,-.29],.67+drift,.045,shell,[.12,0,.32],0,Math.PI*1.47);
    sculpture.ring([0,.14,-.28],.59+drift,.018,edge,[.12,0,.32],0,Math.PI*1.48);
    const rows=3+emblem;
    for(let i=0;i<rows;i++){
      const a=.40+Math.PI*i/(rows-1);
      sculpture.facet([Math.cos(a)*.59,.13+Math.sin(a)*.67,-.27],[.067,.13,.055],core,[0,0,a-1.57],1.49);
    }
  }else{
    for(const sign of [-1,1])for(let i=0;i<3;i++){
      const a=sign*(.43+i*.23),y=.18-i*.14;
      const tip=[a+sign*(.63+drift),y+.22,-.45-i*.12];
      sculpture.plate([[sign*.19,y-.12,.03],[a,y+.08,-.06],tip,[a-sign*.08,y-.14,-.53]],[a,y+.13,-.26],i%2?edge:shell,.09);
      sculpture.rod([a,y+.14,-.22],tip,.029,.007,core,1.33);
    }
  }
  return sculpture.build(root,materials);
}

export class RealmCreatureModels {
  constructor() {
    this.assets = new Map();
    this.crests = new Map();
    this.crestMaterials=realmMaterials();
  }

  async load(loader, base, cycles=0) {
    const evolved=reincarnationAssetIds(cycles).map(id=>[id,REINCARNATION_MODELS[id],'reincarnation/']);
    const selected=[...Object.entries(layouts),...evolved];
    await Promise.allSettled(selected.map(async ([id,layout,folder=''])=>{
      const asset = await loader.loadAsync(`${base}game/models/creatures/${folder}${id}.glb`);
      const orientation = new T.Group();
      orientation.rotation.y = layout.yaw || 0;
      orientation.add(asset.scene);
      orientation.updateMatrixWorld(true);
      const bounds = new T.Box3().setFromObject(orientation);
      if (bounds.isEmpty()) throw new Error('Missing creature geometry for '+id);
      const center = bounds.getCenter(new T.Vector3());
      const size = bounds.getSize(new T.Vector3());
      const fit = layout.height ? layout.height/size.y : layout.length/Math.max(size.x,size.z);
      const clips = {};
      for (const key of ['idle','move','attack','heavy','hit','death']) {
        const clip = findClip(asset.animations, layout[key]);
        if (clip) clips[key] = clip;
      }
      if (!clips.idle) throw new Error('Missing idle animation for '+id);
      this.assets.set(id,{scene:asset.scene,layout,clips,center,base:bounds.min.y,fit,height:size.y*fit});
    }));
  }

  create(enemy) {
    const form=enemy.reincarnationForm;
    const variant = form&&this.assets.has(form.id) ? [form.id,form.dye] : variants[enemy.type];
    const source = variant && this.assets.get(variant[0]);
    if (!source) return null;
    const {layout,clips,center,base,fit,height} = source;
    const evolved=Boolean(form&&variant[0]===form.id);
    const model = clone(source.scene);
    const pivot = new T.Group(), orientation = new T.Group(), group = new T.Group();
    group.add(pivot);pivot.add(orientation);orientation.add(model);
    const viewScale=evolved?Math.min(enemy.scale,form.boss?1.99:1.36):enemy.scale;
    group.scale.setScalar(viewScale);
    group.rotation.y = enemy.yaw;
    pivot.scale.setScalar(fit);
    orientation.rotation.y = layout.yaw || 0;
    orientation.position.set(-center.x,-base,-center.z);
    pivot.position.y = layout.hover || 0;
    const dye = new T.Color(variant[1]);
    if(evolved)dye.offsetHSL(form.hue,0,0);
    else if (enemy.rank && !enemy.abyss) dye.lerp(new T.Color(enemy.color),.12*enemy.rank);
    const grade = evolved ? (form.boss?.92:.52) : enemy.keeper ? .78 : .27 + (enemy.rank || 0)*.09;
    const materials = new Map(), skeletons = new Set();
    model.traverse(mesh=>{
      if (!mesh.isMesh) return;
      const own = original=>{
        if (!materials.has(original)) materials.set(original,materialFor(original,dye,grade,evolved));
        return materials.get(original);
      };
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (mesh.isSkinnedMesh) {
        mesh.frustumCulled = false;
        skeletons.add(mesh.skeleton);
      }
    });
    if (enemy.abyssBoss && !evolved) {
      const head = model.getObjectByName('Head');
      if (head) {
        this.visor ||= buildKeeperVisor();
        head.updateWorldMatrix(true,false);
        const socket = this.visor.root.clone(true);
        socket.matrix.copy(head.matrixWorld).invert().multiply(model.matrixWorld);
        socket.matrixAutoUpdate = false;
        head.add(socket);
      }
    }
    let crest=null;
    if(evolved&&form.crest){
      const key=form.crest*3+form.emblem;
      if(!this.crests.has(key))this.crests.set(key,buildEvolutionCrest(form.crest,form.emblem,this.crestMaterials));
      crest=this.crests.get(key).clone(true);
      for(const piece of crest.children)if(piece.isMesh){
        const original=piece.material;
        const coated=original.clone();
        coated.color.lerp(dye,original===this.crestMaterials.light?.57:.48);
        coated.transparent=true;
        piece.material=coated;
        materials.set(original,coated);
      }
      crest.position.y=(layout.hover||0)+height*.73;
      crest.scale.setScalar(Math.min(1.35,height*.52));
      group.add(crest);
    }
    const mixer = new T.AnimationMixer(model), actions = {};
    for (const [name,clip] of Object.entries(clips)) {
      const action = actions[name] = mixer.clipAction(clip);
      if (name !== 'idle' && name !== 'move') {
        action.setLoop(T.LoopOnce,1);
        action.clampWhenFinished = true;
      }
    }
    actions.idle.play();
    actions.idle.time = enemy.id * .19 % clips.idle.duration;
    mixer.update(0);
    const labelY=evolved ? (height+(layout.hover||0)+(crest ? .46 : .35))*viewScale : undefined;
    return {group,model,pivot,enemy,layout,mixer,actions,skeletons,dye,crest,crestY:crest?.position.y,labelY,
      realmCreature:true,importedCreature:true,
      materials:[...materials.values()],sourceScale:fit,eyes:[],pose:'idle',sequence:-1,lastX:enemy.x,lastZ:enemy.z};
  }

  update(view, time, dt) {
    const {enemy,actions,mixer,layout,pivot} = view;
    const dead = enemy.hp <= 0, windup = enemy.state === 'windup';
    const moving = Math.hypot(enemy.x-view.lastX,enemy.z-view.lastZ)>.004;
    view.lastX = enemy.x; view.lastZ = enemy.z;
    const newSwing = windup && view.sequence !== enemy.sequence;
    const current = actions[view.pose];
    const continuing = enemy.state==='recover' && (view.pose==='attack' || view.pose==='heavy') &&
      current.time < current.getClip().duration;
    let pose = 'idle';
    if (dead) pose = 'death';
    else if (newSwing) pose = (enemy.keeper||enemy.type==='boss') && actions.heavy && enemy.sequence%2===0 ? 'heavy' : 'attack';
    else if ((windup || continuing) && (view.pose==='attack' || view.pose==='heavy')) pose = view.pose;
    else if (enemy.frozen>0 && actions.hit) pose = 'hit';
    else if (moving && actions.move) pose = 'move';
    if (!actions[pose]) pose = 'idle';
    if (newSwing) view.sequence = enemy.sequence;
    if (pose !== view.pose || (newSwing && pose !== 'idle')) {
      const action=actions[pose];
      if (action !== current) current.fadeOut(.13);
      action.reset().fadeIn(.13).play();
      if (pose==='attack'||pose==='heavy') action.setEffectiveTimeScale(action.getClip().duration/(enemy.windup+.28));
      if (pose==='death') action.setEffectiveTimeScale(action.getClip().duration/1.15);
      view.pose=pose;
    }
    const dying = dead ? Math.min(1,enemy.deathAge/1.2) : 0;
    const wind = windup ? 1 - Math.max(0,enemy.timer)/enemy.windup : 0;
    const hover = layout.hover || 0;
    pivot.position.y = (hover + (hover ? .13 * Math.sin(time*2.7+enemy.id) : 0)) * (1-dying);
    pivot.rotation.x = T.MathUtils.damp(pivot.rotation.x,-(layout.pitch || 0)*wind,7,dt);
    pivot.rotation.z = dead && !actions.death ? dying*.52 : 0;
    if(view.crest){
      view.crest.position.y=view.crestY+pivot.position.y-hover-dying*.4;
      view.crest.rotation.x=pivot.rotation.x;
      view.crest.rotation.z=Math.sin(time*2.1+enemy.id*.55)*.07+dying*.4;
    }
    mixer.update(enemy.frozen>0 && !dead ? dt*.22 : dt);
    for (const material of view.materials) {
      material.opacity = T.MathUtils.clamp(1-enemy.spawnGrace/.75,0,1)*(1-dying);
      if (!material.emissive) continue;
      if (material.userData.creatureEye) {
        const charge=(.38+wind*.74)*(1-dying);
        material.emissive.copy(view.dye).multiplyScalar(charge);
        material.emissive.r += (enemy.nightRage||0)*1.45;
      } else {
        material.emissive.setRGB(enemy.flash*.65,enemy.flash*.48,enemy.flash*.63+(enemy.frozen>0?.07:0));
      }
    }
  }

  dispose() {
    const materials=new Set(),geometries=new Set(),textures=new Set(),skeletons=new Set();
    for (const {scene} of this.assets.values()) scene.traverse(mesh=>{
      if (!mesh.isMesh) return;
      geometries.add(mesh.geometry);
      if (mesh.isSkinnedMesh) skeletons.add(mesh.skeleton);
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        materials.add(material);
        for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
      }
    });
    textures.forEach(texture=>texture.dispose());materials.forEach(material=>material.dispose());
    geometries.forEach(geometry=>geometry.dispose());skeletons.forEach(skeleton=>skeleton.dispose());
    if (this.visor) {
      this.visor.root.traverse(mesh=>mesh.geometry?.dispose());
      Object.values(this.visor.materials).forEach(material=>material.dispose());
    }
    this.assets.clear();
    for(const template of this.crests.values())template.traverse(piece=>piece.geometry?.dispose());
    this.crests.clear();
    Object.values(this.crestMaterials).forEach(material=>material.dispose());
  }
}
