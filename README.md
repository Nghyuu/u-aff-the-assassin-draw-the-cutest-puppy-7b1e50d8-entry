# Draw the Cutest Puppy

[![Bounty](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![Rank](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/Nghyuu/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8-entry/rank.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)
[![Reward](https://make.fun/badge/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8/Nghyuu/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8-entry/reward.svg)](https://make.fun/bounty/u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8)

A program that draws one cute puppy image entirely with code — no photos,
no assets, no network. It renders a cartoon puppy with an oversized head,
huge glossy eyes, floppy ears and tiny paws, sitting on a grassy hill under
a soft peach sky, with a little red ball and floating hearts.

## Run

```sh
MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts
```

Writes `entry.png` (1024×1024 PNG, under 1 MiB) into `$MAKEFUN_OUTPUT_DIR`.

## How it works

`main.ts` is a small software rasterizer in pure TypeScript (Node stdlib
only): it paints filled circles, ellipses, rotated ellipses, polygons and
bezier strokes into a 3× supersampled RGBA buffer, downsamples to
1024×1024, and encodes the PNG by hand with `node:zlib` deflate and manual
PNG chunks. See `STRATEGY.md` for the drawing approach.
