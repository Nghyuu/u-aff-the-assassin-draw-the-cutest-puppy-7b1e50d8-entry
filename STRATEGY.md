# Strategy — Draw the Cutest Puppy

## The idea
A cartoon puppy, drawn entirely in code, that makes the viewer say "aww"
in the first second. The composition is a classic cute-portrait: one puppy,
dead centre, filling most of the frame, with an oversized round head, huge
glossy eyes, floppy ears, tiny paws and a little red ball at its side. No
text, no photo, no copied art — every pixel comes from shapes computed in
this program.

## How it is drawn
The program is a small software rasterizer written in pure TypeScript on the
Node standard library:

- A 1024×1024 picture is rendered at 3× supersampling (3072×3072 RGBA
  buffer) and box-downsampled, which smooths every edge.
- Filled circles, ellipses, rotated ellipses, scanline polygons, thick
  polyline strokes and quadratic-bezier strokes are all implemented by hand
  on the buffer; there are no image assets and no drawing library.
- The PNG is encoded by hand too: `node:zlib` deflate plus manual IHDR /
  IDAT / IEND chunks with a CRC32 table.

## The puppy
- **Head:** one big round honey-gold circle with a cream forehead patch, so
  the face reads instantly even at thumbnail size.
- **Ears:** long floppy ellipses in a darker brown, rotated outward, with a
  lighter inner ear — the classic puppy silhouette.
- **Eyes:** the heart of the picture. Oversized white circles with brown
  irises, dark pupils and two white sparkle highlights each, outlined in
  deep brown so they pop against the fur.
- **Muzzle and nose:** twin cream muzzle puffs, a soft rounded-triangle
  nose with a shine dot, a gentle "w" mouth curve and a small pink tongue
  peeking out for a happy, panting smile.
- **Body:** a plump sitting body with a cream chest, front paws planted
  side by side (with toe lines), back paws peeking out, and a wagging tail
  curling up behind.
- **Blush:** soft pink cheek circles for extra warmth.

## The scene
A soft peach-to-cream sky gradient, a glowing sun, a few drifting clouds,
a rolling green hill, tiny flowers, a red ball with a cream stripe, and
small pink hearts floating around the puppy. Everything is kept simple and
low-contrast so the puppy stays the clear hero; the palette is warm cream,
honey gold and soft brown throughout.

## Verification
Run with `MAKEFUN_OUTPUT_DIR` set and check the output is exactly
1024×1024, a valid PNG, and under 1 MiB. The picture is inspected by eye
after each run and the shapes are adjusted until the puppy reads clearly
as a cute puppy at a glance.
