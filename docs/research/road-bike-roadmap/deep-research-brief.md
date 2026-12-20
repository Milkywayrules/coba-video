# Deep research: road-bike roadmap (episodes 04+)

Run: 2026-12-20 · protocol verasic-deep-research · depth standard-research · source boundary public-standard · English.
Personas: Hunter (T2), Practitioner (T2), Skeptic (T2, sequential). Ledger re-verified by the main session (curl + exact-phrase match).
Fixed inputs: Ep01 whole bike (published), Ep02 freehub (done), Ep03 rear derailleur (cannot change).

## answer

Keep Ep03 as the rear derailleur, then:

| # | Episode | Core truth to show | Sourcing |
|---|---|---|---|
| 04 | Gears: the math your legs feel | ratio, development (metres per crank turn), cadence about 75–90 rpm, why many combos overlap; indexed-shifting detent folded in (15 s) | strong [S4][S5][S6] |
| 05 | Chains don't stretch | pins and bushings wear, the chain gets longer than its 1/2 in (12.7 mm) pitch and wears the cogs; replace at about 0.5 % (11/12-speed) | strong [S7][S8][S9] |
| 06 | Why a moving bike stays up | neither gyro nor trail is *necessary*; the bike steers toward the fall; only inside a speed range | strong [S10][S11][S12] |
| 07 | Brakes: how a hydraulic disc multiplies your squeeze | incompressible fluid, small master piston → bigger caliper pistons; rim caliper as a short comparison | medium (needs a primary physics source) |
| 08 | Wider tyres: faster or myth? | at equal pressure wider rolls easier; at the lower pressures riders use, the gap mostly disappears | medium, contested [S13][S14] |
| later | Wheel tension follow-up; aero drag share; electronic shifting | only after primary sources | weak |

Changes vs the current roadmap: chain wear is new (Ep05); stability moves up from 06 to 06 but ahead of brakes; brakes become hydraulic-first (modern road groups are disc-only, rim calipers are legacy); tyres added as Ep08. Frame and bottom bracket dropped as standalone episodes (thin, marketing-prone).

## reasoning

- **Build order.** Ep03 moves the chain across the cassette → Ep04 explains what those cogs do → Ep05 is the chain itself. Each teaser lands naturally. Stability, brakes and tyres are independent, so they can be ordered by sourcing strength and hook.
- **Hooks are myth-busts with true answers.** "Chains don't stretch", "it's not the gyroscope", "wider is faster?" all have a one-line sourced correction, which suits the debate-style captions.
- **Visualisable in code.** Gear math = two spinning cogs + a distance ruler; chain wear = exaggerated pin play; stability = steer-into-lean; hydraulics = two pistons of different area.
- **Monetization-safe.** Ad policy demonetizes content that mainly shows accidents or dangerous acts [S16]; a mechanism explainer is fine. Rule: never show crashes, never give adjustment/bleed steps (the limit-screw-into-spokes failure stays off screen).
- **Length.** YouTube Shorts allow up to 3 min [S15]; our 140 s soft cap stays.

## confidence

Overall **69 / 90** (technical pack ceiling). Estimates, not measurements.

| Axis | Score | Note |
|---|---|---|
| SQ source quality | 70 | Sheldon Brown, Park Tool, Science paper, Google policy; BikeRadar/Wikipedia secondary |
| EC evidence coverage | 60 | Ep04–06 well covered; brakes and tyres thin |
| CG cross-group agreement | 65 | tyres contested, wheel framing contested |
| CO coherence | 75 | order follows mechanical dependencies |
| VR verify rate | 80 | 19 of 21 key quotes re-found by exact match; 2 failed (404) |

Legend: SQ = how authoritative the sources are; EC = how much of the question they cover; CG = whether independent sources agree; CO = whether the answer hangs together; VR = share of cited quotes re-verified by the main session.
No drill round: overall is above 50.

## conflicts

1. **Tyre width.** BikeRadar [S13] and Bicycle Rolling Resistance [S14]: advantage disappears (or reverses) at realistic pressures. Slowtwitch (single author, not re-verified): wider is faster, partly via aero. → On screen: "at the same pressure… at real-world pressures, about the same; comfort and grip improve."
2. **Wheel load path.** Canon "spokes pull, never push" is safe [S17]. "Wheel hangs from the top spokes" is called a myth (Forester via [S17]); "bottom spokes lose tension" is forum-only. → Hold until Brandt/Forester primary text is read.
3. **Cross-chaining.** Sheldon Brown says avoid small-small [S5]; a forum says modern drivetrains tolerate it. → "Avoid extreme chain angles: it costs efficiency and wear."
4. **Brake fluid numbers.** An earlier secondary quote gave DOT 5.1 as 270/190 °C; Wikipedia [S18] gives the minimum ratings 260/180 °C. → Do not use the 270/190 figure.

## unverified

- Cornell news page on Kooijman (404 now); the paper PDF itself was verified [S10].
- Hydraulic "incompressible fluid / piston area ratio" source (Bennetts URL 404 on re-check); Pascal's principle needs a physics source.
- DOT 5.1 row in the FMVSS 116 primary text.
- Shimano per-click cable pull; official 2×11/2×12 combos (Shimano pages 403).
- TikTok Creator Rewards current eligibility (official page unreadable; 2024 figures only).
- Audience demand per topic: no usable data (Google Trends 429). Order is a judgment, not a measurement.
- Aero drag share (about 80–90 % above ~40 km/h): review paper not fetched.

## references

[S1] S. Brown, "Derailer adjustment," sheldonbrown.com/derailer-adjustment.html
[S2] Park Tool, "Rear derailleur adjustment," parktool.com/en-us/blog/repair-help/rear-derailleur-adjustment
[S3] Wikipedia, "Derailleur gears," en.wikipedia.org/wiki/Derailleur_gears
[S4] S. Brown, "Gain ratios," sheldonbrown.com/gain.html
[S5] S. Brown, "Gears," sheldonbrown.com/gears.html
[S6] S. Brown, "Gear theory," sheldonbrown.com/gear-theory.html
[S7] Park Tool, "CC-3.2 Chain wear indicator," parktool.com/en-us/product/chain-wear-indicator
[S8] S. Brown, "Chain life," sheldonbrown.com/chain-life.html
[S9] Wikipedia, "Bicycle chain," en.wikipedia.org/wiki/Bicycle_chain
[S10] J. D. G. Kooijman et al., "A bicycle can be self-stable without gyroscopic or caster effects," Science 332(6027):339–342, 2011, doi:10.1126/science.1201959 (copy: gwern.net/doc/technology/2011-koojiman.pdf)
[S11] Wikipedia, "Bicycle and motorcycle dynamics," en.wikipedia.org/wiki/Bicycle_and_motorcycle_dynamics
[S12] Scientific American, "Self-stable bike," scientificamerican.com/article/self-stable-bike/
[S13] BikeRadar, "Are wider tyres faster?," bikeradar.com/advice/buyers-guides/are-wider-tyres-faster/
[S14] Bicycle Rolling Resistance, "Grand Prix 5000 comparison," bicyclerollingresistance.com/specials/grand-prix-5000-comparison
[S15] YouTube Help, "Shorts up to 3 minutes," support.google.com/youtube/answer/15424877
[S16] YouTube Help, "Advertiser-friendly content guidelines," support.google.com/youtube/answer/6162278
[S17] S. Brown, "Wheelbuilding," sheldonbrown.com/wheelbuild.html
[S18] Wikipedia, "Brake fluid," en.wikipedia.org/wiki/Brake_fluid
[S19] S. Brown, "Tires," sheldonbrown.com/tires.html

## recommendation

1. Keep Ep03 (rear derailleur). Its research gate is mostly satisfied already by [S1][S2][S3]; per-click cable pull must be sourced or cut.
2. Update `bible/roadmap.md` to: 04 gears, 05 chain wear, 06 stability, 07 hydraulic disc brakes, 08 tyres; later wheel tension / aero.
3. Each episode still runs its own `research: required` gate; this brief is the starting source list, not the approval.
4. Safe wording bank (use as-is): "A moving bike can steer itself upright, but only inside a speed range." · "Chains don't stretch like rubber: the pins and bushings wear." · "At the same pressure wider tyres roll easier; at the pressures riders actually use, tests find little difference." · "A typical comfortable cadence is about 75 to 90 rpm."
