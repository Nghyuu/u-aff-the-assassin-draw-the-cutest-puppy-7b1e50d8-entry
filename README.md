# Puppy in a Teacup

[![Bounty](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![Rank](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/Nghyuu/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8-entry/rank.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![Reward](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/Nghyuu/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8-entry/reward.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)

A tiny cream-and-tan puppy curled up inside an oversized pastel-blue teacup on a saucer — floppy ears draped over the rim, big glossy dark eyes looking up, tiny paws over the edge, gentle steam curls rising, all in a warm soft kitchen with window light and bokeh.

## How it works

`main.ts` is a pure TypeScript program (Node stdlib only) that draws the image entirely with code — no photos, no downloaded artwork, no image libraries:

- A hand-rolled rasterizer: ellipses, rotated ellipses, scanline polygon fills, and sampled quadratic-bezier paths, with per-pixel alpha blending.
- The scene is rendered at 3x supersampling (3072×3072) and box-downsampled to 1024×1024 for smooth edges.
- The PNG is encoded by hand (zlib deflate + CRC32 chunks) — no image library is used anywhere.

## Run

```sh
MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts
```

It writes exactly one file: `$MAKEFUN_OUTPUT_DIR/entry.png` (1024×1024 PNG, under 1 MiB). It throws if `MAKEFUN_OUTPUT_DIR` is unset and never writes anywhere else.

## License

MIT — see [LICENSE](LICENSE).
