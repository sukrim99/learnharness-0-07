"""Settings schema, defaults, ladders, and sanitizers."""

from __future__ import annotations

from copy import deepcopy
import math
import re
from typing import Any

CURRENT_SETTINGS_VERSION = 1

MODEL_SLOTS = ("strong", "cheap", "vision")
THINKING_LEVELS = ("off", "minimal", "low", "medium", "high", "xhigh", "max")
DEFAULT_THINKING_ORDER = ("medium", "low", "high", "minimal", "xhigh", "max")

EXTRACTION_CHUNK_TOKENS_FLOOR = 500
COMPACTION_THRESHOLD_FLOOR = 32_000
PROSE_FONT_MIN = 12
PROSE_FONT_MAX = 24

BUILT_IN_THEMES = (
    "dark-editorial",
    "light-ivory",
    "catppuccin-mocha",
    "catppuccin-latte",
    "rose-pine",
    "rose-pine-dawn",
    "gruvbox-dark",
    "gruvbox-light",
    "nord-night",
    "pastel-paper",
    "tokyo-night",
)
TRANSCRIPT_WIDTHS = ("narrow", "standard", "wide")
TONE_STYLES = ("auto", "casual", "neutral", "concise", "technical")
DEFAULT_PLUGINS: dict[str, bool] = {
    "flashcards": True,
    "codingQuestions": False,
    "drawingPad": True,
    "richCodeBlocks": True,
}

DEFAULT_AGY_SLOTS: dict[str, dict[str, Any]] = {
    "strong": {"model": {"provider": "antigravity-cli", "id": "gemini-4-neon-high"}, "thinkingLevel": "high"},
    "cheap": {"model": {"provider": "antigravity-cli", "id": "gemini-4-carbon-low"}, "thinkingLevel": "low"},
    "vision": {"model": {"provider": "antigravity-cli", "id": "gemini-4-neon-medium"}, "thinkingLevel": "medium"},
}

FACTORY_SETTINGS: dict[str, Any] = {
    "version": CURRENT_SETTINGS_VERSION,
    "general": {"autoUpdate": True, "toneStyle": "auto"},
    "dictation": {"language": "en"},
    "models": deepcopy(DEFAULT_AGY_SLOTS),
    "agent": {
        "graphTools": {"enabled": True},
        "codegraph": {"enabled": True, "defaultRepo": ""},
        "learningTools": {"docsLookup": True, "obsidianReadOnly": False, "obsidianVaultPath": ""},
    },
    "appearance": {
        "mode": "dark",
        "theme": "dark-editorial",
        "compactSessionList": False,
        "transcriptWidth": "standard",
        "background": None,
        "fontFamily": None,
        "proseFontSize": 16,
        "sessionNameSerif": True,
        "mdRendering": {"headingWeight": 900, "boldColor": None, "italicColor": None},
    },
    "graph": {"enabled": True, "rendering": True, "autoExtract": True, "extractionChunkTokens": 4096},
    "compaction": {"thresholdTokens": 150_000},
    "plugins": deepcopy(DEFAULT_PLUGINS),
    "prompts": {},
}

NODE_SIZE_LADDER = (0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0, 12.0)
EDGE_WIDTH_LADDER = (0.1, 0.2, 0.4, 0.6, 0.8, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0)
ARROW_LENGTH_LADDER = (0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0, 12.0)
LABEL_SIZE_LADDER = (0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0, 12.0, 16.0)
CLUSTER_LABEL_SIZE_LADDER = (7.0, 8.0, 9.0, 10.0, 12.0, 14.0, 16.0, 18.0, 20.0, 24.0, 28.0)
LABEL_ZOOM_LADDER = (0.125, 0.175, 0.25, 0.35, 0.45, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0)

REGION_DILATION_LADDER = (4.0, 5.0, 7.5, 10.0, 15.0, 20.0, 30.0, 40.0, 60.0, 80.0, 120.0)
REGION_BLUR_LADDER = (10.0, 15.0, 20.0, 25.0, 30.0, 40.0, 50.0, 60.0, 80.0, 100.0, 120.0)
REGION_EDGE_ALPHA_LADDER = (0.025, 0.05, 0.075, 0.1, 0.15, 0.2, 0.3, 0.4, 0.6, 0.8, 1.0)
REGION_BITMAP_OPTIONS = (128, 192, 256, 384, 512)

DEFAULT_REGION_TUNING: dict[str, Any] = {
    "dilation": 20.0,
    "blur": 40.0,
    "bitmap": 256,
    "edgeAlpha": 0.2,
    "enabled": True,
}

DEFAULT_PHYSICS_TUNING: dict[str, Any] = {
    "chargeStrength": -240.0,
    "linkStrength": 1.0,
    "linkDistance": 40.0,
    "gravity": 0.12,
    "clusterPull": 0.15,
    "velocityDecay": 0.4,
    "depthMode": "off",
    "depthStrength": 0.8,
    "depthSpacing": 60.0,
    "depthBaseRadius": 220.0,
}

DEFAULT_RENDER_SETTINGS: dict[str, Any] = {
    "sizeUnits": "world",
    "nodeSize": 2.0,
    "edgeWidth": 1.0,
    "arrowLength": 2.0,
    "labelZoom": 0.5,
    "labelSize": 3.0,
    "clusterLabels": True,
    "clusterLabelSize": 14.0,
    "regions": deepcopy(DEFAULT_REGION_TUNING),
    "physics": deepcopy(DEFAULT_PHYSICS_TUNING),
}

_HEX_COLOR_RE = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")


def _clamp(val: float, lo: float, hi: float) -> float:
    return min(max(val, lo), hi)


def _is_finite_num(val: Any) -> bool:
    return isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(float(val))


def is_hex_color(value: Any) -> bool:
    return isinstance(value, str) and bool(_HEX_COLOR_RE.match(value))


def snap_to_ladder(value: float, ladder: tuple[float, ...]) -> float:
    """Return nearest ladder entry (ties break low, matching TS reduce)."""
    best = ladder[0]
    for candidate in ladder[1:]:
        if abs(candidate - value) < abs(best - value):
            best = candidate
    return best


def _sanitize_role_override(raw: Any) -> dict[str, Any] | None:
    if not isinstance(raw, dict):
        return None
    out: dict[str, Any] = {}
    model = raw.get("model")
    if (
        isinstance(model, dict)
        and isinstance(model.get("provider"), str)
        and model["provider"].strip()
        and isinstance(model.get("id"), str)
        and model["id"].strip()
    ):
        out["model"] = {"provider": model["provider"].strip(), "id": model["id"].strip()}
    level = raw.get("thinkingLevel")
    if isinstance(level, str) and level in THINKING_LEVELS:
        out["thinkingLevel"] = level
    return out or None


def sanitize_user_settings(raw: Any) -> dict[str, Any] | None:
    """Validate and clamp a UserSettings delta record while preserving unknown keys."""
    if not isinstance(raw, dict):
        return None

    out: dict[str, Any] = {}
    known_top = {
        "version",
        "general",
        "dictation",
        "models",
        "agent",
        "appearance",
        "graph",
        "compaction",
        "plugins",
        "prompts",
    }
    for k, v in raw.items():
        if k not in known_top:
            out[k] = deepcopy(v)

    ver = raw.get("version")
    out["version"] = ver if isinstance(ver, int) and not isinstance(ver, bool) and ver >= 1 else CURRENT_SETTINGS_VERSION

    if isinstance(raw.get("general"), dict):
        g_out: dict[str, Any] = {}
        if isinstance(raw["general"].get("autoUpdate"), bool):
            g_out["autoUpdate"] = raw["general"]["autoUpdate"]
        if raw["general"].get("toneStyle") in TONE_STYLES:
            g_out["toneStyle"] = raw["general"]["toneStyle"]
        out["general"] = g_out

    if isinstance(raw.get("dictation"), dict):
        d_out: dict[str, Any] = {}
        lang = raw["dictation"].get("language")
        if isinstance(lang, str) and lang.strip():
            d_out["language"] = lang.strip()
        out["dictation"] = d_out

    if isinstance(raw.get("models"), dict):
        m_out: dict[str, Any] = {}
        for slot in MODEL_SLOTS:
            cleaned = _sanitize_role_override(raw["models"].get(slot))
            if cleaned:
                m_out[slot] = cleaned
        out["models"] = m_out

    if isinstance(raw.get("agent"), dict):
        a_raw = raw["agent"]
        a_out: dict[str, Any] = {}
        if isinstance(a_raw.get("graphTools"), dict):
            gt: dict[str, Any] = {}
            if isinstance(a_raw["graphTools"].get("enabled"), bool):
                gt["enabled"] = a_raw["graphTools"]["enabled"]
            a_out["graphTools"] = gt
        if isinstance(a_raw.get("codegraph"), dict):
            cg: dict[str, Any] = {}
            if isinstance(a_raw["codegraph"].get("enabled"), bool):
                cg["enabled"] = a_raw["codegraph"]["enabled"]
            if isinstance(a_raw["codegraph"].get("defaultRepo"), str):
                cg["defaultRepo"] = a_raw["codegraph"]["defaultRepo"].strip()
            a_out["codegraph"] = cg
        if isinstance(a_raw.get("learningTools"), dict):
            lt_raw = a_raw["learningTools"]
            lt_out: dict[str, Any] = {}
            if isinstance(lt_raw.get("docsLookup"), bool):
                lt_out["docsLookup"] = lt_raw["docsLookup"]
            if isinstance(lt_raw.get("obsidianReadOnly"), bool):
                lt_out["obsidianReadOnly"] = lt_raw["obsidianReadOnly"]
            if isinstance(lt_raw.get("obsidianVaultPath"), str):
                lt_out["obsidianVaultPath"] = lt_raw["obsidianVaultPath"].strip()
            a_out["learningTools"] = lt_out
        if isinstance(a_raw.get("tools"), dict):
            tools_map = {str(k): v for k, v in a_raw["tools"].items() if isinstance(v, bool)}
            if tools_map:
                a_out["tools"] = tools_map
        out["agent"] = a_out

    if isinstance(raw.get("appearance"), dict):
        ap_raw = raw["appearance"]
        ap_out: dict[str, Any] = {}
        if ap_raw.get("mode") in ("dark", "light"):
            ap_out["mode"] = ap_raw["mode"]
        if ap_raw.get("theme") in BUILT_IN_THEMES:
            ap_out["theme"] = ap_raw["theme"]
        if isinstance(ap_raw.get("compactSessionList"), bool):
            ap_out["compactSessionList"] = ap_raw["compactSessionList"]
        if ap_raw.get("transcriptWidth") in TRANSCRIPT_WIDTHS:
            ap_out["transcriptWidth"] = ap_raw["transcriptWidth"]
        if "background" in ap_raw:
            ap_out["background"] = ap_raw["background"] if is_hex_color(ap_raw["background"]) else None
        if "fontFamily" in ap_raw:
            ff = ap_raw["fontFamily"]
            ap_out["fontFamily"] = ff.strip() if isinstance(ff, str) and ff.strip() else None
        if _is_finite_num(ap_raw.get("proseFontSize")):
            ap_out["proseFontSize"] = int(_clamp(round(float(ap_raw["proseFontSize"])), PROSE_FONT_MIN, PROSE_FONT_MAX))
        if isinstance(ap_raw.get("sessionNameSerif"), bool):
            ap_out["sessionNameSerif"] = ap_raw["sessionNameSerif"]
        if isinstance(ap_raw.get("mdRendering"), dict):
            md_raw = ap_raw["mdRendering"]
            md_out: dict[str, Any] = {}
            if _is_finite_num(md_raw.get("headingWeight")):
                md_out["headingWeight"] = int(_clamp(round(float(md_raw["headingWeight"])), 100, 900))
            if "boldColor" in md_raw:
                md_out["boldColor"] = md_raw["boldColor"] if is_hex_color(md_raw["boldColor"]) else None
            if "italicColor" in md_raw:
                md_out["italicColor"] = md_raw["italicColor"] if is_hex_color(md_raw["italicColor"]) else None
            ap_out["mdRendering"] = md_out
        out["appearance"] = ap_out

    if isinstance(raw.get("graph"), dict):
        gr_raw = raw["graph"]
        gr_out: dict[str, Any] = {}
        if isinstance(gr_raw.get("enabled"), bool):
            gr_out["enabled"] = gr_raw["enabled"]
        if isinstance(gr_raw.get("rendering"), bool):
            gr_out["rendering"] = gr_raw["rendering"]
        if isinstance(gr_raw.get("autoExtract"), bool):
            gr_out["autoExtract"] = gr_raw["autoExtract"]
        tok = gr_raw.get("extractionChunkTokens")
        if _is_finite_num(tok) and float(tok) > 0:
            gr_out["extractionChunkTokens"] = max(EXTRACTION_CHUNK_TOKENS_FLOOR, math.floor(float(tok)))
        out["graph"] = gr_out

    if isinstance(raw.get("compaction"), dict):
        c_raw = raw["compaction"]
        c_out: dict[str, Any] = {}
        tok = c_raw.get("thresholdTokens")
        if _is_finite_num(tok) and float(tok) > 0:
            c_out["thresholdTokens"] = max(COMPACTION_THRESHOLD_FLOOR, math.floor(float(tok)))
        out["compaction"] = c_out

    if isinstance(raw.get("plugins"), dict):
        pl_out: dict[str, bool] = {}
        for k in DEFAULT_PLUGINS:
            if isinstance(raw["plugins"].get(k), bool):
                pl_out[k] = raw["plugins"][k]
        out["plugins"] = pl_out

    if isinstance(raw.get("prompts"), dict):
        from core.prompts import sanitize_prompt_overrides
        out["prompts"] = sanitize_prompt_overrides(raw["prompts"])

    return out


def resolve_settings(record: dict[str, Any] | None) -> dict[str, Any]:
    """Merge a sanitized delta record over FACTORY_SETTINGS."""
    base = deepcopy(FACTORY_SETTINGS)
    clean = sanitize_user_settings(record) if record is not None else None
    if not clean:
        return base

    for sec in ("general", "dictation", "graph", "compaction"):
        if isinstance(clean.get(sec), dict):
            base[sec].update(clean[sec])

    if isinstance(clean.get("models"), dict):
        for slot in MODEL_SLOTS:
            if isinstance(clean["models"].get(slot), dict):
                base["models"][slot] = deepcopy(clean["models"][slot])

    if isinstance(clean.get("agent"), dict):
        for k, v in clean["agent"].items():
            if isinstance(v, dict) and isinstance(base["agent"].get(k), dict):
                base["agent"][k].update(v)
            else:
                base["agent"][k] = deepcopy(v)

    if isinstance(clean.get("appearance"), dict):
        ap = clean["appearance"]
        md = ap.get("mdRendering")
        for k, v in ap.items():
            if k != "mdRendering":
                base["appearance"][k] = v
        if isinstance(md, dict):
            base["appearance"]["mdRendering"].update(md)

    if isinstance(clean.get("plugins"), dict):
        base["plugins"].update(clean["plugins"])

    if isinstance(clean.get("prompts"), dict):
        for role, val in clean["prompts"].items():
            if isinstance(val, str) and val.strip():
                base["prompts"][role] = val.strip()
            else:
                base["prompts"].pop(role, None)

    return base


def sanitize_render_settings(raw: Any) -> dict[str, Any]:
    """Sanitize GraphRenderSettings, snapping ladder values and clamping physics."""
    r = raw if isinstance(raw, dict) else {}
    legacy_sizes = r.get("sizeUnits") != "world"

    def ladd(v: Any, ladder: tuple[float, ...], default: float) -> float:
        return snap_to_ladder(float(v), ladder) if _is_finite_num(v) else default

    reg_raw = r.get("regions") if isinstance(r.get("regions"), dict) else {}
    bitmap_val = float(reg_raw["bitmap"]) if _is_finite_num(reg_raw.get("bitmap")) else float(DEFAULT_REGION_TUNING["bitmap"])
    bitmap = min(REGION_BITMAP_OPTIONS, key=lambda o: abs(o - bitmap_val))

    regions = {
        "dilation": DEFAULT_REGION_TUNING["dilation"] if legacy_sizes else ladd(reg_raw.get("dilation"), REGION_DILATION_LADDER, DEFAULT_REGION_TUNING["dilation"]),
        "blur": ladd(reg_raw.get("blur"), REGION_BLUR_LADDER, DEFAULT_REGION_TUNING["blur"]),
        "bitmap": bitmap,
        "edgeAlpha": ladd(reg_raw.get("edgeAlpha"), REGION_EDGE_ALPHA_LADDER, DEFAULT_REGION_TUNING["edgeAlpha"]),
        "enabled": reg_raw["enabled"] if isinstance(reg_raw.get("enabled"), bool) else True,
    }

    phy_raw = r.get("physics") if isinstance(r.get("physics"), dict) else {}

    def pnum(key: str, lo: float, hi: float) -> float:
        v = phy_raw.get(key)
        val = float(v) if _is_finite_num(v) else float(DEFAULT_PHYSICS_TUNING[key])
        return _clamp(val, lo, hi)

    depth_mode = phy_raw.get("depthMode") if phy_raw.get("depthMode") in ("off", "vertical", "radial") else "off"
    physics = {
        "chargeStrength": pnum("chargeStrength", -480.0, -120.0),
        "linkStrength": pnum("linkStrength", 0.25, 4.0),
        "linkDistance": pnum("linkDistance", 10.0, 160.0),
        "gravity": pnum("gravity", 0.03, 0.48),
        "clusterPull": pnum("clusterPull", 0.0, 1.0),
        "velocityDecay": pnum("velocityDecay", 0.18, 0.9),
        "depthMode": depth_mode,
        "depthStrength": pnum("depthStrength", 0.2, 3.2),
        "depthSpacing": pnum("depthSpacing", 15.0, 240.0),
        "depthBaseRadius": pnum("depthBaseRadius", 55.0, 880.0),
    }

    return {
        "sizeUnits": "world",
        "nodeSize": DEFAULT_RENDER_SETTINGS["nodeSize"] if legacy_sizes else ladd(r.get("nodeSize"), NODE_SIZE_LADDER, DEFAULT_RENDER_SETTINGS["nodeSize"]),
        "edgeWidth": ladd(r.get("edgeWidth"), EDGE_WIDTH_LADDER, DEFAULT_RENDER_SETTINGS["edgeWidth"]),
        "arrowLength": DEFAULT_RENDER_SETTINGS["arrowLength"] if legacy_sizes else ladd(r.get("arrowLength"), ARROW_LENGTH_LADDER, DEFAULT_RENDER_SETTINGS["arrowLength"]),
        "labelZoom": ladd(r.get("labelZoom"), LABEL_ZOOM_LADDER, DEFAULT_RENDER_SETTINGS["labelZoom"]),
        "labelSize": DEFAULT_RENDER_SETTINGS["labelSize"] if legacy_sizes else ladd(r.get("labelSize"), LABEL_SIZE_LADDER, DEFAULT_RENDER_SETTINGS["labelSize"]),
        "clusterLabels": r["clusterLabels"] if isinstance(r.get("clusterLabels"), bool) else True,
        "clusterLabelSize": ladd(r.get("clusterLabelSize"), CLUSTER_LABEL_SIZE_LADDER, DEFAULT_RENDER_SETTINGS["clusterLabelSize"]),
        "regions": regions,
        "physics": physics,
    }
