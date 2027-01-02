// The road ahead can be seen from every seat on every screen. Points are set out on the road and at chest height, up to
// 70 m ahead and 16 m to each side, and each one is either in plain sight or hidden by something with a name.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve(), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'] });
after(async () => { await browser.close(); server.close(); });
const SIZES = [['desktop', 1854, 926], ['laptop', 1280, 720], ['phone on its side', 844, 390], ['small phone on its side', 667, 375], ['phone', 390, 844], ['small phone', 360, 640], ['tablet on its side', 1180, 820], ['tablet', 820, 1180]];
const SIGHT = () =>{const v=game.view,T=v.scene,c=v.cam,r=v.r,w=innerWidth,h=innerHeight,s=game.sim.s,ck=v.cockpit,V=c.position.constructor;
 const boxes=[...document.querySelectorAll('#nav, #grip, #pedals button, #dash, #top > div:first-child, #top button')].map(e=>{const b=e.getBoundingClientRect();return{n:e.id==='nav'?'sign':e.id==='dash'?'dials':e.closest('#touch')?'touch':'buttons',l:b.left,r:b.right,t:b.top,b:b.bottom}}).filter(b=>b.r>b.l);
 for(const m of v.mirrors){if(m.g.visible===false)continue;const{x,y}=m.g.position,k=m.g.scale.y;boxes.push({n:'mirrors',l:x-k*m.aspect/2-4,r:x+k*m.aspect/2+4,t:h-y-k/2-4,b:h-y+k/2+4})}
 const q=v.phone.group.visible&&v.spot?v.phone.corners(c,w,h):[];if(q.length)boxes.push({n:'phone',l:Math.min(...q.map(a=>a.x))-4,r:Math.max(...q.map(a=>a.x))+4,t:Math.min(...q.map(a=>a.y))-4,b:Math.max(...q.map(a=>a.y))+4});
 const W=Math.round(w/2),H=Math.round(h/2),rt=new v.finish.rt.constructor(W,H),hide=[v.phone.group,v.screen.mesh,v.window.group,v.sky.mesh],was=hide.map(o=>o.visible),bg=T.background,mask=c.layers.mask,panes=[];
 hide.forEach(o=>o.visible=false);v.car.traverse(o=>{if(o.userData.glass&&o.visible){o.visible=false;panes.push(o)}});T.background=null;c.layers.set(2);const sh=r.shadowMap.autoUpdate;
 const shot=arms=>{v.cockpit.group.traverse(o=>{if(o.isSkinnedMesh)o.visible=arms});r.setRenderTarget(rt);r.setClearColor(0,0);r.clear();r.render(T,c);const px=new Uint8Array(W*H*4);r.readRenderTargetPixels(rt,0,0,W,H,px);return px};
 const full=shot(true),bare=shot(false);v.cockpit.group.traverse(o=>{if(o.isSkinnedMesh)o.visible=true});r.setRenderTarget(null);hide.forEach((o,i)=>o.visible=was[i]);panes.forEach(o=>o.visible=true);T.background=bg;c.layers.mask=mask;rt.dispose();
 const out={all:0,hid:0,lane:0,laneHid:0,by:{}},pts=[],front=v.built.vehicle.front,base=v.car.position.y,sn=Math.sin(s[2]),cs=Math.cos(s[2]);
 for(const d of [6,8,11,15,20,27,36,50,70])for(let a=-30;a<=30;a+=1.5)for(const up of [0.05,1]){const f=d+front,lat=Math.tan(a*Math.PI/180)*f;if(Math.abs(lat)>16)continue;
  const p=new V(s[0]+cs*lat-sn*f,base+up,s[1]-sn*lat-cs*f).project(c),x=(p.x+1)/2*w,y=(1-p.y)/2*h;if(x<0||x>w)continue;const lane=Math.abs(lat)<4.5;let n=y>h?'edge':null;
  if(!n){const b=boxes.find(b=>x>b.l&&x<b.r&&y>b.t&&y<b.b);if(b)n=b.n;else{const k=(Math.min(H-1,Math.floor((h-y)/2))*W+Math.min(W-1,Math.floor(x/2)))*4+3;if(bare[k]>90)n='cabin';else if(full[k]>90)n='arms'}}
  out.all++;if(lane)out.lane++;if(n){out.hid++;if(lane)out.laneHid++;out.by[n]=(out.by[n]??0)+1}pts.push([x,y,n])}
 const pc=(a,b)=>Math.round(a/b*100);return{hid:pc(out.hid,out.all),lane:pc(out.laneHid,out.lane),by:Object.fromEntries(Object.entries(out.by).map(([k,n])=>[k,pc(n,out.all)]).sort((a,b)=>b[1]-a[1])),pts}};

const open = async touch => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: touch, isMobile: touch }); await p.goto(base + '?test&job=taxi&shift=1'); await p.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 });
  await p.evaluate(async f => { window.requestAnimationFrame = () => 0; await new Promise(r => setTimeout(r, 60)); game.view.fixed = true; game.view.quality = 0; window.sight = (0, eval)('(' + f + ')'); }, String(SIGHT)); return p;
};
const pages = { true: await open(true), false: await open(false) };
const jobs = await pages.true.evaluate(() => game.jobs);
for (const job of jobs) test(`${job}: the road ahead is in plain sight on every screen`, async () => {
  const bad = [], seen = []; for (const p of Object.values(pages)) await p.evaluate(j => game.take(j, 1), job);
  for (const [name, width, height] of SIZES) {
    const p = pages[!/desktop|laptop/.test(name)]; await p.setViewportSize({ width, height }); await p.waitForTimeout(80);
    const r = await p.evaluate(() => { dispatchEvent(new Event('resize')); game.drive(); game.pilot(() => [0, 0, 1]); game.frame(6); game.view.snap = true; game.view.draw(game.sim, 0.016); const v = game.view, { pts, ...r } = sight(), rim = v.cockpit.group.localToWorld(v.cam.position.clone().set(0, v.cockpit.rim, 0).applyMatrix4(v.cockpit.hub.matrix)).project(v.cam); return { ...r, rim: (1 - rim.y) / 2 }; });
    seen.push(`${name}: lane ${r.lane}%, view ${r.hid}% ${JSON.stringify(r.by)}, wheel at ${r.rim.toFixed(2)}`);
    if (r.lane > 22) bad.push(`${name}: ${r.lane}% of your own lane is hidden`);
    for (const n of ['phone', 'mirrors', 'sign', 'arms', 'buttons']) if (r.by[n] > 1) bad.push(`${name}: the ${n} hide${/s$/.test(n) ? '' : 's'} ${r.by[n]}% of the view`);
    if (r.rim > 0.95) bad.push(`${name}: the steering wheel is out of sight`);
  }
  console.log(job + '\n  ' + seen.join('\n  ')); assert.deepEqual(bad, []);
});
