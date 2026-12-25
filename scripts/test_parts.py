"""Makes the STEP files in tests/files. Run with: python scripts/test_parts.py (needs cadquery)."""
from pathlib import Path

import cadquery as cq
from cadquery import exporters

OUT = Path(__file__).resolve().parent.parent / "tests/files"
save = lambda part, name: exporters.export(part, str(OUT / f"{name}.step"))


def bent(points, t, r, depth):
    path = cq.Workplane("XZ").polyline(points).wire().val()
    if r:
        path = path.fillet2D(r + t / 2, path.Vertices()[1:-1])
    sheet = cq.Workplane("XZ").newObject([path]).toPending().offset2D(t / 2, "intersection").extrude(-depth)
    return sheet


# A plain plate with nothing wrong.
plate = cq.Workplane("XY").box(120, 80, 3).faces(">Z").workplane().rect(90, 50, forConstruction=True).vertices().hole(8)
save(plate, "clean-plate")
# A clean L bracket, turned in space so nothing lines up with the axes.
ell = bent([(0, 60), (0, 0), (80, 0)], 2, 3, 50).rotate((0, 0, 0), (1, 2, 3), 37)
save(ell, "clean-angle")
# Hole 1 mm from an edge, two holes 1 mm apart, a 1 mm slot, in odd 2.3 mm sheet.
crowded = cq.Workplane("XY").box(100, 60, 2.3).faces(">Z").workplane()
crowded = crowded.pushPoints([(-44, 0), (0, 0), (11, 0)]).hole(10).faces(">Z").workplane().center(30, 0).slot2D(20, 1).cutThruAll()
save(crowded, "crowded-plate")
# A 5 mm flange in 2 mm sheet.
save(bent([(0, 4), (0, 0), (80, 0)], 2, 1, 50), "short-flange")
# Drawn at 88 degrees.
save(bent([(2.0951, 60), (0, 0), (80, 0)], 2, 2, 50), "nearly-square")
# Square folded corner.
save(bent([(0, 60), (0, 0), (80, 0)], 2, 0, 50), "sharp-corner")
# Not sheet.
save(cq.Workplane("XY").box(60, 40, 30).faces(">Z").workplane().hole(12), "block")
# Two pieces.
two = cq.Assembly().add(plate).add(plate, loc=cq.Location((0, 0, 40)))
two.save(str(OUT / "two-pieces.step"))
