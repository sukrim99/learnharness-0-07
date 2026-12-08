"""Verify synchronization between mechanics.json, settings.py, layout.py, and MECHANICS.md."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
from typing import Any


def _detect_repo_root(explicit: str | None) -> Path:
    if explicit:
        return Path(explicit).resolve()
    script_path = Path(__file__).resolve()
    if len(script_path.parents) >= 5:
        candidate = script_path.parents[4]
        if (candidate / "app" / "mechanics.json").exists():
            return candidate.resolve()
    return Path.cwd().resolve()


def _num_eq(a: Any, b: Any, tol: float = 1e-9) -> bool:
    if isinstance(a, bool) or isinstance(b, bool):
        return a is b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(float(a) - float(b)) <= tol
    return a == b


def run_check(repo_root: Path) -> dict[str, Any]:
    app_dir = repo_root / "app"
    mechanics_json_path = app_dir / "mechanics.json"
    mechanics_md_path = app_dir / "MECHANICS.md"

    mismatches: list[str] = []
    if not mechanics_json_path.exists():
        mismatches.append(f"Missing {mechanics_json_path}")
        return {"ok": False, "checked": 0, "mismatches": mismatches}

    raw_mech = json.loads(mechanics_json_path.read_text(encoding="utf-8"))
    values_map = {
        entry["name"]: entry["value"]
        for entry in raw_mech.get("values", [])
        if isinstance(entry, dict) and "name" in entry
    }

    if str(app_dir) not in sys.path:
        sys.path.insert(0, str(app_dir))

    from core import layout, settings  # type: ignore

    comparisons: list[tuple[str, Any, Any]] = [
        ("extractionChunkTokens", values_map.get("extractionChunkTokens"), settings.FACTORY_SETTINGS["graph"]["extractionChunkTokens"]),
        ("extractionChunkTokensFloor", values_map.get("extractionChunkTokensFloor"), settings.EXTRACTION_CHUNK_TOKENS_FLOOR),
        ("compactionThresholdTokens", values_map.get("compactionThresholdTokens"), settings.FACTORY_SETTINGS["compaction"]["thresholdTokens"]),
        ("compactionThresholdFloor", values_map.get("compactionThresholdFloor"), settings.COMPACTION_THRESHOLD_FLOOR),
        ("proseFontSize", values_map.get("proseFontSize"), settings.FACTORY_SETTINGS["appearance"]["proseFontSize"]),
        ("headingWeight", values_map.get("headingWeight"), settings.FACTORY_SETTINGS["appearance"]["mdRendering"]["headingWeight"]),
        ("sessionNameSerif", values_map.get("sessionNameSerif"), settings.FACTORY_SETTINGS["appearance"]["sessionNameSerif"]),
        ("nodeSize", values_map.get("nodeSize"), settings.DEFAULT_RENDER_SETTINGS["nodeSize"]),
        ("edgeWidth", values_map.get("edgeWidth"), settings.DEFAULT_RENDER_SETTINGS["edgeWidth"]),
        ("arrowLength", values_map.get("arrowLength"), settings.DEFAULT_RENDER_SETTINGS["arrowLength"]),
        ("labelZoom", values_map.get("labelZoom"), settings.DEFAULT_RENDER_SETTINGS["labelZoom"]),
        ("labelSize", values_map.get("labelSize"), settings.DEFAULT_RENDER_SETTINGS["labelSize"]),
        ("clusterLabelSize", values_map.get("clusterLabelSize"), settings.DEFAULT_RENDER_SETTINGS["clusterLabelSize"]),
        ("regionDilation", values_map.get("regionDilation"), settings.DEFAULT_REGION_TUNING["dilation"]),
        ("regionBlur", values_map.get("regionBlur"), settings.DEFAULT_REGION_TUNING["blur"]),
        ("regionBitmap", values_map.get("regionBitmap"), settings.DEFAULT_REGION_TUNING["bitmap"]),
        ("regionEdgeAlpha", values_map.get("regionEdgeAlpha"), settings.DEFAULT_REGION_TUNING["edgeAlpha"]),
        ("velocityDecay", values_map.get("velocityDecay"), settings.DEFAULT_PHYSICS_TUNING["velocityDecay"]),
        ("depthStrength", values_map.get("depthStrength"), settings.DEFAULT_PHYSICS_TUNING["depthStrength"]),
        ("depthSpacing", values_map.get("depthSpacing"), settings.DEFAULT_PHYSICS_TUNING["depthSpacing"]),
        ("depthBaseRadius", values_map.get("depthBaseRadius"), settings.DEFAULT_PHYSICS_TUNING["depthBaseRadius"]),
        ("linkDistance vs settings", values_map.get("linkDistance"), settings.DEFAULT_PHYSICS_TUNING["linkDistance"]),
        ("linkDistance vs layout", values_map.get("linkDistance"), layout.LINK_DISTANCE),
        ("chargeStrength vs settings", values_map.get("chargeStrength"), settings.DEFAULT_PHYSICS_TUNING["chargeStrength"]),
        ("chargeStrength vs layout", values_map.get("chargeStrength"), layout.CHARGE_STRENGTH),
        ("incrementalGravity vs settings", values_map.get("incrementalGravity"), settings.DEFAULT_PHYSICS_TUNING["gravity"]),
        ("incrementalGravity vs layout", values_map.get("incrementalGravity"), layout.INCREMENTAL_GRAVITY),
        ("clusterPullStrength vs settings", values_map.get("clusterPullStrength"), settings.DEFAULT_PHYSICS_TUNING["clusterPull"]),
        ("clusterPullStrength vs layout", values_map.get("clusterPullStrength"), layout.CLUSTER_PULL_STRENGTH),
        ("anchorRetention vs layout", values_map.get("anchorRetention"), layout.ANCHOR_RETENTION),
        ("bootstrapGravity vs layout", values_map.get("bootstrapGravity"), layout.BOOTSTRAP_GRAVITY),
        ("aiEngine", values_map.get("aiEngine"), settings.FACTORY_SETTINGS["models"]["strong"]["model"]["provider"]),
        ("PROSE_FONT_MIN", 12, settings.PROSE_FONT_MIN),
        ("PROSE_FONT_MAX", 24, settings.PROSE_FONT_MAX),
    ]

    for label, lhs, rhs in comparisons:
        if not _num_eq(lhs, rhs):
            mismatches.append(f"{label}: expected {lhs!r} == {rhs!r}")

    if not mechanics_md_path.exists():
        mismatches.append(f"Missing {mechanics_md_path}")
    else:
        md_text = mechanics_md_path.read_text(encoding="utf-8")
        required_tokens = [
            "#141414",
            "#1c1c1c",
            "#2a2a2a",
            "#434343",
            "#e6e6e6",
            "#8d8d8d",
            "4096",
            "500",
            "150000",
            "32000",
            "LINK_DISTANCE = 40",
            "CHARGE_STRENGTH = -240",
            "ANCHOR_RETENTION = 0.85",
            "BOOTSTRAP_GRAVITY = 0.2",
            "INCREMENTAL_GRAVITY = 0.12",
            "CLUSTER_PULL_STRENGTH = 0.15",
            "EXTRACTION_CHUNK_TOKENS_FLOOR",
            "COMPACTION_THRESHOLD_FLOOR",
            "antigravity-cli",
            "codegraph-cli",
        ]
        for tok in required_tokens:
            if tok not in md_text:
                mismatches.append(f"MECHANICS.md missing expected token: {tok!r}")

    return {
        "ok": len(mismatches) == 0,
        "checked": len(comparisons),
        "mismatches": mismatches,
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Check synchronization across app/mechanics.json, settings.py, layout.py, and MECHANICS.md."
    )
    parser.add_argument("--json", action="store_true", help="Print structured JSON output.")
    parser.add_argument("--repo-root", default=None, help="Repository root path.")
    args = parser.parse_args()

    result = run_check(_detect_repo_root(args.repo_root))
    if args.json:
        sys.stdout.write(json.dumps(result, indent=2) + "\n")
    else:
        if result["ok"]:
            sys.stdout.write(f"OK: {result['checked']} mechanics invariants synchronized.\n")
        else:
            sys.stdout.write(f"FAIL: {len(result['mismatches'])} mismatch(es) found:\n")
            for item in result["mismatches"]:
                sys.stdout.write(f"  - {item}\n")
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
