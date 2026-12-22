# Organ Match — art sources

Every picture is drawn here as SVG (open any .svg in Inkscape to adjust it), made by these scripts:

| Script | Draws | Game file |
|---|---|---|
| anatomy.py | each organ and body part, sized to its place on the body (places in parts.json) | assets/art/<part>.png |
| figure.py | the glass body with its faint skeleton, and the medical background | assets/art/body.png, assets/bg/bg.jpg |
| logo.mjs | the "Organ Match" logo, styled on the PSD Logo Templates "07_FinalEpisode" | assets/ui/logo.png |

The glowing outlines where parts go (assets/art/slot_<part>.png) are made from each part's shape.
Render an SVG with `rsvg-convert name.svg -o name.png` (or Inkscape's Export).
