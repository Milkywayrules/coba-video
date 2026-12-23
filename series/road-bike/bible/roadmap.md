# Roadmap: How a Road Bike Works

| # | Episode | Builds | Status |
|---|---|---|---|
| 01 | Build a road bike from zero | whole bike, overview: frame, drive, gears, derailleur, brakes | published |
| 02 | Why the back wheel clicks when you coast | freehub: pawls + ratchet ring | published |
| 03 | How a derailleur actually shifts | parallelogram, spring, jockey wheels, cable pull | ready_to_publish |
| 04 | Gears: the math your legs feel | ratios, development (metres per crank turn), cadence about 75–90 rpm, overlapping combos; indexed-shift detent | script_approved |
| 05 | Chains don't stretch | pins + bushings wear, pitch past 1/2 in, cog wear; replace at about 0.5 % | idea |
| 06 | Why a moving bike stays up | steer-into-the-fall; gyro and trail not necessary; only inside a speed range | idea |
| 07 | Hydraulic disc brakes | incompressible fluid, small master piston → bigger caliper pistons; rim caliper as comparison | idea |
| 08 | Wider tyres: faster or myth? | width vs pressure, contact patch; contested, soft framing | idea |
| later | Wheel tension follow-up, aero drag | after primary sources (Brandt/Forester; drag review paper) | idea |

Order and sources: `docs/research/road-bike-roadmap/deep-research-brief.md` (human approved the order, 2026-12-20).
Each episode still runs its own research gate.

Status values (same as `episode.yaml: status`): idea → scripting → script_approved → look_approved →
rough_cut_approved → final → ready_to_publish → published.

Languages: English only for episodes 01 and 02 (human decision, 2026-12-17). Indonesian may come later: ep01 keeps its `id` text;
ep02 onward are EN-only, and an `id:` field can be added per beat later.

Length (human, 2026-12-18; raised 2026-12-19): soft limit 140 s, hard cap 170 s (was 120/150 until 2026-12-19). When the research for an episode needs more than 140 s,
ask the human, case by case: keep it in this episode (fine up to 170 s, e.g. 150 s), or move the extra into a new,
unplanned episode (or a planned one where it fits) and add or edit the row above.
