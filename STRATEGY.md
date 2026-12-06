# Strategy — "Puppy in a Teacup" (entry 2)

## Concept
Entry 1 was a honey-gold puppy standing on a grassy hill under a peach sky
(R1 #1,046/1,618 — 46 places outside the top 1,000). This entry is genuinely
different: a different puppy, a different scene, a different composition.
A small cream-and-tan puppy curled up inside an oversized pastel-blue teacup
on a saucer — floppy ears draped over the rim, big glossy eyes looking up,
tiny paws over the edge, gentle steam curls, warm kitchen light. The "puppy
in a teacup" image is instantly readable as cute at first glance: oversized
eyes, tiny paws, and the teacup makes the puppy look even smaller and more
precious.

## Technique
Pure TypeScript, Node stdlib only. Own rasterizer (ellipses, rotated
ellipses, scanline polygons, sampled quadratic-bezier paths), 3x
supersampling with box downsampling, hand-rolled PNG encoder. Deterministic
— no randomness, no clock — so the two grader runs produce byte-identical
output. Verified locally: 1024×1024 PNG, 49,083 bytes (well under 1 MiB).

## Why it should win
- First-glance cuteness: huge glossy eyes, blush, tiny tongue, paws over the
  rim — the whole face is the hero, centred and large.
- Craft: clean centred composition, warm cream/blue/honey palette, soft
  window light, bokeh, steam, sparkles, and a heart biscuit for detail.
- Originality: a teacup scene, not another puppy on grass — a fresh take
  against a field of generic puppy portraits.
