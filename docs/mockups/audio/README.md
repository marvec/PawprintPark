# Audio review page (milestone 11)

`/mockups/audio/` on the dev server (`bun run dev` → http://localhost:5427/mockups/audio/). Everything is synthesized
in code (PRD §16): no audio files. Click or press a key once to switch the sound on (browsers need a gesture).

What to listen to:

- **Animal calls**: every v1 species, grouped by biome. Each card shows its body plan, the plan's voice and the
  species' tuning. One voice per body plan: hoof bleat, cat roar, dog yip, bear growl, small squeak, pachy trumpet,
  pinniped bark, bird-walk cluck, bird-perch squawk, penguin bray, lizard hiss, turtle puff. "Baby" plays a baby's
  call (higher and shorter), "Random individual" an animal's own small variation.
- **Music**: Day (76 bpm: marimba, plucks, pad, round bass, soft drums) and Night (62 bpm: kalimba, pad, distant
  bells, crickets), and the 3-second crossfade the game uses at dusk and dawn.
- **Fanfare and UI sounds**: the level-up fanfare (it ducks the music), click, toggle, open, close, buy, error, chore,
  shutter, place and alert.
- **Where the call comes from**: the listener in the middle facing up (the keeper, facing the way the camera looks);
  tap or drag to put the animal anywhere, or let it circle. Calls pan left and right and fade out by 70 m.

Keys: Space music on/off, ←/→ species, 1–8 biome, Enter play, P play in the positional demo, C circle, N day/night,
F fanfare, B baby, M mute. Sliders for master, music and sounds volume.

![The audio review page](audio-desktop.jpg)
