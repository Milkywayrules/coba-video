#!/usr/bin/env bash
# Stage an episode's deliverables for the GitHub draft release (CLAUDE.md "Versioning and deliverables").
#   scripts/stage-release.sh <tag> <title> <notes.md> <asset> [<asset> ...]          # builds the staging repo, prints what it would push
#   scripts/stage-release.sh --push <tag> <title> <notes.md> <asset> [<asset> ...]   # ... and pushes release-staging/<tag>
#   add --public once the episode is published: the release stops being a draft. Re-stage EVERY asset then: the notes
#   (and their sha256 list) are rewritten from this run only.
# Builds an orphan repo in a temp dir with release.json, assets/ and a copy of .github/workflows/release-from-staging.yml
# (a push only triggers workflows present in the pushed commit). The workflow creates/updates the DRAFT release, uploads the
# assets with --clobber (assets already on the release stay), appends sha256 sums, and deletes the staging branch.
# Checked before anything is built (CLAUDE.md "Versioning and deliverables", template in .claude/skills/release/SKILL.md):
#   tag    <NNN>-<NN>-v<N>                                        e.g. 001-03-v1
#   title  <NNN>-<NN> · <Series short_name> · <Episode title>[ · v<N>]   ID matches the tag; " · v<N>" only (and required) when N > 1
#   notes  first line "**<title>**", then "Status:", "Source:" lines and a "### Assets" section
#   assets <NNN>-<NN>_<series>_<lang>_<kind>_v<NNN>.<ext>, kind in final|roughcut|narration|cover, ID matches the tag. Each < 100 MiB.
set -euo pipefail
push=0; draft=true
while [[ "${1:-}" == --* ]]; do
  case "$1" in --push) push=1 ;; --public) draft=false ;; *) echo "unknown flag $1" >&2; exit 2 ;; esac; shift
done
tag="${1:?tag}"; title="${2:?title}"; notes="${3:?notes.md}"; shift 3
(( $# )) || { echo "no assets" >&2; exit 2; }
repo="$(cd "$(dirname "$0")/.." && pwd)"
die() { echo "$*" >&2; exit 2; }
[[ "$tag" =~ ^([0-9]{3}-[0-9]{2})-v([0-9]+)$ ]] || die "bad tag: $tag (want NNN-NN-vN, e.g. 001-03-v1)"
id="${BASH_REMATCH[1]}"; cut="${BASH_REMATCH[2]}"
[[ "$title" =~ ^$id\ ·\ [^·]+\ ·\ [^·]+(\ ·\ v([0-9]+))?$ ]] || die "bad title: $title (want '$id · <Series> · <Episode title>[ · vN]')"
if (( cut > 1 )); then [[ "${BASH_REMATCH[2]}" == "$cut" ]] || die "title must end with ' · v$cut' (tag $tag)"
else [[ -z "${BASH_REMATCH[1]}" ]] || die "title of a v1 release has no ' · vN' suffix"; fi
[[ "$(head -n1 "$notes")" == "**$title**" ]] || die "notes: first line must be **$title**"
for h in '^Status: ' '^Source: ' '^### Assets$'; do grep -qE "$h" "$notes" || die "notes: missing a line matching $h (template: .claude/skills/release/SKILL.md)"; done
re="^${id}_[a-z0-9-]+_[a-z]{2}_(final|roughcut|narration|cover)_v[0-9]{3}\.[a-z0-9]+$"
for a in "$@"; do
  n=$(basename "$a")
  [[ "$n" =~ $re ]] || die "bad asset name: $n (want ${id}_<series>_<lang>_<final|roughcut|narration|cover>_vNNN.ext)"
  (( $(stat -c %s "$a") < 104857600 )) || die "too big for a git push: $n"
done
dir=$(mktemp -d)
mkdir -p "$dir/assets" "$dir/.github/workflows"
cp "$@" "$dir/assets/"
cp "$repo/.github/workflows/release-from-staging.yml" "$dir/.github/workflows/"
python3 - "$dir/release.json" "$tag" "$title" "$notes" "$draft" <<'EOF'
import json, sys
out, tag, title, notes, draft = sys.argv[1:]
json.dump({"tag": tag, "title": title, "notes": open(notes).read(), "draft": draft == "true"}, open(out, "w"), indent=2)
EOF
(cd "$dir/assets" && sha256sum *)
branch="release-staging/$tag"
git -C "$dir" init -q -b "$branch"
git -C "$dir" add -A
git -C "$dir" -c user.name="$(git -C "$repo" config user.name)" -c user.email="$(git -C "$repo" config user.email)" \
  commit -q -m "Release staging: $tag"
if (( push )); then
  git -C "$dir" push "$(git -C "$repo" remote get-url origin)" "$branch"
  echo "pushed $branch; check: gh run list --workflow release-from-staging.yml -L 1"
  echo "then: gh api repos/{owner}/{repo}/releases --jq '.[] | select(.tag_name==\"$tag\") | {draft, assets: [.assets[].name]}'"
else
  echo "staged in $dir (not pushed; re-run with --push)"
fi
