#!/usr/bin/env python3
"""
F2F Modular Scale Kit — 2-Sheet IKEA-Style Visual Assembly Manual Generator.

Runnable via:
    uv run --with pillow scripts/generate_ikea_manual.py

Generates crisp 2400x1600 px publication-grade sheets:
  1. hardware/manuals/ikea_sheet_1_prep_and_hull.png
     (and copied to public/scad/manuals/ikea_sheet_1_prep_and_hull.png)
  2. hardware/manuals/ikea_sheet_2_actuators_and_test.png
     (and copied to public/scad/manuals/ikea_sheet_2_actuators_and_test.png)
"""

from __future__ import annotations

import argparse
import json
import math
import shutil
from pathlib import Path
from typing import Any

from PIL import Image, ImageDraw, ImageFont, ImageOps


REPO_ROOT = Path(__file__).resolve().parent.parent
RENDERS_DIR = REPO_ROOT / "scad" / "renders"
MANIFEST_PATH = REPO_ROOT / "hardware" / "parts_manifest.json"
DEFAULT_HW_MANUALS_DIR = REPO_ROOT / "hardware" / "manuals"
DEFAULT_WEB_MANUALS_DIR = REPO_ROOT / "public" / "scad" / "manuals"

SHEET_1_NAME = "ikea_sheet_1_prep_and_hull.png"
SHEET_2_NAME = "ikea_sheet_2_actuators_and_test.png"

CANVAS_W = 2400
CANVAS_H = 1600

# High-contrast clean IKEA light palette
C_BG = "#F8FAFC"
C_CARD = "#FFFFFF"
C_FRAME_BG = "#F1F5F9"
C_BORDER = "#CBD5E1"
C_BORDER_STRONG = "#94A3B8"
C_NAVY = "#0F172A"
C_SLATE = "#334155"
C_MUTED = "#64748B"

C_BLUE = "#2563EB"
C_BLUE_BG = "#EFF6FF"
C_GOLD = "#D97706"
C_GOLD_BG = "#FFFBEB"
C_GREEN = "#16A34A"
C_GREEN_BG = "#F0FDF4"
C_RED = "#DC2626"
C_RED_BG = "#FEF2F2"
C_ORANGE = "#EA580C"


# ---------------------------------------------------------------------------
# Font Loading (macOS Helvetica / Arial + Cross-Platform Fallbacks)
# ---------------------------------------------------------------------------

BOLD_FONT_CANDIDATES: list[tuple[str, int]] = [
    ("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 0),
    ("/System/Library/Fonts/Helvetica.ttc", 1),
    ("/System/Library/Fonts/SFNS.ttf", 0),
    ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 0),
    ("/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf", 0),
]

REGULAR_FONT_CANDIDATES: list[tuple[str, int]] = [
    ("/System/Library/Fonts/Supplemental/Arial.ttf", 0),
    ("/System/Library/Fonts/Helvetica.ttc", 0),
    ("/System/Library/Fonts/SFNS.ttf", 0),
    ("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 0),
    ("/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf", 0),
]


def load_font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    candidates = BOLD_FONT_CANDIDATES if bold else REGULAR_FONT_CANDIDATES
    for font_path, idx in candidates:
        p = Path(font_path)
        if p.exists():
            try:
                return ImageFont.truetype(str(p), size=size, index=idx)
            except Exception:
                continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()


class Fonts:
    def __init__(self) -> None:
        self.h1 = load_font(34, bold=True)
        self.h2 = load_font(24, bold=True)
        self.h3 = load_font(20, bold=True)
        self.badge = load_font(30, bold=True)
        self.subtitle = load_font(18, bold=False)
        self.legend = load_font(17, bold=True)
        self.body = load_font(18, bold=False)
        self.body_bold = load_font(18, bold=True)
        self.small = load_font(15, bold=False)
        self.small_bold = load_font(15, bold=True)
        self.tiny = load_font(13, bold=False)
        self.tiny_bold = load_font(13, bold=True)
        self.tag = load_font(16, bold=True)


# ---------------------------------------------------------------------------
# Crisp Vector Drawing Primitives & Zero-Overlap Text Wrapping
# ---------------------------------------------------------------------------

def draw_rounded_box(
    draw: ImageDraw.ImageDraw,
    box: tuple[int, int, int, int],
    radius: int = 12,
    fill: str | None = C_CARD,
    outline: str | None = C_BORDER,
    width: int = 2,
) -> None:
    draw.rounded_rectangle(box, radius=radius, fill=fill, outline=outline, width=width)


def draw_pill(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    text: str,
    font: ImageFont.ImageFont,
    fill: str,
    text_color: str = "#FFFFFF",
    pad_x: int = 14,
    pad_y: int = 6,
    outline: str | None = None,
) -> tuple[int, int, int, int]:
    bbox = draw.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    w = tw + 2 * pad_x
    h = th + 2 * pad_y
    rect = (x, y, x + w, y + h)
    draw.rounded_rectangle(rect, radius=h // 2, fill=fill, outline=outline, width=2 if outline else 0)
    tx = x + pad_x - bbox[0]
    ty = y + pad_y - bbox[1]
    draw.text((tx, ty), text, font=font, fill=text_color)
    return rect


def draw_arrow(
    draw: ImageDraw.ImageDraw,
    start: tuple[int, int],
    end: tuple[int, int],
    color: str,
    width: int = 6,
    head_len: int = 18,
    head_w: int = 12,
    halo: bool = True,
) -> None:
    x0, y0 = start
    x1, y1 = end
    dx, dy = x1 - x0, y1 - y0
    dist = math.hypot(dx, dy)
    if dist < 1:
        return
    ux, uy = dx / dist, dy / dist
    px, py = -uy, ux

    bx = x1 - ux * head_len
    by = y1 - uy * head_len
    tri = [
        (x1, y1),
        (bx + px * head_w, by + py * head_w),
        (bx - px * head_w, by - py * head_w),
    ]
    if halo:
        draw.line([(x0, y0), (bx, by)], fill="#FFFFFF", width=width + 4)
        tri_halo = [
            (x1 + ux * 2, y1 + uy * 2),
            (bx - ux * 2 + px * (head_w + 3), by - uy * 2 + py * (head_w + 3)),
            (bx - ux * 2 - px * (head_w + 3), by - uy * 2 - py * (head_w + 3)),
        ]
        draw.polygon(tri_halo, fill="#FFFFFF")
    draw.line([(x0, y0), (bx, by)], fill=color, width=width)
    draw.polygon(tri, fill=color)


def draw_callout_badge(
    draw: ImageDraw.ImageDraw,
    cx: int,
    cy: int,
    label: str,
    color: str,
    font: ImageFont.ImageFont,
    target: tuple[int, int] | None = None,
) -> None:
    if target is not None:
        draw_arrow(draw, (cx, cy), target, color=color, width=5, head_len=16, head_w=10)
    bbox = draw.textbbox((0, 0), label, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    pad_x, pad_y = 10, 5
    x0 = cx - (tw // 2 + pad_x)
    y0 = cy - (th // 2 + pad_y)
    x1 = cx + (tw // 2 + pad_x)
    y1 = cy + (th // 2 + pad_y)
    draw.rounded_rectangle((x0 - 2, y0 - 2, x1 + 2, y1 + 2), radius=10, fill="#FFFFFF")
    draw.rounded_rectangle((x0, y0, x1, y1), radius=8, fill=color)
    draw.text((x0 + pad_x - bbox[0], y0 + pad_y - bbox[1]), label, font=font, fill="#FFFFFF")


def wrap_text(
    draw: ImageDraw.ImageDraw,
    text: str,
    font: ImageFont.ImageFont,
    max_width: int,
) -> list[str]:
    words = text.split()
    if not words:
        return [""]
    lines: list[str] = []
    curr = words[0]
    for w in words[1:]:
        candidate = f"{curr} {w}"
        bbox = draw.textbbox((0, 0), candidate, font=font)
        if (bbox[2] - bbox[0]) <= max_width:
            curr = candidate
        else:
            lines.append(curr)
            curr = w
    lines.append(curr)
    return lines


def draw_wrapped_bullets(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    max_width: int,
    max_y: int,
    bullets: list[tuple[str, str]],
    fonts: Fonts,
    line_gap: int = 5,
    item_gap: int = 12,
) -> int:
    """Draw bold-prefix bullet points strictly within [y, max_y] without overlap."""
    cy = y
    bullet_indent = 22
    text_w = max_width - bullet_indent

    for prefix, body in bullets:
        if cy >= max_y - 18:
            break
        full_text = f"{prefix}: {body}" if prefix else body
        lines = wrap_text(draw, full_text, fonts.body, text_w)
        # Draw bullet dot aligned with first line
        draw.ellipse((x + 4, cy + 7, x + 13, cy + 16), fill=C_NAVY)

        for li, line in enumerate(lines):
            if cy + 22 > max_y:
                break
            if li == 0 and prefix and line.startswith(f"{prefix}:"):
                pfx_str = f"{prefix}:"
                rest = line[len(pfx_str) :]
                draw.text((x + bullet_indent, cy), pfx_str, font=fonts.body_bold, fill=C_NAVY)
                pbox = draw.textbbox((0, 0), pfx_str, font=fonts.body_bold)
                pw = pbox[2] - pbox[0]
                draw.text((x + bullet_indent + pw, cy), rest, font=fonts.body, fill=C_SLATE)
            else:
                draw.text((x + bullet_indent, cy), line, font=fonts.body, fill=C_SLATE)
            cy += 22 + line_gap
        cy += item_gap
    return cy


def paste_render_into_frame(
    canvas: Image.Image,
    draw: ImageDraw.ImageDraw,
    frame_box: tuple[int, int, int, int],
    render_path: Path,
    caption: str,
    fonts: Fonts,
) -> None:
    x0, y0, x1, y1 = frame_box
    draw_rounded_box(draw, frame_box, radius=10, fill=C_FRAME_BG, outline=C_BORDER_STRONG, width=2)
    cap_h = 28
    img_w = (x1 - x0) - 16
    img_h = (y1 - y0) - cap_h - 14

    if render_path.exists():
        with Image.open(render_path) as src:
            rgb = src.convert("RGB")
            fitted = ImageOps.contain(rgb, (img_w, img_h), method=Image.Resampling.LANCZOS)
            px = x0 + 8 + (img_w - fitted.width) // 2
            py = y0 + 8 + (img_h - fitted.height) // 2
            canvas.paste(fitted, (px, py))
    else:
        # Clean schematic placeholder if generated before Wave 3 OpenSCAD renders exist
        draw.line([(x0 + 18, y0 + 18), (x1 - 18, y1 - cap_h - 14)], fill="#CBD5E1", width=2)
        draw.line([(x1 - 18, y0 + 18), (x0 + 18, y1 - cap_h - 14)], fill="#CBD5E1", width=2)
        msg = f"OpenSCAD Render Pending: {render_path.name}"
        bbox = draw.textbbox((0, 0), msg, font=fonts.small_bold)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        draw.text(
            (x0 + (x1 - x0 - tw) // 2, y0 + (y1 - y0 - cap_h - th) // 2),
            msg,
            font=fonts.small_bold,
            fill=C_MUTED,
        )

    # Bottom caption bar inside frame
    draw.rectangle((x0 + 2, y1 - cap_h, x1 - 2, y1 - 2), fill="#E2E8F0")
    draw.text((x0 + 12, y1 - cap_h + 6), caption, font=fonts.tiny_bold, fill=C_NAVY)


def draw_no_drill_icon(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: int = 24) -> None:
    """Crisp vector warning emblem: prohibited power-drill / over-torque icon."""
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill="#FFFFFF", outline=C_RED, width=4)
    # Stylized bolt/driver shank inside circle
    draw.rectangle((cx - 11, cy - 6, cx + 4, cy + 4), fill=C_NAVY)
    draw.rectangle((cx - 6, cy + 4, cx + 1, cy + 13), fill=C_NAVY)
    draw.line([(cx + 4, cy - 1), (cx + 15, cy - 1)], fill=C_SLATE, width=3)
    # Red diagonal prohibition slash
    off = int(r * 0.68)
    draw.line([(cx - off, cy - off), (cx + off, cy + off)], fill=C_RED, width=5)


def draw_unplug_usbc_icon(draw: ImageDraw.ImageDraw, cx: int, cy: int, r: int = 22) -> None:
    """Crisp vector warning emblem: unplug USB-C cable before battery power."""
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill="#FFFFFF", outline=C_RED, width=4)
    # USB-C plug silhouette
    draw.rounded_rectangle((cx - 12, cy - 6, cx + 4, cy + 6), radius=3, fill=C_NAVY)
    draw.rectangle((cx + 4, cy - 4, cx + 12, cy + 4), fill=C_SLATE)
    off = int(r * 0.68)
    draw.line([(cx - off, cy + off), (cx + off, cy - off)], fill=C_RED, width=5)


# ---------------------------------------------------------------------------
# Header, Legend & Footer Builders
# ---------------------------------------------------------------------------

def draw_sheet_chrome(
    draw: ImageDraw.ImageDraw,
    title: str,
    subtitle: str,
    sheet_badge: str,
    fonts: Fonts,
) -> None:
    # Header panel
    draw_rounded_box(draw, (40, 36, 2360, 158), radius=14, fill=C_CARD, outline=C_BORDER, width=2)
    draw.rounded_rectangle((40, 36, 2360, 50), radius=6, fill=C_NAVY)

    # F2F brand block
    draw.rounded_rectangle((62, 66, 152, 138), radius=10, fill=C_NAVY)
    tbox = draw.textbbox((0, 0), "F2F", font=fonts.badge)
    draw.text(
        (62 + (90 - (tbox[2] - tbox[0])) // 2, 66 + (72 - (tbox[3] - tbox[1])) // 2 - tbox[1]),
        "F2F",
        font=fonts.badge,
        fill="#FFFFFF",
    )

    draw.text((174, 66), title, font=fonts.h1, fill=C_NAVY)
    draw.text((174, 114), subtitle, font=fonts.subtitle, fill=C_MUTED)

    # Right sheet pill
    draw_pill(draw, 2130, 74, sheet_badge, fonts.h2, fill=C_NAVY, text_color="#FFFFFF", pad_x=24, pad_y=12)

    # Color key legend strip
    draw_rounded_box(draw, (40, 174, 2360, 234), radius=10, fill=C_CARD, outline=C_BORDER, width=2)
    draw.text((62, 194), "COLOR KEY:", font=fonts.legend, fill=C_NAVY)

    legend_items = [
        (210, C_BLUE, "BLUE = M3x12 SHCS (2.5mm Hex, 16x Total)"),
        (745, C_GOLD, "GOLD = Bundled Servo Horn Screw (4x)"),
        (1245, C_GREEN, "GREEN = Snap-Fit Catch (Orange Clip, No Glue)"),
        (1815, C_RED, "RED = Mandatory Stop-Gate"),
    ]
    for lx, col, lbl in legend_items:
        draw.rounded_rectangle((lx, 188, lx + 26, 218), radius=6, fill=col)
        draw.text((lx + 36, 194), lbl, font=fonts.legend, fill=C_SLATE)

    # Footer bar
    draw_rounded_box(draw, (40, 1512, 2360, 1564), radius=10, fill=C_CARD, outline=C_BORDER, width=2)
    draw.text(
        (62, 1529),
        "F2F 3DCP Naval CAD Workbench  |  Companion Docs: hardware/PRINT_AND_BUILD_README.txt  &  hardware/parts_manifest.json",
        font=fonts.small_bold,
        fill=C_SLATE,
    )
    right_footer = "One structural screw size ONLY (M3x12 SHCS)  |  All modular swap parts < 15 g  |  Supports OFF"
    rbox = draw.textbbox((0, 0), right_footer, font=fonts.small_bold)
    draw.text((2338 - (rbox[2] - rbox[0]), 1529), right_footer, font=fonts.small_bold, fill=C_NAVY)


def draw_step_card_header(
    draw: ImageDraw.ImageDraw,
    card_box: tuple[int, int, int, int],
    step_num: int,
    step_title: str,
    gate_label: str,
    gate_color: str,
    tally_text: str,
    fonts: Fonts,
) -> None:
    x0, y0, x1, y1 = card_box
    draw_rounded_box(draw, card_box, radius=14, fill=C_CARD, outline=C_BORDER, width=2)
    # Header separator line
    draw.line([(x0 + 16, y0 + 88), (x1 - 16, y0 + 88)], fill=C_BORDER, width=2)

    # Step number circle
    cx, cy, r = x0 + 44, y0 + 44, 26
    draw.ellipse((cx - r, cy - r, cx + r, cy + r), fill=C_NAVY)
    nstr = str(step_num)
    nbox = draw.textbbox((0, 0), nstr, font=fonts.badge)
    draw.text(
        (cx - (nbox[2] - nbox[0]) // 2 - nbox[0], cy - (nbox[3] - nbox[1]) // 2 - nbox[1]),
        nstr,
        font=fonts.badge,
        fill="#FFFFFF",
    )

    draw.text((x0 + 84, y0 + 16), step_title, font=fonts.h2, fill=C_NAVY)
    draw_pill(draw, x0 + 84, y0 + 50, gate_label, fonts.tiny_bold, fill=gate_color, pad_x=10, pad_y=4)

    # Hardware tally on right side of header
    tbox = draw.textbbox((0, 0), tally_text, font=fonts.small_bold)
    tw = tbox[2] - tbox[0]
    draw_pill(
        draw,
        x1 - tw - 44,
        y0 + 48,
        tally_text,
        fonts.small_bold,
        fill=C_FRAME_BG,
        text_color=C_NAVY,
        pad_x=12,
        pad_y=4,
        outline=C_BORDER_STRONG,
    )


def draw_bottom_callout(
    draw: ImageDraw.ImageDraw,
    box: tuple[int, int, int, int],
    title: str,
    lines: list[str],
    bg_color: str,
    accent_color: str,
    fonts: Fonts,
    icon_kind: str | None = None,
) -> None:
    x0, y0, x1, y1 = box
    draw_rounded_box(draw, box, radius=10, fill=bg_color, outline=accent_color, width=3)
    # Left thick accent stripe
    draw.rounded_rectangle((x0, y0, x0 + 10, y1), radius=4, fill=accent_color)

    text_x = x0 + 22
    if icon_kind == "no_drill":
        draw_no_drill_icon(draw, x0 + 44, (y0 + y1) // 2, r=24)
        text_x = x0 + 80
    elif icon_kind == "unplug_usbc":
        draw_unplug_usbc_icon(draw, x0 + 44, (y0 + y1) // 2, r=22)
        text_x = x0 + 78

    max_w = x1 - text_x - 14
    draw.text((text_x, y0 + 12), title, font=fonts.body_bold, fill=accent_color)
    cy = y0 + 40
    for raw_line in lines:
        for wline in wrap_text(draw, raw_line, fonts.small, max_w):
            if cy + 18 > y1 - 8:
                break
            draw.text((text_x, cy), wline, font=fonts.small, fill=C_NAVY)
            cy += 21


# ---------------------------------------------------------------------------
# Sheet 1: Prep, Coupon & Hull Assembly (Steps 1-3)
# ---------------------------------------------------------------------------

def build_sheet_1(renders_dir: Path, fonts: Fonts) -> Image.Image:
    img = Image.new("RGB", (CANVAS_W, CANVAS_H), C_BG)
    draw = ImageDraw.Draw(img)

    draw_sheet_chrome(
        draw,
        title="F2F MODULAR SCALE KIT — SHEET 1/2: PREP, COUPON & HULL ASSEMBLY",
        subtitle="1:12 Daughter-U Bench/Tank Demonstrator & Fleet Cutaways  |  Digital Manifold+ERC Verified (Physical Verification Pending)",
        sheet_badge="SHEET 1 / 2",
        fonts=fonts,
    )

    cols = [
        (40, 252, 794, 1494),
        (822, 252, 1578, 1494),
        (1606, 252, 2360, 1494),
    ]

    # ---- STEP 1: Gate 0a Test Coupon & Caliper Dry-Fit ----
    c1 = cols[0]
    draw_step_card_header(
        draw, c1, 1, "Test Coupon & Caliper Dry-Fit", "GATE 0a STOP", C_RED, "0x Screws (~8g)", fonts
    )
    frame1 = (c1[0] + 20, c1[1] + 104, c1[2] - 20, c1[1] + 624)
    paste_render_into_frame(
        img,
        draw,
        frame1,
        renders_dir / "10_test_coupon_closeup.png",
        "10_test_coupon_closeup.png — 74x46x10 mm (Engraved: F2F-C1 / S025)",
        fonts,
    )
    # Crisp feature callout arrows aimed dead-center on rendered test_coupon features
    draw_callout_badge(draw, frame1[0] + 368, frame1[1] + 52, "M3 Slip / Pilot", C_BLUE, fonts.small_bold, (frame1[0] + 368, frame1[1] + 138))
    draw_callout_badge(draw, frame1[2] - 122, frame1[3] - 72, "Snap Latch", C_GREEN, fonts.small_bold, (frame1[2] - 178, frame1[3] - 172))
    draw_callout_badge(draw, frame1[0] + 132, frame1[3] - 72, "ec3 Dovetail", C_GOLD, fonts.small_bold, (frame1[0] + 365, frame1[3] - 158))

    draw_wrapped_bullets(
        draw,
        c1[0] + 22,
        c1[1] + 644,
        (c1[2] - c1[0]) - 44,
        c1[3] - 178,
        [
            ("Print First (~15 min, 8g)", "Slice test_coupon.stl flat on Z=0 with SUPPORTS OFF. Verify recessed bed text 'F2F-C1' and 'S025' reads cleanly."),
            ("Check M3 Slip & Pilot", "M3x12 SHCS drops cleanly through 3.4 mm clearance bore and self-threads smoothly into 2.85 mm pilot bore."),
            ("Dry-Fit Servo & Horn", "Press 1x MG90S/SG92R body into servo pocket and drop bundled horn into keyed recess (zero wobble, zero force)."),
            ("Test Snap & Dovetail", "Confirm orange snap-catch arm clicks crisply and 1:5 ec3 brick dovetail slides smoothly."),
            ("Tune Once", "Measure tight/loose spots with digital calipers; adjust ONLY PRINT_SLIP (default 0.25 mm) in scad/params.scad."),
        ],
        fonts,
    )
    draw_bottom_callout(
        draw,
        (c1[0] + 20, c1[3] - 166, c1[2] - 20, c1[3] - 18),
        "GATE 0a HARD STOP — DO NOT SKIP!",
        [
            "Do NOT print full hull plates until test_coupon.stl dry-fits cleanly.",
            "Every M3 hole maintains >= 2.2 mm wall ligament and Ø8x55 mm straight driver access.",
        ],
        bg_color=C_RED_BG,
        accent_color=C_RED,
        fonts=fonts,
    )

    # ---- STEP 2: Lay Out Flat-Bed Parts #1..#N ----
    c2 = cols[1]
    draw_step_card_header(
        draw, c2, 2, "Flat-Bed Layout #1..#N", "GATE 0c CHECK", C_NAVY, "All Plates <=220mm", fonts
    )
    frame2 = (c2[0] + 20, c2[1] + 104, c2[2] - 20, c2[1] + 624)
    paste_render_into_frame(
        img,
        draw,
        frame2,
        renders_dir / "09_print_plates_overview.png",
        "09_print_plates_overview.png — Flat Z=0 Plates (<=3.5% >45 deg overhang)",
        fonts,
    )
    draw_callout_badge(draw, frame2[0] + 116, frame2[1] + 34, "Gray = Hull Shells", C_NAVY, fonts.small_bold)
    draw_callout_badge(draw, frame2[2] - 122, frame2[3] - 58, "Orange = <15g Clips", C_ORANGE, fonts.small_bold)

    draw_wrapped_bullets(
        draw,
        c2[0] + 22,
        c2[1] + 644,
        (c2[2] - c2[0]) - 44,
        c2[3] - 178,
        [
            ("Zero Supports", "Every STL sits flat at Z=0 with >= 50 mm² bed contact and <= 3.5% overhang. Turn slicer supports OFF."),
            ("High-Contrast Filament", "Print hull halves in Light Gray (clear screw visibility) and modular cradles/clips in Bright Orange."),
            ("Gate 0c Overhead Photo", "Lay out parts #1..#N flat on a bright desk; confirm every engraved ID (DU-F20, DU-A20, POD-T200, MCU-XIAO) is legible."),
            ("Clear Holes & Edges", "Trim any first-layer elephant's foot around 3.4 mm / 2.85 mm M3 holes and check all >= 2.2 mm ligaments are uncracked."),
        ],
        fonts,
    )
    draw_bottom_callout(
        draw,
        (c2[0] + 20, c2[3] - 166, c2[2] - 20, c2[3] - 18),
        "PRINTER-AGNOSTIC SLICER SETTINGS (>= 220x220 mm BED)",
        [
            "Nozzle: 0.4 mm  |  Layer: 0.20 mm  |  Walls: 3 perimeters (1.2 mm)  |  Top/Bot: 4-5 layers",
            "Infill: 20% Gyroid  |  Supports: OFF  |  Material: PETG (tank splash) or PLA+ (benchtop)",
            "Bed Text: 0.6 mm engraved recessed (print directly on smooth/textured PEI, no raft).",
        ],
        bg_color=C_BLUE_BG,
        accent_color=C_BLUE,
        fonts=fonts,
    )

    # ---- STEP 3: Join Fore & Aft Hull Halves + Snap ec3 Brick Core ----
    c3 = cols[2]
    draw_step_card_header(
        draw, c3, 3, "Join Hull Halves + ec³ Core", "HULL ASSEMBLY", C_BLUE, "4x M3x12 | 1x Snap", fonts
    )
    frame3_top = (c3[0] + 20, c3[1] + 104, c3[2] - 20, c3[1] + 402)
    frame3_bot = (c3[0] + 20, c3[1] + 414, c3[2] - 20, c3[1] + 624)
    paste_render_into_frame(
        img,
        draw,
        frame3_top,
        renders_dir / "04_daughter_u_cutaway.png",
        "04_daughter_u_cutaway.png — Fore & Aft Split Hull + Autonomy Core",
        fonts,
    )
    paste_render_into_frame(
        img,
        draw,
        frame3_bot,
        renders_dir / "06_ec3_battery_brick_cutaway.png",
        "06_ec3_battery_brick_cutaway.png — 1:5 Interdigitated ec³ Brick Dovetail Core",
        fonts,
    )
    # BLUE M3x12 callout arrows + GREEN snap arrow
    draw_callout_badge(draw, frame3_top[0] + 130, frame3_top[1] + 64, "4x M3x12 SHCS", C_BLUE, fonts.small_bold, (frame3_top[0] + 340, frame3_top[1] + 150))
    draw_callout_badge(draw, frame3_bot[2] - 126, frame3_bot[1] + 56, "Slide Dovetail", C_GREEN, fonts.small_bold, (frame3_bot[2] - 288, frame3_bot[1] + 108))

    draw_wrapped_bullets(
        draw,
        c3[0] + 22,
        c3[1] + 644,
        (c3[2] - c3[0]) - 44,
        c3[3] - 178,
        [
            ("Align Split Flange", "Mate DU-F20 (fore) and DU-A20 (aft) hull halves flat; verify bulkhead alignment ribs seat flush with zero gap."),
            ("Fasten 4x M3x12 (BLUE)", "Insert 4x M3x12 stainless SHCS through fore clearance holes straight into aft 2.85 mm pilot bosses with a 2.5 mm hex key."),
            ("Snap-In Internal Trays (GREEN)", "Click orange MCU tray (MCU-XIAO or MCU-PICO) and PCA9685 carrier (PWM-9685) into hull slots until latch clicks."),
            ("Interlock ec³ Brick Sample", "Slide the 1:5 ec³ Battery Brick cutaway dovetail into the display cradle to inspect anode/cathode/electrolyte stack."),
        ],
        fonts,
    )
    draw_bottom_callout(
        draw,
        (c3[0] + 20, c3[3] - 166, c3[2] - 20, c3[3] - 18),
        "PLASTIC-THREAD SNUG-STOP RULE (NO POWER DRILL!)",
        [
            "Start every M3x12 screw by hand with a manual 2.5 mm hex driver.",
            "STOP IMMEDIATELY when screw head seats snug! An extra 1/4-turn strips printed PETG/PLA threads.",
        ],
        bg_color=C_GOLD_BG,
        accent_color=C_RED,
        fonts=fonts,
        icon_kind="no_drill",
    )

    return img


# ---------------------------------------------------------------------------
# Sheet 2: Pods, Electronics & Safe First Boot (Steps 4-6)
# ---------------------------------------------------------------------------

def draw_step5_electrical_schematic(
    draw: ImageDraw.ImageDraw,
    box: tuple[int, int, int, int],
    fonts: Fonts,
) -> None:
    """Crisp vector wiring schematic highlighting PCA9685->3.3V, 1N5819, cable R & USB-C rule."""
    x0, y0, x1, y1 = box
    draw_rounded_box(draw, box, radius=10, fill="#FFFFFF", outline=C_BORDER_STRONG, width=2)

    # Top critical red banner inside schematic
    draw.rounded_rectangle((x0 + 12, y0 + 12, x1 - 12, y0 + 54), radius=8, fill=C_RED)
    banner_txt = "STOP: UNPLUG LAPTOP USB-C BEFORE CONNECTING 4S BATTERY!"
    bbox = draw.textbbox((0, 0), banner_txt, font=fonts.small_bold)
    draw.text((x0 + (x1 - x0 - (bbox[2] - bbox[0])) // 2, y0 + 24), banner_txt, font=fonts.small_bold, fill="#FFFFFF")

    # Nodes coordinates relative to box
    # 1. 4S LiFePO4 Battery
    b_batt = (x0 + 20, y0 + 76, x0 + 188, y0 + 174)
    draw_rounded_box(draw, b_batt, radius=8, fill="#F1F5F9", outline=C_NAVY, width=2)
    draw.text((b_batt[0] + 10, b_batt[1] + 12), "4S LiFePO4", font=fonts.small_bold, fill=C_NAVY)
    draw.text((b_batt[0] + 10, b_batt[1] + 34), "12.8V (XT60)", font=fonts.tiny_bold, fill=C_SLATE)
    draw.text((b_batt[0] + 10, b_batt[1] + 54), "15A Fuse / 14AWG", font=fonts.tiny, fill=C_MUTED)
    draw.text((b_batt[0] + 10, b_batt[1] + 72), "LVC >= 11.2V", font=fonts.tiny_bold, fill=C_RED)

    # 2. T200 / 2212 ESC (top-right branch)
    b_esc = (x0 + 248, y0 + 70, x0 + 444, y0 + 134)
    draw_rounded_box(draw, b_esc, radius=8, fill="#EFF6FF", outline=C_BLUE, width=2)
    draw.text((b_esc[0] + 10, b_esc[1] + 10), "T200 / 2212 ESC", font=fonts.small_bold, fill=C_BLUE)
    draw.text((b_esc[0] + 10, b_esc[1] + 34), "12.8V Direct | <=50% Tank", font=fonts.tiny, fill=C_SLATE)

    # 3. 5V / 5A UBEC + 1000uF Cap
    b_ubec = (x0 + 248, y0 + 158, x0 + 444, y0 + 248)
    draw_rounded_box(draw, b_ubec, radius=8, fill=C_GREEN_BG, outline=C_GREEN, width=2)
    draw.text((b_ubec[0] + 10, b_ubec[1] + 10), "5V / 5A UBEC", font=fonts.small_bold, fill=C_GREEN)
    draw.text((b_ubec[0] + 10, b_ubec[1] + 32), "+ 1000uF 16V Low-ESR", font=fonts.tiny_bold, fill=C_NAVY)
    draw.text((b_ubec[0] + 10, b_ubec[1] + 52), "18 AWG <= 0.22 ohm!", font=fonts.tiny_bold, fill=C_GREEN)
    draw.text((b_ubec[0] + 10, b_ubec[1] + 68), "NO skinny 0.60 ohm cord", font=fonts.tiny_bold, fill=C_RED)

    # 4. PCA9685 PWM Driver (right)
    b_pca = (x0 + 498, y0 + 148, x1 - 20, y0 + 286)
    draw_rounded_box(draw, b_pca, radius=8, fill=C_GOLD_BG, outline=C_GOLD, width=2)
    draw.text((b_pca[0] + 10, b_pca[1] + 10), "PCA9685 (0x40)", font=fonts.small_bold, fill=C_NAVY)
    draw.text((b_pca[0] + 10, b_pca[1] + 34), "V+  <- 5V UBEC ONLY", font=fonts.tiny_bold, fill=C_GREEN)
    draw.text((b_pca[0] + 10, b_pca[1] + 54), "VCC <- 3.3V ONLY!", font=fonts.tiny_bold, fill=C_RED)
    draw.text((b_pca[0] + 10, b_pca[1] + 74), "NEVER tie VCC to 5V", font=fonts.tiny_bold, fill=C_RED)
    draw.text((b_pca[0] + 10, b_pca[1] + 96), "CH0-3: 4x MG90S (5V)", font=fonts.tiny, fill=C_SLATE)
    draw.text((b_pca[0] + 10, b_pca[1] + 114), "CH4: ESC Signal (3.3V)", font=fonts.tiny, fill=C_SLATE)

    # 5. 1N5819 Diode + XIAO ESP32-S3 (lower-left)
    b_diode = (x0 + 248, y0 + 286, x0 + 444, y0 + 342)
    draw_rounded_box(draw, b_diode, radius=8, fill="#FFF7ED", outline=C_ORANGE, width=2)
    draw.text((b_diode[0] + 10, b_diode[1] + 8), "1N5819 Schottky", font=fonts.small_bold, fill=C_ORANGE)
    draw.text((b_diode[0] + 10, b_diode[1] + 30), "Anode 5V -> Cathode MCU", font=fonts.tiny_bold, fill=C_NAVY)

    b_mcu = (x0 + 20, y0 + 276, x0 + 216, y0 + 392)
    draw_rounded_box(draw, b_mcu, radius=8, fill=C_BLUE_BG, outline=C_BLUE, width=2)
    draw.text((b_mcu[0] + 10, b_mcu[1] + 10), "XIAO ESP32-S3", font=fonts.small_bold, fill=C_BLUE)
    draw.text((b_mcu[0] + 10, b_mcu[1] + 32), "(or C3 / Pico 2 W)", font=fonts.tiny, fill=C_SLATE)
    draw.text((b_mcu[0] + 10, b_mcu[1] + 52), "5V VIN: ~4.66V (iso)", font=fonts.tiny_bold, fill=C_NAVY)
    draw.text((b_mcu[0] + 10, b_mcu[1] + 72), "3V3 OUT -> PCA VCC", font=fonts.tiny_bold, fill=C_GREEN)
    draw.text((b_mcu[0] + 10, b_mcu[1] + 92), "D4/D5: SDA/SCL 3.3V", font=fonts.tiny, fill=C_SLATE)

    # Connecting arrows (terminate 2px cleanly outside target borders)
    # Batt -> ESC
    draw_arrow(draw, (b_batt[2], b_batt[1] + 24), (b_esc[0] - 2, b_esc[1] + 30), C_BLUE, width=4, head_len=12, head_w=7, halo=False)
    # Batt -> UBEC
    draw_arrow(draw, (b_batt[2], b_batt[1] + 72), (b_ubec[0] - 2, b_ubec[1] + 36), C_NAVY, width=4, head_len=12, head_w=7, halo=False)
    # UBEC -> PCA9685 V+
    draw_arrow(draw, (b_ubec[2], b_ubec[1] + 36), (b_pca[0] - 2, b_pca[1] + 42), C_GREEN, width=5, head_len=13, head_w=8, halo=False)
    # UBEC -> 1N5819
    ubec_cx = (b_ubec[0] + b_ubec[2]) // 2
    draw_arrow(draw, (ubec_cx, b_ubec[3]), (ubec_cx, b_diode[1] - 2), C_ORANGE, width=4, head_len=12, head_w=7, halo=False)
    # 1N5819 -> MCU VIN
    draw_arrow(draw, (b_diode[0], b_diode[1] + 28), (b_mcu[2] + 2, b_mcu[1] + 48), C_ORANGE, width=4, head_len=12, head_w=7, halo=False)
    # MCU 3.3V + I2C -> PCA9685 VCC/SDA/SCL
    pca_cx = (b_pca[0] + b_pca[2]) // 2
    bus_y = b_mcu[1] + 86
    draw.line([(b_mcu[2], bus_y), (pca_cx, bus_y)], fill=C_RED, width=4)
    draw_arrow(draw, (pca_cx, bus_y), (pca_cx, b_pca[3] + 2), C_RED, width=4, head_len=12, head_w=7, halo=False)
    draw.text((x0 + 230, bus_y + 8), "3.3V Logic VCC + I2C SDA/SCL (10k pull-ups)", font=fonts.tiny_bold, fill=C_RED)

    # Bottom Ngspice droop proof bar (aligned columns)
    bar = (x0 + 16, y1 - 102, x1 - 16, y1 - 14)
    draw_rounded_box(draw, bar, radius=8, fill=C_FRAME_BG, outline=C_BORDER_STRONG, width=2)
    draw.text((bar[0] + 12, bar[1] + 10), "ERC & NGSPICE-47 15ms STALL PROOF (4x MG90S = 3.0A + 4.5A ESC):", font=fonts.tiny_bold, fill=C_NAVY)
    draw.text((bar[0] + 12, bar[1] + 34), "PASS  18 AWG (0.22 ohm) + 1000uF", font=fonts.tiny_bold, fill=C_GREEN)
    draw.text((bar[0] + 266, bar[1] + 34), "-> V5 = 4.09V | V3V3 = 3.30V (ZERO brownout)", font=fonts.tiny_bold, fill=C_GREEN)
    draw.text((bar[0] + 12, bar[1] + 58), "FAIL  Skinny cord (0.60 ohm)", font=fonts.tiny_bold, fill=C_RED)
    draw.text((bar[0] + 266, bar[1] + 58), "-> V5 = 2.86V | V3V3 = 2.34V (MCU BROWNOUT!)", font=fonts.tiny_bold, fill=C_RED)


def draw_modular_repair_table(
    draw: ImageDraw.ImageDraw,
    box: tuple[int, int, int, int],
    manifest: dict[str, Any],
    fonts: Fonts,
) -> None:
    """Compact crisp <15g modular repair table driven directly from parts_manifest.json."""
    x0, y0, x1, y1 = box
    draw_rounded_box(draw, box, radius=10, fill="#FFFFFF", outline=C_BORDER_STRONG, width=2)

    # Title strip
    draw.rounded_rectangle((x0 + 2, y0 + 2, x1 - 2, y0 + 30), radius=8, fill=C_NAVY)
    draw.text((x0 + 12, y0 + 8), "<15g MODULAR SINGLE-PART REPAIR MAP (REPRINT ONLY BROKEN CLIP)", font=fonts.tiny_bold, fill="#FFFFFF")

    # Table headers
    col_x = [x0 + 12, x0 + 218, x0 + 318, x0 + 394, x0 + 474]
    hy = y0 + 36
    headers = ["Part STL", "Engraved", "Mass", "Time", "Swap / Repair Target"]
    for hx, htxt in zip(col_x, headers):
        draw.text((hx, hy), htxt, font=fonts.tiny_bold, fill=C_NAVY)
    draw.line([(x0 + 8, hy + 18), (x1 - 8, hy + 18)], fill=C_BORDER_STRONG, width=1)

    parts = manifest.get("scale_1to12_daughter_u_demonstrator", {}).get("modular_repair_map", [])
    # Display all <=11 modular repair adapters cleanly without clipping
    ry = hy + 20
    row_h = 18
    for idx, p in enumerate(parts):
        if ry + row_h > y1 - 4:
            break
        if idx % 2 == 1:
            draw.rectangle((x0 + 6, ry - 1, x1 - 6, ry + row_h - 2), fill="#F8FAFC")
        stl_name = Path(str(p.get("stl_file", p.get("part_id", "")))).name
        if len(stl_name) > 25:
            stl_name = stl_name[:22] + "..."
        eng = str(p.get("engraved_id", "-"))
        mass = f"{float(p.get('mass_g', 0)):.1f}g"
        tmin = f"{int(p.get('print_time_min', 0))}m"
        tgt = str(p.get("swap_target", ""))
        if len(tgt) > 31:
            tgt = tgt[:28] + "..."
        draw.text((col_x[0], ry), stl_name, font=fonts.tiny, fill=C_NAVY)
        draw.text((col_x[1], ry), eng, font=fonts.tiny_bold, fill=C_ORANGE)
        draw.text((col_x[2], ry), mass, font=fonts.tiny_bold, fill=C_GREEN)
        draw.text((col_x[3], ry), tmin, font=fonts.tiny, fill=C_SLATE)
        draw.text((col_x[4], ry), tgt, font=fonts.tiny, fill=C_SLATE)
        ry += row_h


def build_sheet_2(renders_dir: Path, manifest: dict[str, Any], fonts: Fonts) -> Image.Image:
    img = Image.new("RGB", (CANVAS_W, CANVAS_H), C_BG)
    draw = ImageDraw.Draw(img)

    draw_sheet_chrome(
        draw,
        title="F2F MODULAR SCALE KIT — SHEET 2/2: PODS, ELECTRONICS & SAFE FIRST BOOT",
        subtitle="Snap-In Propulsion Swap Cradles  |  PCA9685 3.3V Contract  |  Gates 0b-0f Safe Bring-Up & <15g Repair Map",
        sheet_badge="SHEET 2 / 2",
        fonts=fonts,
    )

    cols = [
        (40, 252, 794, 1494),
        (822, 252, 1578, 1494),
        (1606, 252, 2360, 1494),
    ]

    # ---- STEP 4: Rim Drive POD / T200 Swap Cradle + Doors & Dive Planes ----
    c4 = cols[0]
    draw_step_card_header(
        draw, c4, 4, "Pods, Bay Doors & Planes", "ACTUATORS", C_BLUE, "4xM3 | 4xHorn | 2xSnap", fonts
    )
    frame4_top = (c4[0] + 20, c4[1] + 104, c4[2] - 20, c4[1] + 382)
    frame4_bot = (c4[0] + 20, c4[1] + 394, c4[2] - 20, c4[1] + 624)
    paste_render_into_frame(
        img,
        draw,
        frame4_top,
        renders_dir / "07_rim_drive_pod75_detail.png",
        "07_rim_drive_pod75_detail.png — COTS Rim Drive POD & T200/2212 Swap Cradle",
        fonts,
    )
    paste_render_into_frame(
        img,
        draw,
        frame4_bot,
        renders_dir / "05_daughter_c_scuba_cutaway.png",
        "05_daughter_c_scuba_cutaway.png — Daughter-C Floor Hatch (0..81 deg) & Twin Pods",
        fonts,
    )
    draw_callout_badge(draw, frame4_top[0] + 128, frame4_top[1] + 60, "4x M3x12 (BLUE)", C_BLUE, fonts.small_bold, (frame4_top[0] + 290, frame4_top[1] + 135))
    draw_callout_badge(draw, frame4_top[2] - 125, frame4_top[1] + 60, "2x Snap (GREEN)", C_GREEN, fonts.small_bold, (frame4_top[2] - 275, frame4_top[1] + 155))
    draw_callout_badge(draw, frame4_bot[0] + 138, frame4_bot[1] + 54, "4x Horn (GOLD)", C_GOLD, fonts.small_bold, (frame4_bot[0] + 310, frame4_bot[1] + 120))

    draw_wrapped_bullets(
        draw,
        c4[0] + 22,
        c4[1] + 644,
        (c4[2] - c4[0]) - 44,
        c4[3] - 178,
        [
            ("Bolt Thruster Swap Pod (BLUE)", "Bolt POD-T200 (10.4g) or POD-2212 (9.8g) cradle to stern transom using 4x M3x12 SHCS (snug-stop!)."),
            ("Drop-In Servos + Snap Keepers (GREEN)", "Seat 4x MG90S/SG92R servos into orange cradles (SRV-BAY, SRV-XST) and click 2x orange keeper clips shut (zero M2 ear screws!)."),
            ("Hinge Bay Doors & Floor Hatch", "Snap DU dorsal door (0..82 deg), ventral drop door (0..78 deg), X-stern dive planes (-30..+30 deg), and DC floor hatch (0..81 deg)."),
            ("Wait on Horn Screws (GOLD)", "Keep the 4x bundled horn screws ready — DO NOT bolt servo horns until Step 6 centers every servo to 90 deg!"),
        ],
        fonts,
    )
    draw_bottom_callout(
        draw,
        (c4[0] + 20, c4[3] - 166, c4[2] - 20, c4[3] - 18),
        "STEP 4 FASTENER TALLY — ZERO GLUE / ZERO M2 PACKS",
        [
            "BLUE: 4x M3x12 SHCS (Transom Swap Cradle)  |  GOLD: 4x Bundled MG90S Center Horn Screws",
            "GREEN: 2x Gravity-Safe Orange Snap Clips  |  Swap T200 <-> 2212 in < 60 sec via 4 bolts!",
        ],
        bg_color=C_BLUE_BG,
        accent_color=C_BLUE,
        fonts=fonts,
    )

    # ---- STEP 5: Gates 0b-0d Sticker Check, Wiring & DMM Test ----
    c5 = cols[1]
    draw_step_card_header(
        draw, c5, 5, "Voltage, Wiring & DMM Test", "GATES 0b-0d", C_RED, "DMM Mandatory", fonts
    )
    frame5 = (c5[0] + 20, c5[1] + 104, c5[2] - 20, c5[1] + 624)
    draw_step5_electrical_schematic(draw, frame5, fonts)

    draw_wrapped_bullets(
        draw,
        c5[0] + 22,
        c5[1] + 644,
        (c5[2] - c5[0]) - 44,
        c5[3] - 178,
        [
            ("Gate 0b Sticker Photo", "Photograph ALL 4 servos on desk: confirm 4.8-6.0V MG90S/SG92R. HARD STOP if ANY 12V lookalike servo is present!"),
            ("Strict PCA9685 -> 3.3V Rule", "Wire PCA9685 VCC strictly to XIAO 3V3 (NEVER 5V!). Feed external 5V/5A UBEC + 1000uF cap ONLY to PCA9685 V+ block."),
            ("Gate 0d Ohms Continuity", "Battery DISCONNECTED: probe 12.8V/GND, 5V/GND, 3V3/GND -> MUST read open/high-Z (no dead short)."),
            ("Live Voltage Sanity (No Servos)", "Unplug laptop USB-C, connect 4S battery (15A fuse), measure: ESC=12.8V, V+=5.0V, MCU VIN=4.66V, VCC/SDA/SCL=3.30V."),
        ],
        fonts,
    )
    draw_bottom_callout(
        draw,
        (c5[0] + 20, c5[3] - 166, c5[2] - 20, c5[3] - 18),
        "UNPLUG LAPTOP USB-C BEFORE ENERGIZING BATTERY!",
        [
            "Verify 1N5819 silver cathode band faces XIAO 5V VIN. HARD STOP if SDA/SCL > 3.6V!",
            "Use short thick 18 AWG leads (<=0.22 ohm) — skinny cords brown out the 3.3V MCU.",
        ],
        bg_color=C_RED_BG,
        accent_color=C_RED,
        fonts=fonts,
        icon_kind="unplug_usbc",
    )

    # ---- STEP 6: Gates 0e-0f Center Servos, --dry-run, Thermal & Repair ----
    c6 = cols[2]
    draw_step_card_header(
        draw, c6, 6, "Center 90°, Boot & Repair", "GATES 0e-0f", C_GREEN, "Tmax < 55°C", fonts
    )
    frame6_top = (c6[0] + 20, c6[1] + 104, c6[2] - 20, c6[1] + 350)
    frame6_bot = (c6[0] + 20, c6[1] + 362, c6[2] - 20, c6[1] + 628)
    paste_render_into_frame(
        img,
        draw,
        frame6_top,
        renders_dir / "01_fleet_hero.png",
        "01_fleet_hero.png — F2F Nested Fleet Architecture (Turtle / Mother / DU / DC)",
        fonts,
    )
    draw_modular_repair_table(draw, frame6_bot, manifest, fonts)

    draw_wrapped_bullets(
        draw,
        c6[0] + 22,
        c6[1] + 644,
        (c6[2] - c6[0]) - 44,
        c6[3] - 178,
        [
            ("Gate 0e Flash & --dry-run", "Battery OFF -> USB-C flash MCU & run: python3 hardware/software/daughter_u_controller.py --dry-run (confirm 7/7 PASS)."),
            ("Center at 90° Before Horns", "Unplug USB-C, power 4S battery, connect servos 1-by-1 (CH0..CH3) to 90° center, THEN press keyed horns & bolt 4x GOLD screws."),
            ("Gate 0f In-Air Interlock Test", "Suspend craft in air clear of prop/doors. Verify staggered 150ms boot, full ROM sweep (zero buzz), and ILK-01 ventral<=25% thrust cap."),
            ("5-Min Thermal & Tank Cap", "Cycle 5 min in air: confirm Tmax < 55°C, Vin >= 11.2V, Isum <= 10.5A before sealing hatches for <=50% tank runs."),
        ],
        fonts,
    )
    draw_bottom_callout(
        draw,
        (c6[0] + 20, c6[3] - 166, c6[2] - 20, c6[3] - 18),
        "SAFE FIRST BOOT & MODULAR < 15g REPAIR RULE",
        [
            "Abort immediately if ANY servo buzzes or temp >= 55°C; pull & re-index horn by 1 spline tooth.",
            "Never scrap a hull for a stripped hole — reprint only the orange <15g adapter (7-22 min)!",
        ],
        bg_color=C_GREEN_BG,
        accent_color=C_GREEN,
        fonts=fonts,
    )

    return img


# ---------------------------------------------------------------------------
# Main CLI
# ---------------------------------------------------------------------------

def main() -> int:
    parser = argparse.ArgumentParser(
        description="Generate 2-sheet 2400x1600 IKEA-style visual assembly manual PNGs for F2F."
    )
    parser.add_argument(
        "--renders-dir",
        type=Path,
        default=RENDERS_DIR,
        help="Directory containing OpenSCAD renders (default: scad/renders).",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=None,
        help="Optional single output directory (skips writing hardware/manuals and public/scad/manuals).",
    )
    args = parser.parse_args()

    manifest: dict[str, Any] = {}
    if MANIFEST_PATH.exists():
        manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))

    fonts = Fonts()
    sheet1 = build_sheet_1(args.renders_dir, fonts)
    sheet2 = build_sheet_2(args.renders_dir, manifest, fonts)

    if args.output_dir is not None:
        args.output_dir.mkdir(parents=True, exist_ok=True)
        out1 = args.output_dir / SHEET_1_NAME
        out2 = args.output_dir / SHEET_2_NAME
        sheet1.save(out1, format="PNG", optimize=True)
        sheet2.save(out2, format="PNG", optimize=True)
        print(f"[OK] Wrote {out1} ({out1.stat().st_size / 1024:.1f} KB)")
        print(f"[OK] Wrote {out2} ({out2.stat().st_size / 1024:.1f} KB)")
        return 0

    DEFAULT_HW_MANUALS_DIR.mkdir(parents=True, exist_ok=True)
    DEFAULT_WEB_MANUALS_DIR.mkdir(parents=True, exist_ok=True)

    hw1 = DEFAULT_HW_MANUALS_DIR / SHEET_1_NAME
    hw2 = DEFAULT_HW_MANUALS_DIR / SHEET_2_NAME
    sheet1.save(hw1, format="PNG", optimize=True)
    sheet2.save(hw2, format="PNG", optimize=True)

    web1 = DEFAULT_WEB_MANUALS_DIR / SHEET_1_NAME
    web2 = DEFAULT_WEB_MANUALS_DIR / SHEET_2_NAME
    shutil.copy2(hw1, web1)
    shutil.copy2(hw2, web2)

    print(f"[OK] Generated Sheet 1: {hw1} ({hw1.stat().st_size / 1024:.1f} KB) -> {web1}")
    print(f"[OK] Generated Sheet 2: {hw2} ({hw2.stat().st_size / 1024:.1f} KB) -> {web2}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
