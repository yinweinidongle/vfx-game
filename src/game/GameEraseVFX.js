import * as T from 'three';

const CAPACITY = 3072;
export const ERASE_ASH_DURATION = 1.68;

const vertexShader = `
  uniform float uTime, uPixelScale;
  attribute vec3 aVelocity;
  attribute vec4 aAsh;
  varying float vAge, vSeconds, vSeed;
  void main() {
    float t = max(0.,uTime-aAsh.w);
    vSeconds = t;
    vAge = t/aAsh.x;
    vSeed = aAsh.z;
    float drag = (1.-exp(-t*2.4))/2.4;
    float lift = smoothstep(.03,.48,t);
    vec3 wind = vec3(1.46, .66, -.44)*t*lift;
    wind += vec3(sin(t*3.2+vSeed*29.), .32*cos(t*4.4+vSeed*18.), cos(t*3.+vSeed*23.))*.32*t;
    vec4 view = modelViewMatrix*vec4(position+aVelocity*drag+wind,1.);
    float shrink = mix(1.,.36,smoothstep(.18,1.,vAge));
    float flare = 1.+.63*exp(-t*21.);
    gl_PointSize = clamp(aAsh.y*shrink*flare*uPixelScale/max(.06,-view.z),1.,27.);
    gl_Position = projectionMatrix*view;
    if(vAge>=1.)gl_Position=vec4(2.,2.,2.,1.);
  }
`;

const fragmentShader = `
  varying float vAge, vSeconds, vSeed;
  void main() {
    bool ember = vSeed>.78;
    float angle = 31.*vSeed + vSeconds*(vSeed-.5)*10.;
    vec2 p = gl_PointCoord*2.-1.;
    p = mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*p;
    float grain = .5+.5*sin(p.x*11.+p.y*13.+vSeed*57.);
    float ash = 1.-smoothstep(.35,.96,length(p*vec2(1.25,.87))+.14*grain);
    float splinter = 1.-smoothstep(.26,.90,abs(p.x)*2.8+abs(p.y));
    float flash = exp(-vSeconds*22.)*smoothstep(0.,.038,vSeconds);
    float heat = (1.-smoothstep(.015,.24,vSeconds))*smoothstep(.27,.90,vSeed);
    float blink = .66 + .34*sin(vSeconds*29.+vSeed*69.);
    vec3 charcoal = mix(vec3(.017,.014,.029),vec3(.18,.10,.23),grain*.82);
    vec3 radiance = vec3(2.85,1.80,4.50);
    vec3 color = charcoal + radiance*(heat*.4 + flash*.6);
    if(ember)color = mix(vec3(.51,.22,.93),radiance,clamp(heat+flash*2.,0.,1.))*blink;
    float coverage = ember ? splinter : ash;
    float opacity = coverage*(1.-smoothstep(.31,1.,vAge))*mix(.67,.92,vSeed);
    if(opacity<.02)discard;
    gl_FragColor = vec4(color,opacity);
  }
`;

/** A bounded GPU particle cloud seeded from the defeated enemies' rendered poses. */
export class GameEraseVFX {
  constructor(parent, actors) {
    this.actors = actors;
    this.geometry = new T.BufferGeometry();
    this.positions = new T.BufferAttribute(new Float32Array(CAPACITY*3),3).setUsage(T.DynamicDrawUsage);
    this.velocities = new T.BufferAttribute(new Float32Array(CAPACITY*3),3).setUsage(T.DynamicDrawUsage);
    this.ash = new T.BufferAttribute(new Float32Array(CAPACITY*4),4).setUsage(T.DynamicDrawUsage);
    this.geometry.setAttribute('position',this.positions);
    this.geometry.setAttribute('aVelocity',this.velocities);
    this.geometry.setAttribute('aAsh',this.ash);
    this.uniforms = {uTime:{value:0},uPixelScale:{value:640}};
    this.material = new T.ShaderMaterial({
      vertexShader,fragmentShader,uniforms:this.uniforms,
      transparent:true,depthWrite:false,
    });
    this.points = new T.Points(this.geometry,this.material);
    this.points.name = 'Erasure surface ash';
    this.points.frustumCulled = false;
    this.points.renderOrder = 32;
    this.viewport = new T.Vector4();
    this.points.onBeforeRender = (renderer, scene, camera) => {
      const height = renderer.getCurrentViewport(this.viewport).w;
      this.uniforms.uPixelScale.value = height*camera.projectionMatrix.elements[5]*.5;
    };
    parent.add(this.points);
    this.sample = new T.Vector3();
    this.triangleB = new T.Vector3();
    this.triangleC = new T.Vector3();
    this.clear();
  }

  begin(targetCount) {
    this.clear();
    this.uniforms.uTime.value = 0;
    this.budget = Math.floor(CAPACITY/Math.max(1,targetCount));
  }

  emit(enemies) {
    const start = this.geometry.drawRange.count;
    const birth = this.uniforms.uTime.value;
    let count = start;
    for (const enemy of enemies) {
      const group = this.actors.enemies.get(enemy.id)?.group;
      if (!group) continue;
      group.updateMatrixWorld(true);
      const surfaces = [];
      let totalWeight = 0;
      group.traverseVisible(mesh => {
        if (!mesh.isMesh || mesh.isInstancedMesh) return;
        const vertices = mesh.geometry.index?.count ?? mesh.geometry.attributes.position?.count ?? 0;
        if (vertices < 3) return;
        totalWeight += Math.sqrt(vertices);
        surfaces.push({mesh, triangles:Math.floor(vertices/3),weight:totalWeight});
      });
      if (!surfaces.length) continue;
      const amount = Math.min(this.budget??Math.floor(CAPACITY/enemies.length),CAPACITY-count,enemy.scale>1.4 ? 184 : 116);
      for (let i=0; i<amount; i++) {
        const weight = Math.random()*totalWeight;
        const {mesh,triangles} = surfaces.find(surface => surface.weight>weight);
        const index = mesh.geometry.index;
        const triangle = Math.floor(Math.random()*triangles)*3;
        mesh.getVertexPosition(index?index.getX(triangle):triangle,this.sample);
        mesh.getVertexPosition(index?index.getX(triangle+1):triangle+1,this.triangleB);
        mesh.getVertexPosition(index?index.getX(triangle+2):triangle+2,this.triangleC);
        const u = Math.sqrt(Math.random()), v = Math.random();
        this.sample.multiplyScalar(1-u).addScaledVector(this.triangleB,u*(1-v))
          .addScaledVector(this.triangleC,u*v).applyMatrix4(mesh.matrixWorld);
        this.positions.setXYZ(count,this.sample.x,this.sample.y,this.sample.z);
        const seed = Math.random(), speed = seed>.78 ? 2.8 : 1.18;
        this.velocities.setXYZ(count,
          (this.sample.x-enemy.x)*speed+(Math.random()-.46)*speed,
          (.3+Math.random())*speed,
          (this.sample.z-enemy.z)*speed+(Math.random()-.5)*speed);
        const life = seed>.78 ? .34+Math.random()*.54 : .72+Math.random()*.96;
        const size = (.09+Math.random()*.17)*(seed>.78?.84:1)*Math.min(1.45,Math.sqrt(enemy.scale));
        this.ash.setXYZW(count,life,size,seed,birth);
        count++;
      }
    }
    if (count>start) {
      for (const attribute of [this.positions,this.velocities,this.ash]) {
        attribute.addUpdateRange(start*attribute.itemSize,(count-start)*attribute.itemSize);
        attribute.needsUpdate = true;
      }
      this.lastBirth = birth;
    }
    this.geometry.setDrawRange(0,count);
    this.points.visible = count>0;
  }

  update(dt) {
    if (!this.points.visible) return;
    this.uniforms.uTime.value += dt;
    if (this.uniforms.uTime.value-this.lastBirth>=ERASE_ASH_DURATION) this.clear();
  }

  clear() {
    this.geometry.setDrawRange(0,0);
    for (const attribute of [this.positions,this.velocities,this.ash]) attribute.clearUpdateRanges();
    this.points.visible = false;
  }

  dispose() {
    this.points.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
