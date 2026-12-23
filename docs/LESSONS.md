# Lessons learned

A running retrospective. Add an entry whenever a review round teaches something that should change how we work.
Topic sections hold the standing rules; "Review rounds" logs each round, oldest first (newest at the bottom).
Each lesson says what happened and the rule we now follow (and where that rule lives).

## Series 001 road-bike, episode 01 (2026-12)

### Story and truth
- Re-reading the script found two wrong claims after many visual rounds ("the first bikes had pedals on the front
  wheel": the first bikes had no pedals; "34 ÷ 30 is barely one turn": it is 1.13). **Rule:** re-check every claim
  word by word at review level 1, even for waived-research topics. (CLAUDE.md, Truth comes first)
- The voice speed was fine but the video felt rushed: almost no gap between sentences or beats, cards gone before they
  could be read, camera always moving. **Rule:** plan breathing room: pauses between beats (longer before "But…"),
  short pauses between sentences, camera holds after moves, cards on screen at least 0.3 s per word + 0.5 s.
  Round 8 implementation: bible `pacing:` (sentence 350 ms total, beat 500, before "But..."/payoff 800, after reveal 700, per-beat `pause_after_ms`),
  inserted by `pipeline/pace.py` after TTS (no re-generation); bible `look.camera` limits (peak 20 deg/s orbit, 0.8 ln-dolly/s, moves >= 0.9 s, 0.6 s hold,
  sine in-out); bible `cards.min_read` (max(1.5 s, 0.3 s/word + 0.5)). A move written for the old timing is usually far too fast: the limits stretch it, so
  start long moves in the pause BEFORE the word they land on, and never follow a fast-growing subject frame by frame (frame its final size, or smooth the follow).
- Story spine documented in `docs/STORY-PATTERNS.md`; choose one per series.

### Look
- Light (rim-colored) outlines looked soft and "statement-less"; dark ink lines look bolder. Line width must be constant
  on screen, not proportional to part size, or big parts get heavy lines.
- Ghost settings: body opacity barely matters; what the eye sees is the ghost's edges. Tuning ghost numbers in a storyboard
  was a dead end: judge the ghost in motion.
- Ghost is context, never the subject: **the part being explained, or pointed at, is always solid.** Ghost is fluid:
  show it only when it helps, and it can switch between parts (any parts, any sequence: A->B->A, A->B->C->D...). (bible `ghost.focus_rule`, GLOSSARY)
- Ghost → solid must materialise in the real color; blending through the ghost color makes the part flash white.
  Ghost parts right in front of the lens must fade out.
- Tires vanished against asphalt (both near-black); the fix was a lighter road, not a light outline. Check with a
  low-vision simulation (blur, low contrast, dim) instead of trusting one phone.

### Motion and code
- Wobble came from parts whose transforms were left undefined when idle, so parallel render tabs kept stale values.
  **Rule:** every animated value is set explicitly every frame (pure function of the frame).
- Fast camera jumps feel like cuts and can cause discomfort on phones; limit camera speed and ease every move.
- Automatic check worth keeping: per-second consecutive-frame difference, flag spikes > 2.5× neighbours, then look.

### Process
- Review levels that saved the most rework: model sheet (one part alone, three angles, three modes) before the storyboard;
  storyboard (real key frames) before video; half-resolution rough cut before final.
- Subagents at maximum effort for every task wasted budget. Use the policy table in CLAUDE.md.
- Uncloned TTS voices are a lottery: clone from a vetted reference clip, make several takes, pick by ASR, and seed each
  take so narration can be regenerated.
- Media never goes in git history; deliverables go to GitHub releases via the staging-branch workflow (CLAUDE.md).
- Review files in `out/` (panels, audit tables) are temporary; anything worth keeping is copied here or into the bible.

## Review rounds (oldest first)

### Round 9 (v003 review)
- A callout must never point at a part that is out of frame: the camera moved on while the "50 TEETH" / "11 TEETH" tags were still up. **Rule:** a callout is drawn only while its anchor projects inside the stage zone (`shared/calloutLayout.ts`, fades out otherwise), and `scripts/choreo-report.ts` lists every frame where an anchor is off-screen or two tags overlap. Plan the camera hold around the callouts, then move.
- The "first pedal bikes" gag put pedals and a giant wheel on the modern frame: physically incoherent. **Rule:** a historical object is its own asset (`bike/HighWheeler.tsx`) and the current build steps back as Ghost; never deform the modern bike into it.
- A drivetrain shown without its chain looks wrong: show the chain as Ghost (context) when it is not the subject.
- A teaser that opens on a wide all-ghost bike with a tiny marker is weak. Continue from the payoff's solid bike and dive smoothly to the target. A floating marker was rejected too ("floating is not an AHA"): the teaser is a reveal instead, an x-ray cutaway (hub + cassette turn Ghost, the hidden ratchet and pawls appear inside, teeth light teal with a self-generated tick each). Ghost the spokes there: coasting spokes smear into streaks in a close-up.

### Round 10 (v004 review)
- A swap of two objects in the same spot (high-wheeler over a Ghost bike) reads as confusion. **Rule:** hide the first object completely, let the new one ROLL IN along the road (wheel spin follows the distance), stand alone, then roll out as the first returns. No drops from the air.
- A cutaway must read at a glance: pawls INSIDE a clean round ratchet ring (never sticking out like spikes), unlit teeth dark teal, lit teeth bright teal. The reveal should fill the frame (give the camera a taller stage rect via `top` / `bottom`), but the dive speed limit decides how close it can get in time.
- A deep dive to a point (shot option `panLead`) must lead with the pan: with the default weighting the destination swings out of frame first and returns only at the end. The same option keeps the bike in frame during the ratio pull-back.
- The closer is the headline: tagline ~80 px, CTA in the caption font (Montserrat 900) ~112 px on two lines, handle 48 px; the layout measures the line count (`measureText`) so the stack stays centred.
- SFX levels are measured, not guessed: ffmpeg `astats` on the final mix (voice peak about -3 dBFS); ticks and tocks sit 12-15 dB below it.

### Round 11 (Ep01 final)
- A pull-back towards a target that sits ahead of the subject (the ruler in front of the bike) pushes the subject out
  of frame if the pan leads the zoom. Measure the subject's screen bounds per frame (projectToScreen) before rendering;
  here the pan had to lag the zoom (`panAhead: -1`), not lead it.
- Ghost parts that pass right in front of the lens in a close-up read as pale slabs with hard edges: hide them for the shot.
- The full-resolution render does not normalize loudness: the final gets a two-pass linear loudnorm to -14 LUFS
  (TP -1.5), video stream copied, `+faststart`.
- A subagent that sees a stray "stop" in its context stops; when an agent is cancelled by accident, re-run the work in
  the main session rather than re-briefing a new agent with the confusing context.

### Round 12 (skills built)
- Skill/agent frontmatter is YAML: a `: ` inside an unquoted `description` breaks parsing and the skill may not load.
  Parse every frontmatter after editing (`yaml.safe_load`).
- Rough-cut loudness with single-pass loudnorm landed at -14.7 LUFS; rough cuts now use the same two-pass linear loudnorm as the
  final. `scripts/qa-video.sh` caught it: run it on every rough cut and final.
- `gh release view` fails from cloud sessions (no GraphQL); use `gh api repos/{owner}/{repo}/releases`.
- Project skills hot-load into a running session; project agents (`.claude/agents/`) only register when a session
  starts. Until then, brief a general-purpose agent with "act as the agent defined in .claude/agents/<name>.md".
- The research gate needs source sites on the network allowlist (en.wikipedia.org, www.sheldonbrown.com added
  2026-12-17). A fact-check without opened sources is "knowledge-only" and cannot close the gate.

### Round 13 (Ep02 script + narration)
- The human's best script idea came from everyday experience (the fixed-gear bike as the opposite of a freehub):
  ask "what does the viewer already know that shows the opposite?" when writing problem beats.
- A line approved by the human can still fail the fact-checker's pass bar later (one T2 source): change it, log it in
  `status_log`, and tell the human; don't keep a weak claim because it was approved.
- ASR splits compounds ("free hub" for "freehub") and the WER check flagged a perfect take. `voice.py` now joins
  adjacent ASR words that form a script word before scoring.

### Round 14 (Ep02 voice + new beats)
- ASR can't hear glitches: "congratulations" came out broken with WER 0. `voice.py` now flags words the ASR is
  unsure of (probability < 0.5) and prefers takes without them. The human still listens to every narration.
- Voice drift: cloning from a 2.4 s seed clip gave a higher, shriller, over-excited narrator (Ep02 median 287 Hz vs
  Ep01 247 Hz). The reference is now the 12 s casting sample, and each beat gets 4 seeded takes; the pick is the take
  closest to the bible's voice profile (pitch, brightness, pace). Constant high excitement and big pitch swings tire
  viewers: calm and warm beats hyped.
- Continuation (prompt) mode with an Ep01 clip was rejected: it sounded robotic, like old TTS, and ran faster.
- Ellipses in `say` ("goes... tick... tick...") give the TTS and the pacer real breathing room.
- Exclamation lines (hook, payoff) still come out about 1.5 semitones above the target: give them more takes or
  calmer punctuation before accepting a big profile distance.
- Fact-check catches: "more pawls = faster clicks" is false for in-phase pawls (only teeth set the click rate);
  "stiffer springs = louder" had only a magazine + a personal blog (cut). Check the claim against OUR model too,
  not only against sources.
- Casting pack: one narrator = a few approved clips of the same cloned speaker in different moods (explain, hype).
  Episodes clone from the pack, never from each other. Beats carry `mood`, so each episode has an energy arc
  (Ep01 had one flat excited level). The hook goes low and curious, then lifts on the punchline.
- Length: soft limit 120 s, hard cap 150 s (human; raised to 140 / 170 in Round 15). Past the soft limit the human decides case by case: keep it
  (e.g. 134 s) or move the extra to another episode.
- Review files: one short file per comparison, not one long merged A/B file.
- Release workflow bug found when Ep01 went public: `jq '.draft // true'` reads `false` as missing, so every release
  stayed a draft. Test a workflow's "other" branch (here draft=false) before relying on it.
- Voice scoring on short lines: the pitch tracker jumps an octave (a ~370 Hz line read as 185 Hz), and words/s over
  the whole clip punishes deliberate pauses. `voice.py` now folds octave jumps around the anchor's pitch, measures
  pace on speaking time only (gaps under 0.3 s), skips pace on lines under 8 words, and `--rescore` re-picks from the
  saved takes without new TTS (minutes, not an hour). Flags on Ep02 fell from 8 to 5.
- Never clone from a clone. Mood anchor clips (cloned from the casting sample, then used as the reference for lines)
  made every Ep02 line muffled, "talking in a bottle" (the human): 3.5-8.5 dB less presence than the casting sample.
  An EQ could not restore it. Lines now clone straight from the casting sample; moods are style prompts + profiles.
  The new clarity score in voice.py (presence 1.5-6 kHz vs body 80-800 Hz, compared with the reference) catches it.
  Lesson for checks: our numbers (pitch, brightness, pace) all looked fine while the voice was plainly wrong to the
  ear. When the human hears a problem the checks miss, build a measure for it and calibrate it on the bad example.
- Captions came from the ASR transcript, so a misheard word would be shown on screen (Ep02 drive: "PADDLE AND THE
  PAWS"). `voice.py` now writes caption words from the script with the ASR's timing (`script_words`); the ASR's digits
  are kept where the words match ("1885"). Ep01 was checked: nothing misheard reached its captions.
- The TTS cannot say some words ("derailleur": 4 of 4 takes wrong). Bible `voice.lexicon` respells them for the TTS
  only; the script, captions and cards keep the real word.

### Round 15 (2026-12-19): the VoxCPM "beep", voice conversion, recap beat

- Ep02 narration had a faint "beep" on every word (human), worst on some takes, absent in Ep01 and in the casting
  sample. A low-pass test settled it: cutting above 15 kHz changed nothing, above 11 kHz only made it fainter, so it sits
  partly inside the voice band and no filter fixes it. Averaged-spectrum "tonality" scores did not match the human's picks:
  don't trust a metric for this before it agrees with the ears.
- Fix: voice conversion (Chatterbox VC, MIT) after TTS, towards the same casting sample: timing within 2 %, words intact,
  the beep gone (human: "so much better"). TTS still gives the performance; VC gives the clean voice. Output is 24 kHz.
- Pitch-shifting the target clip to make an "in-between" voice sounded bad (human: M3/M5 rejected). To change a voice,
  use a real new target clip, not a shifted one.
- Recap beat before the teaser (human): a staggered checklist of what this video covered, only facts already stated.
  Recap length depends on the episode (about 5-12 s), so caps went up 20 s: soft 140 s, hard 170 s, closer included.
- Brand closer 3 s -> 5 s (stack holds ~3.7 s to read and follow). A published episode pins its old value in its module
  (Ep01 `EP01_END_HOLD_S = 3.0`), so a brand change never alters a re-render of it.
- Hook (human, after the Ep02 rough cut): a spoken "tick... tick..." alone doesn't hook; viewers must HEAR the real
  thing first. Cold open (~1 s) on the real sound, then the real sound under the spoken words, synced to the physics.
- Review hand-offs now end with "Fixed before you saw it" + "Proposals" (CLAUDE.md). The human wants Claude's own
  corrections and upgrade ideas at every level, not only fixes of what broke.


### Round 16 (2026-12-19): hook cold open

- The hook said "tick... tick... tick" but the viewer never heard the real sound. Fix: a 1 s cold open (`pause_before_ms: 1000` on the hook beat, `pipeline/pace.py`,
  `lead_s` in the paced manifest, `BeatTiming.leadS`) with only the real freehub click. **Rule:** a sound effect is the picture's physics: the click times are
  decided first (spoken ticks get a click in the gap right after the word, the rest is a decaying coast) and the wheel angle curve is built through them
  (monotone cubic), so one click = exactly 15 degrees of wheel turn relative to the freehub body. ASR word STARTS after a pause are early (they include the silence),
  word ENDS are right: place sounds from the ends. Cold open click level was measured (ebur128 on the render, -20 LUFS in the first second; the plain tick only reached
  -25 at 6 clicks/s, hence `freehub_tick_close.wav`).

### Round 17 (2026-12-19): hook B, TICK timing, cranks, tick sound
- ASR word starts after a pause are early (they swallow the silence): anything keyed to `start` (highlight, pop) leads by up to 0.3 s.
  Key such visuals to the word end minus a measured length (Ep02 `retimeTicks()`, within 1 frame).
- Check motion requests against the drivetrain before building them: cranks at 85 rpm in 50×11 force the wheel to ~49 km/h, so
  "pedals turn, then stop on 'Stop'" cannot lead into slow coasting ticks. Kept the cranks still (true for a coast) and said why.
- Sound-design A/Bs: loudness-match every option (louder always sounds "better"); very sharp ticks hit the peak ceiling first,
  so a crisp tick can't reach −20 LUFS at 6 clicks/s without more body or a limiter. Test at slow, fast and spin-down speeds.
- The human may break continuity with earlier episodes when a better option exists: the series is meant to improve.

### Round 18 (2026-12-20): covers, regression gate
- Covers: show the part the episode is about, big and close (the ratchet + pawls beat the whole bike), plus the episode
  number. Text only inside the 3:4 profile-grid crop. Platforms may differ (YouTube = a video frame). → `/publish-kit`.
- Remotion `<Freeze>` did not reach the R3F scene: render the cover as a still of a full-length composition at the frame.
- Any code change: `npm test`; shared code or published episodes: `npm run regress` too (`.claude/skills/qa`).

### Round 19 (2026-12-20): Ep03 script, progress bar, 2-line captions
- Fact-check before review again paid off: 4 rewordings, 0 cuts (guide moves up OR down; slack appears on the SMALLER cog;
  "one fixed step" of cable; name what each limit screw prevents). Re-verify the key quotes yourself (curl + exact phrase).
- Progress bar: the human picked "F" (segments per build step + big orange step number, no word STEP) after 3 rounds.
  Show options on real frames, next to a spec tag, at early / middle / end. "Variations" can mean other STYLES, not
  only other layouts: ask or show both.
- Captions: the human wants whole phrases (up to 2 lines) and a FIXED top: one line or two, the first line starts at the
  same height (`captions.anchor: top`). Their check of the real posts moved the platform-UI line from 76% to 80%.
- Look changes go in the bible; published / approved episodes pin the old look in `module.ts` (like the closer hold), and
  `npm run regress` proves they did not change. Delete rejected preview variants once the human picks.
- Beat break (pattern interrupt): at most one per episode, at the "aha", ~1.5 s with no voice: the picture (and its one
  real sound) explains. Ep03: the chain climbing in the guide beat.

### Round 20 (2026-12-20): Ep03 detailed rear derailleur (model sheet, r01 -> r03)
- The old simplified derailleur has a FIXED cage pivot, so the chain cannot close on cogs 19+ (`getDrive` throws). Ep03's "guide follows the cog" needs the
  pivot to move with the cog: `DriveSpec.swing` + `rdLinkAt(dz)` in driveline.ts, one place for the chain, the pulleys and the parallelogram (opt-in via `rdDetail`).
- r01 hid the fixed pins inboard behind the cassette (not how a derailleur is built; the human lead caught it). r02 is built like a real one: the B-knuckle on the hanger tab
  (behind/below the axle, outboard of cog 11) carries the fixed pins, two equal black links run inboard to the P-knuckle (moving pins + cage pivot). A planar
  parallelogram CAN lower the guide: the pin axes are tilted ~33 degrees from vertical towards the spokes, so the swing is a circle in a tilted plane (inboard AND down/back).
  Found by a numeric search (random multi-start + refine) on the real chain solver, not by eye. The whole-derailleur rotation about the hanger bolt was tried and
  was not needed (it moved the gap by about 1 mm), so it is not modelled.
- Acceptance is a number, not a look: guide-pulley tooth tip to cog tooth tip, cogs 11..30. r02 got 4.8-10.2 mm only by putting cogs 17-30 on the 34 ring, because the
  detailed derailleur used the 102-link chain of Ep01/Ep02. That chain is 6 links too short for this frame (50x30 plain wrap = 104.9 links; chainstay 410 mm).
  **Chain-length rule (r03):** big ring + big cog wrap, plus 2 links, rounded to an even count = **108 links**. It is opt-in: `CHAIN_LINKS_RD_DETAIL` (dims.ts), used
  only when `DriveSpec.swing` is true (so Ep01/Ep02 keep 102 and stay byte-identical; the Chain instance capacity follows `rdDetail`). With 108 links every cog 11-30
  closes on the 50 ring, as on a real bike (no more `RD_SMALL_RING_FROM`; the model sheet shows 50x11 and 50x30). 34x30 also closes; 34x11 does not (the chain is too long
  for the small-small combination, which a real bike also avoids).
  r03 slant parameters (one place, driveline.ts): pin axis 38 deg from vertical (rear view), 34 deg (side view); link 54.1 mm; cage hangs 15.8 mm below the P-knuckle pins.
  Guide gap on the 50 ring: 5.9 / 6.3 / 7.0 / 8.1 / 9.5 / 9.0 / 8.8 / 8.9 / 6.8 / 5.5 / 9.1 mm for cogs 11..30 (band 5.5-9.5 = 4.1 mm). Cage angle -8.7 deg (50x11, tilted back)
  to +61.2 deg (50x30): 70 deg of cage rotation. Searching again after a chain change: seed from the old parameters, keep a trust region round them (pin height, link length),
  and add the pin-vs-cassette clearance to the cost (it moved the P-knuckle pins lower and cut the worst boss/cog overlap from -11.5 to -6.7 mm).
- **Return spring placement (r03):** the parallelogram return spring is NOT a coil in front of the outer link plate (r02 mistake: real road derailleurs hide it). It lies between the
  inner and the outer link plate, in the plates' own layer, diagonal from the inner link's fixed pin (B2) to the outer link's moving pin (P1), ends on the pins, slim enough for
  the gap between the plates; the outer plate covers most of it from the side. It stays its own part id `rd_springs` (with the cage spring, which coils round the P-knuckle's pivot).
- Check collisions of swept parts numerically (pins vs cog tips at every z they pass), and check the shading at the real viewing angle: a slanted black plate gets
  a strong fresnel rim and reads grey (fix: `rimScale` / `rimStart` on that mesh).
- A model-sheet tile of a tiny part (screws, 15 mm) is framed from inside the camera's 0.5-unit near plane and drawn half-clipped (black hull blobs): `ModelSheet`
  now pads boxes smaller than 22 mm; `frame` frames a row on other ids than it draws (context rows: derailleur + cassette + chain + stays).

### Round 21 (2026-12-20): Ep03 storyboard (level 2b, r01)
- **Camera limits decide the shot list, not the other way round.** A pull-out from a cassette close-up to the whole bike is ln(zoom) ~1.9 = 3.8 s at the bible's 0.8/s zoom cap
  (`PEAK * zoom / max_zoom_per_s`). Author arrival times from `choreo-report` ("STRETCHED, needs X s"), start each move after the previous arrival + hold, and re-orbit by <= ~40 deg per 3 s.
  A cold-open close-up therefore needs ~2.3 s of hold before the pull-out can arrive at the end of the hook.
- **Spokes smear in close-ups.** The rear wheel's blur spokes (wheelBlur > 0.09 rad/frame) turn into huge white streaks near the lens. Close-up beats use the wheel without `spokes_rear`
  (hub/rim/tyre only) and a frame-only Ghost context; the full bike (spokes included) is only for wide beats (cable, index, payoff).
- **A static anchor for a part on the moving derailleur is wrong; one for a part on the fixed hanger is right.** The limit screws sit on the B-knuckle (fixed), the PART_ANCHORS entry was
  50 mm off; `LIMIT_SCREWS_AT` (RearDerailleur.tsx) is computed from the same geometry as the mesh.
- **P-knuckle vs cog 11 (the r20 number, per chain position):** boss pin 1 reaches 6.7 mm inside the cog-11 tip circle with the chain on 14T/15T (7.5 mm over the whole scene's sweep
  at s ~ 3.2-3.6; ~0.5 mm inside the root circle, i.e. it touches the cog body), 2.9-4.8 mm on 17T, 0.5-2.4 mm on 19T and 21T-30T clear. Cogs 11-13T: none. So only a full sweep (parallelogram beat, limits beat)
  hits it; shifts inside 19T-30T (s 6..10) stay <= 2.4 mm (19T) and clean from 21T. Pin 2 boss: always clear (<= -3.4 mm).
- Script wording to check: the parallelogram beat's visual says a straight sideways path "leaves a big gap on the big cog". Physically a guide set for the small cogs' height
  COLLIDES with the big cog, and one set for the big cog leaves the gap at the small cogs. The Ep03 demo shows the second (guide set for cog 30 slides over to 11); the human decides whether to reword the script.
- **r02 (lead review): the named part must be >= ~35 % of the frame width when it is named.** A whole-bike wide shot (shifter, cable, derailleur all tiny) fails that. Where the camera limits cannot get
  from one framing to the next in time, cut on a sentence boundary (Ep03 `Shot.cut`): shifter close-up -> ~1.3 s cable-route wide -> derailleur close-up; index = click on the shifter, cut to the derailleur
  for the one-cog step (the chain starts 0.25 s after the click so the cut sees the whole step). Hide the rear tyre/rim in derailleur close-ups from behind (it fills the foreground). A 15 mm part (limit screws) framed
  with a +-24 mm box fills the frame but the low-poly body reads as blocks; +-45 mm keeps the pair readable on a recognisable derailleur. Arrows along z (sideways) only read from az <= -50; from az -30 they are end-on blobs.

### Round 22 (2026-12-20): immutable releases
- The repo has GitHub immutable releases on. Re-staging Ep01/Ep02 under new tags with `--public` created the releases
  already published, so the asset upload failed ("Cannot upload assets to an immutable release") and the two new tags
  (`001-01-v1`, `001-02-v1`) are burned: a tag of an immutable release can never be reused. The workflow now always
  creates a draft, uploads, then publishes, and refuses to touch a published release. Rename a published release by
  editing its title and notes only.

### Round 23 (2026-12-20): Ep03 rough cut (level 3)
- **True peak over 0 dBTP at -14 LUFS.** The paced narration beats peak at about -0.2 dBFS (about -14.5 LUFS), so the +0.5 dB to -14 LUFS has no room under TP -1.5:
  linear loudnorm silently falls back to dynamic mode and the rough cut came out at +2.1 dBTP. A -3 dBFS peak limiter in front of the loudness pass
  (`PEAK_LIMIT` in render-episode.ts, same chain in the /render final steps) gives -14.0 LUFS / -2.7 dBTP; loudness moves < 0.1 LU, so it only touches transients.
- **A rule change is shown, not argued.** Before changing a bible rule (Ep03: hard cuts in the index beat), render the beat both ways (a temporary choreo edit,
  `--beats=<ids> --no-pace`, then restore the file) and give the human one side-by-side file.
- **QA spikes on a cut-heavy episode are mostly caption flips and card entrances.** Check each with a 6-frame strip; on Ep03 all 18 were intended.
- **Explain a control from the rider's side, and check the part against a real one** (Ep03 r22). "Pull the cable / release" meant nothing to the human
  until it became "push the brake lever sideways: bigger cog, easier; small lever: smaller cog, harder" (Trek's own how-to). The model must match it:
  a flat paddle read as fake, so the right lever was remodelled as a brake/shift lever. A split screen (the hand's lever on top, the derailleur
  below, a gear counter in rider words) ties cause to effect.
- **An arrow lives only as long as its cause.** The cable-pull arrow stayed on until "lets go", so it said "pull" while the small lever let go
  (r22). End every arrow when its motion settles, not at the next cue.
- **The episode PR's description follows the approvals.** Tick the review level and update the summary in the same step as each
  `approve` commit, and give the deliverables and the merge method (merge commit) at level 4: Ep03's PR still showed
  levels 2b-4 open at hand-off (human caught it, 2026-12-22). From a cloud session: `gh api -X PATCH repos/<owner>/<repo>/pulls/<n> -F body=@file`.

### Round 24 (2026-12-23): Ep04 model sheet (level 2a, r01)
- **The small ring did not close with the detailed derailleur.** Ep03 only ever used the 50 ring, so the 108-link chain was only proven on 50x11..50x30
  (and 34x30). On 34x13..34x27 `getDrive` threw: the cage solver never searched past -0.4 rad. The 34 ring takes up 16 more teeth of wrap, so the cage must
  swing much further back (about -63 deg on 34x13, as a real medium cage does). `CAGE_BACK_LIMIT` in driveline.ts: big ring unchanged (-0.4, Ep01-Ep03
  byte-identical), small ring -1.15, which keeps 34x11 / 34x12 failing (past the wrap, the corner riders avoid). **Rule:** before a script names a gear,
  run `getDrive` on every ring x cog it shows; the model sheet group `gearmath` renders each one.
- A chain-line (cross-chaining) angle is only ~3-6 degrees on this bike (44 mm offset over a 410 mm chainstay). From above it reads only when the camera is
  nearly straight down (model-sheet view `top`, elevation 88) and the frame is tight; the episode needs a drawn angle mark, not the model alone.
- `npm run regress` needs every published episode's narration in `out/`; a fresh cloud container has none, so the gate can only run after /narrate is
  restored there. `npm test` (numeric goldens) still runs.
