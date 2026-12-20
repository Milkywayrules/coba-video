---
name: publish-kit
description: Write the publish kit for an approved coba-video episode - one caption mirrored on TikTok, Reels and Shorts, a YouTube Shorts title, hashtags, and the cover frame. Use when the final is approved ("publish kit", "caption for ep02").
---

# /publish-kit `<series-slug> <episode-folder>`

Writes `series/<slug>/episodes/<ep>/publish.md`. Copy the shape of the previous episode's `publish.md`.

## Rules (human decisions)

- **One caption everywhere** (TikTok, Instagram Reels, YouTube Shorts description, Threads). Only YouTube gets an extra
  **title** (≤ 100 characters). YouTube = Shorts only (9:16, ≤ 3 min); no long-form upload.
- **No AI disclosure line** (human decision 2026-12-17). Revisit only if a platform's rules require it for this content.
- The human posts manually. No account automation.

## Caption

Short paragraphs, one idea each; the comment question stands alone on its own line (human, 2026-12-20). Prefer a
real debate or a question with an easy answer ("team loud or team silent?"); never "comment YES if" engagement bait.

1. Line 1: the hook as a promise (what the viewer gets), not clickbait. Must be true to the video.
2. Line 2: one concrete detail from the episode + a question that invites comments.
3. Line 3: "Episode N of <series name>. Follow for episode N+1: <the teaser question>."
4. Hashtags: 5–7. Series tags (`#roadbike #cycling`), format tags (`#howitworks #engineering`), one topic tag, then
   `#learnontiktok` (TikTok only, harmless elsewhere) and `#shorts` (YouTube only, harmless elsewhere).
   No brand names (Shimano, SRAM, …), no trending tags unrelated to the video.

## Cover

Covers may differ per platform (human, 2026-12-20).
- **YouTube Shorts**: a frame of the video. Pick 3 candidate frames (title card moment, the most surprising visual, the
  finished thing), send them full-resolution, note the human's pick and its timestamp in `publish.md`.
- **TikTok / Reels**: an uploaded PNG from the episode's cover composition (`shared/EpisodeCover.tsx`; Ep02 example
  `series/road-bike/remotion/ep02/Cover.tsx`): the episode's own scene at one frame (`sceneOnly`), a title spec tag and an
  `EP N | <SERIES TITLE>` stat tag, everything inside the 3:4 profile-grid crop (rows 240..1680), no new styles. Check it
  with `--props='{"showCrop":true}'` and a 3:4 crop preview; the scene must not touch the cards.
  Render: `npx tsx scripts/storyboard.ts --id=<Comp>-Cover --frames=<N> --out=...`.
Pick the moment that shows **the part the episode is about**, big and close (human, 2026-12-20: the ratchet + pawls beat
the whole bike, "the whole bike is less interesting"), and always show the episode number.
Name: `<NNN>-<NN>_<slug>_en_cover_vNNN.png`.

## Pinned comment (optional)

A first comment the human posts and pins on each platform after publishing. Use it only when the fact-check names a likely
"well, actually" that the video leaves out on purpose (a rare exception, an edge case); one or two plain sentences, no links.
Source: the `research.notes` of `episode.yaml`. Write it as a `## Pinned comment` section in `publish.md`, or "none"
(human, 2026-12-20).

## After

Never ask the human for the post links: they give them when they have them (human, 2026-12-19).

Status → `ready_to_publish` (with the human's approval of the final), then /release. After the human posts: fill
`published:` in episode.yaml with the URLs, status → `published`, roadmap row. Append the episode's on-screen facts to `bible/canon.md` as soon as the final is approved (the next
episode's script is checked against it).
