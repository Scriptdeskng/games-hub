# Penalty Goals — art sources

Every picture is drawn here as SVG (open any .svg in Inkscape to adjust it), made by these scripts:

| Script | Draws | Game file |
|---|---|---|
| stadium.py | the floodlit stadium, pitch and goal frame; the net as its own layer | assets/bg/stadium.jpg, assets/art/net.png |
| keeper.py | the goalkeeper (ready, stretch, low) and the ball | assets/art/keeper_*.png, assets/art/ball.png |
| logo.mjs | the "Penalty Goals" logo, styled on the PSD Logo Templates "02_SpeedKart" | assets/ui/logo.png |

The game tilts the stretch pose into dives. Goal: posts at x 170 and 910, crossbar y 600, goal line y 860.
Render an SVG with `rsvg-convert name.svg -o name.png` (or Inkscape's Export).

## Update: keeper and UI
- The keeper is now your Spine goalkeeper (assets/keeper: goalkeeper.json skeleton, goalkeeper.atlas made from your
  TexturePacker sheet, goalkeeper.webp). It is drawn with the Spine canvas runtime (assets/vendor/spine-canvas.min.js,
  Spine Runtimes licence in assets/vendor). Each level the atlas is recoloured with Summit's palette swap (summit.recolor),
  so he wears a new kit (KITS in scripts/main.js). Which dive he uses for each goal zone is in DIVES.
- The UI is the stadium scoreboard kit: art/ui/stadium_ui.py (buttons, boards, cards, icons), font Russo One (OFL).
- Keeper kit colours: tools/kit_colors.py makes assets/keeper/kit-mask.png (which pixels are shirt, trim, shorts,
  boots) and kit-colors.json. Each level, Summit's palette swap recolours each part and the mask keeps the swap to
  that part, so skin, face, socks and collar never change. Run it again if you change the keeper's sprite sheet.
- goalkeeper.webp has the knee plasters painted over with skin; your untouched sheet is goalkeeper-original.webp.
