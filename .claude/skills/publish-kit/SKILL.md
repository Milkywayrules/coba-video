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

Pick 3 candidate frames (title card moment, the most surprising visual, the finished thing), export them at full
resolution, send them to the human, use their pick. Note the timestamp: YouTube Shorts only lets you choose a frame
from the video; TikTok and Reels also accept the PNG. Name it `<NNN>_<slug>_epNN_en_cover_vNNN.png`.

## After

Never ask the human for the post links: they give them when they have them (human, 2026-12-19).

Status → `ready_to_publish` (with the human's approval of the final), then /release. After the human posts: fill
`published:` in episode.yaml with the URLs, status → `published`, roadmap row. Append the episode's on-screen facts to `bible/canon.md` as soon as the final is approved (the next
episode's script is checked against it).
