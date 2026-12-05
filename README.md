# ASCII animals lab

A tool for dialing in animated ASCII animals by eye, then saving them as JSON frames a site can play.

Animals (koi, swallow, butterfly, jellyfish, sea turtle) are parametric models in `src/ascii/models/`, drawn as colored glyph cells. Every control re-renders the looping preview live at its shipping size, and the Flock controls draw several instances with seeded positions, sizes and timing.

## Use

```bash
bun install
bun run dev      # open the lab at http://localhost:5173
bun run lint
bun run test
```

- **Save** writes `src/ascii/<name>.json` (frames, fps, style, palette and per-cell colors) and `src/ascii/<name>.config.json` (control state). Saving only works on the dev server.
- **Load** reopens a saved config.
- Play a saved loop with `AsciiAnimation` from `src/ascii/AsciiAnimation.tsx`. It holds a still frame under reduced motion.

## Adding an animal

Write a model `(config, grid) => void` in `src/ascii/models/`, then register it in `src/ascii/animals.ts` with the controls it reads.

## Credits

The cell rendering approach and several models are adapted from Mukund Kapoor's [ascii-chrome-theme](https://github.com/Mukundkapoor26/ascii-chrome-theme) (MIT, see `src/ascii/LICENSE-ascii-chrome-theme`).
