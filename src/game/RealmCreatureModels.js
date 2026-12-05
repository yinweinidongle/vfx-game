import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Sculpture, realmMaterials } from './RealmSculpture.js';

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

function materialFor(original, dye, grade) {
  const m = original.clone();
  m.transparent = true;
  m.userData.creatureEye = /^eye$/i.test(original.name);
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
    shader.fragmentShader = 'uniform vec3 uCreatureDye;uniform float uCreatureGrade;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float pigment = dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
      diffuseColor.rgb = mix(diffuseColor.rgb,uCreatureDye*(.24+1.23*pigment),.66);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float edge = pow(1.-abs(dot(normalize(normal),normalize(vViewPosition))),3.2);
      outgoingLight += uCreatureDye * edge * uCreatureGrade;
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'realm-creature-dye-v1';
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

export class RealmCreatureModels {
  constructor() {
    this.assets = new Map();
  }

  async load(loader, base) {
    await Promise.allSettled(Object.entries(layouts).map(async ([id,layout])=>{
      const asset = await loader.loadAsync(`${base}game/models/creatures/${id}.glb`);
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
      this.assets.set(id,{scene:asset.scene,layout,clips,center,base:bounds.min.y,fit});
    }));
  }

  create(enemy) {
    const variant = variants[enemy.type];
    const source = variant && this.assets.get(variant[0]);
    if (!source) return null;
    const {layout,clips,center,base,fit} = source;
    const model = clone(source.scene);
    const pivot = new T.Group(), orientation = new T.Group(), group = new T.Group();
    group.add(pivot);pivot.add(orientation);orientation.add(model);
    group.scale.setScalar(enemy.scale);
    group.rotation.y = enemy.yaw;
    pivot.scale.setScalar(fit);
    orientation.rotation.y = layout.yaw || 0;
    orientation.position.set(-center.x,-base,-center.z);
    pivot.position.y = layout.hover || 0;
    const dye = new T.Color(variant[1]);
    if (enemy.rank && !enemy.abyss) dye.lerp(new T.Color(enemy.color),.12*enemy.rank);
    const grade = enemy.keeper ? .78 : .27 + (enemy.rank || 0)*.09;
    const materials = new Map(), skeletons = new Set();
    model.traverse(mesh=>{
      if (!mesh.isMesh) return;
      const own = original=>{
        if (!materials.has(original)) materials.set(original,materialFor(original,dye,grade));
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
    if (enemy.abyssBoss) {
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
    return {group,model,pivot,enemy,layout,mixer,actions,skeletons,dye,realmCreature:true,importedCreature:true,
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
    else if (newSwing) pose = enemy.keeper && actions.heavy && enemy.sequence%2===0 ? 'heavy' : 'attack';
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
  }
}
