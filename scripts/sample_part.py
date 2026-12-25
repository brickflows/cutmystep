"""Makes public/sample/bracket.step and src/assets/bracket.svg, the drawing on the home page.

The bracket has three deliberate mistakes for the scanner to find.
Run with: pip install cadquery && python scripts/sample_part.py
"""
from pathlib import Path

import cadquery as cq
from cadquery import exporters

ROOT = Path(__file__).resolve().parent.parent
T, R = 2.0, 2.0  # sheet thickness and inside bend radius
DEPTH, BASE, WALL, TAB = 110.0, 150.0, 45.0, 32.0

mid = R + T / 2
half = BASE / 2
points = [(-half - TAB, WALL), (-half, WALL), (-half, 0), (half, 0), (half, WALL), (half + TAB, WALL)]
line = cq.Workplane("XZ").polyline(points).wire()
line = cq.Workplane("XZ").newObject([line.val().fillet2D(mid, line.val().Vertices()[1:-1])])
# Thicken the centre line into sheet, squaring off the two free ends.
strip = line.toPending().offset2D(T / 2, "intersection").extrude(-DEPTH)
keep = cq.Workplane("XY").box(2 * (half + TAB) - 2, DEPTH, 200, centered=(True, False, True))
part = strip.intersect(keep)


def cut(shape):
    global part
    part = part.cut(shape)


def hole(x, y, d):
    cut(cq.Workplane("XY", origin=(x, y, -50)).circle(d / 2).extrude(150))


for x in (-half - 18, half + 18):
    for y in (20, DEPTH - 20):
        # Mistake 1: one mounting hole is 6.4 mm, the other three are 6 mm.
        hole(x, y, 6.4 if (x > 0 and y > 50) else 6.0)
for x in (-22, 22):
    cut(cq.Workplane("XY", origin=(x, DEPTH / 2, -50)).slot2D(60, 12, 90).extrude(150))
# Mistake 2: these holes sit 2.5 mm from the start of a bend.
for y in (30, DEPTH - 30):
    hole(half - mid - 2.5 - 4, y, 8.0)
# Mistake 3: a 1.5 mm hole in 2 mm sheet.
hole(0, DEPTH / 2, 1.5)

out = ROOT / "public/sample/bracket.step"
exporters.export(part, str(out))
print(part.val().isValid(), part.solids().size(), out)


# The line drawing: visible edges only, seen from above and one corner.
from cadquery import Edge, Shape, Vector
from OCP.BRepLib import BRepLib
from OCP.gp import gp_Ax2, gp_Dir, gp_Pnt
from OCP.HLRAlgo import HLRAlgo_Projector
from OCP.HLRBRep import HLRBRep_Algo, HLRBRep_HLRToShape

view = Vector(-0.55, -1, 0.95).normalized()
right = Vector(0, 0, 1).cross(view).normalized()
up = view.cross(right)

hlr = HLRBRep_Algo()
hlr.Add(part.val().wrapped)
hlr.Projector(HLRAlgo_Projector(gp_Ax2(gp_Pnt(), gp_Dir(*view.toTuple()), gp_Dir(*right.toTuple()))))
hlr.Update()
hlr.Hide()
shapes = HLRBRep_HLRToShape(hlr)


def paths(compound):
    if compound is None or compound.IsNull():
        return ""
    BRepLib.BuildCurves3d_s(compound)
    d = ""
    for edge in Shape.cast(compound).Edges():
        n = 1 if edge.geomType() == "LINE" else 16
        d += "M" + "L".join(f"{p.x:.1f} {-p.y:.1f}" for p in edge.positions([i / n for i in range(n + 1)]))
    return d


marks = [(half - mid - 6.5, 30, 0, 1), (half - mid - 6.5, DEPTH - 30, 0, 1), (0, DEPTH / 2, 0, 2), (half + 18, DEPTH - 20, WALL, 3)]
dots = "".join(
    f'<g transform="translate({Vector(x, y, z).dot(right):.1f} {-Vector(x, y, z).dot(up):.1f})"><path class="stem" d="M0 0V-10"/><circle cy="-15" r="6.5"/><text y="-12">{n}</text></g>'
    for x, y, z, n in marks
)
box = part.val().BoundingBox()
corners = [Vector(x, y, z) for x in (box.xmin, box.xmax) for y in (box.ymin, box.ymax) for z in (box.zmin, box.zmax)]
xs, ys = [c.dot(right) for c in corners], [-c.dot(up) for c in corners]
frame = f"{min(xs) - 4:.0f} {min(ys) - 4:.0f} {max(xs) - min(xs) + 8:.0f} {max(ys) - min(ys) + 8:.0f}"
svg = (
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{frame}">'
    f'<path class="soft" d="{paths(shapes.Rg1LineVCompound())}"/>'
    f'<path class="hard" d="{paths(shapes.VCompound())}{paths(shapes.OutLineVCompound())}"/>{dots}</svg>'
)
(ROOT / "src/assets").mkdir(exist_ok=True)
(ROOT / "src/assets/bracket.svg").write_text(svg)
