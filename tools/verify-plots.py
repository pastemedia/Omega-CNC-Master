"""Compare a trusted extracted production study to KiCad 9 using Gerbonara 1.6.3."""
from collections import Counter
from pathlib import Path
from tempfile import TemporaryDirectory
import csv
import json
import subprocess
import sys
import warnings

from gerbonara import ExcellonFile, GerberFile


def read(path, offset=(0, 0)):
    with warnings.catch_warnings():
        # KiCad 9 writes G90 immediately after its drill header.
        if offset != (0, 0):
            warnings.filterwarnings("ignore", ".*G90 header statement.*", SyntaxWarning)
        parser = ExcellonFile if path.suffix == ".drl" else GerberFile
        data = parser.open(path)

    def point(x, y):
        return (round(x + offset[0], 5), round(y + offset[1], 5))

    def feature(item):
        tool = item.aperture
        shape = (type(tool).__name__, getattr(tool, "diameter", None),
                 getattr(tool, "w", None), getattr(tool, "h", None))
        if hasattr(item, "x"):
            return shape, point(item.x, item.y)
        return (shape, *sorted([point(item.x1, item.y1), point(item.x2, item.y2)]))

    return Counter(map(feature, data.objects))


def verify(folder, ref):
    board = folder / "Routing" / "Integrated.kicad_pcb"
    settings = json.loads((folder / "Routing" / "Copper.json").read_text())["settings"]
    layers = ["F.Cu", "B.Cu", "Edge.Cuts"]
    if settings["layers"] == 4:
        layers.extend(["In1.Cu", "In2.Cu"])
    for cmd in [["drill"], ["gerbers", "-l", ",".join(layers)]]:
        subprocess.run(["kicad-cli", "pcb", "export", *cmd, "-o", str(ref) + "/", str(board)], check=True)
    edges = read(folder / "Plots" / "Edge.Cuts.gbr")
    height = max(pt[1] for _, a, b in edges for pt in [a, b])
    for name in [layer + ".gbr" for layer in layers] + ["Plated.drl"]:
        path = folder / "Plots" / name
        match = "*.drl" if path.suffix == ".drl" else "Integrated-" + path.stem.replace(".", "_") + ".*"
        expected = read(next(ref.glob(match)), (-10, height + 10))
        actual = read(path)
        if not expected or actual != expected:
            raise ValueError(f"Geometry mismatch in {name}")
        print(name, "matched", sum(actual.values()), "features")
    with (folder / "Routing" / "Drills.csv").open(encoding="utf-8-sig") as f:
        pads = Counter()
        for label, _, x, y, _ in list(csv.reader(f))[1:]:
            if label != "Via":
                shape = ("RectangleAperture", None, 1.9, 1.9) if label.endswith(".1") else ("CircleAperture", 1.9, None, None)
                pads[shape, (round(float(x), 5), round(height - float(y), 5))] += 1
    for side in ["F", "B"]:
        if read(folder / "Plots" / (side + ".Mask.gbr")) != pads:
            raise ValueError(f"Mask opening mismatch on {side}")
        print(side, "mask matched", sum(pads.values()), "pad openings")


if __name__ == "__main__":
    with TemporaryDirectory() as temp:
        verify(Path(sys.argv[1]).resolve(), Path(temp))
