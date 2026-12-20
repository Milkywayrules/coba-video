---
name: release
description: Upload an episode's deliverables (final MP4, narration zip, cover) to its GitHub draft release through the release-staging branch workflow. Use when the human approves a final ("put it in the release", "/release road-bike ep02").
---

# /release `<series-slug> <episode-folder>`

Cloud sessions can't call the GitHub releases API; a workflow does it (CLAUDE.md "Versioning and deliverables").
Releases stay **draft** (private) until the episode is published. Names use the episode ID `<NNN>-<NN>` (CLAUDE.md
"Versioning and deliverables"); `scripts/stage-release.sh` refuses anything else:

- Tag `<NNN>-<NN>-v<N>` (`001-03-v1`); a re-cut after publishing gets `-v<N+1>`.
- Title `<NNN>-<NN> · <bible short_name> · <episode.yaml title.en>` (`001-03 · Road Bike · How Your Derailleur Shifts Gears`);
  from v2 on it ends with ` · v<N>`. Never the public post title.

**After the human posts the episode:** make the release public. Download its assets
(`gh api repos/{owner}/{repo}/releases/assets/<id> -H "Accept: application/octet-stream"`), check their sha256 against
the notes, then `scripts/stage-release.sh --push --public <tag> <title> <notes.md> <every asset>` with the notes' status
line changed to "published <date>". Re-stage every asset: the notes and sha256 list are rebuilt from that run only.

## Assets (names: `<NNN>-<NN>_<slug>_<lang>_<kind>_vNNN.<ext>`, bump vNNN on any change, never overwrite)

- `final` MP4 (from /render, passed /qa).
- `narration` zip: `cd out/<slug>/<ep>/<lang> && zip -q -r -X <name>.zip paced paced_manifest.json manifest.json`
  (the paced audio the final was rendered with).
- `cover` PNG (the human's pick, /publish-kit).

## Steps

1. Write the notes with this fixed template (only the optional `### Notes` section is free text; the workflow appends
   the sha256 sums). Assets are listed final, narration, cover; superseded versions go last, under the same heading,
   marked "(superseded, kept)".

   ```markdown
   **001-03 · Road Bike · How Your Derailleur Shifts Gears**

   Status: draft | published <YYYY-MM-DD>
   Source: PR #<N>, commit <short sha>

   ### Assets
   - `001-03_road-bike_en_final_v001.mp4`: final, 1080x1920, 30 fps, <duration> s, -14 LUFS, TP <x> dB
   - `001-03_road-bike_en_narration_v001.zip`: paced beats + manifests the final was rendered with
   - `001-03_road-bike_en_cover_v001.png`: cover, 1080x1920

   ### Notes
   (optional, free text)
   ```
2. Dry run: `scripts/stage-release.sh <tag> "<title>" notes.md <assets...>` (checks names and the 100 MiB limit).
3. Push: `scripts/stage-release.sh --push <tag> "<title>" notes.md <assets...>`. This is an outward action: it needs the
   human's approval of the final (`ready_to_publish`). If the permission check blocks it, show the human the exact
   command and let them approve; don't route around it.
4. Verify: `gh run list --workflow release-from-staging.yml -L 1` is `success`, the staging branch is gone
   (`git ls-remote --heads origin | grep release-staging` is empty), and
   `gh api repos/Milkywayrules/coba-video/releases --jq '.[] | select(.tag_name=="<tag>") | {draft, assets: [.assets[] | "\(.name) \(.size)"]}'`
   shows `draft: true` and every asset with its local size. (`gh release view` fails here: no GraphQL from sessions.)
5. Log it in the episode's `status_log`.
