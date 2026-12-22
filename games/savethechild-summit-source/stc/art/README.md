# Save the Child — art sources

Every picture in the game is drawn here as SVG (open any .svg in Inkscape to adjust it), made by these scripts:

| Script | Draws | Game file |
|---|---|---|
| bg.py | the jungle river, branch and pulley mount (1080×1920) | assets/bg/scene.jpg |
| child.py | the boy on the rope, his three faces, the rope tile, the pulley wheel | assets/art/child_base.png, face_*.png, rope_tile.png, pulley.png |
| croc.py | shared crocodile colours and textures, and the water in front of it | assets/art/water_front.png |
| croc_frames.py | the crocodile with its mouth at 0°, 10°, 20°, 30° | assets/art/croc_f0..f3.png |
| logo.mjs | the "Save the Child" logo, styled on the PSD Logo Templates "01_Mutants" | assets/ui/logo.png |

Render an SVG to PNG with `rsvg-convert name.svg -o name.png` (or Inkscape's Export).
