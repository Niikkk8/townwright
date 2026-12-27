# 3D models

The trees (`tree/`) are made by `scripts/models.py`, run in Blender. They are this project's own.

The people (`crowd/`) are by Quaternius (https://quaternius.com), CC0, from https://poly.pizza. `scripts/people.py` thins them
from the originals in `art/quaternius/`.

Every other model in this folder is by Kenney (https://kenney.nl) and is **CC0 1.0** (public domain,
https://creativecommons.org/publicdomain/zero/1.0/). No credit is required; it is given anyway.

Each pack was downloaded on 24 December 2026 from Kenney's own account on OpenGameArt. The licence was read
on the pack's page and in the `License.txt` inside the download. Only the `.glb` files the town uses, and the
palette pictures they point to, are copied here, unchanged.

| Folder | Pack | Source page | Licence |
| --- | --- | --- | --- |
| `mod/` | Modular Buildings | https://opengameart.org/content/modular-buildings | CC0 |
| `kit/` | Building Kit | https://opengameart.org/content/building-kit | CC0 |
| `com/` | City Kit (Commercial) 2.1 | https://opengameart.org/content/city-kit-commercial | CC0 |
| `sub/` | City Kit (Suburban) 2.0 | https://opengameart.org/content/city-kit-suburban | CC0 |
| `ind/` | City Kit (Industrial) 2.0 | https://opengameart.org/content/city-kit-industrial | CC0 |
| `roads/` | City Kit (Roads) 2.2 | https://opengameart.org/content/city-kit-roads | CC0 |
| `fac/` | Factory Kit | https://opengameart.org/content/factory-kit | CC0 |
| `car/` | Car Kit 3.1 | https://opengameart.org/content/car-kit | CC0 |
| `town/` | Fantasy Town Kit 2.0 | https://opengameart.org/content/fantasy-town-kit | CC0 |
| `sea/` | Watercraft Kit | https://opengameart.org/content/watercraft-kit | CC0 |
| `nat/` | Nature Kit 2.1 | https://opengameart.org/content/nature-kit | CC0 |

`scripts/bake.ts` turns these into the data built into the page. Colours of walls, trim, awnings, roofs and
foliage are painted by the town; the shapes are not changed.

## The tapestry

Uses no downloaded art or sound. The linen, the stitches, the figures, the lettering, the stone wall and the candles are
drawn by the code in `tapestry/`, and the music and needle sounds are synthesised in `tapestry/sound.ts`. The idea of the
layout (a long band with borders, short captions and trees between scenes) follows the Bayeux Tapestry, an eleventh century
work; nothing is traced or copied from it. The only bundled asset is the Familjen Grotesk font (SIL Open Font License), for
the words under each scene.

## The drawing

`fonts/RoutedGothic-Regular.ttf` is Routed Gothic by Darren Embry (https://webonastick.com/fonts/routed-gothic/), SIL Open Font
License 1.1, unchanged; the licence is beside it. It is traced from a Leroy lettering template. Downloaded on 27 December 2026
from the author's repository, https://github.com/dse/routed-gothic (commit 365e340), because the archive on the page was missing.
Everything else in the drawing is made by the code in `stage/`.
