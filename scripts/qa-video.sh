#!/usr/bin/env bash
# Automatic checks on a rendered video (rough cut or final). No AI, no network.
#   scripts/qa-video.sh <video.mp4> [--final]
# Checks: stream format (1080x1920 @ 30 fps for --final, 540x960 for rough cuts), duration, integrated loudness (-14 LUFS ±0.5),
# true peak (≤ -1 dBTP), and the per-second frame-difference spike check (scripts/spike-check.py; spikes need a look, not a fail).
# Exit code 1 if a hard check fails. Camera / callout / read-time checks are separate: scripts/choreo-report.ts (per episode).
set -uo pipefail
v="${1:?usage: scripts/qa-video.sh <video.mp4> [--final]}"
final=0; [[ "${2:-}" == "--final" ]] && final=1
here="$(cd "$(dirname "$0")" && pwd)"
fail=0
ok() { printf '  %-10s ok    %s\n' "$1" "$2"; }
bad() { printf '  %-10s FAIL  %s\n' "$1" "$2"; fail=1; }

echo "== $v"
read -r w h fps <<<"$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate -of csv=p=0 "$v" | tr ',' ' ')"
dur=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$v")
pix=$(ffprobe -v error -select_streams v:0 -show_entries stream=pix_fmt -of csv=p=0 "$v")
acodec=$(ffprobe -v error -select_streams a:0 -show_entries stream=codec_name -of csv=p=0 "$v")
size_mb=$(( $(stat -c %s "$v") / 1048576 ))
if (( final )); then want="1080x1920"; else want="540x960"; fi
[[ "${w}x${h}" == "$want" ]] && ok size "${w}x${h}" || bad size "${w}x${h} (want $want)"
[[ "$fps" == "30/1" ]] && ok fps "$fps" || bad fps "$fps (want 30/1)"
[[ "$pix" == "yuv420p" ]] && ok pix_fmt "$pix" || bad pix_fmt "$pix (want yuv420p, phones need it)"
[[ "$acodec" == "aac" ]] && ok audio "$acodec" || bad audio "${acodec:-none} (want aac)"
awk -v d="$dur" 'BEGIN{exit !(d>=15 && d<=170)}' && ok duration "${dur}s" || bad duration "${dur}s (house hard cap 170 s)"
if (( final )); then
  (( size_mb < 100 )) && ok file "${size_mb} MiB" || bad file "${size_mb} MiB (git push to the release staging branch refuses ≥ 100 MiB: raise crf)"
fi

lufs=$(ffmpeg -hide_banner -nostats -i "$v" -af ebur128=peak=true -f null - 2>&1 | awk '/Summary/{s=1} s&&/I:/{print $2} s&&/Peak:/{print $2}' | tr '\n' ' ')
read -r I TP <<<"$lufs"
awk -v i="$I" 'BEGIN{exit !(i>=-14.5 && i<=-13.5)}' && ok loudness "$I LUFS" || bad loudness "$I LUFS (want -14 ±0.5)"
awk -v t="$TP" 'BEGIN{exit !(t<=-1.0)}' && ok truepeak "$TP dBTP" || bad truepeak "$TP dBTP (want ≤ -1)"

echo "  spike check (look at each flagged second; intended reveals are fine):"
python3 "$here/spike-check.py" "$v" 2>&1 | sed 's/^/    /'
(( fail )) && echo "RESULT: FAIL" || echo "RESULT: PASS"
exit $fail
