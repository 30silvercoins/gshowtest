"""Draws Daniel's two 64x64 character skins. Run: python3 tools/make_skins.py"""
import random, pathlib
from PIL import Image

OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "skins"
OUT.mkdir(parents=True, exist_ok=True)

SKIN, SKIN_D, SKIN_L = (186, 130, 92), (158, 106, 74), (204, 150, 110)
HAIR, HAIR_L = (22, 19, 22), (44, 38, 42)
BROW, EYE, WHITE, LIP = (30, 22, 20), (26, 18, 16), (222, 214, 204), (140, 82, 70)

def shade(c, k): return tuple(max(0, min(255, int(v * k))) for v in c)

def fill(im, x, y, w, h, c, rng, n=0.07):
    for j in range(y, y + h):
        for i in range(x, x + w):
            im.putpixel((i, j), shade(c, 1 + rng.uniform(-n, n)) + (255,))

def box(im, u, v, w, h, d):
    """Face rectangles of one body part in the standard 64x64 layout."""
    return {
        "right": (u, v + d, d, h), "front": (u + d, v + d, w, h),
        "left": (u + d + w, v + d, d, h), "back": (u + 2 * d + w, v + d, w, h),
        "top": (u + d, v, w, d), "bottom": (u + d + w, v, w, d),
    }

def paint(im, rect, rows, pal, rng, n=0.05):
    x, y, w, h = rect
    assert len(rows) == h and all(len(r) == w for r in rows), (rect, rows)
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch != ".":
                im.putpixel((x + i, y + j), shade(pal[ch], 1 + rng.uniform(-n, n)) + (255,))

PAL = {"h": HAIR, "H": HAIR_L, "s": SKIN, "d": SKIN_D, "l": SKIN_L,
       "b": BROW, "e": EYE, "w": WHITE, "m": LIP}

def head(im, rng):
    f = box(im, 0, 0, 8, 8, 8)
    for k in f: fill(im, *f[k], HAIR, rng, 0.18)
    fill(im, *f["bottom"], SKIN_D, rng)
    paint(im, f["front"], [
        "hhHhhHhh",
        "hhhhhhHh",
        "hsshhssh",
        "sbbsssbb",
        "swessews",
        "sssddsss",
        "ssdmmdss",
        "dsssssds"], PAL, rng)
    paint(im, f["left"], [
        "hhhhhhhh", "hhhhhhhh", "shhhhhhh", "sshhhhhh",
        "ssshdhhh", "sssddhhh", "sssssshh", "ssssssdd"], PAL, rng)
    paint(im, f["right"], [
        "hhhhhhhh", "hhhhhhhh", "hhhhhhhs", "hhhhhhss",
        "hhhdhsss", "hhhddsss", "hhssssss", "ddssssss"], PAL, rng)
    paint(im, f["back"], ["h" * 8] * 6 + ["hhhhhhhh", "ddhhhhdd"], PAL, rng, 0.18)
    # hair overlay layer (second head box), gives the wavy fringe its depth
    o = box(im, 32, 0, 8, 8, 8)
    paint(im, o["top"], ["hhHhhhHh", "hHhhHhhh", "hhhHhhHh", "HhhhhHhh",
                         "hhHhhhhH", "hhhhHhhh", "hHhhhhHh", "hhHhhHhh"], PAL, rng, 0.15)
    paint(im, o["front"], ["hhHhhhHh", "hHhhhHhh", "h..hh...", "........",
                           "........", "........", "........", "........"], PAL, rng, 0.15)
    for side in ("left", "right", "back"):
        rows = ["hHhhhhHh", "hhhHhhhh", "hh....hh" if side != "back" else "hhhhhhhh"] + ["........"] * 5
        if side == "back": rows[3] = "h.hh.hh."
        paint(im, o[side], rows, PAL, rng, 0.15)

def legs(im, c, shoe, rng):
    for u, v in ((0, 16), (16, 48)):
        f = box(im, u, v, 4, 12, 4)
        for k in f: fill(im, *f[k], c, rng)
        for k in ("right", "front", "left", "back"):
            x, y, w, h = f[k]
            fill(im, x, y + 10, w, 2, shoe, rng)
        fill(im, *f["bottom"], shoe, rng)

def work():
    rng = random.Random(7)
    im = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    head(im, rng)
    suit, lapel, shirt, tie = (34, 38, 52), (22, 25, 36), (214, 214, 220), (24, 26, 40)
    t = box(im, 16, 16, 8, 12, 4)
    for k in t: fill(im, *t[k], suit, rng)
    paint(im, t["front"], [
        "slwttwls", "sslttlss", "sslttlss", "sslwwlss",
        "sssltlss", "sssltsss", "ssslssss", "ssssbsss",
        "ssssssss", "ssssbsss", "ssssssss", "kkkkkkkk"],
        {"s": suit, "l": lapel, "w": shirt, "t": tie, "b": (80, 84, 100), "k": (16, 16, 22)}, rng)
    for u, v in ((40, 16), (32, 48)):
        a = box(im, u, v, 4, 12, 4)
        for k in a: fill(im, *a[k], suit, rng)
        for k in ("right", "front", "left", "back"):
            x, y, w, h = a[k]
            fill(im, x, y + 8, w, 1, shirt, rng)
            fill(im, x, y + 9, w, 3, SKIN, rng)
        fill(im, *a["bottom"], SKIN_D, rng)
    legs(im, (30, 33, 46), (14, 12, 12), rng)
    im.save(OUT / "daniel-work.png")

def home():
    rng = random.Random(11)
    im = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
    head(im, rng)
    tee, seam = (62, 24, 30), (42, 15, 20)
    t = box(im, 16, 16, 8, 12, 4)
    for k in t: fill(im, *t[k], tee, rng)
    paint(im, t["front"], ["..csssc.", "...ccc.."] + ["........"] * 9 + ["cccccccc"],
          {"c": seam, "s": SKIN_D}, rng)
    for u, v in ((40, 16), (32, 48)):
        a = box(im, u, v, 4, 12, 4)
        for k in a: fill(im, *a[k], SKIN, rng)
        for k in ("right", "front", "left", "back"):
            x, y, w, h = a[k]
            fill(im, x, y, w, 4, tee, rng)
            fill(im, x, y + 4, w, 1, seam, rng)
        fill(im, *a["top"], tee, rng)
        fill(im, *a["bottom"], SKIN_D, rng)
    legs(im, (38, 40, 48), (28, 26, 28), rng)
    im.save(OUT / "daniel-home.png")

work(); home()
