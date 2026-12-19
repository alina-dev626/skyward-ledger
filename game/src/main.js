// SKYWARD LEDGER — a bush-pilot season in one canvas.
// Chase + cockpit views over 6 procedural biomes, 12 contracts, 36-gate
// time trial, 4 aircraft, 18 refits, 20 feats, 3 storm fronts, six-part
// damage model, fuel planner, divert-or-push calls and a flight recorder.
import { AIRCRAFT, BIOMES, CONTRACTS, REFITS, FEATS, PARTS, MODES } from './data.js';

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
function fit(){ const s = Math.min(innerWidth/W, innerHeight/H); cv.style.width = (W*s)+'px'; cv.style.height = (H*s)+'px'; }
addEventListener('resize', fit); fit();

// ---------- seeded rng ----------
function mulberry(seed){ let a = seed>>>0; return ()=>{ a|=0; a=a+0x6D2B79F5|0; let t=Math.imul(a^a>>>15,1|a); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; }; }
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;

// ---------- audio (synth, starts on first gesture) ----------
let AC=null, engineOsc=null, engineGain=null;
function audioInit(){
  if (AC) { if (AC.state==='suspended') AC.resume(); return; }
  try{
    AC = new (window.AudioContext||window.webkitAudioContext)();
    engineOsc = AC.createOscillator(); engineOsc.type='sawtooth'; engineOsc.frequency.value=70;
    const f = AC.createBiquadFilter(); f.type='lowpass'; f.frequency.value=420;
    engineGain = AC.createGain(); engineGain.gain.value=0;
    engineOsc.connect(f).connect(engineGain).connect(AC.destination); engineOsc.start();
  }catch(e){ AC=null; }
}
function beep(freq, dur=0.12, type='sine', vol=0.12){
  if(!AC) return;
  const o=AC.createOscillator(), g=AC.createGain();
  o.type=type; o.frequency.value=freq;
  g.gain.setValueAtTime(vol, AC.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, AC.currentTime+dur);
  o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime+dur);
}
const sfx = {
  gate: c=>{ beep(660+Math.min(c,12)*40,.14,'sine',.14); beep(990+Math.min(c,12)*40,.2,'sine',.08); },
  miss: ()=>beep(180,.25,'triangle',.12),
  hit:  ()=>{ beep(90,.3,'square',.16); beep(55,.4,'sawtooth',.12); },
  pickup:()=>{ beep(880,.1); setTimeout(()=>beep(1320,.16),70); },
  land: ()=>{ [523,659,784,1046].forEach((f,i)=>setTimeout(()=>beep(f,.22,'sine',.12),i*110)); },
  click:()=>beep(740,.06,'sine',.07),
  feat: ()=>{ [784,988,1175].forEach((f,i)=>setTimeout(()=>beep(f,.18,'triangle',.11),i*90)); },
};

// ---------- persistent season ----------
const save = JSON.parse(localStorage.getItem('skyward-ledger') || '{}');
const season = {
  unlocked: save.unlocked ?? 1,           // contracts unlocked (1..12)
  credits: save.credits ?? 0,
  feats: new Set(save.feats ?? []),
  biomesFlown: new Set(save.biomesFlown ?? []),
  planesFlown: new Set(save.planesFlown ?? []),
  bestTrial: save.bestTrial ?? null,
  refitIds: save.refitIds ?? [],
};
function persist(){
  localStorage.setItem('skyward-ledger', JSON.stringify({
    unlocked:season.unlocked, credits:season.credits, feats:[...season.feats],
    biomesFlown:[...season.biomesFlown], planesFlown:[...season.planesFlown],
    bestTrial:season.bestTrial, refitIds:season.refitIds }));
}
function awardFeat(id){
  if (season.feats.has(id)) return;
  season.feats.add(id); persist();
  const f = FEATS.find(x=>x[0]===id);
  toast(`★ FEAT — ${f[1]}: ${f[2]}`); sfx.feat();
  recorder.push(`Feat earned: ${f[1]}`);
}

// ---------- refit stats ----------
function baseStats(){
  return { speedMul:1, climbMul:1, turnMul:1, hullBonus:0, stormMul:1, fuelBonus:0,
    burnMul:1, gateMul:1, radar:0, scoreMul:1, gearBonus:0, windMul:1, comboMul:1,
    heat:false, floats:false, charm:0, rewardMul:1 };
}
let stats = baseStats();
function rebuildStats(){
  stats = baseStats();
  for (const id of season.refitIds){ const r = REFITS.find(x=>x.id===id); if(r) r.apply(stats); }
}
rebuildStats();

// ---------- game state ----------
const G = {
  screen:'title',           // title | briefing | flying | refit | debrief | crashed
  mode:'campaign',
  planeIdx:0,
  contractIdx:0,
  fuelLoad:1.0,             // fuel planner: 0.7 / 0.85 / 1.0
  camera:'chase',           // chase | cockpit
  paused:false,
  // flight
  x:0, alt:900, speed:120, bank:0, pitch:0, heading:0, dist:0,
  fuel:100, hull:100, score:0, combo:0, bestCombo:0, comboTimer:0,
  gates:[], gateIdx:0, gatesHit:0, gatesMissed:0,
  storms:[], birds:[], thermals:[], pickups:[], features:[],
  parts:{}, time:0, windPhase:0, shake:0, flash:0,
  radio:[], radioIdx:0, radioTimer:0,
  divertUsed:false, divertOffered:false, pushedStorm:false,
  thermalGain:0, inThermal:false, landing:false, runwayDist:0,
  result:null, refitChoices:[], seed:1, biome:BIOMES[0],
  particles:[], floaters:[], trail:[],
};
let recorder = [];          // flight recorder ledger lines
let toasts = [];
function toast(msg){ toasts.push({msg, t:4}); }
function radioSay(who, text){ G.radio.push({who, text, t:6}); if(G.radio.length>3) G.radio.shift(); }

// ---------- world generation ----------
function genWorld(seed, contract){
  const rnd = mulberry(seed);
  const gates = [];
  const n = contract ? contract.gates : 36;
  let gx = 0, galt = 900;
  for (let i=0;i<n;i++){
    gx = clamp(gx + (rnd()-0.5)*1.5, -1.25, 1.25);
    galt = clamp(galt + (rnd()-0.5)*750, 380, 1650);
    gates.push({ dist: 900 + i*950, x: gx, alt: galt, hit:null, r: 0.42 });
  }
  const storms = [];
  const nStorm = contract ? contract.storm*3 : 4;
  for (let i=0;i<nStorm;i++){
    storms.push({ dist: (900+n*950)*(0.32+0.5*(nStorm===1?0.4:i/Math.max(1,nStorm-1))) + rnd()*350, x:(rnd()-0.5)*2.0, alt:500+rnd()*1100, r:0.55, hit:false });
  }
  const birds = [], thermals = [], pickups = [], features = [];
  for (let i=0;i<Math.floor(n*0.8);i++)
    birds.push({ dist:1200+rnd()*n*950, x:(rnd()-0.5)*2.2, alt:450+rnd()*1200, passed:false, seed:rnd()*10 });
  for (let i=0;i<Math.floor(n*0.7);i++)
    thermals.push({ dist:1000+rnd()*n*950, x:(rnd()-0.5)*2.0, r:0.5 });
  for (let i=0;i<Math.floor(n*0.55);i++)
    pickups.push({ dist:1300+i*1500+rnd()*500, x:(rnd()-0.5)*1.8, alt:450+rnd()*1100,
      kind: i%3===2 ? 'repair' : 'fuel', taken:false });
  for (let i=0;i<90;i++)
    features.push({ dist:i*260+rnd()*160, side: rnd()<0.5?-1:1, off:1.15+rnd()*2.3,
      kind: Math.floor(rnd()*4), s:0.7+rnd()*1.1, seed:rnd()*10 });
  return { gates, storms, birds, thermals, pickups, features,
           totalDist: 900 + n*950 + 1400 };
}

function startFlight(mode, contractIdx){
  const plane = AIRCRAFT[G.planeIdx];
  const contract = mode==='campaign' ? CONTRACTS[contractIdx] : null;
  G.mode = mode; G.contractIdx = contractIdx;
  G.biome = mode==='trial' ? BIOMES[contractIdx % 6] : BIOMES[contract ? contract.biome : contractIdx % 6];
  G.seed = 1000 + contractIdx*77 + (mode==='trial'?555:0) + Math.floor(Math.random()*40);
  const w = genWorld(G.seed, mode==='free' ? {gates:24, storm:1} : contract);
  Object.assign(G, w);
  G.x=0; G.alt=900; G.speed=125; G.bank=0; G.pitch=0; G.heading=contract? 40+contractIdx*25 : 90;
  G.dist=0; G.time=0; G.gateIdx=0; G.gatesHit=0; G.gatesMissed=0;
  G.score=0; G.combo=0; G.bestCombo=0; G.comboTimer=0; G.shake=0; G.flash=0;
  G.fuel = (plane.fuel + stats.fuelBonus) * G.fuelLoad;
  G.hull = plane.hull + stats.hullBonus;
  G.parts = {}; for (const p of PARTS) G.parts[p]=100;
  G.radio=[]; G.radioIdx=0; G.radioTimer=1.2;
  G.divertUsed=false; G.divertOffered=false; G.pushedStorm=false;
  G.thermalGain=0; G.inThermal=false; G.landing=false; G.paused=false;
  G.particles=[]; G.floaters=[]; G.trail=[]; G.result=null;
  recorder = [`Sortie start — ${plane.name}, ${G.biome.name}, fuel ${Math.round(G.fuel)}`];
  season.biomesFlown.add(G.biome.id); season.planesFlown.add(plane.id); persist();
  if (season.biomesFlown.size>=6) awardFeat('all_biomes');
  if (season.planesFlown.size>=4) awardFeat('all_planes');
  G.screen='flying';
  radioSay('Ledger Tower', contract ? `${contract.title}. ${contract.cargo} aboard. ${contract.gates} gates, then the strip.` :
    mode==='trial' ? 'Time Trial: 36 gates, six skies. Clock is running.' : 'Free flight. The sky is yours, pilot.');
}

// ---------- input ----------
const keys = {};
let clickRegions = [];
addEventListener('keydown', e=>{
  keys[e.key.toLowerCase()] = true;
  if (['arrowup','arrowdown','arrowleft','arrowright',' '].includes(e.key.toLowerCase())) e.preventDefault();
  audioInit();
  const k = e.key.toLowerCase();
  if (G.screen==='flying'){
    if (k==='c'){ G.camera = G.camera==='chase' ? 'cockpit' : 'chase'; toast(G.camera==='cockpit'?'Cockpit view':'Chase view'); }
    if (k==='p' || k==='escape') G.paused = !G.paused;
    if (k==='x' && G.divertOffered && !G.divertUsed) doDivert();
    if (k==='l' && G.mode==='free' && !G.landing) beginLanding();
  }
  if (G.screen==='title' && ['1','2','3','4'].includes(k)) G.planeIdx = +k-1;
});
addEventListener('keyup', e=>{ keys[e.key.toLowerCase()] = false; });
let mouse = {x:0,y:0,down:false};
cv.addEventListener('mousemove', e=>{
  const r = cv.getBoundingClientRect();
  mouse.x = (e.clientX-r.left)/r.width*W; mouse.y = (e.clientY-r.top)/r.height*H;
});
cv.addEventListener('mousedown', e=>{
  audioInit();
  const r = cv.getBoundingClientRect();
  const x = (e.clientX-r.left)/r.width*W, y = (e.clientY-r.top)/r.height*H;
  mouse.down = true;
  for (const c of clickRegions) if (x>=c.x && x<=c.x+c.w && y>=c.y && y<=c.y+c.h){ sfx.click(); c.fn(); return; }
});
addEventListener('mouseup', ()=> mouse.down=false);

// ---------- flight update ----------
function damage(amount, cause){
  if (amount<=0) return;
  G.hull -= amount; G.shake = Math.min(14, G.shake + amount*0.5); G.flash = 0.35;
  const part = PARTS[Math.floor(Math.random()*PARTS.length)];
  G.parts[part] = clamp(G.parts[part] - amount*1.6, 0, 100);
  recorder.push(`${cause}: hull -${Math.round(amount)}, ${part} at ${Math.round(G.parts[part])}%`);
  radioSay('Ledger Tower', `${cause}! ${part} is hurt — ${Math.round(G.parts[part])}%.`);
  sfx.hit();
  burst(W/2, H*0.55, '#ff9f43', 22);
  if (G.hull<=0) crash(cause);
}
function burst(x,y,color,n){
  for(let i=0;i<n;i++) G.particles.push({x,y,vx:(Math.random()-0.5)*420,vy:(Math.random()-0.5)*420,t:0.7,color,r:2+Math.random()*3});
}
function floater(x,y,text,color){ G.floaters.push({x,y,text,color,t:1.6}); }

function doDivert(){
  G.divertUsed = true; G.divertOffered = false;
  // Divert: skip remaining storm cells, lose time + score, keep the cargo safe.
  for (const s of G.storms) if (s.dist > G.dist) s.hit = true;
  G.time += 25; G.score = Math.max(0, G.score - 150);
  radioSay('Ledger Tower','Divert approved. Routing you around the front. +25s on the clock.');
  recorder.push('Diverted around storm front (+25s, -150 pts)');
  awardFeat('divert');
}
function beginLanding(){
  G.landing = true; G.runwayDist = G.dist + 1500;
  radioSay('Ledger Tower','Strip in sight. Line up centre, descend under 160 ft, keep her gentle.');
  recorder.push('Final approach started');
}

function updateFlight(dt){
  const plane = AIRCRAFT[G.planeIdx];
  const contract = G.mode==='campaign' ? CONTRACTS[G.contractIdx] : null;
  G.time += dt; G.windPhase += dt;
  const wind = (contract ? contract.wind : 0.2) * Math.sin(G.windPhase*0.35) * stats.windMul;

  // controls: arrows / WASD steer, Shift boost, Space brake
  const left = keys['arrowleft']||keys['a'], right = keys['arrowright']||keys['d'];
  const up = keys['arrowup']||keys['w'], down = keys['arrowdown']||keys['s'];
  const targetBank = (right?0.85:0) + (left?-0.85:0);
  const wingDrift = (G.parts['Left Wing']<45?0.22:0) - (G.parts['Right Wing']<45?0.22:0);
  G.bank = lerp(G.bank, targetBank + wingDrift, 1-Math.pow(0.0018,dt));
  const targetPitch = (up?0.75:0) + (down?-0.85:0);
  G.pitch = lerp(G.pitch, targetPitch, 1-Math.pow(0.0018,dt));

  const engineCap = G.parts['Engine']<40 ? 0.62 : 1;
  const coldLoss = (G.biome.id==='snow' && !stats.heat) ? 0.9 : 1;
  let targetSpeed = 128 * plane.speed * stats.speedMul * engineCap * coldLoss;
  if (keys['shift']) targetSpeed *= 1.45;
  if (keys[' ']) targetSpeed *= 0.62;
  targetSpeed -= G.pitch*38;                       // climb bleeds speed
  if (G.fuel<=0) targetSpeed = Math.min(targetSpeed, 72);
  G.speed = lerp(G.speed, targetSpeed, 1-Math.pow(0.02,dt));

  const turnRate = plane.turn * stats.turnMul * (G.parts['Tail']<40?0.7:1);
  G.x += (G.bank * 1.55 * turnRate + wind*0.55) * dt;
  G.x = clamp(G.x, -2.4, 2.4);
  G.heading = (G.heading + G.bank*26*turnRate*dt + 360) % 360;

  let climb = G.pitch * 620 * plane.climb * stats.climbMul;
  // thermals
  const wasThermal = G.inThermal; G.inThermal = false;
  for (const t of G.thermals){
    if (Math.abs(t.dist-G.dist)<260 && Math.abs(t.x-G.x)<t.r){
      G.inThermal = true; climb += 340; G.thermalGain += 340*dt;
    }
  }
  if (!wasThermal && G.inThermal){ radioSay('Ledger Tower','Thermal! Ride it up, save the fuel.'); }
  if (wasThermal && !G.inThermal){ if (G.thermalGain>300) awardFeat('thermal'); G.thermalGain=0; }
  G.alt += climb*dt;
  if (G.alt>2400){ G.alt=2400; }
  // ground scrape / crash
  if (G.alt<=60){
    if (G.landing && Math.abs(G.dist-G.runwayDist)<900 && Math.abs(G.x)<0.5){
      land();
      return;
    }
    if (G.alt<=25){
      if (stats.floats && G.biome.water && Math.abs(G.x)>1.6){ land(true); return; }
      crash('Terrain strike'); return;
    }
    G.alt = 60; damage(6*dt*8, 'Ground scrape');
  }

  const prevDist = G.dist;
  G.dist += G.speed * 2.6 * dt;                    // world units per second
  G.fuel -= dt * (keys['shift']?2.6:1.25) * stats.burnMul * (128/Math.max(G.speed,60));
  if (G.fuel<0) G.fuel=0;
  if (G.comboTimer>0){ G.comboTimer-=dt; if(G.comboTimer<=0) G.combo=0; }
  G.shake = Math.max(0, G.shake - dt*26);
  G.flash = Math.max(0, G.flash - dt);

  // radio script
  if (contract && G.radioIdx < contract.radio.length){
    G.radioTimer -= dt;
    if (G.radioTimer<=0){
      const line = contract.radio[G.radioIdx++];
      const [who, ...rest] = line.split(': ');
      if (G.parts['Radio']>25) radioSay(who, rest.join(': '));
      G.radioTimer = 14;
    }
  }
  for (const r of G.radio) r.t -= dt;
  G.radio = G.radio.filter(r=>r.t>0);

  // divert offer when a storm wall is ahead
  if (contract && contract.storm>0 && !G.divertUsed && !G.divertOffered){
    const ahead = G.storms.filter(s=>!s.hit && s.dist>G.dist && s.dist<G.dist+2600);
    if (ahead.length>=1){ G.divertOffered=true; radioSay('Ledger Tower','Storm wall ahead. Press X to DIVERT around it, or push through.'); }
  }

  // gates
  const gate = G.gates[G.gateIdx];
  if (gate && prevDist < gate.dist && G.dist >= gate.dist){
    const dx = Math.abs(G.x-gate.x), dalt = Math.abs(G.alt-gate.alt);
    const tol = gate.r * plane.gate * stats.gateMul;
    if (dx<tol && dalt<330*plane.gate*stats.gateMul){
      const centre = 1 - (dx/tol)*0.5 - (dalt/330)*0.3;
      G.combo++; G.bestCombo=Math.max(G.bestCombo,G.combo);
      G.comboTimer = 9*stats.comboMul;
      const pts = Math.round((100 + G.combo*25) * centre * stats.scoreMul);
      G.score += pts; G.gatesHit++; gate.hit=true;
      floater(W/2, H*0.34, `GATE ${G.gatesHit}  +${pts}${G.combo>1?'  COMBO x'+G.combo:''}`, '#ffe066');
      burst(W/2, H*0.42, '#ffe066', 26);
      sfx.gate(G.combo);
      recorder.push(`Gate ${G.gateIdx+1} clean (+${pts}, combo x${G.combo})`);
      awardFeat('first_gate');
      if (G.combo>=5) awardFeat('combo5');
      if (G.combo>=10) awardFeat('combo10');
    } else {
      G.gatesMissed++; gate.hit=false; G.combo=0;
      floater(W/2, H*0.34, 'GATE MISSED', '#ff8fa3'); sfx.miss();
      recorder.push(`Gate ${G.gateIdx+1} missed`);
      radioSay('Ledger Tower','Missed that gate. The Ledger notes it, kindly.');
    }
    G.gateIdx++;
    if (G.gateIdx>=G.gates.length && !G.landing) beginLanding();
  }
  // storms
  for (const s of G.storms){
    if (!s.hit && prevDist < s.dist && G.dist >= s.dist){
      s.hit = true;
      if (Math.abs(G.x-s.x)<s.r && Math.abs(G.alt-s.alt)<420){
        G.pushedStorm = true; awardFeat('push');
        damage(16*stats.stormMul, 'Squall cell');
      } else {
        G.score += 60; floater(W/2,H*0.3,'SQUALL DODGED +60','#a0e7e5');
        recorder.push('Squall cell dodged (+60)');
      }
    }
  }
  // birds
  for (const b of G.birds){
    if (!b.passed && prevDist < b.dist && G.dist >= b.dist){
      b.passed = true;
      if (Math.abs(G.x-b.x)<0.3 && Math.abs(G.alt-b.alt)<200) damage(9,'Bird strike');
      else awardFeat('bird');
    }
  }
  // pickups
  for (const p of G.pickups){
    if (!p.taken && Math.abs(p.dist-G.dist)<130 && Math.abs(G.x-p.x)<0.38 && Math.abs(G.alt-p.alt)<260){
      p.taken = true; sfx.pickup();
      if (p.kind==='fuel'){ G.fuel = Math.min(plane.fuel+stats.fuelBonus, G.fuel+34);
        floater(W/2,H*0.3,'+FUEL','#95d5b2'); recorder.push('Fuel can collected'); }
      else { G.hull = Math.min(plane.hull+stats.hullBonus, G.hull+22);
        for(const k in G.parts) G.parts[k]=clamp(G.parts[k]+14,0,100);
        floater(W/2,H*0.3,'+REPAIR','#95d5b2'); recorder.push('Repair kit collected'); }
      burst(W/2,H*0.45,'#95d5b2',18);
    }
  }
  // runway overshoot: go around once, then forced landing check
  if (G.landing && G.dist > G.runwayDist + 950){
    if (G.alt < 320 && Math.abs(G.x) < 0.85){ land(); return; }
    G.runwayDist = G.dist + 2400; G.time += 18;
    radioSay('Ledger Tower','Go around! Line up again, lower this time. +18s.');
    recorder.push('Go-around (+18s)');
  }
  // engine sound
  if (engineGain){ engineGain.gain.value = 0.028 + (keys['shift']?0.02:0);
    engineOsc.frequency.value = 55 + G.speed*0.55; }
  // particles / floaters / trail
  for (const p of G.particles){ p.x+=p.vx*dt; p.y+=p.vy*dt; p.vy+=300*dt; p.t-=dt; }
  G.particles = G.particles.filter(p=>p.t>0);
  for (const f of G.floaters){ f.y-=42*dt; f.t-=dt; }
  G.floaters = G.floaters.filter(f=>f.t>0);
  G.trail.push({x:G.x, alt:G.alt, t:1.2});
  if (G.trail.length>46) G.trail.shift();
  for (const t of G.trail) t.t-=dt;
}

function land(onWater=false){
  const plane = AIRCRAFT[G.planeIdx];
  const vspeed = Math.abs(G.pitch)*220 + Math.max(0, 110-G.speed);
  let hard = vspeed>150 || G.speed>205;
  if (hard && stats.gearBonus>0){ hard=false; recorder.push('Reinforced gear saved a hard landing'); }
  if (hard) damage(14,'Hard landing');
  if (G.screen!=='flying') return;      // damage may have crashed us
  if (vspeed<60) awardFeat('land_soft');
  if (G.speed>180) awardFeat('land_fast');
  if (G.fuel<8) awardFeat('fuel_low');
  if (G.hull<20) awardFeat('hull_low');
  finish(true, onWater ? 'Water landing' : 'Landed');
}
function crash(cause){
  if (stats.charm>0 && G.hull<=0){
    stats.charm--; G.hull = 26;
    radioSay('Ledger Tower','The Keeper\'s Charm holds! She\'s still flying — barely.');
    recorder.push('Keeper\'s Charm forgave a fatal hit');
    toast('★ Keeper\'s Charm used — hull restored to 26');
    return;
  }
  finish(false, cause);
}
function finish(won, how){
  if (engineGain) engineGain.gain.value = 0;
  const contract = G.mode==='campaign' ? CONTRACTS[G.contractIdx] : null;
  let reward = 0, stars = 0;
  if (won){
    const timeBonus = contract ? Math.max(0, Math.round((contract.par - G.time)*4)) : 0;
    const fuelBonus = Math.round(G.fuel*1.5), hullBonus = Math.round(G.hull);
    G.score += timeBonus + fuelBonus + hullBonus;
    if (contract){
      reward = Math.round(contract.reward * stats.rewardMul * (0.5 + 0.5*G.gatesHit/Math.max(1,G.gates.length)));
      season.credits += reward;
      season.unlocked = Math.max(season.unlocked, Math.min(12, G.contractIdx+2));
      stars = 1 + (G.gatesMissed===0?1:0) + (G.time<=contract.par?1:0);
      if (contract.storm>0) awardFeat('storm1');
      if (contract.n===12) awardFeat('typhoon');
      if (contract.n===7) awardFeat('night');
      if (season.unlocked>=12 && G.contractIdx===11) awardFeat('season');
    }
    if (G.mode==='trial'){
      awardFeat('trial');
      if (!season.bestTrial || G.time<season.bestTrial) season.bestTrial = Math.round(G.time);
    }
    if (G.gatesMissed===0 && G.gatesHit>0) awardFeat('perfect');
    if (season.credits>=2000) awardFeat('rich');
    sfx.land();
  }
  recorder.push(`${how} — score ${G.score}, gates ${G.gatesHit}/${G.gates.length}, time ${Math.round(G.time)}s`);
  G.result = { won, how, reward, stars };
  persist();
  G.screen = won ? 'debrief' : 'crashed';
}

// ---------- rendering helpers ----------
function rr(x,y,w,h,r){ ctx.beginPath(); ctx.roundRect(x,y,w,h,r); }
function panel(x,y,w,h,fill='rgba(10,24,38,0.82)',stroke='rgba(255,224,130,0.55)'){
  rr(x,y,w,h,10); ctx.fillStyle=fill; ctx.fill(); ctx.strokeStyle=stroke; ctx.lineWidth=1.5; ctx.stroke();
}
function text(str,x,y,size=18,color='#f4f1de',align='left',bold=false,font='Georgia'){
  ctx.fillStyle=color; ctx.font=`${bold?'bold ':''}${size}px ${font},serif`;
  ctx.textAlign=align; ctx.textBaseline='middle'; ctx.fillText(str,x,y);
}
function button(x,y,w,h,label,fn,opts={}){
  const hover = mouse.x>=x&&mouse.x<=x+w&&mouse.y>=y&&mouse.y<=y+h;
  rr(x,y,w,h,9);
  ctx.fillStyle = opts.disabled ? 'rgba(70,80,90,0.85)' : hover ? (opts.hot||'#e8b13a') : (opts.fill||'rgba(23,48,72,0.92)');
  ctx.fill(); ctx.strokeStyle=opts.disabled?'#5a6a76':'#ffe082'; ctx.lineWidth=1.6; ctx.stroke();
  text(label,x+w/2,y+h/2,opts.size||19,opts.disabled?'#9fb2bf':(hover&&!opts.fill?'#14213d':'#f7ead1'),'center',true);
  if(!opts.disabled) clickRegions.push({x,y,w,h,fn});
}

// Project world (lateral x, altitude, distance ahead) to screen.
function project(wx, walt, ahead){
  const scale = 620 / Math.max(ahead, 60);
  const horizon = H*0.46 + G.pitch*46;
  return {
    x: W/2 + (wx - G.x) * 300 * scale - G.bank*30*scale,
    y: horizon - (walt - G.alt) * 0.42 * scale + 120*scale,
    s: scale,
  };
}

function drawSky(biome, t){
  const g = ctx.createLinearGradient(0,0,0,H*0.62);
  g.addColorStop(0, biome.sky[0]); g.addColorStop(1, biome.sky[1]);
  ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
  // sun / moon
  const sx=W*0.78, sy=H*0.16;
  const sg=ctx.createRadialGradient(sx,sy,8,sx,sy,120);
  sg.addColorStop(0,biome.sun); sg.addColorStop(0.25,biome.sun+'cc'); sg.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=sg; ctx.beginPath(); ctx.arc(sx,sy,120,0,7); ctx.fill();
  ctx.fillStyle=biome.sun; ctx.beginPath(); ctx.arc(sx,sy,biome.id==='night'?26:34,0,7); ctx.fill();
  if (biome.id==='night'){
    const rnd=mulberry(42);
    ctx.fillStyle='rgba(255,255,255,0.9)';
    for(let i=0;i<130;i++){ const x=rnd()*W,y=rnd()*H*0.45; ctx.globalAlpha=0.35+rnd()*0.65; ctx.fillRect(x,y,2,2); }
    ctx.globalAlpha=1;
  }
  // clouds (parallax, seeded, drifting with distance)
  for(let i=0;i<14;i++){
    const rnd=mulberry(700+i);
    const cx=((rnd()*1600 - (G.dist*0.012*(1+i%3)) + t*4) % 1500 + 1500)%1500 - 110;
    const cy=40+rnd()*210, s=0.6+rnd()*1.3;
    ctx.fillStyle= biome.id==='night' ? 'rgba(60,72,110,0.75)' : 'rgba(255,255,255,0.82)';
    for(const [ox,oy,r] of [[0,0,34],[30,6,26],[-32,8,24],[8,-12,24]]){
      ctx.beginPath(); ctx.ellipse(cx+ox*s,cy+oy*s,r*s,r*0.55*s,0,0,7); ctx.fill();
    }
  }
}

function drawTerrain(biome){
  const horizon = H*0.46 + G.pitch*46;
  // distant mountain ranges (two parallax layers)
  for (const [layer,par,col,amp] of [[0,0.010,biome.hill2,120],[1,0.022,biome.hill,82]]){
    ctx.fillStyle=col; ctx.beginPath(); ctx.moveTo(0,horizon+4);
    for(let x=0;x<=W;x+=32){
      const n = Math.sin((x+G.dist*par)*0.008+layer*7)*0.6 + Math.sin((x+G.dist*par)*0.021+layer*3)*0.4;
      ctx.lineTo(x, horizon - amp*(0.55+0.45*n) - layer*6);
    }
    ctx.lineTo(W,horizon+4); ctx.closePath(); ctx.fill();
    if (biome.id==='snow'||biome.id==='fjord'){
      ctx.fillStyle='rgba(255,255,255,0.75)';
      for(let x=16;x<W;x+=96){
        const n = Math.sin((x+G.dist*par)*0.008+layer*7)*0.6 + Math.sin((x+G.dist*par)*0.021+layer*3)*0.4;
        const y=horizon-amp*(0.55+0.45*n)-layer*6;
        ctx.beginPath(); ctx.moveTo(x-15,y+16); ctx.lineTo(x,y); ctx.lineTo(x+15,y+16); ctx.closePath(); ctx.fill();
      }
    }
  }
  // ground strips rushing toward viewer
  const segLen=300, nSeg=26;
  const baseSeg=Math.floor(G.dist/segLen);
  for(let i=nSeg;i>=0;i--){
    const seg=baseSeg+i, ahead=(seg*segLen)-G.dist;
    if (ahead<-segLen) continue;
    const pNear=project(0,0,Math.max(ahead,30)), pFar=project(0,0,ahead+segLen);
    const yNear=Math.max(pNear.y,horizon), yFar=Math.max(pFar.y,horizon);
    if (yNear<=horizon+1) continue;
    const rnd=mulberry(seg*131+7);
    const bend=Math.sin(seg*0.35)*0.55;                    // river / road curve
    // land
    ctx.fillStyle= seg%2? biome.ground : biome.ground2;
    ctx.fillRect(0,yFar,W,yNear-yFar+2);
    // water / river ribbon
    const riverXNear=W/2+(bend-G.x)*300*pNear.s, riverXFar=W/2+(Math.sin((seg+1)*0.35)*0.55-G.x)*300*pFar.s;
    const rwNear=210*pNear.s*(biome.id==='coast'?2.2:1), rwFar=210*pFar.s*(biome.id==='coast'?2.2:1);
    ctx.fillStyle=biome.water;
    ctx.beginPath();
    ctx.moveTo(riverXFar-rwFar,yFar); ctx.lineTo(riverXFar+rwFar,yFar);
    ctx.lineTo(riverXNear+rwNear,yNear); ctx.lineTo(riverXNear-rwNear,yNear);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.20)';
    ctx.fillRect(riverXFar-rwFar*0.3,yFar,Math.max(1,rwFar*0.14),yNear-yFar);
    // field patches / city blocks / dunes sparkle
    for(let k=0;k<3;k++){
      const fx=rnd()*W, fw=(40+rnd()*150)*pNear.s;
      ctx.fillStyle= biome.id==='night' ? 'rgba(255,209,102,0.5)' :
                     biome.id==='desert' ? 'rgba(255,240,200,0.35)' : 'rgba(255,255,255,0.10)';
      if (fw>2) ctx.fillRect(fx,yFar,fw,Math.max(1,(yNear-yFar)*0.7));
    }
  }
  // side features: trees, mesas, icebergs, temples, city towers, lighthouse
  const feats=[...G.features].filter(f=>f.dist>G.dist-200&&f.dist<G.dist+5200)
    .sort((a,b)=>b.dist-a.dist);
  for(const f of feats){
    const ahead=f.dist-G.dist; if(ahead<40) continue;
    const p=project(f.side*f.off, 0, ahead);
    if(p.x<-160||p.x>W+160) continue;
    drawFeature(biome,f,p);
  }
  // hero landmark per biome, recurring
  const heroDist = Math.ceil((G.dist+800)/4200)*4200;
  const hp = project(2.6, 0, heroDist-G.dist);
  if (hp.x<W+200) drawLandmark(biome, hp);
}

function drawFeature(biome,f,p){
  const s=p.s*f.s;
  ctx.save(); ctx.translate(p.x,p.y);
  if (biome.id==='night'){
    const hgt=150*s, wid=44*s;
    ctx.fillStyle='#1c2447'; ctx.fillRect(-wid/2,-hgt,wid,hgt);
    ctx.fillStyle='#ffd166';
    const rnd=mulberry(Math.floor(f.seed*100));
    for(let r=0;r<6;r++) for(let c=0;c<3;c++) if(rnd()>0.45)
      ctx.fillRect(-wid/2+6*s+c*13*s,-hgt+10*s+r*22*s,6*s,8*s);
  } else if (biome.id==='desert'){
    ctx.fillStyle=f.kind%2?'#b5651d':'#c97b3f';
    ctx.beginPath(); ctx.moveTo(-70*s,0); ctx.lineTo(-44*s,-64*s); ctx.lineTo(44*s,-64*s); ctx.lineTo(70*s,0); ctx.closePath(); ctx.fill();
    ctx.fillStyle='rgba(255,230,180,0.5)'; ctx.fillRect(-44*s,-64*s,88*s,8*s);
  } else if (biome.id==='snow'){
    ctx.fillStyle='#dceef7';
    ctx.beginPath(); ctx.moveTo(-52*s,0); ctx.lineTo(-18*s,-78*s); ctx.lineTo(22*s,-58*s); ctx.lineTo(54*s,0); ctx.closePath(); ctx.fill();
    ctx.fillStyle='rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.moveTo(-18*s,-78*s); ctx.lineTo(2*s,-40*s); ctx.lineTo(-34*s,-34*s); ctx.closePath(); ctx.fill();
  } else {
    // pine / palm trees
    ctx.fillStyle='#5b4232'; ctx.fillRect(-3*s,-26*s,6*s,26*s);
    ctx.fillStyle= biome.id==='jungle' ? '#1f7a4d' : '#2f6b4f';
    for(let i=0;i<3;i++){
      const wdt=(46-i*11)*s, y0=(-24-i*26)*s;
      ctx.beginPath(); ctx.moveTo(-wdt/2,y0); ctx.lineTo(0,y0-40*s); ctx.lineTo(wdt/2,y0); ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}
function drawLandmark(biome,p){
  const s=p.s; ctx.save(); ctx.translate(p.x,p.y);
  if (biome.feature==='lighthouse'){
    ctx.fillStyle='#f4f1de'; ctx.fillRect(-16*s,-190*s,32*s,190*s);
    ctx.fillStyle='#c0392b';
    for(let i=0;i<3;i++) ctx.fillRect(-16*s,(-170+i*58)*s,32*s,26*s);
    ctx.fillStyle='#223'; ctx.fillRect(-20*s,-214*s,40*s,26*s);
    const lg=ctx.createRadialGradient(0,-200*s,2,0,-200*s,150*s);
    lg.addColorStop(0,'rgba(255,240,170,0.95)'); lg.addColorStop(1,'rgba(255,240,170,0)');
    ctx.fillStyle=lg; ctx.beginPath(); ctx.arc(0,-200*s,150*s,0,7); ctx.fill();
  } else if (biome.feature==='waterfall'){
    ctx.fillStyle='#5a7d6a'; ctx.fillRect(-70*s,-230*s,140*s,230*s);
    ctx.fillStyle='rgba(220,245,255,0.9)'; ctx.fillRect(-16*s,-230*s,32*s,230*s);
    ctx.fillStyle='rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(0,-6*s,58*s,16*s,0,0,7); ctx.fill();
  } else if (biome.feature==='temple'){
    ctx.fillStyle='#8a7a5c';
    for(let i=0;i<4;i++) ctx.fillRect((-80+i*18)*s,(-34-i*36)*s,(160-i*36)*s,36*s);
    ctx.fillStyle='#6e5f45'; ctx.fillRect(-14*s,-196*s,28*s,44*s);
    ctx.fillStyle='#e8b13a'; ctx.beginPath(); ctx.arc(0,-206*s,11*s,0,7); ctx.fill();
  } else if (biome.feature==='city'){
    ctx.fillStyle='#141b38'; ctx.fillRect(-34*s,-300*s,68*s,300*s);
    ctx.fillStyle='#ffd166';
    const rnd=mulberry(9);
    for(let r=0;r<12;r++) for(let c=0;c<4;c++) if(rnd()>0.4)
      ctx.fillRect(-26*s+c*15*s,-288*s+r*23*s,7*s,10*s);
    ctx.fillStyle='#ff5d5d'; ctx.beginPath(); ctx.arc(0,-312*s,6*s,0,7); ctx.fill();
  } else if (biome.feature==='mesa'){
    ctx.fillStyle='#a85f2e';
    ctx.beginPath(); ctx.moveTo(-130*s,0); ctx.lineTo(-84*s,-150*s); ctx.lineTo(84*s,-150*s); ctx.lineTo(130*s,0); ctx.closePath(); ctx.fill();
    ctx.fillStyle='rgba(255,220,170,0.6)'; ctx.fillRect(-84*s,-150*s,168*s,12*s);
  } else { // iceberg
    ctx.fillStyle='#eaf6fc';
    ctx.beginPath(); ctx.moveTo(-120*s,0); ctx.lineTo(-50*s,-170*s); ctx.lineTo(30*s,-120*s); ctx.lineTo(120*s,0); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawGate(g, idx, t){
  const ahead=g.dist-G.dist; if(ahead<30||ahead>5200) return;
  const p=project(g.x,g.alt,ahead);
  const r=118*p.s*(g.r/0.42);
  const isNext = idx===G.gateIdx;
  const col = g.hit===true ? '#95d5b2' : g.hit===false ? '#8d99ae' : isNext ? '#ffe066' : '#a0e7e5';
  ctx.save(); ctx.translate(p.x,p.y);
  if (isNext){
    const pulse=1+Math.sin(t*5)*0.05;
    ctx.strokeStyle='rgba(255,224,102,0.35)'; ctx.lineWidth=16*p.s;
    ctx.beginPath(); ctx.arc(0,0,r*1.22*pulse,0,7); ctx.stroke();
    // guide chevrons
    ctx.fillStyle='#ffe066';
    for(const a of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
      ctx.save(); ctx.rotate(a); ctx.translate(0,-r*1.45);
      ctx.beginPath(); ctx.moveTo(-10*p.s,0); ctx.lineTo(0,14*p.s); ctx.lineTo(10*p.s,0); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  ctx.strokeStyle=col; ctx.lineWidth=Math.max(2,11*p.s);
  ctx.beginPath(); ctx.arc(0,0,r,0,7); ctx.stroke();
  ctx.strokeStyle='rgba(20,33,61,0.65)'; ctx.lineWidth=Math.max(1,3*p.s);
  ctx.beginPath(); ctx.arc(0,0,r+7*p.s,0,7); ctx.stroke();
  // ring segments (checkered)
  for(let i=0;i<12;i++){
    if(i%2) continue;
    ctx.strokeStyle= isNext? '#14213d' : 'rgba(20,33,61,0.5)';
    ctx.lineWidth=Math.max(2,11*p.s);
    ctx.beginPath(); ctx.arc(0,0,r,i*Math.PI/6,(i+1)*Math.PI/6); ctx.stroke();
  }
  if (r>16) text(String(idx+1),0,0,Math.min(30,r*0.42),col,'center',true);
  ctx.restore();
}

function drawStorm(s,t){
  const ahead=s.dist-G.dist; if(ahead<40||ahead>5200||s.hit&&ahead<0) return;
  const p=project(s.x,s.alt,ahead), r=210*p.s;
  ctx.save(); ctx.translate(p.x,p.y);
  ctx.fillStyle='rgba(38,48,72,0.88)';
  for(const [ox,oy,rr2] of [[0,0,1],[-0.7,0.15,0.72],[0.7,0.12,0.78],[0,-0.42,0.7]]){
    ctx.beginPath(); ctx.ellipse(ox*r,oy*r,rr2*r,rr2*r*0.58,0,0,7); ctx.fill();
  }
  ctx.fillStyle='rgba(90,110,150,0.8)';
  ctx.beginPath(); ctx.ellipse(-r*0.2,-r*0.34,r*0.55,r*0.3,0,0,7); ctx.fill();
  // rain
  ctx.strokeStyle='rgba(160,200,255,0.55)'; ctx.lineWidth=Math.max(1,2*p.s);
  const rnd=mulberry(Math.floor(s.dist));
  for(let i=0;i<16;i++){
    const rx=(rnd()-0.5)*1.7*r, ry=r*0.3+rnd()*r*0.9+((t*260+i*37)%(r*0.7));
    ctx.beginPath(); ctx.moveTo(rx,ry); ctx.lineTo(rx-7*p.s,ry+20*p.s); ctx.stroke();
  }
  // lightning flicker
  if (Math.sin(t*7+s.dist)>0.86){
    ctx.strokeStyle='#ffe066'; ctx.lineWidth=Math.max(2,4*p.s);
    ctx.beginPath(); let lx=0,ly=r*0.2; ctx.moveTo(lx,ly);
    for(let i=0;i<4;i++){ lx+=(rnd()-0.5)*r*0.4; ly+=r*0.32; ctx.lineTo(lx,ly); }
    ctx.stroke();
  }
  if (r>26) text('SQUALL',0,-r*0.75,Math.min(20,r*0.16),'#ffd6dd','center',true);
  ctx.restore();
}

function drawBirds(b,t){
  const ahead=b.dist-G.dist; if(ahead<40||ahead>4200) return;
  const p=project(b.x+Math.sin(t*0.9+b.seed)*0.14,b.alt,ahead);
  ctx.strokeStyle='rgba(20,33,61,0.85)'; ctx.lineWidth=Math.max(1.4,3*p.s); ctx.lineCap='round';
  for(let i=0;i<7;i++){
    const ox=(i%4-1.5)*44*p.s, oy=(Math.floor(i/4))*30*p.s + Math.sin(t*6+i)*4*p.s;
    const flap=Math.sin(t*11+i*1.3)*10*p.s, wdt=17*p.s;
    ctx.beginPath();
    ctx.moveTo(p.x+ox-wdt,p.y+oy-flap); ctx.quadraticCurveTo(p.x+ox,p.y+oy+5*p.s,p.x+ox+wdt,p.y+oy-flap);
    ctx.stroke();
  }
}
function drawThermal(th,t){
  const ahead=th.dist-G.dist; if(ahead<40||ahead>4200) return;
  const p=project(th.x,700,ahead);
  ctx.save(); ctx.translate(p.x,p.y);
  for(let i=0;i<3;i++){
    const yy=((t*90+i*70)%210)-105;
    ctx.strokeStyle=`rgba(255,183,71,${0.75-i*0.18})`; ctx.lineWidth=Math.max(2,5*p.s);
    ctx.beginPath(); ctx.ellipse(0,yy*p.s,64*p.s,15*p.s,0,0,7); ctx.stroke();
  }
  if(p.s>0.16) text('THERMAL',0,-128*p.s,15,'#ffb347','center',true);
  ctx.restore();
}
function drawPickup(pk,t){
  if(pk.taken) return;
  const ahead=pk.dist-G.dist; if(ahead<40||ahead>4200) return;
  const p=project(pk.x,pk.alt+Math.sin(t*3+pk.dist)*24,ahead);
  const s=p.s; ctx.save(); ctx.translate(p.x,p.y);
  ctx.fillStyle= pk.kind==='fuel' ? '#e63946' : '#2a9d8f';
  rr(-20*s,-24*s,40*s,48*s,6*s); ctx.fill();
  ctx.strokeStyle='#f4f1de'; ctx.lineWidth=3*s; ctx.stroke();
  text(pk.kind==='fuel'?'FUEL':'FIX',0,0,Math.max(9,15*s),'#fff','center',true);
  ctx.restore();
}
function drawRunway(t){
  if(!G.landing) return;
  const ahead=G.runwayDist-G.dist;
  for(let i=0;i<7;i++){
    const a=ahead-700+i*230; if(a<40) continue;
    const p1=project(-0.42,0,a), p2=project(0.42,0,a), p3=project(0.42,0,a+230), p4=project(-0.42,0,a+230);
    ctx.fillStyle= i%2? '#3a4152':'#454e63';
    ctx.beginPath(); ctx.moveTo(p1.x,p1.y); ctx.lineTo(p2.x,p2.y); ctx.lineTo(p3.x,p3.y); ctx.lineTo(p4.x,p4.y); ctx.closePath(); ctx.fill();
    // centreline
    const c1=project(0,0,a+40), c2=project(0,0,a+150);
    ctx.strokeStyle='#f4f1de'; ctx.lineWidth=Math.max(1,7*c1.s);
    ctx.beginPath(); ctx.moveTo(c1.x,c1.y); ctx.lineTo(c2.x,c2.y); ctx.stroke();
    // edge lights
    for(const ex of [-0.46,0.46]){
      const e=project(ex,0,a);
      ctx.fillStyle= Math.sin(t*6+i)>0 ? '#ffe066':'#ffb347';
      ctx.beginPath(); ctx.arc(e.x,e.y,Math.max(2,6*e.s),0,7); ctx.fill();
    }
  }
  const p=project(0,120,Math.max(ahead,80));
  text('▼ LANDING STRIP ▼',p.x,p.y-90*p.s,Math.max(14,26*p.s),'#ffe066','center',true);
}

function drawPlane(t){
  const plane=AIRCRAFT[G.planeIdx];
  const cx=W/2 + G.bank*36, cy=H*0.56 - G.pitch*30 + Math.sin(t*7)*2.2;
  ctx.save(); ctx.translate(cx,cy); ctx.rotate(G.bank*0.55);
  const s=1.18;
  ctx.scale(s,s);
  // shadow of wings / tail first
  ctx.fillStyle=plane.accent;
  ctx.beginPath(); ctx.moveTo(-16,-6); ctx.lineTo(-118,16); ctx.lineTo(-124,30); ctx.lineTo(-14,20); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(16,-6); ctx.lineTo(118,16); ctx.lineTo(124,30); ctx.lineTo(14,20); ctx.closePath(); ctx.fill();
  // wing stripes + nav lights
  ctx.fillStyle=plane.color;
  ctx.fillRect(-118,14,34,7); ctx.fillRect(84,14,34,7);
  ctx.fillStyle='#ff5d5d'; ctx.beginPath(); ctx.arc(-122,24,5,0,7); ctx.fill();
  ctx.fillStyle='#5dff8f'; ctx.beginPath(); ctx.arc(122,24,5,0,7); ctx.fill();
  // tail
  ctx.fillStyle=plane.accent;
  ctx.beginPath(); ctx.moveTo(-8,52); ctx.lineTo(-52,78); ctx.lineTo(-50,88); ctx.lineTo(-6,68); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(8,52); ctx.lineTo(52,78); ctx.lineTo(50,88); ctx.lineTo(6,68); ctx.closePath(); ctx.fill();
  ctx.fillStyle=plane.color;
  ctx.beginPath(); ctx.moveTo(-5,40); ctx.lineTo(0,86); ctx.lineTo(5,40); ctx.closePath(); ctx.fill();
  // fuselage
  const fg=ctx.createLinearGradient(-24,0,24,0);
  fg.addColorStop(0,plane.accent); fg.addColorStop(0.5,plane.color); fg.addColorStop(1,plane.accent);
  ctx.fillStyle=fg;
  ctx.beginPath(); ctx.ellipse(0,16,25,66,0,0,7); ctx.fill();
  // cockpit glass
  ctx.fillStyle='rgba(140,220,255,0.92)';
  ctx.beginPath(); ctx.ellipse(0,-16,15,24,0,0,7); ctx.fill();
  ctx.fillStyle='rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.ellipse(-5,-24,5,11,-0.4,0,7); ctx.fill();
  // cargo crate / mail sack behind cockpit
  ctx.fillStyle='#8a5a33'; rr(-14,16,28,26,4); ctx.fill();
  ctx.strokeStyle='#5b3a1e'; ctx.lineWidth=2; ctx.stroke();
  text('✉',0,29,17,'#f7ead1','center',true);
  // prop blur at nose
  ctx.strokeStyle='rgba(30,30,40,0.35)'; ctx.lineWidth=7;
  ctx.beginPath(); ctx.ellipse(0,-52,58,9,0,0,7); ctx.stroke();
  ctx.fillStyle='#222'; ctx.beginPath(); ctx.arc(0,-52,8,0,7); ctx.fill();
  // gear: wheels / floats / skis
  ctx.strokeStyle='#2b2b33'; ctx.lineWidth=5;
  if (plane.gear==='floats'){
    ctx.fillStyle=plane.accent;
    for(const gx of [-34,34]){ rr(gx-9,42,18,58,9); ctx.fill(); }
  } else if (plane.gear==='skis'){
    ctx.fillStyle='#7a4a21';
    for(const gx of [-36,36]){ rr(gx-7,58,14,54,7); ctx.fill(); }
  } else {
    ctx.fillStyle='#1c1c22';
    for(const gx of [-36,36]){ ctx.beginPath(); ctx.ellipse(gx,58,10,16,0,0,7); ctx.fill(); }
  }
  ctx.restore();
  // wingtip trails
  ctx.strokeStyle='rgba(255,255,255,0.4)'; ctx.lineWidth=3;
  for(const side of [-1,1]){
    ctx.beginPath();
    for(let i=0;i<G.trail.length;i++){
      const tr=G.trail[i];
      const x=W/2+(tr.x-G.x)*260+side*140, y=H*0.56+(G.alt-tr.alt)*0.10+i*2.6;
      i?ctx.lineTo(x,y):ctx.moveTo(x,y);
    }
    ctx.stroke();
  }
}

function drawCockpit(t){
  const plane=AIRCRAFT[G.planeIdx];
  // nose + prop
  ctx.fillStyle=plane.color;
  ctx.beginPath(); ctx.moveTo(W/2-150,H); ctx.lineTo(W/2-52,H*0.66); ctx.lineTo(W/2+52,H*0.66); ctx.lineTo(W/2+150,H); ctx.closePath(); ctx.fill();
  ctx.fillStyle=plane.accent; ctx.fillRect(W/2-52,H*0.66,104,14);
  ctx.strokeStyle='rgba(25,25,35,0.4)'; ctx.lineWidth=10;
  ctx.beginPath(); ctx.ellipse(W/2,H*0.64,240,20,0,0,7); ctx.stroke();
  // dashboard
  const dy=H-196;
  ctx.fillStyle='#17263a'; ctx.beginPath();
  ctx.moveTo(60,H); ctx.lineTo(120,dy+34); ctx.quadraticCurveTo(W/2,dy-38,W-120,dy+34); ctx.lineTo(W-60,H); ctx.closePath(); ctx.fill();
  ctx.strokeStyle='#e8b13a'; ctx.lineWidth=3; ctx.stroke();
  // gauges: horizon, speed, alt, fuel, hull, compass
  gauge(W/2-330,dy+74,54,'HORIZON',()=>drawHorizonBall(W/2-330,dy+74,46));
  gauge(W/2-170,dy+74,54,'KNOTS',()=>needle(W/2-170,dy+74,46,G.speed/260,Math.round(G.speed)));
  gauge(W/2,dy+66,62,'ALT FT',()=>needle(W/2,dy+66,54,G.alt/2400,Math.round(G.alt)));
  gauge(W/2+170,dy+74,54,'FUEL',()=>needle(W/2+170,dy+74,46,G.fuel/(plane.fuel+stats.fuelBonus),Math.round(G.fuel)));
  gauge(W/2+330,dy+74,54,'HULL',()=>needle(W/2+330,dy+74,46,G.hull/(plane.hull+stats.hullBonus),Math.round(G.hull)));
  // yoke
  ctx.save(); ctx.translate(W/2,dy+150); ctx.rotate(G.bank*0.6);
  ctx.strokeStyle='#0d1622'; ctx.lineWidth=13; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(-86,0); ctx.quadraticCurveTo(0,34,86,0); ctx.stroke();
  ctx.restore();
  // windshield frame
  ctx.strokeStyle='rgba(16,28,44,0.9)'; ctx.lineWidth=22;
  ctx.beginPath(); ctx.moveTo(30,H); ctx.lineTo(150,90); ctx.moveTo(W-30,H); ctx.lineTo(W-150,90); ctx.stroke();
  ctx.lineWidth=14; ctx.beginPath(); ctx.moveTo(150,90); ctx.quadraticCurveTo(W/2,26,W-150,90); ctx.stroke();
}
function gauge(x,y,r,label,inner){
  ctx.fillStyle='#0d1b2c'; ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.fill();
  ctx.strokeStyle='#c9a44a'; ctx.lineWidth=3; ctx.stroke();
  inner();
  text(label,x,y+r-13,12,'#c9d6e3','center',true);
}
function needle(x,y,r,frac,val){
  for(let i=0;i<=10;i++){
    const a=Math.PI*0.75+i*(Math.PI*1.5/10);
    ctx.strokeStyle='#8fb3d9'; ctx.lineWidth=2;
    ctx.beginPath();
    ctx.moveTo(x+Math.cos(a)*(r-8),y+Math.sin(a)*(r-8));
    ctx.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r); ctx.stroke();
  }
  const a=Math.PI*0.75+clamp(frac,0,1)*Math.PI*1.5;
  ctx.strokeStyle= frac<0.18 ? '#ff5d5d' : '#ffe066'; ctx.lineWidth=4; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x+Math.cos(a)*(r-12),y+Math.sin(a)*(r-12)); ctx.stroke();
  ctx.fillStyle='#f4f1de'; ctx.beginPath(); ctx.arc(x,y,5,0,7); ctx.fill();
  text(String(val),x,y+r*0.52,17,'#f4f1de','center',true);
}
function drawHorizonBall(x,y,r){
  ctx.save(); ctx.beginPath(); ctx.arc(x,y,r,0,7); ctx.clip();
  ctx.translate(x,y); ctx.rotate(-G.bank*0.55);
  ctx.fillStyle='#5aa9e6'; ctx.fillRect(-r*1.6,-r*1.6+G.pitch*22,r*3.2,r*1.6);
  ctx.fillStyle='#8a5a33'; ctx.fillRect(-r*1.6,G.pitch*22,r*3.2,r*1.6);
  ctx.strokeStyle='#fff'; ctx.lineWidth=2;
  ctx.beginPath(); ctx.moveTo(-r,G.pitch*22); ctx.lineTo(r,G.pitch*22); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle='#ffe066'; ctx.lineWidth=3;
  ctx.beginPath(); ctx.moveTo(x-26,y); ctx.lineTo(x-8,y); ctx.lineTo(x,y+7); ctx.lineTo(x+8,y); ctx.lineTo(x+26,y); ctx.stroke();
}

// ---------- HUD ----------
function drawHUD(t){
  const plane=AIRCRAFT[G.planeIdx];
  const contract=G.mode==='campaign'?CONTRACTS[G.contractIdx]:null;
  // compass tape
  panel(W/2-230,12,460,44);
  for(let d=-60;d<=60;d+=10){
    const hdg=((Math.round(G.heading/10)*10+d)%360+360)%360;
    const x=W/2+d*3.4-((G.heading%10)*3.4);
    ctx.strokeStyle='#8fb3d9'; ctx.lineWidth=2;
    ctx.beginPath(); ctx.moveTo(x,42); ctx.lineTo(x,50); ctx.stroke();
    if(d%30===0) text(hdg===0?'N':hdg===90?'E':hdg===180?'S':hdg===270?'W':String(hdg),x,30,15,'#dbe9f5','center',true);
  }
  ctx.fillStyle='#ffe066';
  ctx.beginPath(); ctx.moveTo(W/2-8,14); ctx.lineTo(W/2+8,14); ctx.lineTo(W/2,26); ctx.closePath(); ctx.fill();
  text(`${String(Math.round(G.heading)).padStart(3,'0')}°`,W/2,68,16,'#ffe066','center',true);

  // speed tape (left) + altitude tape (right)
  tape(16,H/2-150,86,300,'KNOTS',G.speed,0,280,20,'#a0e7e5');
  tape(W-102,H/2-150,86,300,'ALT FT',G.alt,0,2400,200,'#ffe066');
  // vertical speed + wind
  panel(16,H/2+162,86,58);
  text('CLIMB',59,H/2+178,12,'#8fb3d9','center',true);
  text(`${G.pitch>=0?'+':''}${Math.round(G.pitch*620)}`,59,H/2+202,19,G.pitch>=0?'#95d5b2':'#ff8fa3','center',true);
  const wind=(contract?contract.wind:0.2)*Math.sin(G.windPhase*0.35);
  panel(W-102,H/2+162,86,58);
  text('WIND',W-59,H/2+178,12,'#8fb3d9','center',true);
  text(`${wind>=0?'→':'←'} ${Math.abs(Math.round(wind*60))}kt`,W-59,H/2+202,18,'#dbe9f5','center',true);

  // top-left: contract card
  panel(14,12,300,104);
  text(contract?`CONTRACT ${contract.n}/12 — ${contract.title.replace(/^SQUALL FRONT [IV]+ — /,'').replace(/^TYPHOON LEDGER — /,'')}`:G.mode==='trial'?'TIME TRIAL — 36 GATES':'FREE FLIGHT',28,34,16,'#ffe066','left',true);
  text(`${G.biome.name} · ${plane.name}`,28,58,14,'#dbe9f5');
  text(`Cargo: ${contract?contract.cargo:'—'}   Par ${contract?contract.par+'s':'—'}`,28,80,14,'#a9c3d9');
  text(`⏱ ${G.time.toFixed(1)}s    ★ ${G.score}`,28,102,17,'#f4f1de','left',true);

  // top-right: gates + combo
  panel(W-314,12,300,104);
  text(`GATES ${G.gatesHit}/${G.gates.length}   MISSED ${G.gatesMissed}`,W-28,34,17,'#ffe066','right',true);
  // gate pips
  const pipW=Math.min(18,258/Math.max(1,G.gates.length));
  G.gates.forEach((g,i)=>{
    ctx.fillStyle= g.hit===true?'#95d5b2':g.hit===false?'#e63946':i===G.gateIdx?'#ffe066':'rgba(180,205,230,0.4)';
    ctx.beginPath(); ctx.arc(W-290+i*pipW+pipW/2,60,Math.min(7,pipW*0.36),0,7); ctx.fill();
  });
  text(G.combo>1?`COMBO x${G.combo}`:'— combo —',W-28,88,19,G.combo>1?'#ffb347':'#7d95ad','right',true);
  if(G.combo>0){ ctx.fillStyle='#ffb347'; ctx.fillRect(W-168,100,140*clamp(G.comboTimer/(9*stats.comboMul),0,1),5); }

  // bottom-left: fuel / hull / parts
  panel(14,H-150,300,136);
  bar(28,H-126,272,17,'FUEL',G.fuel/(plane.fuel+stats.fuelBonus),Math.round(G.fuel),'#e8b13a');
  bar(28,H-98,272,17,'HULL',G.hull/(plane.hull+stats.hullBonus),Math.round(G.hull),'#95d5b2');
  PARTS.forEach((p,i)=>{
    const x=28+(i%3)*94, y=H-62+Math.floor(i/3)*26;
    const v=G.parts[p];
    ctx.fillStyle= v>65?'#95d5b2':v>35?'#ffb347':'#ff5d5d';
    ctx.beginPath(); ctx.arc(x+6,y,5,0,7); ctx.fill();
    text(`${p.replace('Landing ','').replace('Left ','L ').replace('Right ','R ')} ${Math.round(v)}`,x+16,y,12,'#dbe9f5');
  });

  // minimap (bottom-right): route, gates, storms, plane
  panel(W-314,H-150,300,136);
  text('ROUTE MAP'+(stats.radar?' · STORM RADAR':''),W-300,H-130,13,'#8fb3d9','left',true);
  const mx=W-292,my=H-112,mw=256,mh=82;
  ctx.strokeStyle='rgba(140,180,220,0.35)'; ctx.strokeRect(mx,my,mw,mh);
  const total=G.totalDist||9000;
  const mapX=d=>mx+clamp(d/total,0,1)*mw;
  const mapY=a=>my+mh-clamp(a/2000,0,1)*mh;
  ctx.strokeStyle='rgba(255,224,102,0.6)'; ctx.lineWidth=2; ctx.beginPath();
  G.gates.forEach((g,i)=>{ const x=mapX(g.dist),y=mapY(g.alt); i?ctx.lineTo(x,y):ctx.moveTo(x,y); });
  ctx.stroke();
  G.gates.forEach((g,i)=>{
    ctx.fillStyle=g.hit===true?'#95d5b2':g.hit===false?'#e63946':i===G.gateIdx?'#ffe066':'#a0e7e5';
    ctx.beginPath(); ctx.arc(mapX(g.dist),mapY(g.alt),i===G.gateIdx?5:3.4,0,7); ctx.fill();
  });
  for(const s of G.storms){
    if(s.hit) continue;
    if(!stats.radar && s.dist-G.dist>3200) continue;
    ctx.fillStyle='rgba(255,93,93,0.9)';
    ctx.beginPath(); ctx.arc(mapX(s.dist),mapY(s.alt),6,0,7); ctx.fill();
    text('⚡',mapX(s.dist),mapY(s.alt),11,'#fff','center',true);
  }
  // plane marker
  ctx.fillStyle='#fff';
  ctx.save(); ctx.translate(mapX(G.dist),mapY(G.alt)); ctx.rotate(Math.PI/2+G.bank*0.4);
  ctx.beginPath(); ctx.moveTo(0,-9); ctx.lineTo(6,7); ctx.lineTo(0,3); ctx.lineTo(-6,7); ctx.closePath(); ctx.fill();
  ctx.restore();
  if(G.landing) text('STRIP →',mapX(G.runwayDist)-8,my+10,12,'#ffe066','right',true);

  // next-gate arrow
  const gate=G.gates[G.gateIdx];
  if(gate && !G.landing){
    const dx=gate.x-G.x, dalt=gate.alt-G.alt;
    const ax=W/2+clamp(dx,-1.4,1.4)*210, ay=H*0.30-clamp(dalt,-700,700)*0.14;
    ctx.save(); ctx.translate(ax,ay); ctx.rotate(Math.atan2(-dalt*0.4,dx*300+ (dx===0?1:0)));
    ctx.fillStyle='rgba(255,224,102,0.9)';
    ctx.beginPath(); ctx.moveTo(16,0); ctx.lineTo(-8,-9); ctx.lineTo(-3,0); ctx.lineTo(-8,9); ctx.closePath(); ctx.fill();
    ctx.restore();
    text(`${Math.max(0,Math.round((gate.dist-G.dist)/10))}m to gate ${G.gateIdx+1}`,W/2,176,16,'#ffe9a8','center',true);
  }
  if(G.landing){
    panel(W/2-260,64,520,42,'rgba(90,60,10,0.88)','#ffe066');
    text(`FINAL APPROACH — descend under 160 ft, centre the strip, speed < 205`,W/2,85,17,'#ffe9a8','center',true);
  }
  if(G.divertOffered){
    panel(W/2-270,112,540,46,'rgba(90,20,30,0.9)','#ff8fa3');
    text('⚠ STORM WALL — X: DIVERT (+25s) · or push through',W/2,135,18,'#ffd6dd','center',true);
  }
  if(G.inThermal) text('▲ THERMAL LIFT ▲',W/2,H*0.66,20,'#ffb347','center',true);
  if(G.fuel<14) text('⚠ LOW FUEL — find a red FUEL can',W/2,H*0.70,19,'#ff8fa3','center',true);

  // radio ledger (bottom centre)
  if(G.radio.length){
    const radioY=G.camera==='cockpit'?H-268:H-104;
    panel(W/2-330,radioY,660,26+G.radio.length*24,'rgba(10,24,38,0.78)');
    G.radio.forEach((r,i)=>{
      text(`📻 ${r.who}:`,W/2-314,radioY+20+i*24,15,'#ffe066','left',true);
      text(r.text,W/2-314+ctx.measureText(`📻 ${r.who}: `).width+8,radioY+20+i*24,15,'#eef4fa');
    });
  }
  // controls hint
  text('←→ bank · ↑↓ climb/dive · SHIFT boost · SPACE brake · C camera · P pause',W/2,H-16,14,'rgba(230,240,250,0.75)','center');
}
function tape(x,y,w,h,label,val,lo,hi,step,color){
  panel(x,y,w,h);
  text(label,x+w/2,y+16,12,'#8fb3d9','center',true);
  const cy=y+h/2+8;
  for(let v=Math.floor((val- (hi-lo)*0.28)/step)*step; v<val+(hi-lo)*0.28; v+=step){
    if(v<lo||v>hi) continue;
    const yy=cy-(v-val)/((hi-lo)*0.28)*(h/2-34);
    if(yy<y+28||yy>y+h-10) continue;
    ctx.strokeStyle='rgba(160,195,230,0.6)'; ctx.lineWidth=1.5;
    ctx.beginPath(); ctx.moveTo(x+w-22,yy); ctx.lineTo(x+w-10,yy); ctx.stroke();
    text(String(v),x+w-26,yy,12,'#b9cfe2','right');
  }
  rr(x+6,cy-15,w-12,30,6); ctx.fillStyle='rgba(20,40,64,0.95)'; ctx.fill();
  ctx.strokeStyle=color; ctx.lineWidth=2; ctx.stroke();
  text(String(Math.round(val)),x+w/2,cy,21,color,'center',true);
}
function bar(x,y,w,h,label,frac,val,color){
  text(label,x,y+h/2,13,'#dbe9f5','left',true);
  rr(x+52,y,w-104,h,5); ctx.fillStyle='rgba(255,255,255,0.14)'; ctx.fill();
  rr(x+52,y,(w-104)*clamp(frac,0,1),h,5);
  ctx.fillStyle= frac<0.18?'#ff5d5d':color; ctx.fill();
  text(String(val),x+w-6,y+h/2,15,'#f4f1de','right',true);
}

// ---------- screens ----------
function drawBackdrop(t, biomeIdx=0){
  const keep={dist:G.dist,x:G.x,alt:G.alt,pitch:G.pitch,bank:G.bank,features:G.features};
  G.dist=t*130; G.x=Math.sin(t*0.14)*0.5; G.alt=980; G.pitch=0.06; G.bank=Math.sin(t*0.2)*0.14;
  if(!G.features.length) G.features=genWorld(99,{gates:8,storm:1}).features;
  const biome=BIOMES[biomeIdx];
  drawSky(biome,t); drawTerrain(biome);
  drawGate({dist:G.dist+1500,x:0.25,alt:1050,hit:null,r:0.42},0,t);
  drawStorm({dist:G.dist+3300,x:-1.5,alt:1250,hit:false},t);
  drawPlane(t);
  Object.assign(G,keep);
  ctx.fillStyle='rgba(8,18,30,0.34)'; ctx.fillRect(0,0,W,H);
}

function drawTitle(t){
  drawBackdrop(t,0);
  panel(56,34,1168,120,'rgba(10,24,38,0.86)');
  text('SKYWARD LEDGER',W/2,78,58,'#ffe9a8','center',true);
  text('12 Contracts · 36 Gates · 6 Biomes · 4 Aircraft · 18 Refits · 20 Feats · 3 Storm Fronts',W/2,122,21,'#a0e7e5','center',true);
  text('A bush-pilot season: mail, medicine and rescue flights — thread the gates, read the squalls, bring the Ledger home.',W/2,146,16,'#dbe9f5','center');

  // aircraft cards
  AIRCRAFT.forEach((p,i)=>{
    const x=56+i*298, y=172, w=282, h=196, sel=i===G.planeIdx;
    panel(x,y,w,h,sel?'rgba(64,48,14,0.94)':'rgba(10,24,38,0.86)',sel?'#ffe066':'rgba(255,224,130,0.4)');
    // mini plane
    ctx.save(); ctx.translate(x+w/2,y+52); ctx.scale(0.62,0.62);
    ctx.fillStyle=p.accent;
    ctx.beginPath(); ctx.moveTo(-14,-4); ctx.lineTo(-112,14); ctx.lineTo(-116,26); ctx.lineTo(-12,18); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(14,-4); ctx.lineTo(112,14); ctx.lineTo(116,26); ctx.lineTo(12,18); ctx.closePath(); ctx.fill();
    ctx.fillStyle=p.color; ctx.beginPath(); ctx.ellipse(0,14,23,58,0,0,7); ctx.fill();
    ctx.fillStyle='rgba(140,220,255,0.95)'; ctx.beginPath(); ctx.ellipse(0,-14,13,20,0,0,7); ctx.fill();
    ctx.strokeStyle='rgba(30,30,40,0.4)'; ctx.lineWidth=6;
    ctx.beginPath(); ctx.ellipse(0,-46,52,8,0,0,7); ctx.stroke();
    ctx.restore();
    text(`${i+1} · ${p.name}`,x+w/2,y+104,18,sel?'#ffe066':'#f4f1de','center',true);
    text(p.role,x+w/2,y+126,14,'#a9c3d9','center');
    const bars=[['SPD',p.speed/1.3],['CLB',p.climb/1.3],['TRN',p.turn/1.3],['HULL',p.hull/145],['FUEL',p.fuel/155]];
    bars.forEach(([lab,v],j)=>{
      const bx=x+22+j*50;
      text(lab,bx+20,y+146,11,'#8fb3d9','center',true);
      rr(bx,y+156,40,8,4); ctx.fillStyle='rgba(255,255,255,0.16)'; ctx.fill();
      rr(bx,y+156,40*clamp(v,0,1),8,4); ctx.fillStyle=sel?'#ffe066':'#7fb3d9'; ctx.fill();
    });
    text(p.blurb,x+w/2,y+182,12.5,'#c9d6e3','center');
    clickRegions.push({x,y,w,h,fn:()=>{G.planeIdx=i;}});
  });

  // mode buttons + season status
  MODES.forEach((m,i)=>{
    const x=56+i*398;
    button(x,388,382,64,(i===0?'▶ ':'')+m.name,()=>{
      G.mode=m.id;
      if(m.id==='campaign') G.screen='briefing';
      else if(m.id==='trial'){ G.fuelLoad=1; startFlight('trial',0); }
      else { G.fuelLoad=1; startFlight('free',Math.floor(Math.random()*6)); }
    },{size:19,fill:i===0?'#8a6a14':undefined,hot:'#ffe066'});
    text(m.desc,x+191,472,13.5,'#c9d6e3','center');
  });

  // contract ladder strip
  panel(56,492,1168,104);
  text(`SEASON LADDER — unlocked ${season.unlocked}/12 · credits ${season.credits} · feats ${season.feats.size}/20 · refits fitted ${season.refitIds.length}/18`+
       (season.bestTrial?` · best trial ${season.bestTrial}s`:''),76,516,16,'#ffe066','left',true);
  CONTRACTS.forEach((c,i)=>{
    const x=76+i*96, y=536, locked=i>=season.unlocked;
    const b=BIOMES[c.biome];
    rr(x,y,88,44,7);
    ctx.fillStyle=locked?'rgba(60,72,86,0.9)':b.sky[0]; ctx.fill();
    ctx.strokeStyle=c.storm?'#ff8fa3':'rgba(255,224,130,0.6)'; ctx.lineWidth=c.storm?2.4:1.2; ctx.stroke();
    text(locked?'🔒':String(c.n),x+44,y+15,17,locked?'#9fb2bf':'#14213d','center',true);
    text(c.storm?'⚡ STORM':b.name.split(' ')[0],x+44,y+34,11,locked?'#9fb2bf':'#274b73','center',true);
    if(!locked) clickRegions.push({x,y,w:88,h:44,fn:()=>{G.mode='campaign';G.contractIdx=i;G.screen='briefing';}});
  });

  panel(56,610,1168,84);
  text('HOW TO FLY',76,632,16,'#ffe066','left',true);
  text('← → / A D bank and turn · ↑ ↓ / W S climb and dive · SHIFT boost · SPACE brake · C cockpit/chase · X divert · P pause',76,658,16,'#eef4fa');
  text('Thread every numbered gate, dodge squall cells and bird flocks, ride amber thermals, grab FUEL/FIX cans — then land on the lit strip.',76,682,15,'#a9c3d9');
}

function drawBriefing(t){
  const c=CONTRACTS[G.contractIdx], b=BIOMES[c.biome], plane=AIRCRAFT[G.planeIdx];
  drawBackdrop(t,c.biome);
  panel(120,44,1040,150,'rgba(10,24,38,0.9)');
  text(`CONTRACT ${c.n} / 12${c.storm?'  ⚡ STORM FRONT':''}`,W/2,82,20,'#ff8fa3','center',true);
  text(c.title,W/2,122,42,'#ffe9a8','center',true);
  text(c.brief,W/2,162,18,'#eef4fa','center');

  panel(120,214,500,300);
  text('FLIGHT PLAN',146,242,18,'#ffe066','left',true);
  const rows=[
    ['Biome',b.name],['Aircraft',plane.name],['Cargo',c.cargo],
    ['Gates',String(c.gates)+' + landing strip'],['Wind',Math.round(c.wind*60)+' kt gusts'],
    ['Squall cells',String(c.storm*3)],['Par time',c.par+'s'],['Reward',c.reward+' credits'],
  ];
  rows.forEach(([k,v],i)=>{
    text(k,146,276+i*29,16,'#8fb3d9');
    text(v,594,276+i*29,16,'#f4f1de','right',true);
  });
  // route preview
  panel(644,214,516,300);
  text('ROUTE PREVIEW — gates & squalls',670,242,18,'#ffe066','left',true);
  const w=genWorld(1000+G.contractIdx*77,c);
  const mx=676,my=272,mw=452,mh=190;
  ctx.strokeStyle='rgba(140,180,220,0.4)'; ctx.strokeRect(mx,my,mw,mh);
  ctx.strokeStyle='rgba(255,224,102,0.7)'; ctx.lineWidth=2.5; ctx.beginPath();
  w.gates.forEach((g,i)=>{ const x=mx+g.dist/w.totalDist*mw, y=my+mh-g.alt/2000*mh; i?ctx.lineTo(x,y):ctx.moveTo(x,y); });
  ctx.stroke();
  w.gates.forEach((g,i)=>{
    const x=mx+g.dist/w.totalDist*mw, y=my+mh-g.alt/2000*mh;
    ctx.fillStyle='#ffe066'; ctx.beginPath(); ctx.arc(x,y,9,0,7); ctx.fill();
    text(String(i+1),x,y,11,'#14213d','center',true);
  });
  w.storms.forEach(s=>{
    const x=mx+s.dist/w.totalDist*mw, y=my+mh-s.alt/2000*mh;
    ctx.fillStyle='rgba(255,93,93,0.92)'; ctx.beginPath(); ctx.arc(x,y,13,0,7); ctx.fill();
    text('⚡',x,y,13,'#fff','center',true);
  });
  text('✈ take-off',mx+4,my+mh+22,14,'#a0e7e5');
  text('landing strip →',mx+mw-4,my+mh+22,14,'#ffe066','right',true);
  c.radio.forEach((r,i)=> text('📻 '+r,670,492+i*0,0,'#000')); // (radio plays in flight)

  // fuel planner
  panel(120,530,1040,84);
  text('FUEL PLANNER — lighter tanks, bigger score bonus for fuel saved; heavy tanks forgive detours',146,554,16,'#ffe066','left',true);
  [[0.7,'LIGHT 70%'],[0.85,'STANDARD 85%'],[1.0,'FULL 100%']].forEach(([v,lab],i)=>{
    const x=146+i*250;
    button(x,574,230,32,`${lab} · ${Math.round((plane.fuel+stats.fuelBonus)*v)} gal`,
      ()=>{G.fuelLoad=v;},{fill:G.fuelLoad===v?'#8a6a14':undefined,size:16});
  });
  text(`Est. burn ${(1.25*stats.burnMul).toFixed(2)}/s · range ≈ ${Math.round((plane.fuel+stats.fuelBonus)*G.fuelLoad/(1.25*stats.burnMul))}s`,1134,590,15,'#a9c3d9','right');

  button(120,632,300,58,'← CONTRACTS',()=>{G.screen='title';});
  button(460,632,360,58,'✈  TAKE OFF',()=>startFlight('campaign',G.contractIdx),{hot:'#ffe066',size:24});
  button(860,632,300,58,'CHANGE AIRCRAFT',()=>{G.screen='title';});
}

function drawRefit(t){
  drawBackdrop(t,5);
  panel(140,60,1000,120,'rgba(10,24,38,0.9)');
  text('HANGAR REFIT',W/2,104,40,'#ffe9a8','center',true);
  text(`Contract banked. Choose 1 of 3 refits — ${season.refitIds.length}/18 fitted so far. They stack for the season.`,W/2,146,17,'#dbe9f5','center');
  G.refitChoices.forEach((r,i)=>{
    const x=140+i*348, y=216, w=324, h=300;
    const hover=mouse.x>=x&&mouse.x<=x+w&&mouse.y>=y&&mouse.y<=y+h;
    panel(x,y,w,h,hover?'rgba(64,48,14,0.95)':'rgba(10,24,38,0.9)',hover?'#ffe066':'rgba(255,224,130,0.45)');
    text('🔧',x+w/2,y+58,44,'#ffe066','center');
    text(r.name,x+w/2,y+122,24,'#f4f1de','center',true);
    // wrap desc
    const words=r.desc.split(' '); let line='',ly=y+162;
    for(const wd of words){ if((line+' '+wd).length>26){ text(line,x+w/2,ly,17,'#a0e7e5','center'); ly+=26; line=wd; } else line=line?line+' '+wd:wd; }
    text(line,x+w/2,ly,17,'#a0e7e5','center');
    text(season.refitIds.includes(r.id)?'already fitted — stacks again':'new for your hangar',x+w/2,y+246,14,'#8fb3d9','center');
    button(x+42,y+258,w-84,34,'FIT IT',()=>{
      season.refitIds.push(r.id); rebuildStats(); persist();
      toast(`🔧 Fitted: ${r.name} — ${r.desc}`);
      recorder.push(`Refit fitted: ${r.name}`);
      G.screen='briefing';
      if(G.contractIdx<11) G.contractIdx++;
    },{size:17});
  });
  button(W/2-160,556,320,52,'SKIP REFIT →',()=>{
    G.screen='briefing'; if(G.contractIdx<11) G.contractIdx++;
  });
}

function drawDebrief(t, won){
  const c=G.mode==='campaign'?CONTRACTS[G.contractIdx]:null;
  drawBackdrop(t, c?c.biome:0);
  panel(190,40,900,128,won?'rgba(14,44,34,0.92)':'rgba(52,18,24,0.92)',won?'#95d5b2':'#ff8fa3');
  text(won?'★ CONTRACT COMPLETE ★':'✖ AIRCRAFT DOWN',W/2,86,44,won?'#b7f0c9':'#ffd6dd','center',true);
  text(`${G.result.how} — ${c?c.title:G.mode==='trial'?'36-Gate Time Trial':'Free Flight'} · ${G.biome.name}`,W/2,130,19,'#eef4fa','center');
  if(won&&c) text('★'.repeat(G.result.stars)+'☆'.repeat(3-G.result.stars),W/2,158,26,'#ffe066','center',true);

  panel(190,186,430,330);
  text('FLIGHT RECORDER',216,214,18,'#ffe066','left',true);
  const lines=recorder.slice(-11);
  lines.forEach((l,i)=> text('· '+l,216,246+i*25,14.5,'#dbe9f5'));
  panel(644,186,446,330);
  text('LEDGER ENTRY',670,214,18,'#ffe066','left',true);
  const rows=[
    ['Score',String(G.score)],['Gates',`${G.gatesHit}/${G.gates.length} (missed ${G.gatesMissed})`],
    ['Best combo','x'+G.bestCombo],['Time',G.time.toFixed(1)+'s'+(c?` / par ${c.par}s`:'')],
    ['Fuel left',String(Math.round(G.fuel))],['Hull left',String(Math.round(G.hull))],
    ['Reward',G.result.reward?G.result.reward+' credits':'—'],
    ['Season credits',String(season.credits)],
    ['Feats',`${season.feats.size}/20`],['Refits fitted',`${season.refitIds.length}/18`],
  ];
  rows.forEach(([k,v],i)=>{
    text(k,670,248+i*27,16,'#8fb3d9');
    text(v,1064,248+i*27,16,'#f4f1de','right',true);
  });
  // feats strip
  panel(190,532,900,62);
  text('FEATS: '+FEATS.map(f=>season.feats.has(f[0])?'★':'☆').join(' '),W/2,554,19,'#ffe066','center');
  text(FEATS.filter(f=>season.feats.has(f[0])).slice(-4).map(f=>f[1]).join(' · ')||'No feats yet — the sky is waiting.',W/2,580,14,'#a9c3d9','center');

  if(won && G.mode==='campaign' && G.contractIdx<11){
    button(190,614,430,58,'🔧 HANGAR REFIT → NEXT CONTRACT',()=>{
      const pool=[...REFITS].sort(()=>Math.random()-0.5);
      G.refitChoices=pool.slice(0,3); G.screen='refit';
    },{size:18});
  } else if(won && G.mode==='campaign'){
    button(190,614,430,58,'🏆 SEASON COMPLETE — TITLE',()=>{G.screen='title';},{size:19});
  } else {
    button(190,614,430,58,'↻ FLY IT AGAIN',()=>{
      if(G.mode==='campaign') G.screen='briefing'; else startFlight(G.mode,G.contractIdx);
    },{size:19});
  }
  button(644,614,446,58,'TITLE / CONTRACT LADDER',()=>{G.screen='title';},{size:19});
}

function drawFlying(t){
  ctx.save();
  if(G.shake>0) ctx.translate((Math.random()-0.5)*G.shake,(Math.random()-0.5)*G.shake);
  drawSky(G.biome,t);
  drawTerrain(G.biome);
  // world objects far-to-near
  const objs=[];
  G.thermals.forEach(th=>objs.push({d:th.dist,fn:()=>drawThermal(th,t)}));
  G.storms.forEach(s=>objs.push({d:s.dist,fn:()=>drawStorm(s,t)}));
  G.birds.forEach(b=>objs.push({d:b.dist,fn:()=>drawBirds(b,t)}));
  G.pickups.forEach(p=>objs.push({d:p.dist,fn:()=>drawPickup(p,t)}));
  G.gates.forEach((g,i)=>objs.push({d:g.dist,fn:()=>drawGate(g,i,t)}));
  objs.filter(o=>o.d>G.dist-100&&o.d<G.dist+5400).sort((a,b)=>b.d-a.d).forEach(o=>o.fn());
  drawRunway(t);
  if(G.camera==='chase') drawPlane(t); else drawCockpit(t);
  // particles + floaters
  for(const p of G.particles){ ctx.globalAlpha=clamp(p.t/0.7,0,1); ctx.fillStyle=p.color;
    ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,7); ctx.fill(); }
  ctx.globalAlpha=1;
  for(const f of G.floaters){ ctx.globalAlpha=clamp(f.t/1.2,0,1);
    text(f.text,f.x,f.y,26,f.color,'center',true); }
  ctx.globalAlpha=1;
  ctx.restore();
  if(G.flash>0){ ctx.fillStyle=`rgba(255,80,80,${G.flash*0.55})`; ctx.fillRect(0,0,W,H); }
  drawHUD(t);
  if(G.paused){
    ctx.fillStyle='rgba(8,18,30,0.66)'; ctx.fillRect(0,0,W,H);
    panel(W/2-300,H/2-150,600,300);
    text('PAUSED',W/2,H/2-96,44,'#ffe9a8','center',true);
    text('The Ledger waits. Tea?',W/2,H/2-52,17,'#dbe9f5','center');
    button(W/2-190,H/2-16,380,54,'▶ RESUME (P)',()=>{G.paused=false;});
    button(W/2-190,H/2+56,380,54,'ABANDON SORTIE → TITLE',()=>{G.paused=false;G.screen='title';if(engineGain)engineGain.gain.value=0;});
  }
}

function drawToasts(dt){
  toasts=toasts.filter(x=>(x.t-=dt)>0);
  toasts.forEach((x,i)=>{
    panel(W/2-340,118+i*46,680,40,'rgba(64,48,14,0.94)','#ffe066');
    text(x.msg,W/2,138+i*46,17,'#ffe9a8','center',true);
  });
}

// ---------- main loop ----------
let last=performance.now(), elapsed=0;
function frame(now){
  const dt=Math.min(0.05,(now-last)/1000); last=now; elapsed+=dt;
  clickRegions=[];
  if(G.screen==='flying' && !G.paused && !window.__shotFreeze) updateFlight(dt);
  if(G.screen==='title') drawTitle(elapsed);
  else if(G.screen==='briefing') drawBriefing(elapsed);
  else if(G.screen==='refit') drawRefit(elapsed);
  else if(G.screen==='flying') drawFlying(elapsed);
  else if(G.screen==='debrief') drawDebrief(elapsed,true);
  else if(G.screen==='crashed') drawDebrief(elapsed,false);
  drawToasts(dt);
  requestAnimationFrame(frame);
}

// ---------- screenshot / test hooks ----------
const params=new URLSearchParams(location.search);
const shot=params.get('shot');
if(shot==='start'){ G.screen='title'; }
else if(shot==='play'||shot==='cockpit'||shot==='end'){
  G.planeIdx=0; G.fuelLoad=1;
  startFlight('campaign',3);            // storm contract, coast biome
  // stage a mid-flight moment: gate ahead, squall to the left, combo alive
  G.dist=2600; G.gateIdx=2; G.gatesHit=2; G.combo=4; G.bestCombo=4; G.comboTimer=7;
  G.gates[0].hit=true; G.gates[1].hit=true;
  G.gates[2].dist=G.dist+1550; G.gates[2].x=1.55; G.gates[2].alt=1220;
  G.gates[3].dist=G.dist+2900; G.gates[3].x=-0.42; G.gates[3].alt=780;
  G.gates.forEach((g,i)=>{ if(i>3) g.dist=G.dist+2900+(i-3)*950; });
  G.storms.forEach((st,i)=>{ if(i>0) st.dist=G.dist+5200+i*900; });
  G.thermals.forEach((th,i)=>{ th.dist=G.dist+(i===0?2600:6000+i*800); th.x=i===0?-2.3:0; });
  G.pickups.forEach((pk,i)=>{ pk.dist=G.dist+(i===0?1500:6500+i*800); pk.x=i===0?-0.85:0; pk.alt=i===0?820:900; });
  G.birds.forEach((b,i)=>{ b.dist=G.dist+(i===0?2600:7000+i*800); b.x=i===0?0.95:0; b.alt=i===0?1250:900; });
  G.storms[0].dist=G.dist+2050; G.storms[0].x=-1.35; G.storms[0].alt=1180; G.storms[0].hit=false;
  G.x=0.02; G.alt=960; G.speed=142; G.bank=0.34; G.pitch=0.18; G.heading=74;
  G.score=860; G.time=41.2; G.fuel=71; G.hull=88; G.parts['Left Wing']=76;
  G.radio=[{who:'Keeper Ana',text:'Lamp is lit — thread the gold gate, pilot!',t:99},
           {who:'Ledger Tower',text:'Squall cell left of track. Divert is armed (X).',t:99}];
  G.divertOffered=true;
  window.__shotFreeze=true;
  if(shot==='cockpit') G.camera='cockpit';
  if(shot==='end'){
    G.gatesHit=8; G.gatesMissed=0; G.combo=8; G.bestCombo=8; G.score=2410;
    G.time=108.4; G.fuel=23; G.hull=81;
    recorder=['Sortie start — KESTREL POSTAL, Lighthouse Coast, fuel 100',
      'Gate 1 clean (+118, combo x1)','Gate 3 clean (+196, combo x3)',
      'Squall cell dodged (+60)','Thermal ride +340 ft','Fuel can collected',
      'Gate 6 clean (+310, combo x6)','Gate 8 clean (+402, combo x8)',
      'Feat earned: Squall Threader','Landed — score 2410, gates 8/8, time 108s'];
    season.feats=new Set(['first_gate','combo5','storm1','perfect','bird','thermal']); season.credits=1240; season.refitIds=['engine1','armor2','gate1'];
    G.result={won:true,how:'Landed',reward:280,stars:3};
    G.screen='debrief';
  }
}
window.__game={G,season,stats:()=>stats,startFlight,updateFlight,CONTRACTS,AIRCRAFT,REFITS,FEATS,
  setKeys:(k,v)=>{keys[k]=v;}};
requestAnimationFrame(frame);
