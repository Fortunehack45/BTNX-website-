"""
Generate BTNX standalone brand symbol SVGs, transparent PNGs, WhatsApp WebP sticker,
and custom OTF / TTF / WOFF2 icon fonts ("BTNX Symbol" / family "BTNX Symbols", U+E000)
from the exact BTNX vector path.
"""

from __future__ import annotations

import os
import re
from pathlib import Path
from typing import List, Tuple

import resvg_py
from PIL import Image
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.t2CharStringPen import T2CharStringPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC_DIR = ROOT / "public"
FONTS_DIR = PUBLIC_DIR / "fonts"

# Single source of truth: exact vector path from src/components/BrandLogo.tsx (viewBox 0 0 750.7 370.9)
BTNX_LOGO_PATH = (
    "M512.9 3.3Q526.8 2.5 548.9 2.4Q571.0 2.3 586.0 3.3Q601.0 4.2 610.0 5.2"
    "Q619.0 6.3 630.5 8.2Q642.0 10.1 650.5 12.2Q659.0 14.2 669.0 17.3Q679.0 20.4 686.5 23.3"
    "Q694.0 26.3 701.5 30.2Q709.0 34.1 714.5 37.8Q720.0 41.4 724.3 44.9Q728.6 48.5 732.4 52.5"
    "Q736.2 56.5 739.8 62.0Q743.4 67.5 745.2 72.5Q747.1 77.5 747.9 82.5Q748.6 87.5 748.4 93.0"
    "L748.1 98.5L747.0 99.8L612.0 107.5L612.1 102.5Q612.3 97.5 611.9 94.0Q611.5 90.5 609.9 85.0"
    "Q608.2 79.5 604.1 73.1Q600.0 66.7 594.0 61.0Q588.0 55.4 580.0 50.3Q572.0 45.3 562.5 41.3"
    "Q553.0 37.2 542.5 34.2Q532.0 31.3 520.5 29.2Q509.0 27.2 498.5 26.2Q488.0 25.2 475.5 24.8"
    "Q463.0 24.4 440.5 25.4Q418.0 26.3 391.5 29.7Q365.0 33.2 342.0 38.0L319.0 42.9L318.3 42.5"
    "L323.1 40.8Q328.0 39.1 344.5 34.2Q361.0 29.3 377.0 25.2Q393.0 21.1 406.5 18.2"
    "Q420.0 15.3 445.0 11.2Q470.0 7.2 484.5 5.7Q499.0 4.2 512.9 3.3Z "
    "M402.5 44.9Q418.9 43.5 433.5 43.3Q448.0 43.2 460.5 44.2Q473.0 45.3 485.5 47.7"
    "Q498.0 50.2 508.5 53.7Q519.0 57.2 528.5 62.2Q538.0 67.3 544.0 72.6Q550.0 77.8 552.2 80.6"
    "Q554.3 83.5 556.4 87.5Q558.4 91.5 559.4 95.0Q560.4 98.5 560.6 101.0L560.8 103.5L560.0 104.2"
    "L554.5 98.2Q549.0 92.1 542.5 87.7Q536.0 83.3 528.0 79.7Q520.0 76.2 510.5 73.2"
    "Q501.0 70.3 490.5 68.2Q480.0 66.1 467.0 64.7Q454.0 63.2 438.5 62.7Q423.0 62.2 407.5 62.7"
    "Q392.0 63.2 380.0 64.2Q368.0 65.2 350.0 67.7Q332.0 70.2 319.0 72.7Q306.0 75.2 289.0 79.1"
    "Q272.0 83.1 243.0 91.7Q214.0 100.4 194.5 107.2Q175.0 114.1 157.0 121.5L139.0 128.8L137.5 128.5"
    "L151.8 120.9Q166.0 113.3 184.5 104.8Q203.0 96.3 219.5 89.7Q236.0 83.2 255.5 76.7"
    "Q275.0 70.2 291.5 65.7Q308.0 61.1 328.0 56.7Q348.0 52.3 367.0 49.3Q386.0 46.3 402.5 44.9Z "
    "M684.2 121.7Q707.4 120.5 713.7 120.2L720.0 119.9L720.8 120.5L636.6 186.5L657.0 237.5"
    "L610.0 239.3L608.8 238.5L599.0 212.1L560.0 240.4L501.0 243.5L584.8 180.5L563.1 127.5"
    "L564.0 126.6L609.0 125.3L619.8 153.5L621.0 154.2L661.0 122.9L684.2 121.7Z "
    "M519.5 128.5Q537.3 127.5 543.1 127.2L549.0 126.9L549.9 127.5L489.0 243.8L469.5 245.3"
    "Q450.0 246.8 445.0 247.0L440.0 247.3L439.0 246.5L424.0 184.2L390.6 250.5L342.4 253.5"
    "L401.0 134.6L449.0 132.4L454.4 149.4Q459.9 166.5 464.4 179.2L469.0 192.0L501.7 129.5L519.5 128.5Z "
    "M312.5 139.5Q382.8 135.5 384.9 135.4L387.0 135.4L386.9 135.9Q386.8 136.5 378.9 152.3"
    "L371.0 168.1L349.0 169.5Q327.0 170.8 326.5 171.2L325.9 171.5L284.0 257.1L233.7 260.5"
    "L275.7 174.5L275.0 173.9L226.7 176.5L227.3 174.5Q227.8 172.5 235.0 158.0L242.2 143.5L312.5 139.5Z "
    "M150.8 149.2Q209.6 145.5 213.8 145.4Q218.0 145.2 220.5 146.4L222.9 147.5L224.5 150.5"
    "L223.9 153.5Q223.4 156.5 218.3 168.0Q213.3 179.5 209.7 185.5Q206.1 191.5 202.1 195.7"
    "Q198.0 199.9 193.8 202.2L189.6 204.5L191.8 206.0Q194.0 207.6 195.3 209.5Q196.6 211.5 196.8 214.0"
    "Q197.1 216.5 196.2 220.5Q195.4 224.5 193.3 229.0Q191.3 233.5 188.3 238.5Q185.3 243.5 181.7 248.0"
    "Q178.1 252.5 174.6 255.7Q171.0 258.9 166.5 261.4Q162.0 263.8 155.5 265.2Q149.0 266.6 90.3 270.6"
    "L31.6 274.5L92.0 152.9L150.8 149.2Z "
    "M151.5 180.1Q144.0 180.5 134.5 181.2L125.0 182.0L117.6 196.5L118.0 197.3L132.5 196.4"
    "Q147.0 195.6 150.0 195.2Q153.0 194.8 155.5 193.9Q158.0 193.0 160.7 190.2L163.3 187.5"
    "L164.4 183.5L163.0 180.8L161.0 180.3Q159.0 179.7 151.5 180.1Z "
    "M135.0 221.3Q129.0 221.5 117.5 222.2L106.0 222.9L97.7 238.5L98.0 239.3L115.0 238.1"
    "Q132.0 237.0 135.5 235.7Q139.0 234.5 141.5 232.0Q144.1 229.5 144.8 227.5L145.5 225.5"
    "L145.0 223.0L141.0 221.0L135.0 221.3Z "
    "M510.6 262.8Q549.2 260.5 552.1 260.3L555.0 260.2L554.5 260.8Q554.0 261.5 536.5 270.7"
    "Q519.0 279.9 504.5 286.8Q490.0 293.8 465.0 304.2Q440.0 314.7 414.5 323.7Q389.0 332.7 372.0 337.7"
    "Q355.0 342.7 329.5 348.7Q304.0 354.8 277.5 359.3Q251.0 363.7 229.5 365.7Q208.0 367.8 186.5 368.3"
    "Q165.0 368.8 148.0 367.8Q131.0 366.7 112.5 363.7Q94.0 360.6 81.0 356.7Q68.0 352.8 61.0 349.8"
    "Q54.0 346.8 48.5 343.8Q43.0 340.8 38.5 337.7Q34.0 334.7 29.2 330.6Q24.4 326.5 19.6 321.0"
    "Q14.7 315.5 11.8 311.0Q8.9 306.5 6.9 302.5Q5.0 298.5 3.5 294.0L2.0 289.5L11.0 296.1"
    "Q20.0 302.8 28.5 307.3Q37.0 311.8 49.5 316.3Q62.0 320.8 74.0 323.7Q86.0 326.7 98.5 328.7"
    "Q111.0 330.7 123.0 331.8Q135.0 332.8 150.0 333.3Q165.0 333.8 186.0 333.3Q207.0 332.7 223.5 331.2"
    "Q240.0 329.8 255.0 327.8Q270.0 325.8 289.5 322.2Q309.0 318.7 328.0 314.2Q347.0 309.8 363.0 305.3"
    "Q379.0 300.8 398.5 294.3Q418.0 287.8 431.0 282.8Q444.0 277.8 458.0 271.5Q472.0 265.2 510.6 262.8Z"
)

VIEW_W = 750.7
VIEW_H = 370.9


def parse_subpaths(path_str: str) -> List[List[Tuple[str, Tuple[float, ...]]]]:
    """Parse absolute SVG path (M, L, Q, Z) into closed subpath segment lists."""
    tokens = re.findall(r"[MLQZ]|-?\d+(?:\.\d+)?", path_str)
    subpaths: List[List[Tuple[str, Tuple[float, ...]]]] = []
    cur_sub: List[Tuple[str, Tuple[float, ...]]] = []
    i = 0
    cmd = ""
    while i < len(tokens):
        tok = tokens[i]
        if tok in ("M", "L", "Q", "Z"):
            cmd = tok
            i += 1
            if cmd == "Z":
                if cur_sub:
                    subpaths.append(cur_sub)
                    cur_sub = []
        elif cmd == "M":
            x, y = float(tokens[i]), float(tokens[i + 1])
            i += 2
            if cur_sub:
                subpaths.append(cur_sub)
            cur_sub = [("M", (x, y))]
            cmd = "L"
        elif cmd == "L":
            x, y = float(tokens[i]), float(tokens[i + 1])
            i += 2
            cur_sub.append(("L", (x, y)))
        elif cmd == "Q":
            cx, cy, x, y = (
                float(tokens[i]),
                float(tokens[i + 1]),
                float(tokens[i + 2]),
                float(tokens[i + 3]),
            )
            i += 4
            cur_sub.append(("Q", (cx, cy, x, y)))
        else:
            raise ValueError(f"Unsupported token {tok}")
    if cur_sub:
        subpaths.append(cur_sub)
    return subpaths


def subpath_vertices(sub: List[Tuple[str, Tuple[float, ...]]]) -> List[Tuple[float, float]]:
    pts: List[Tuple[float, float]] = []
    for cmd, args in sub:
        if cmd in ("M", "L"):
            pts.append((args[0], args[1]))
        elif cmd == "Q":
            pts.append((args[2], args[3]))
    return pts


def signed_area(pts: List[Tuple[float, float]]) -> float:
    area = 0.0
    n = len(pts)
    for k in range(n):
        x1, y1 = pts[k]
        x2, y2 = pts[(k + 1) % n]
        area += x1 * y2 - x2 * y1
    return 0.5 * area


def point_in_poly(pt: Tuple[float, float], poly: List[Tuple[float, float]]) -> bool:
    x, y = pt
    inside = False
    n = len(poly)
    for k in range(n):
        x1, y1 = poly[k]
        x2, y2 = poly[(k + 1) % n]
        if ((y1 > y) != (y2 > y)) and (x < (x2 - x1) * (y - y1) / (y2 - y1 + 1e-12) + x1):
            inside = not inside
    return inside


def reverse_subpath(sub: List[Tuple[str, Tuple[float, ...]]]) -> List[Tuple[str, Tuple[float, ...]]]:
    """Reverse segment order of a closed M/L/Q subpath."""
    start = sub[0][1]
    segs = sub[1:]
    # Collect explicit endpoint list and curves between them
    end_pts: List[Tuple[float, float]] = [start]
    curves: List[Tuple[str, Tuple[float, ...]]] = []
    for cmd, args in segs:
        if cmd == "L":
            end_pts.append((args[0], args[1]))
            curves.append(("L", ()))
        elif cmd == "Q":
            end_pts.append((args[2], args[3]))
            curves.append(("Q", (args[0], args[1])))

    # If last endpoint differs from start, close implicitly with an L segment before reversing
    if abs(end_pts[-1][0] - start[0]) > 1e-6 or abs(end_pts[-1][1] - start[1]) > 1e-6:
        end_pts.append(start)
        curves.append(("L", ()))

    rev: List[Tuple[str, Tuple[float, ...]]] = [("M", end_pts[-1])]
    for idx in range(len(curves) - 1, -1, -1):
        target = end_pts[idx]
        c_type, ctrl = curves[idx]
        if c_type == "L":
            rev.append(("L", target))
        else:
            rev.append(("Q", (ctrl[0], ctrl[1], target[0], target[1])))
    return rev


def draw_normalized_outlines(pen, upm: int = 1000) -> int:
    """Draw BTNX mark onto a fontTools pen with fixed TrueType non-zero winding."""
    subpaths = parse_subpaths(BTNX_LOGO_PATH)
    polys = [subpath_vertices(s) for s in subpaths]

    # Tight bounds from all polygon vertices + control points
    xs: List[float] = []
    ys: List[float] = []
    for s in subpaths:
        for cmd, args in s:
            for k in range(0, len(args), 2):
                xs.append(args[k])
                ys.append(args[k + 1])
    min_x, max_x = min(xs), max(xs)
    min_y, max_y = min(ys), max(ys)

    logo_w = max_x - min_x
    logo_h = max_y - min_y

    # Fit inside 880 x 880 centered visually on the typo baseline/cap box (-120..760 -> center y=320)
    target_w = 880.0
    scale = target_w / logo_w
    side_bearing = 60.0
    ascender_center_y = 330.0
    scaled_h = logo_h * scale
    top_y = ascender_center_y + scaled_h / 2.0

    def tx(x: float, y: float) -> Tuple[int, int]:
        fx = round((x - min_x) * scale + side_bearing)
        fy = round(top_y - (y - min_y) * scale)
        return fx, fy

    # Determine nesting depth (even = outer solid, odd = inner counter hole)
    for idx, sub in enumerate(subpaths):
        test_pt = polys[idx][0]
        depth = 0
        for other_idx, other_poly in enumerate(polys):
            if other_idx != idx and point_in_poly(test_pt, other_poly):
                depth += 1
        is_hole = (depth % 2) == 1

        # In SVG (Y-down), flipped Y-up reverses area sign.
        # In TrueType Y-up, outer contours MUST be clockwise (area < 0) and holes CCW (area > 0).
        # Since Y-flip negates SVG signed area, SVG Y-down outer contour wants area > 0, hole wants area < 0.
        area_svg = signed_area(polys[idx])
        oriented = sub
        if (not is_hole and area_svg < 0) or (is_hole and area_svg > 0):
            oriented = reverse_subpath(sub)

        start = tx(*oriented[0][1])
        pen.moveTo(start)
        prev = oriented[0][1]
        for cmd, args in oriented[1:]:
            if cmd == "L":
                pt = tx(args[0], args[1])
                if pt != tx(*prev):
                    pen.lineTo(pt)
                prev = (args[0], args[1])
            elif cmd == "Q":
                cp = tx(args[0], args[1])
                pt = tx(args[2], args[3])
                pen.qCurveTo(cp, pt)
                prev = (args[2], args[3])
        pen.closePath()

    return round(target_w + 2 * side_bearing)


def write_svgs():
    base_template = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" fill="none">\n'
        "{style}"
        '  <path fill-rule="evenodd" clip-rule="evenodd" fill="{fill}" d="{d}"/>\n'
        "</svg>\n"
    )

    adaptive_style = (
        "  <style>\n"
        "    .btnx-symbol { fill: #000000; }\n"
        "    @media (prefers-color-scheme: dark) { .btnx-symbol { fill: #FFFFFF; } }\n"
        "  </style>\n"
    )
    adaptive_svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {VIEW_W} {VIEW_H}" fill="none">\n'
        f"{adaptive_style}"
        f'  <path class="btnx-symbol" fill-rule="evenodd" clip-rule="evenodd" d="{BTNX_LOGO_PATH}"/>\n'
        "</svg>\n"
    )
    (PUBLIC_DIR / "btnx-symbol.svg").write_text(adaptive_svg, encoding="utf-8")

    black_svg = base_template.format(w=VIEW_W, h=VIEW_H, style="", fill="#000000", d=BTNX_LOGO_PATH)
    (PUBLIC_DIR / "btnx-symbol-black.svg").write_text(black_svg, encoding="utf-8")

    white_svg = base_template.format(w=VIEW_W, h=VIEW_H, style="", fill="#FFFFFF", d=BTNX_LOGO_PATH)
    (PUBLIC_DIR / "btnx-symbol-white.svg").write_text(white_svg, encoding="utf-8")


def write_rasters_and_stickers():
    def render_square_rgba(fill_hex: str, size: int) -> Image.Image:
        # Center exact artwork inside a transparent square with ~6% margin each side (WhatsApp sticker spec)
        pad_x = 45.0
        canvas_w = VIEW_W + 2 * pad_x
        offset_y = (canvas_w - VIEW_H) / 2.0
        square_svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" '
            f'viewBox="0 0 {canvas_w:.2f} {canvas_w:.2f}" fill="none">\n'
            f'  <g transform="translate({pad_x:.2f} {offset_y:.2f})">\n'
            f'    <path fill-rule="evenodd" clip-rule="evenodd" fill="{fill_hex}" d="{BTNX_LOGO_PATH}"/>\n'
            "  </g>\n"
            "</svg>\n"
        )
        png_bytes = resvg_py.svg_to_bytes(square_svg)
        from io import BytesIO

        img = Image.open(BytesIO(png_bytes)).convert("RGBA")
        if img.size != (size, size):
            img = img.resize((size, size), Image.Resampling.LANCZOS)
        return img

    img_512 = render_square_rgba("#000000", 512)
    img_512.save(PUBLIC_DIR / "btnx-emoji-512.png", format="PNG", optimize=True)
    img_512.resize((256, 256), Image.Resampling.LANCZOS).save(
        PUBLIC_DIR / "btnx-emoji-256.png", format="PNG", optimize=True
    )
    img_512.resize((128, 128), Image.Resampling.LANCZOS).save(
        PUBLIC_DIR / "btnx-emoji-128.png", format="PNG", optimize=True
    )
    img_512.save(PUBLIC_DIR / "btnx-emoji.webp", format="WEBP", lossless=True, method=6)

    # Also emit white sticker option for dark WhatsApp chat backgrounds
    img_white_512 = render_square_rgba("#FFFFFF", 512)
    img_white_512.save(PUBLIC_DIR / "btnx-emoji-white-512.png", format="PNG", optimize=True)
    img_white_512.save(PUBLIC_DIR / "btnx-emoji-white.webp", format="WEBP", lossless=True, method=6)


def write_fonts():
    FONTS_DIR.mkdir(parents=True, exist_ok=True)
    upm = 1000
    glyph_order = [".notdef", "space", "btnx"]
    cmap = {0x0020: "space", 0xE000: "btnx"}

    # Calculate advance width + outlines once via TTGlyphPen for TTF
    tt_pen = TTGlyphPen(None)
    adv_width = draw_normalized_outlines(tt_pen, upm=upm)
    btnx_tt_glyph = tt_pen.glyph()

    notdef_pen = TTGlyphPen(None)
    notdef_pen.moveTo((100, 0))
    notdef_pen.lineTo((100, 700))
    notdef_pen.lineTo((500, 700))
    notdef_pen.lineTo((500, 0))
    notdef_pen.closePath()
    notdef_pen.moveTo((160, 60))
    notdef_pen.lineTo((440, 60))
    notdef_pen.lineTo((440, 640))
    notdef_pen.lineTo((160, 640))
    notdef_pen.closePath()

    empty_pen = TTGlyphPen(None)
    metrics = {".notdef": (600, 100), "space": (300, 0), "btnx": (adv_width, 60)}

    name_table = {
        "familyName": "BTNX Symbols",
        "styleName": "Regular",
        "fullName": "BTNX Symbol",
        "psName": "BTNXSymbol-Regular",
        "uniqueFontIdentifier": "BTNXSymbol-Regular-v1.0",
        "version": "Version 1.0",
        "description": "Custom BTNX Brand Symbol Font (Private Use Area U+E000)",
    }

    # 1. Build TTF
    fb_ttf = FontBuilder(upm, isTTF=True)
    fb_ttf.setupGlyphOrder(glyph_order)
    fb_ttf.setupCharacterMap(cmap)
    fb_ttf.setupGlyf({".notdef": notdef_pen.glyph(), "space": empty_pen.glyph(), "btnx": btnx_tt_glyph})
    fb_ttf.setupHorizontalMetrics(metrics)
    fb_ttf.setupHorizontalHeader(ascent=850, descent=-150)
    fb_ttf.setupNameTable(name_table)
    fb_ttf.setupOS2(sTypoAscender=850, sTypoDescender=-150, usWinAscent=850, usWinDescent=150)
    fb_ttf.setupPost()
    fb_ttf.setupMaxp()

    ttf_path = FONTS_DIR / "BTNXSymbol.ttf"
    fb_ttf.save(str(ttf_path))

    # 2. Build WOFF2 from TTF
    woff2_font = TTFont(str(ttf_path))
    woff2_font.flavor = "woff2"
    woff2_path = FONTS_DIR / "BTNXSymbol.woff2"
    woff2_font.save(str(woff2_path))

    # 3. Build OTF (CFF cubic outlines) using Cu2QuPen (actually quad -> cubic via exact T2CharStringPen helper!)
    # Draw glyph contours through FontBuilder setupCFF using quadratic->cubic conversion cleanly
    from fontTools.pens.recordingPen import RecordingPen

    rec_btnx = RecordingPen()
    draw_normalized_outlines(rec_btnx, upm=upm)

    rec_notdef = RecordingPen()
    rec_notdef.moveTo((100, 0))
    rec_notdef.lineTo((100, 700))
    rec_notdef.lineTo((500, 700))
    rec_notdef.lineTo((500, 0))
    rec_notdef.closePath()

    def build_cff_charstring(rec: RecordingPen, width: int):
        cpen = T2CharStringPen(width, None)
        last_pt = (0.0, 0.0)
        for op, args in rec.value:
            if op == "moveTo":
                cpen.moveTo(args[0])
                last_pt = args[0]
            elif op == "lineTo":
                cpen.lineTo(args[0])
                last_pt = args[0]
            elif op == "qCurveTo":
                # Exact quadratic (p0, q, p2) -> cubic (p0, cp1, cp2, p2)
                q, p2 = args[0], args[1]
                cp1 = (round(last_pt[0] + (2 / 3) * (q[0] - last_pt[0])), round(last_pt[1] + (2 / 3) * (q[1] - last_pt[1])))
                cp2 = (round(p2[0] + (2 / 3) * (q[0] - p2[0])), round(p2[1] + (2 / 3) * (q[1] - p2[1])))
                cpen.curveTo(cp1, cp2, p2)
                last_pt = p2
            elif op == "closePath":
                cpen.closePath()
        return cpen.getCharString()

    charstrings = {
        ".notdef": build_cff_charstring(rec_notdef, 600),
        "space": T2CharStringPen(300, None).getCharString(),
        "btnx": build_cff_charstring(rec_btnx, adv_width),
    }

    fb_otf = FontBuilder(upm, isTTF=False)
    fb_otf.setupGlyphOrder(glyph_order)
    fb_otf.setupCharacterMap(cmap)
    fb_otf.setupCFF(
        psName="BTNXSymbol-Regular",
        fontInfo={"FullName": "BTNX Symbol", "FamilyName": "BTNX Symbols", "Weight": "Regular"},
        charStringsDict=charstrings,
        privateDict={"defaultWidthX": 0, "nominalWidthX": 0},
    )
    fb_otf.setupHorizontalMetrics(metrics)
    fb_otf.setupHorizontalHeader(ascent=850, descent=-150)
    fb_otf.setupNameTable(name_table)
    fb_otf.setupOS2(sTypoAscender=850, sTypoDescender=-150, usWinAscent=850, usWinDescent=150)
    fb_otf.setupPost()

    otf_path = FONTS_DIR / "BTNXSymbol.otf"
    fb_otf.save(str(otf_path))


def main():
    os.makedirs(PUBLIC_DIR, exist_ok=True)
    write_svgs()
    write_rasters_and_stickers()
    write_fonts()
    for p in [
        PUBLIC_DIR / "btnx-symbol.svg",
        PUBLIC_DIR / "btnx-symbol-black.svg",
        PUBLIC_DIR / "btnx-symbol-white.svg",
        PUBLIC_DIR / "btnx-emoji-128.png",
        PUBLIC_DIR / "btnx-emoji-256.png",
        PUBLIC_DIR / "btnx-emoji-512.png",
        PUBLIC_DIR / "btnx-emoji.webp",
        PUBLIC_DIR / "btnx-emoji-white-512.png",
        PUBLIC_DIR / "btnx-emoji-white.webp",
        FONTS_DIR / "BTNXSymbol.otf",
        FONTS_DIR / "BTNXSymbol.ttf",
        FONTS_DIR / "BTNXSymbol.woff2",
    ]:
        print(f"generated {p.relative_to(ROOT)} ({p.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
