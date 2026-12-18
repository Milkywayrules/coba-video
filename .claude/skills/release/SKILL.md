---
name: release
description: Upload an episode's deliverables (final MP4, narration zip, cover) to its GitHub draft release through the release-staging branch workflow. Use when the human approves a final ("put it in the release", "/release road-bike ep02").
---

# /release `<series-slug> <episode-folder>`

Cloud sessions can't call the GitHub releases API; a workflow does it (CLAUDE.md "Versioning and deliverables").
Releases stay **draft** (private) until the episode is published. Tag `<NNN>-<slug>-epNN-v<N>`; a re-cut after
publishing gets `-v<N+1>`.

**After the human posts the episode:** make the release public. Download its assets
(`gh api repos/{owner}/{repo}/releases/assets/<id> -H "Accept: application/octet-stream"`), check their sha256 against
the notes, then `scripts/stage-release.sh --push --public <tag> <title> <notes.md> <every asset>` with the notes' status
line changed to "published <date>". Re-stage every asset: the notes and sha256 list are rebuilt from that run only.

## Assets (names: `<NNN>_<slug>_epNN_<lang>_<kind>_vNNN.<ext>`, bump vNNN on any change, never overwrite)

- `final` MP4 (from /render, passed /qa).
- `narration` zip: `cd out/<slug>/<ep>/<lang> && zip -q -r -X <name>.zip paced paced_manifest.json manifest.json`
  (the paced audio the final was rendered with).
- `cover` PNG (the human's pick, /publish-kit).

## Steps

1. Write the notes (markdown): one line per asset with what it is (resolution, duration, LUFS / TP for the MP4).
   The workflow appends sha256 sums.
2. Dry run: `scripts/stage-release.sh <tag> "<title>" notes.md <assets...>` (checks names and the 100 MiB limit).
3. Push: `scripts/stage-release.sh --push <tag> "<title>" notes.md <assets...>`. This is an outward action: it needs the
   human's approval of the final (`ready_to_publish`). If the permission check blocks it, show the human the exact
   command and let them approve; don't route around it.
4. Verify: `gh run list --workflow release-from-staging.yml -L 1` is `success`, the staging branch is gone
   (`git ls-remote --heads origin | grep release-staging` is empty), and
   `gh api repos/Milkywayrules/coba-video/releases --jq '.[] | select(.tag_name=="<tag>") | {draft, assets: [.assets[] | "\(.name) \(.size)"]}'`
   shows `draft: true` and every asset with its local size. (`gh release view` fails here: no GraphQL from sessions.)
5. Log it in the episode's `status_log`.
