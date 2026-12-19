# ASCII animals lab

A tool for dialing in animated ASCII animals by eye, then saving them as JSON frames a site can play.

Animals (koi, swallow, butterfly, jellyfish, sea turtle) are parametric models in `src/ascii/models/`, drawn as colored glyph cells. Valid control changes update the preview live, and the Flock controls draw several instances with seeded positions, sizes and timing. The preview uses its export dimensions on wide screens and scales down to fit on narrow screens without changing the export.

## Use

```bash
bun install
bun run dev      # open the lab at http://localhost:5173
bun run lint
bun run test
```

- Drag a slider for quick changes or type an exact number next to it. Press Enter or leave the number field to finish editing; out-of-range values are adjusted to the allowed range.
- Scrub the frame slider to pause and inspect a frame. The preview starts paused if reduced motion is enabled.
- **Save** (or Enter in **Preset name**) writes `src/ascii/<name>.json` (frames, fps, style, palette and per-cell colors) and `src/ascii/<name>.config.json` (control state). Saving only works on the dev server.
- **Load** reopens a saved config.
- Play a saved loop with `AsciiAnimation` from `src/ascii/AsciiAnimation.tsx`. It holds a still frame under reduced motion.

## Adding an animal

Write a model `(config, grid) => void` in `src/ascii/models/`, then register it in `src/ascii/animals.ts` with the controls it reads.

## Credits

The cell rendering approach and several models are adapted from Mukund Kapoor's [ascii-chrome-theme](https://github.com/Mukundkapoor26/ascii-chrome-theme) (MIT, see `src/ascii/LICENSE-ascii-chrome-theme`).
