# SKYWARD LEDGER — 12 Contracts · 36 Gates · 6 Biomes · 4 Aircraft · 18 Refits · 20 Feats · 3 Storm Fronts

![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)
![rank](https://make.fun/badge/best-flight-game-20261219-1200/alina-dev626/skyward-ledger/rank.svg)
![reward](https://make.fun/badge/best-flight-game-20261219-1200/alina-dev626/skyward-ledger/reward.svg)

Entry for the [Make the best flight game](https://make.fun/bounty/best-flight-game-20261219-1200)
bounty on [make.fun](https://make.fun).

A complete, original bush-pilot season that plays offline in a desktop
browser from static files. You fly mail, medicine and rescue cargo through
numbered gates over six procedural biomes — Lighthouse Coast, North Fjords,
Ember Desert, Frostline Tundra, River Jungle and Night City — and bring the
Ledger home through three storm fronts.

- **12 contracts** with briefings, route previews, a fuel planner
  (light/standard/full tanks), par times, star ratings and radio dialogue
  from tower, keepers and clinics.
- **3 modes**: Campaign season, 36-gate Time Trial across all six skies,
  and Free Flight.
- **4 aircraft** (postal plane, rescue flying boat, storm courier, polar
  ski freighter) with real speed/climb/turn/hull/fuel/gate-tolerance stats.
- **18 hangar refits** — pick 1 of 3 after every contract; they stack for
  the season (turbocharger, storm plating, gate magnet, storm radar…).
- **20 feats**, a six-part damage model (engine, wings, tail, gear, radio —
  each with its own flight effect), squall cells with lightning, bird
  flocks, amber thermals, fuel/repair pickups, and a **divert-or-push**
  call when a storm wall blocks the route.
- **Chase and cockpit cameras** (C): lit instruments, artificial horizon,
  compass/altitude/speed tapes, route minimap with gates and squalls,
  gate pips, combo meter, flight-recorder ledger and a lit landing strip
  finale on every sortie.
- Keyboard + mouse, synthesized engine/gate audio, no network requests.

Controls: ←→/AD bank · ↑↓/WS climb/dive · SHIFT boost · SPACE brake ·
C camera · X divert · P pause · L land (free flight).

Play locally: `node serve.ts`, then open the printed address.
Hand in: `MAKEFUN_OUTPUT_DIR=out node main.ts` copies `game/` and
`screenshots/` and writes `dossier.json` with the vendored make.fun library.
