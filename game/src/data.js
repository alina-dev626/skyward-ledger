// SKYWARD LEDGER — data tables: aircraft, biomes, contracts, refits, feats.
// Every number in the title is real and playable: 12 contracts, 36 gates in
// Time Trial, 6 biomes, 4 aircraft, 18 refits, 20 feats, 3 storm fronts.

export const AIRCRAFT = [
  { id:'kestrel', name:'KESTREL POSTAL', role:'Mail runner', speed:1.0, climb:1.0, turn:1.0, hull:100, fuel:100, gate:1.0,
    color:'#e8b13a', accent:'#274b73', gear:'wheels', blurb:'Balanced bush plane. The Ledger\'s old faithful.' },
  { id:'albatross', name:'ALBATROSS BOAT', role:'Rescue flying boat', speed:0.88, climb:0.85, turn:0.82, hull:140, fuel:130, gate:1.15,
    color:'#e8e3d5', accent:'#b5452f', gear:'floats', blurb:'Slow, tough, lands on water. Wide gate tolerance.' },
  { id:'viper', name:'VIPER COURIER', role:'Storm courier', speed:1.28, climb:1.25, turn:1.3, hull:72, fuel:82, gate:0.85,
    color:'#7fb069', accent:'#1d3557', gear:'wheels', blurb:'Fast and twitchy. For pilots who read weather.' },
  { id:'mammoth', name:'MAMMOTH SKI', role:'Polar freighter', speed:0.94, climb:0.92, turn:0.9, hull:120, fuel:150, gate:1.05,
    color:'#d96c33', accent:'#f4f1de', gear:'skis', blurb:'Huge tanks, ski gear, shrugs off squalls.' },
];

export const BIOMES = [
  { id:'coast', name:'Lighthouse Coast', sky:['#7ec8e3','#dff3f7'], ground:'#3e7d5a', ground2:'#2f6247', water:'#2e86ab', hill:'#4a7c59', hill2:'#38604a', feature:'lighthouse', sun:'#fff3b0' },
  { id:'fjord', name:'North Fjords', sky:['#5b8e7d','#d8e8d5'], ground:'#46685a', ground2:'#37564a', water:'#1f5f6e', hill:'#5a7d6a', hill2:'#425f50', feature:'waterfall', sun:'#fefae0' },
  { id:'desert', name:'Ember Desert', sky:['#f4a261','#fde8c8'], ground:'#e0a458', ground2:'#c98a3e', water:'#e9c46a', hill:'#c97b3f', hill2:'#a85f2e', feature:'mesa', sun:'#fff7d6' },
  { id:'snow', name:'Frostline Tundra', sky:['#a8c5e0','#eef6fb'], ground:'#e8f0f5', ground2:'#cfe0ea', water:'#7fb3c8', hill:'#b9cfdd', hill2:'#93b2c6', feature:'iceberg', sun:'#ffffff' },
  { id:'jungle', name:'River Jungle', sky:['#74c69d','#e6f4d7'], ground:'#2d6a4f', ground2:'#1f513c', water:'#40916c', hill:'#40916c', hill2:'#2d6a4f', feature:'temple', sun:'#fff3b0' },
  { id:'night', name:'Night City Mail', sky:['#14213d','#3a4a7a'], ground:'#232946', ground2:'#1a1f38', water:'#2b3a67', hill:'#2e3560', hill2:'#232946', feature:'city', sun:'#f4f1de' },
];

// 12 contracts across 6 biomes, 3 storm fronts (contracts 4, 8, 12).
export const CONTRACTS = [
  { n:1, title:'First Light Post', biome:0, gates:6, wind:0.10, storm:0, par:95, cargo:'Mail sacks', reward:120,
    brief:'Dawn mail to the lighthouse keepers. Gentle coast, honest wind.',
    radio:['Ledger Tower: Kestrel, wind light from the west.','Keeper Ana: Lamp is lit, bring the letters home.'] },
  { n:2, title:'Fjord Medicine', biome:1, gates:7, wind:0.16, storm:0, par:105, cargo:'Medicine crate', reward:160,
    brief:'Insulin for the fjord clinic before the ferry stops running.',
    radio:['Clinic: The cold chain holds for two more hours.','Ledger Tower: Mind the waterfall mist, it bites.'] },
  { n:3, title:'Desert Water Run', biome:2, gates:7, wind:0.22, storm:0, par:105, cargo:'Water canisters', reward:190,
    brief:'Thermals over the mesas will lift you — or cook you. Ride them.',
    radio:['Mesa camp: Tanks are dry, sky friend.','Ledger Tower: Thermals marked amber. Use them.'] },
  { n:4, title:'SQUALL FRONT I — Harbour Rescue', biome:0, gates:8, wind:0.38, storm:1, par:120, cargo:'Rescue raft', reward:280,
    brief:'First storm front. A fishing boat is taking water off the point.',
    radio:['Mayday relay: Hull breached, six souls aboard.','Ledger Tower: Squall cells on your scope. Thread them.'] },
  { n:5, title:'Tundra Survey', biome:3, gates:8, wind:0.26, storm:0, par:115, cargo:'Survey cameras', reward:240,
    brief:'Photograph the ice road gates in order for the winter map.',
    radio:['Surveyor Inuk: Every gate is a map pin. No gaps.','Ledger Tower: Whiteout patches reported north.'] },
  { n:6, title:'Jungle River Post', biome:4, gates:8, wind:0.24, storm:0, par:115, cargo:'Seed parcels', reward:260,
    brief:'Follow the river ribbon. The temple gate is the tricky one.',
    radio:['River post: Seeds before the rains, please.','Ledger Tower: Birds ride the river at this hour.'] },
  { n:7, title:'Night City Mail', biome:5, gates:9, wind:0.28, storm:0, par:125, cargo:'Night mail', reward:320,
    brief:'The city never sleeps, and neither does its post. Fly the lit gates.',
    radio:['Night desk: Rooftop beacon is your final gate.','Ledger Tower: City thermals, watch your climb.'] },
  { n:8, title:'SQUALL FRONT II — Fjord Evacuation', biome:1, gates:9, wind:0.46, storm:2, par:135, cargo:'Evacuee kit', reward:420,
    brief:'Second front. Evacuate the clinic stores before the fjord closes.',
    radio:['Clinic: Water is at the steps. Hurry.','Ledger Tower: Two squall lines. Divert or push — your call.'] },
  { n:9, title:'Ember Canyon Dash', biome:2, gates:9, wind:0.34, storm:0, par:120, cargo:'Engine parts', reward:380,
    brief:'A stranded convoy needs a magneto. Canyon gates, canyon wind.',
    radio:['Convoy: We can see your dust from here.','Ledger Tower: Gusts roll off the mesas in pairs.'] },
  { n:10, title:'Frostline Airdrop', biome:3, gates:10, wind:0.38, storm:1, par:140, cargo:'Airdrop pallets', reward:480,
    brief:'Drop pallets through every gate for the ice-road crews.',
    radio:['Ice crew: Pallets on the markers, pilot.','Ledger Tower: Engine heat matters up here. Watch it.'] },
  { n:11, title:'Temple Bell Run', biome:4, gates:10, wind:0.36, storm:1, par:140, cargo:'Temple bell', reward:520,
    brief:'A bronze bell for the river temple, heavier than it looks.',
    radio:['Temple keeper: The bell must sing by dusk.','Ledger Tower: Heavy cargo, long climb. Plan fuel.'] },
  { n:12, title:'TYPHOON LEDGER — Final Entry', biome:5, gates:12, wind:0.55, storm:3, par:165, cargo:'The Ledger itself', reward:900,
    brief:'Third front, full typhoon. Carry the Ledger home through the night city.',
    radio:['Ledger Tower: All stations, the Ledger is airborne.','Keeper Ana: Bring her home, pilot. Bring her home.'] },
];

// 18 refits: pick 1 of 3 after each contract. Effects stack.
export const REFITS = [
  { id:'engine1', name:'Tuned Magneto', desc:'+10% top speed', apply:s=>s.speedMul*=1.10 },
  { id:'engine2', name:'Turbocharger', desc:'+12% climb', apply:s=>s.climbMul*=1.12 },
  { id:'wing1', name:'Longer Wings', desc:'+12% turn rate', apply:s=>s.turnMul*=1.12 },
  { id:'armor1', name:'Canvas Armour', desc:'+25 hull', apply:s=>s.hullBonus+=25 },
  { id:'armor2', name:'Storm Plating', desc:'Squall damage halved', apply:s=>s.stormMul*=0.5 },
  { id:'tank1', name:'Belly Tank', desc:'+30 fuel', apply:s=>s.fuelBonus+=30 },
  { id:'tank2', name:'Lean Mixture', desc:'-20% fuel burn', apply:s=>s.burnMul*=0.8 },
  { id:'gate1', name:'Gate Magnet', desc:'+15% gate tolerance', apply:s=>s.gateMul*=1.15 },
  { id:'radar1', name:'Storm Radar', desc:'Minimap shows squalls sooner', apply:s=>s.radar+=1 },
  { id:'lamp1', name:'Ledger Lamp', desc:'+25% gate score', apply:s=>s.scoreMul*=1.25 },
  { id:'gear1', name:'Reinforced Gear', desc:'Hard landings forgiven', apply:s=>s.gearBonus+=1 },
  { id:'prop1', name:'Three-Blade Prop', desc:'+8% speed, +8% climb', apply:s=>{s.speedMul*=1.08;s.climbMul*=1.08;} },
  { id:'rudder1', name:'Big Rudder', desc:'Wind push -40%', apply:s=>s.windMul*=0.6 },
  { id:'radio1', name:'Crystal Radio', desc:'+50% combo window', apply:s=>s.comboMul*=1.5 },
  { id:'heat1', name:'Engine Blanket', desc:'No cold power loss', apply:s=>s.heat=true },
  { id:'float1', name:'Amphibian Floats', desc:'Water landings safe', apply:s=>s.floats=true },
  { id:'charm1', name:'Keeper\'s Charm', desc:'First crash each run forgiven', apply:s=>s.charm+=1 },
  { id:'ledger1', name:'Gilt Ledger', desc:'+30% contract reward', apply:s=>s.rewardMul*=1.3 },
];

// 20 feats (achievements), tracked across the season.
export const FEATS = [
  ['first_gate','First Gate','Fly through your first gate'],
  ['combo5','Five in a Row','Reach a x5 gate combo'],
  ['combo10','Sky Dancer','Reach a x10 gate combo'],
  ['perfect','Clean Page','Finish a contract with no missed gates'],
  ['storm1','Squall Threader','Clear a storm contract'],
  ['typhoon','Typhoon Ledger','Finish the final contract'],
  ['night','Night Owl','Clear Night City Mail'],
  ['land_soft','Feather Touch','Land with vertical speed under 60'],
  ['land_fast','Hot Arrival','Land above 180 knots and survive'],
  ['fuel_low','Running on Fumes','Land with under 8 fuel'],
  ['hull_low','Held Together','Land with under 20 hull'],
  ['thermal','Thermal Rider','Gain 300 ft in one thermal'],
  ['bird','Bird Dodge','Pass a flock without damage'],
  ['divert','Wise Divert','Divert once and still finish'],
  ['push','Storm Pusher','Push through a squall cell'],
  ['rich','Ledger in Black','Earn 2,000 credits in a season'],
  ['all_biomes','Six Skies','Fly in all 6 biomes'],
  ['all_planes','Hangar Master','Fly all 4 aircraft'],
  ['trial','Gate Runner','Finish the 36-gate Time Trial'],
  ['season','Season Complete','Clear all 12 contracts'],
];

export const PARTS = ['Engine','Left Wing','Right Wing','Tail','Landing Gear','Radio'];
export const MODES = [
  { id:'campaign', name:'CAMPAIGN — 12 Contracts', desc:'A season of mail, medicine and storm fronts. Refits between sorties.' },
  { id:'trial', name:'TIME TRIAL — 36 Gates', desc:'Every biome, 36 gates, one clock. No cargo, no mercy.' },
  { id:'free', name:'FREE FLIGHT', desc:'Pick a sky and wander. Land when you like with L.' },
];
