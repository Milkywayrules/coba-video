# CODEMAP (for AI agents): rules of the code + where to change X

Read before touching code. Each file has a header comment saying what it does; use grep for the rest. Keep this file short.

## Rules of the code
- Remotion code is a pure function of the frame; timing hangs on spoken words (`shared/narration.tsx` `cueFrame`); the bible is law.
- `shared/` is series-neutral and imports nothing from `series/`. An episode folder imports only `shared/` and its series'
  `bike/`, never another episode's folder.
- Generated JSON (`*.generated.json`) comes from `npm run bible`; never hand-edit.
- Every script takes `--ep=<series>/<epNN>` (`scripts/lib/episodeArgs.ts`); there is no default episode. `--dry-run` on
  `render:ep` prints the resolved paths.
- A published or approved episode pins its closer hold and caption layout in its `module.ts` (Ep01 3 s, Ep02 5 s; both 1-line captions).
- **Regression gate**: `npm test` (numeric golden, ~2 s) after any code change; `npm run regress` (pixel stills vs the
  commit in `tests/regress-base.txt`, ~2 min) before committing shared-code or published-episode changes. `--update` or a
  new base commit only with the human's OK. Details: `.claude/skills/qa/SKILL.md`.

## Data flow
`episode.yaml` + `bible/series.yaml` + `brand.yaml` → `npm run bible` → committed JSON. `pipeline/voice.py` → `vc.py` →
`pace.py` → `out/<s>/<ep>/<lang>/paced_manifest.json` + wavs. `scripts/render-episode.ts` links that folder to
`public/narration/...`; the composition's `calculateMetadata` loads it and `ep0N/choreo.ts` `buildChoreo` turns the
timing into per-frame state (camera, focus, cards, callouts).

## Where to change X
- **New 3D part**: id in `series/<s>/remotion/bike/parts.ts`, mm in `dims.ts`, component in `bike/<Group>.tsx` inside
  `FocusPart`, mounted in `bike/Bike.tsx`, anchor in `bike/anchors.ts`, row in `scripts/model-sheet.ts` GROUPS.
  Prove with `npx tsx scripts/model-sheet.ts --only=<group>`. A part that must not change an approved episode is **opt-in**: a Bike prop gates it
  (Ep03 `rdDetail`: detailed rear derailleur + shift paddle, `bike/RearDerailleur.tsx`) and its id goes in `OPT_IN_PART_IDS`, not `PART_IDS`
  (the Ep01/Ep02 choreos and goldens list `PART_IDS`; a new episode's choreo uses `PART_IDS_ALL`). The derailleur's pose comes from
  `driveline.ts` (`DriveSpec.swing`, `rdLinkAt(dz)`): one place for the chain, the pulleys and the parallelogram.
- **New 3D prop (no part id)**: `ep0N/props3d.tsx`, mounted in `Ep0N.tsx`.
- **New episode**: `/new-episode` → `/narrate` → copy `ep02/` to `ep0N/` (Ep02 is the model) → register in
  `series/<s>/remotion/index.tsx` → `npm run bible` → `npx tsx scripts/choreo-report.ts --ep=<s>/ep0N` → storyboard.
  Once approved: pin the closer hold in `module.ts`, copy `paced_manifest.json` into `episodes/<ep>/fixtures/`, add its
  golden (`choreo-golden.ts --ep=... --update`, human OK).
- **New series**: `/new-series` (bible + `series/<slug>/remotion/index.tsx`, auto-registered by `src/Root.tsx`). Still
  road-bike-specific: `scripts/model-sheet.ts` (GROUPS, composition id) and `scripts/part-ids.ts`.
- **New SFX**: synthesize in `scripts/make-sfx.py` → `public/sfx/*.wav`; play in `Ep0N.tsx` (volumes live there);
  list under `sfx:` in `series.yaml`. One hub sound per episode.
- **Captions / cards / callouts / progress bar look**: `series.yaml` (`captions`, `cards`, `overlays`) + `shared/Captions.tsx` (Ep01/Ep02 pin `CAPTIONS` in `module.ts`), `ProgressBar.tsx`,
  `SpecTagCard.tsx`, `RecapCard.tsx`, `Callout.tsx`, `calloutLayout.ts`. Content in `episode.yaml`; timing in `choreo.ts`.
- **Camera move**: a `Shot` in `ep0N/choreo.ts`; limits from `series.yaml look.camera`; check with `choreo-report.ts`.
  The rig (orbitOf/moveNeeds/movePlan) is still copied in both choreo files: extract to `shared/` the next time it
  changes (boy-scout), guarded by `npm test`.
- **Ghost / focus**: `push(frame, solid, ghost)` in `choreo.ts`; look in `series.yaml ghost:`; shader `shared/toon.tsx`, `focus.tsx`.
- **Brand closer / watermark**: `brand.yaml` + `shared/brand.tsx`.
- **Render flags**: `scripts/render-episode.ts` header; encode defaults `remotion.config.ts`.
- **QA**: `scripts/qa-video.sh` (+ `spike-check.py`), `choreo-report.ts`, `edge-contrast.py` + `part-ids.ts`, regression gate.
- **Pacing / voice**: bible `pacing:` / `voice:`, per-beat `pause_*_ms`; code in `pipeline/`.
- **Cover (TikTok/Reels)**: `shared/EpisodeCover.tsx` + `ep0N/Cover.tsx` (registered in `index.tsx`); see `/publish-kit`.
- **Publish / release**: `publish.md` via `/publish-kit`; `scripts/stage-release.sh` via `/release`.
- **Git hooks / CI**: `lefthook.yml` (installed by `npm install`), `.github/verasic-governance/hooks/` (block direct push to
  `main`), `scripts/hooks/commit-msg` (verasic commit checks, trailers kept), `.github/workflows/ci.yml` (job `ci`:
  typecheck, Python syntax, `npm test`). The verasic skills they use are vendored in `.agents/skills/`.
