#!/usr/bin/env python3
"""Inventory atlas frames and validate their source rectangles against alpha pixels."""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

try:
    from PIL import Image
except ImportError as exc:
    raise SystemExit(
        "Pillow is required. Install it with: "
        "python3 -m pip install -r tools/requirements.txt"
    ) from exc


ROOT = Path(__file__).resolve().parents[1]
ATLAS_JS = ROOT / "assets" / "atlas.js"


def load_atlas() -> dict[str, Any]:
    source = (
        "global.window = global;"
        f"require({json.dumps(str(ATLAS_JS))});"
        "process.stdout.write(JSON.stringify(window.PW_ATLAS));"
    )
    result = subprocess.run(
        ["node", "-e", source],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
    )
    return json.loads(result.stdout)


def alpha_bounds(
    image: Image.Image, rect: list[int], threshold: int = 0
) -> list[int] | None:
    x, y, width, height = rect
    alpha = image.getchannel("A").crop((x, y, x + width, y + height))
    if threshold:
        alpha = alpha.point(lambda value: 255 if value > threshold else 0)
    bounds = alpha.getbbox()
    if bounds is None:
        return None
    left, top, right, bottom = bounds
    return [x + left, y + top, right - left, bottom - top]


def overlaps(first: list[int], second: list[int]) -> bool:
    ax, ay, aw, ah = first
    bx, by, bw, bh = second
    return ax < bx + bw and bx < ax + aw and ay < by + bh and by < ay + ah


def frame_rectangles(entry: dict[str, Any]) -> list[list[int]]:
    if isinstance(entry.get("frames"), list):
        return [frame[:4] for frame in entry["frames"]]
    if all(isinstance(entry.get(key), int) for key in ("fw", "fh", "cols", "n")):
        return [
            [
                (index % entry["cols"]) * entry["fw"],
                ((entry.get("row0", 0) + index // entry["cols"]) * entry["fh"]),
                entry["fw"],
                entry["fh"],
            ]
            for index in range(entry["n"])
        ]
    if all(isinstance(entry.get(key), int) for key in ("sx", "sy", "sw", "sh")):
        return [[entry["sx"], entry["sy"], entry["sw"], entry["sh"]]]
    if all(isinstance(entry.get(key), int) for key in ("w", "h")):
        return [[0, 0, entry["w"], entry["h"]]]
    return []


def scan_entry(
    asset_id: str,
    entry: dict[str, Any],
    images: dict[str, Image.Image],
    errors: list[str],
    check_overlap: bool,
) -> dict[str, Any]:
    source = entry.get("src")
    image = images.get(source)
    if image is None:
        errors.append(f"{asset_id}: missing source image {source!r}")
        return {"source": source, "frames": []}

    rectangles = frame_rectangles(entry)
    if not rectangles:
        errors.append(f"{asset_id}: no valid source rectangles")
    declared_count = entry.get("n", 1)
    if len(rectangles) != declared_count:
        errors.append(
            f"{asset_id}: has {len(rectangles)} frame rectangles; expected {declared_count}"
        )
    for array_key in ("fax", "fay", "fs"):
        values = entry.get(array_key)
        if values is not None and len(values) != declared_count:
            errors.append(
                f"{asset_id}: {array_key} has {len(values)} values; expected {declared_count}"
            )

    frames: list[dict[str, Any]] = []
    measured_bounds: list[list[int] | None] = []
    for index, rect in enumerate(rectangles):
        x, y, width, height = rect
        if x < 0 or y < 0 or width <= 0 or height <= 0:
            errors.append(f"{asset_id}[{index}]: invalid rectangle {rect}")
            continue
        if x + width > image.width or y + height > image.height:
            errors.append(
                f"{asset_id}[{index}]: rectangle {rect} exceeds "
                f"{source} dimensions {image.width}x{image.height}"
            )
            continue

        measured = alpha_bounds(image, rect)
        visible = alpha_bounds(image, rect, threshold=16)
        measured_bounds.append(measured)
        frame: dict[str, Any] = {
            "source_rect": rect,
            "alpha_bounds": measured,
            "visible_bounds_alpha_over_16": visible,
            "bottom_center_anchor": (
                [measured[0] - x + measured[2] / 2, measured[1] - y + measured[3]]
                if measured
                else None
            ),
        }
        if isinstance(entry.get("frames"), list):
            frame["declared_anchor"] = entry["frames"][index][4:6]
        else:
            fax, fay = entry.get("fax"), entry.get("fay")
            frame["declared_anchor"] = [
                fax[index] if fax and index < len(fax) else entry.get("ax"),
                fay[index] if fay and index < len(fay) else entry.get("ay"),
            ]
        frames.append(frame)

    if check_overlap:
        for index, rect in enumerate(measured_bounds):
            if rect is None:
                errors.append(f"{asset_id}[{index}]: frame has no non-transparent pixels")
                continue
            for other_index in range(index + 1, len(rectangles)):
                other = measured_bounds[other_index]
                if other is not None and overlaps(rect, other):
                    errors.append(
                        f"{asset_id}: measured alpha bounds for frames "
                        f"{index} and {other_index} overlap"
                    )

    return {
        "source": source,
        "dimensions": [image.width, image.height],
        "frame_count": len(frames),
        "frames": frames,
    }


def validate_packed_manifests(errors: list[str]) -> dict[str, Any]:
    manifests: dict[str, Any] = {}
    for path in sorted((ROOT / "assets").glob("*/*_atlas_01.json")):
        manifest = json.loads(path.read_text(encoding="utf-8"))
        atlas_path = path.parent / manifest["atlas_file"]
        if not atlas_path.is_file():
            errors.append(f"{path.relative_to(ROOT)}: missing atlas image {atlas_path}")
            continue
        with Image.open(atlas_path) as atlas_image:
            width, height = atlas_image.size
        expected = [manifest.get("atlas_width"), manifest.get("atlas_height")]
        if expected != [width, height]:
            errors.append(
                f"{path.relative_to(ROOT)}: atlas dimensions {expected} "
                f"do not match image {[width, height]}"
            )

        regions = manifest.get("regions", [])
        for index, region in enumerate(regions):
            rect = [
                region.get("x", -1),
                region.get("y", -1),
                region.get("width", 0),
                region.get("height", 0),
            ]
            x, y, w, h = rect
            if x < 0 or y < 0 or w <= 0 or h <= 0 or x + w > width or y + h > height:
                errors.append(f"{path.relative_to(ROOT)}: region {index} out of bounds: {rect}")
            if not (ROOT / "assets" / region.get("asset", "")).is_file():
                errors.append(
                    f"{path.relative_to(ROOT)}: region {index} missing source "
                    f"{region.get('asset')!r}"
                )
            for other_index in range(index + 1, len(regions)):
                other = regions[other_index]
                if overlaps(rect, [other["x"], other["y"], other["width"], other["height"]]):
                    errors.append(
                        f"{path.relative_to(ROOT)}: packed regions {index} and "
                        f"{other_index} overlap"
                    )
        manifests[str(path.relative_to(ROOT))] = {
            "image": str(atlas_path.relative_to(ROOT)),
            "dimensions": [width, height],
            "region_count": len(regions),
        }
    return manifests


def validate_json_files(errors: list[str]) -> int:
    paths = sorted((ROOT / "assets").rglob("*.json"))
    for path in paths:
        try:
            json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            errors.append(f"{path.relative_to(ROOT)}: invalid JSON: {exc}")
    return len(paths)


def build_runtime_crops(
    atlas: dict[str, Any], inventory: dict[str, dict[str, Any]]
) -> dict[str, dict[str, Any]]:
    crops: dict[str, dict[str, Any]] = {}
    animal_calibration = {
        "deer": (0.28, 52),
        "rabbit": (0.26, 27),
        "fox": (0.30, 27),
        "chicken": (0.32, 26),
        "boar": (0.42, 52),
        "aquatic_01": (0.22, 26),
        "aquatic_02": (0.22, 30),
        "fish_green": (0.22, 24),
        "fish_blue": (0.22, 24),
        "fish_silver": (0.22, 24),
        "fish_gold": (0.22, 24),
    }
    for asset_id, entry in sorted(atlas.get("anims", {}).items()):
        measured_frames = inventory["anims"][asset_id]["frames"]
        calibrated: list[list[float]] = []
        changed = False
        for index, frame in enumerate(measured_frames):
            bounds = frame["alpha_bounds"]
            if bounds is None:
                continue
            x, y, width, height = bounds
            if isinstance(entry.get("frames"), list):
                old_rect = frame["source_rect"]
                anchor_x, anchor_y = entry["frames"][index][4:6]
                cell_x, cell_y = old_rect[0], old_rect[1]
            else:
                cell_x = (index % entry["cols"]) * entry["fw"]
                cell_y = (entry.get("row0", 0) + index // entry["cols"]) * entry["fh"]
                fax, fay = entry.get("fax"), entry.get("fay")
                anchor_x = fax[index] if fax and index < len(fax) else entry.get("ax", entry["fw"] / 2)
                anchor_y = fay[index] if fay and index < len(fay) else entry.get("ay", entry["fh"])
                old_rect = frame["source_rect"]
            pivot_x = anchor_x + cell_x - x
            pivot_y = anchor_y + cell_y - y
            calibrated.append([x, y, width, height, pivot_x, pivot_y])
            if old_rect != bounds:
                changed = True
        data: dict[str, Any] = {}
        if changed:
            data["frames"] = calibrated
        species = next(
            (name for name in animal_calibration if asset_id.startswith(f"animal_{name}_")),
            None,
        )
        if species and measured_frames:
            heights = sorted(
                frame["alpha_bounds"][3]
                for frame in measured_frames
                if frame["alpha_bounds"]
            )
            median = (
                heights[len(heights) // 2]
                if len(heights) % 2
                else (heights[len(heights) // 2 - 1] + heights[len(heights) // 2]) / 2
            )
            caller, target = animal_calibration[species]
            data["scale"] = caller * median / target
            data["fs"] = [
                median / frame["alpha_bounds"][3] for frame in measured_frames
            ]
            changed = True
        if changed:
            crops[asset_id] = data
    return crops


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--output",
        type=Path,
        default=ROOT / "reports" / "atlas_measurements.json",
        help="measurement report destination",
    )
    parser.add_argument(
        "--allow-frame-overlap",
        action="store_true",
        help="skip overlap checks for frames within each animation",
    )
    parser.add_argument(
        "--calibration-output",
        type=Path,
        default=ROOT / "assets" / "atlas_frame_crops.js",
        help="generated JS manifest with pixel-exact animation frame crops",
    )
    args = parser.parse_args()

    atlas = load_atlas()
    source_paths = {
        entry["src"]
        for group in ("stills", "anims")
        for entry in atlas.get(group, {}).values()
        if entry.get("src")
    }
    images: dict[str, Image.Image] = {}
    errors: list[str] = []
    for source in sorted(source_paths):
        image_path = ROOT / "assets" / source
        if not image_path.is_file():
            errors.append(f"missing source image: {source}")
            continue
        with Image.open(image_path) as opened:
            images[source] = opened.convert("RGBA")

    inventory = {
        group: {
            asset_id: scan_entry(
                asset_id,
                entry,
                images,
                errors,
                check_overlap=not args.allow_frame_overlap,
            )
            for asset_id, entry in sorted(atlas.get(group, {}).items())
        }
        for group in ("stills", "anims")
    }
    packed_manifests = validate_packed_manifests(errors)
    json_file_count = validate_json_files(errors)
    calibration = build_runtime_crops(atlas, inventory)

    output = {
        "schema_version": 1,
        "alpha_threshold": 0,
        "visual_alpha_threshold": 16,
        "json_file_count": json_file_count,
        "atlas_entry_counts": {
            group: len(inventory[group]) for group in ("stills", "anims")
        },
        "source_image_count": len(images),
        "packed_manifests": packed_manifests,
        "runtime_crop_animation_count": len(calibration),
        "errors": errors,
        "inventory": inventory,
    }
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")
    if not errors:
        calibration_source = (
            "/* Generated by tools/measure_atlas.py; do not edit by hand. */\n"
            "(function(){'use strict';const A=window.PW_ATLAS;"
            "if(!A)return;const crops="
            + json.dumps(calibration, separators=(",", ":"))
            + ";for(const [id,data] of Object.entries(crops)){"
            + "const e=A.anims[id];if(!e)continue;"
            + "if(data.frames)e.frames=data.frames;"
            + "if(data.fs)e.fs=data.fs;"
            + "if(data.scale!=null)e.scale=data.scale;}})();\n"
        )
        args.calibration_output.parent.mkdir(parents=True, exist_ok=True)
        args.calibration_output.write_text(calibration_source, encoding="utf-8")
    try:
        output_path = str(args.output.relative_to(ROOT))
    except ValueError:
        output_path = str(args.output)
    print(
        f"Measured {sum(len(group) for group in inventory.values())} atlas entries "
        f"across {len(images)} source images; report: {output_path}"
    )
    if not errors:
        print(
            f"Generated pixel-exact crops for {len(calibration)} animations: "
            f"{args.calibration_output}"
        )
    if errors:
        print(f"Found {len(errors)} atlas integrity error(s):", file=sys.stderr)
        for error in errors[:40]:
            print(f"  - {error}", file=sys.stderr)
        if len(errors) > 40:
            print(f"  ... and {len(errors) - 40} more", file=sys.stderr)
        return 1
    print("Source bounds, frame keys, and packed regions validated with zero errors.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
