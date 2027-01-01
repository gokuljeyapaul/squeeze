// The glass: the driver's side window, which goes up and down, and then the windscreen.
// The windscreen: rain that runs down it, snow that sticks to it, and two wipers that clear it.
import * as THREE from '../vendor/three.module.min.js';

const SHEEN = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = 'rgba(150,196,206,.27)'; g.fillRect(0, 0, 128, 128); g.fillStyle = 'rgba(235,246,250,.17)'; for (const [x, w] of [[18, 26], [56, 9]]) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + w, 128); g.lineTo(x + w + 52, 0); g.lineTo(x + 52, 0); g.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
export class SideWindow {
  constructor(v, eye, { night = false }, layer) {
    const long = 1.0, side = Math.sign(eye.x) || -1, tall = this.tall = Math.min(0.62, v.height - eye.y + 0.28) + (v.sit ?? 0), m = new THREE.MeshBasicMaterial({ map: SHEEN(), transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: night ? 0.35 : 1 });
    this.group = new THREE.Group(); this.group.position.set(side * (v.halfW - 0.06), eye.y - 0.3 - (v.sit ?? 0), eye.z - 0.3); this.glass = new THREE.Mesh(new THREE.PlaneGeometry(long, tall).rotateY(Math.PI / 2).translate(0, tall / 2, 0), m); this.glass.renderOrder = 2; this.glass.userData.glass = true;
    this.edge = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.006, long), new THREE.MeshBasicMaterial({ color: night ? '#40565a' : '#a9c9c6' })); this.group.add(this.glass, this.edge); this.group.traverse(o => { o.layers.set(layer); o.castShadow = o.receiveShadow = false; }); this.set(0);
  }
  // 0 shut, 1 right down inside the door.
  set(down) { const k = Math.max(0.001, 1 - down); this.glass.scale.y = k; this.edge.position.y = this.tall * k; this.glass.visible = down < 0.99; this.edge.visible = down > 0.02 && down < 0.99; }
}
const REST = 0.05, TOP = 1.75, SWEEP = 1.15;   // the blades' lowest and highest angle, and seconds for one trip up and back
export class Windscreen {
  constructor(v, eye, { rain = 0, snow = 0, night = false, dim = false }, layer) {
    const w = (v.halfW - 0.07) * 2, low = new THREE.Vector3(0, eye.y - 0.4 - (v.sit ?? 0), eye.z - 1.02), high = new THREE.Vector3(0, eye.y + 0.52, eye.z - 0.34), h = low.distanceTo(high), long = Math.min(h * 0.93, w * 0.5), at = [-w * 0.44, w * 0.02];
    this.speed = 0; this.phase = 0; this.off = 0; this.turns = 0; this.age = 0; this.run = 0; this.wet = rain || snow; this.group = new THREE.Group(); this.group.position.copy(low).lerp(high, 0.5); this.group.rotation.x = Math.atan2(high.z - low.z, high.y - low.y);
    this.u = { uTime: { value: 0 }, uPhase: { value: 0 }, uPeriod: { value: SWEEP }, uSweep: { value: SWEEP }, uOff: { value: 0 }, uRun: { value: 0 }, uAge: { value: 0 }, uRain: { value: rain }, uSnow: { value: snow }, uSize: { value: new THREE.Vector2(w, h) }, uArm: { value: new THREE.Vector3(at[0], at[1], long) }, uLight: { value: night ? 0.3 : dim ? 0.8 : 1 } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: this.u, vertexShader: 'varying vec2 vP; uniform vec2 uSize; void main(){ vP=(uv-vec2(.5,0.))*uSize; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec2 vP; uniform float uTime,uPhase,uPeriod,uSweep,uOff,uRun,uAge,uRain,uSnow,uLight; uniform vec3 uArm;
        float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
        float n1(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
        // Seconds since a blade last went over this spot. Where none ever does, only the weather decides.
        float dry(){ float best=90.; for(int i=0;i<2;i++){ vec2 q=vP-vec2(i==0?uArm.x:uArm.y,.02); float a=atan(q.y,q.x), r=length(q); if(r<uArm.z&&r>uArm.z*.12&&a>${REST}&&a<${TOP}){ float f=(a-${REST})/(${TOP}-${REST}), t=uSweep/6.28318*acos(1.-2.*f), s=min(mod(uPhase-t,uPeriod),mod(uPhase-uSweep+t,uPeriod)); if(uRun<t) s=uAge; best=min(best,s+uOff); } } return min(best,uAge+(best>89.?30.:0.)); }
        void main(){ float s=dry(), a=0.; vec3 c=vec3(1.);
          if(uRain>0.){ for(int k=0;k<3;k++){ float n=float(k), z=24.+n*19.; vec2 p=vP; if(k==0) p.y+=uTime*.035*(.4+h1(vec2(floor(p.x*z),3.))); vec2 g=p*z+n*7.7, i=floor(g), f=fract(g)-.5; float q=h1(i+n), age=s*uRain-q*2.6; if(age>0.){ vec2 o=(vec2(h1(i+3.1),h1(i+5.7))-.5)*.5; float r=(.13+.2*h1(i+9.2))*min(1.,.5+age*.5); vec2 e=(f-o)/vec2(r,r*1.18); float d=length(e), m=1.-smoothstep(.75,1.,d); if(m>0.){ vec3 k2=mix(vec3(.95,.98,1.),vec3(.1,.12,.14),smoothstep(-.55,.65,e.y)); k2+=smoothstep(.45,0.,length(e-vec2(-.3,.42)))*.9; c=mix(c,k2,m); a=max(a,m*.62); } } }
            a=max(a,exp(-s*7.)*.1*step(.02,s)*(.5+.5*n1(vec2(length(vP-vec2(uArm.x,0.))*150.,1.)))); a=max(a,min(.1,s*.006)*uRain); }
          if(uSnow>0.){ float e=min(s,60.)*uSnow; for(int k=0;k<2;k++){ float z=30.+float(k)*26.; vec2 g=vP*z+float(k)*3.3, i=floor(g), f=fract(g)-.5; float q=h1(i+float(k)); if(e*.55>q*6.){ float d=length(f-(vec2(h1(i+2.),h1(i+4.))-.5)*.5)/(.2+.24*h1(i+8.)); float m=1.-smoothstep(.55,1.,d+.35*n1(vP*260.)); a=max(a,m*.85); } }
            float pile=smoothstep(.62,.2,n1(vP*9.)*.6+n1(vP*31.)*.4-e*.0085); a=max(a,pile*min(.88,e*.03)); }
          gl_FragColor=vec4(c*uLight,a); }` });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); this.mesh.renderOrder = 3; this.group.add(this.mesh);
    const black = new THREE.MeshStandardMaterial({ color: '#0c0d0e', roughness: 0.7 }); this.arms = at.map(x => { const g = new THREE.Group(); g.position.set(x, -h / 2 + 0.02, 0.012); const arm = new THREE.Mesh(new THREE.BoxGeometry(long * 0.6, 0.011, 0.008).translate(long * 0.3, 0, 0.006), black), blade = new THREE.Mesh(new THREE.BoxGeometry(long * 0.86, 0.016, 0.012).translate(long * 0.56, 0, 0), black); g.add(arm, blade); g.rotation.z = REST; this.group.add(g); return g; });
    this.group.visible = true; this.mesh.visible = !!this.wet; this.group.traverse(o => { o.layers.set(layer); o.castShadow = o.receiveShadow = false; });
  }
  // 0 off, 1 steady, 2 fast. A blade halfway up finishes its stroke first.
  set(speed) { if (speed && !this.speed && this.phase === 0) this.run = 0; if (speed && !this.speed) this.off = 0; this.speed = speed; }
  update(dt) {
    const gap = this.speed === 1 ? 0.9 : 0, whole = SWEEP + gap, going = this.speed || this.phase > 0; this.age += dt;
    if (going) { const d = dt * (this.speed === 2 ? 1.35 : 1); this.phase += d; this.run += d; if (this.phase >= SWEEP && !this.speed) this.phase = 0; else if (this.phase >= whole) { this.phase %= whole; this.turns++; } } if (!this.speed) this.off += dt;
    const a = REST + (TOP - REST) * (0.5 - 0.5 * Math.cos(Math.min(1, this.phase / SWEEP) * Math.PI * 2)), u = this.u; for (const g of this.arms) g.rotation.z = a;
    u.uTime.value += dt; u.uPhase.value = this.phase; u.uPeriod.value = whole; u.uOff.value = this.speed || this.phase > 0 ? 0 : this.off; u.uRun.value = this.run; u.uAge.value = this.age;
  }
}
