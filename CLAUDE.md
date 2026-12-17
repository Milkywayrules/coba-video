# Instructions for AI agents working in this repo

- Read `README.md` first, then the bible of the series you are touching (`series/<slug>/bible/`).
- The bible is law for its series: palette, fonts, caption style, voice settings, episode template.
  Do not invent new colors, fonts or card styles inside an episode; add them to the bible first.
- `bible/canon.md` lists facts already stated on screen. A new episode must not contradict it;
  append new facts after an episode is approved.
- Every technical claim in a script must be true. Prefer round, defensible numbers and say "about".
- Visuals are code (React Three Fiber parts). Never use stock footage, other creators' clips, brand logos
  (Shimano, SRAM, Campagnolo, etc.) or copyrighted music.
- Narration text must spell numbers the way they should be spoken when they go to TTS
  (the `say` field), while on-screen cards use digits.
- Only use tools/models whose code AND weights allow commercial use. Flag anything CC-BY-NC.
- Do not commit rendered video, audio or model weights: they go in `out/` or caches.
