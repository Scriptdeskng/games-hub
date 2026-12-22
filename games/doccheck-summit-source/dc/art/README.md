# Doc Check — art sources (flat modern style)

Every picture is drawn here as SVG (open any .svg in Inkscape to adjust it), made by these scripts:

| Script | Draws | Game file |
|---|---|---|
| patient.py | the four patients (Tunde, Amaka, Mr Bello, Zara): body and arm pose per case (pat_<case>), face per case (fx_<case>), and each one feeling better (pat_ok_<name>, fh_<name>) | assets/art/ |
| clinic.py | the clinic room, the flat UI kit (buttons, circles, cards, speech bubble, result badges) and all icons | assets/bg/room.jpg, assets/ui/, assets/icons/ |
| logo.mjs | the "Doc Check" logo, styled on the PSD Logo Templates "11_Bedtime" | assets/ui/logo.png |

Run `python3 patient.py go` from this folder after changing cases (tools/cases.py writes data/cases.json).
Render an SVG with `rsvg-convert name.svg -o name.png` (or Inkscape's Export).
