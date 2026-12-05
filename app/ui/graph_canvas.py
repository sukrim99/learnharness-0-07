"""Knowledge Graph Canvas with blurred cluster glow blobs, zoom-gated labels, and Chains table."""

from __future__ import annotations

import math
import tkinter as tk
from tkinter import ttk
from typing import Any, Callable

from PIL import Image, ImageDraw, ImageFilter, ImageTk

from core.graph import is_imp_node_id
from ui.theme import (
    ACCENT,
    AMBER,
    BG,
    BORDER,
    BORDER_SUBTLE,
    CARD,
    CARD_DARK,
    CLUSTER_PALETTE,
    DANGER,
    FG,
    HoverTooltip,
    MUTED,
    ThemeFonts,
    bind_mousewheel_scoped,
)


def _rects_overlap(a: tuple[float, float, float, float], b: tuple[float, float, float, float], pad: float = 3.0) -> bool:
    return not (a[2] + pad <= b[0] or b[2] + pad <= a[0] or a[3] + pad <= b[1] or b[3] + pad <= a[1])


def compute_label_placements(
    items: list[dict[str, Any]],
    occupied: list[tuple[float, float, float, float]] | None = None,
) -> list[dict[str, Any]]:
    """
    Place graph node labels across 4 anchors (below, above, right, left) avoiding overlap.
    Each item expects: {id, sx, sy, label, node_r, priority, force}.
    Returns placed items augmented with {tx, ty, anchor, box}.
    """
    placed_boxes: list[tuple[float, float, float, float]] = list(occupied or [])
    ordered = sorted(
        items,
        key=lambda it: (1 if it.get("force") else 0, float(it.get("priority", 0.0)), str(it.get("label", ""))),
        reverse=True,
    )
    results: list[dict[str, Any]] = []
    char_w = 6.2
    lbl_h = 14.0

    for it in ordered:
        label = str(it.get("label", ""))
        if not label:
            continue
        sx = float(it["sx"])
        sy = float(it["sy"])
        nr = float(it.get("node_r", 4.0))
        lw = max(24.0, len(label) * char_w)
        force = bool(it.get("force", False))

        candidates = [
            ("n", sx, sy + nr + 4.0, (sx - lw * 0.5, sy + nr + 4.0, sx + lw * 0.5, sy + nr + 4.0 + lbl_h)),
            ("s", sx, sy - nr - 4.0, (sx - lw * 0.5, sy - nr - 4.0 - lbl_h, sx + lw * 0.5, sy - nr - 4.0)),
            ("w", sx + nr + 6.0, sy, (sx + nr + 6.0, sy - lbl_h * 0.5, sx + nr + 6.0 + lw, sy + lbl_h * 0.5)),
            ("e", sx - nr - 6.0, sy, (sx - nr - 6.0 - lw, sy - lbl_h * 0.5, sx - nr - 6.0, sy + lbl_h * 0.5)),
        ]

        chosen: tuple[str, float, float, tuple[float, float, float, float]] | None = None
        for anchor, tx, ty, box in candidates:
            if not any(_rects_overlap(box, ob) for ob in placed_boxes):
                chosen = (anchor, tx, ty, box)
                break

        if chosen is None and force:
            chosen = candidates[0]

        if chosen is not None:
            anchor, tx, ty, box = chosen
            placed_boxes.append(box)
            results.append({**it, "tx": tx, "ty": ty, "anchor": anchor, "box": box})

    return results


class KnowledgeGraphCanvas(tk.Frame):
    """Interactive 2D pan/zoom knowledge graph canvas with PIL blurred cluster halos."""

    def __init__(
        self,
        parent: tk.Widget,
        fonts: ThemeFonts,
        on_open_chat: Callable[[str], None] | None = None,
        on_delete_target: Callable[[str], None] | None = None,
        on_commit_positions: Callable[[dict[str, dict[str, float]]], None] | None = None,
        on_study_node: Callable[[dict[str, Any]], None] | None = None,
        on_practice_cluster: Callable[[str, list[dict[str, Any]]], None] | None = None,
        on_relayout: Callable[[], None] | None = None,
    ) -> None:
        super().__init__(parent, bg=BG)
        self.fonts = fonts
        self.on_open_chat = on_open_chat
        self.on_delete_target = on_delete_target
        self.on_commit_positions = on_commit_positions
        self.on_study_node = on_study_node
        self.on_practice_cluster = on_practice_cluster
        self.on_relayout = on_relayout

        self.canvas = tk.Canvas(self, bg=BG, highlightthickness=0, bd=0)
        self.canvas.pack(fill="both", expand=True)

        self.view_data: dict[str, Any] = {"nodes": [], "edges": [], "clusters": [], "chains": []}
        self.positions: dict[str, dict[str, float]] = {}
        self.render_settings: dict[str, Any] = {}
        self.source_titles: dict[str, str] = {}
        self.search_query = ""

        # Camera state: screen = world * k + (tx, ty)
        self.k = 1.0
        self.k_fit = 1.0
        self.tx = 0.0
        self.ty = 0.0
        self._did_initial_fit = False

        # Interaction state
        self.hovered_id: str | None = None
        self.selected_id: str | None = None
        self._drag_mode: str | None = None  # "pan" | "node"
        self._drag_node_id: str | None = None
        self._drag_start = (0, 0)
        self._drag_moved = False

        # Cached PIL cluster glow bitmap
        self._halo_photo: ImageTk.PhotoImage | None = None
        self._halo_cache_key: tuple[Any, ...] | None = None

        # Floating node detail card
        self._detail_card: tk.Frame | None = None

        # Floating Zoom / Fit / Relayout toolbar
        self._build_floating_controls()

        self.canvas.bind("<Configure>", self._on_configure)
        self.canvas.bind("<Motion>", self._on_motion)
        self.canvas.bind("<Leave>", self._on_leave)
        self.canvas.bind("<ButtonPress-1>", self._on_press)
        self.canvas.bind("<B1-Motion>", self._on_drag)
        self.canvas.bind("<ButtonRelease-1>", self._on_release)
        self.canvas.bind("<MouseWheel>", self._on_wheel)

    def _build_floating_controls(self) -> None:
        bar = tk.Frame(self, bg=CARD, highlightbackground=BORDER, highlightthickness=1, padx=4, pady=3)
        bar.place(relx=0.98, rely=0.96, anchor="se")
        self._ctrl_bar = bar

        self._zoom_lbl = tk.Label(bar, text="100%", bg=CARD, fg=MUTED, font=self.fonts.ui_xs, padx=5)
        self._zoom_lbl.pack(side="left")

        for txt, tip, cmd in (
            ("+", "Zoom in", lambda: self._zoom_by(1.2)),
            ("−", "Zoom out", lambda: self._zoom_by(0.83)),
            ("Fit", "Fit entire graph to view", self._reset_fit),
            ("↻", "Re-run force layout", self._trigger_relayout),
        ):
            btn = tk.Button(
                bar,
                text=txt,
                bg=CARD,
                fg=FG,
                activebackground=ACCENT,
                activeforeground=AMBER,
                relief="flat",
                font=self.fonts.ui_xs,
                padx=6,
                pady=2,
                cursor="hand2",
                command=cmd,
            )
            btn.pack(side="left", padx=1)
            HoverTooltip(btn, font=self.fonts.ui_xs).attach(tip)

    def _update_zoom_badge(self) -> None:
        if hasattr(self, "_zoom_lbl") and self._zoom_lbl.winfo_exists():
            pct = int(round((self.k / max(self.k_fit, 1e-4)) * 100))
            self._zoom_lbl.configure(text=f"{pct}%")

    def _zoom_by(self, factor: float) -> None:
        w = max(self.canvas.winfo_width(), 800)
        h = max(self.canvas.winfo_height(), 540)
        cx, cy = w * 0.5, h * 0.5
        new_k = max(0.18, min(self.k * factor, 8.0))
        if abs(new_k - self.k) < 1e-6:
            return
        wx, wy = self._screen_to_world(cx, cy)
        self.k = new_k
        self.tx = cx - wx * self.k
        self.ty = cy - wy * self.k
        self._halo_cache_key = None
        self.redraw()

    def _reset_fit(self) -> None:
        self.fit_to_view()
        self.redraw()

    def _trigger_relayout(self) -> None:
        if self.on_relayout:
            self.on_relayout()

    def update_fonts(self, fonts: ThemeFonts) -> None:
        self.fonts = fonts
        if hasattr(self, "_ctrl_bar") and self._ctrl_bar.winfo_exists():
            for child in self._ctrl_bar.winfo_children():
                child.configure(font=self.fonts.ui_xs)
        if self.selected_id:
            self._show_detail_card(self.selected_id)
        self.redraw()

    def dismiss_detail_card(self) -> bool:
        if self._detail_card is not None or self.selected_id is not None:
            self._hide_detail_card()
            return True
        return False

    def set_data(
        self,
        view_data: dict[str, Any],
        positions: dict[str, dict[str, float]],
        render_settings: dict[str, Any],
        source_titles: dict[str, str],
        refit: bool = False,
    ) -> None:
        self.view_data = view_data
        self.positions = {k: {"x": float(v["x"]), "y": float(v["y"])} for k, v in positions.items()}
        self.render_settings = render_settings
        self.source_titles = source_titles
        self._halo_cache_key = None
        self._update_zoom_badge()
        if refit or not self._did_initial_fit:
            self.fit_to_view()
        self.redraw()

    def set_search_query(self, query: str) -> None:
        self.search_query = query.strip().lower()
        self.redraw()

    def fit_to_view(self) -> None:
        w = max(self.canvas.winfo_width(), 800)
        h = max(self.canvas.winfo_height(), 540)
        pts = [self.positions[n["id"]] for n in self.view_data.get("nodes", []) if n["id"] in self.positions]
        if not pts:
            self.k = 1.0
            self.k_fit = 1.0
            self.tx = w * 0.5
            self.ty = h * 0.5
            self._did_initial_fit = True
            return

        xs = [p["x"] for p in pts]
        ys = [p["y"] for p in pts]
        min_x, max_x = min(xs), max(xs)
        min_y, max_y = min(ys), max(ys)
        span_x = max(max_x - min_x, 120.0)
        span_y = max(max_y - min_y, 120.0)
        margin = 0.72
        self.k_fit = min((w * margin) / span_x, (h * margin) / span_y)
        self.k_fit = max(0.25, min(self.k_fit, 3.0))
        self.k = self.k_fit
        cx = (min_x + max_x) * 0.5
        cy = (min_y + max_y) * 0.5
        self.tx = w * 0.5 - cx * self.k
        self.ty = h * 0.5 - cy * self.k
        self._did_initial_fit = True
        self._halo_cache_key = None
        self._update_zoom_badge()

    def _on_configure(self, _event: tk.Event) -> None:
        if not self._did_initial_fit and self.positions:
            self.fit_to_view()
        self._halo_cache_key = None
        self._update_zoom_badge()
        self.redraw()

    def _world_to_screen(self, wx: float, wy: float) -> tuple[float, float]:
        return wx * self.k + self.tx, wy * self.k + self.ty

    def _screen_to_world(self, sx: float, sy: float) -> tuple[float, float]:
        return (sx - self.tx) / self.k, (sy - self.ty) / self.k

    def _hit_test(self, sx: float, sy: float) -> str | None:
        node_r = max(4.0, float(self.render_settings.get("nodeSize", 2.0)) * self.k * 1.4) + 8.0
        best_id: str | None = None
        best_d2 = node_r * node_r
        for cn in self.view_data.get("nodes", []):
            nid = cn["id"]
            if is_imp_node_id(nid):
                continue  # Implication nodes are unpickable geometric junctions
            pos = self.positions.get(nid)
            if not pos:
                continue
            px, py = self._world_to_screen(pos["x"], pos["y"])
            d2 = (px - sx) ** 2 + (py - sy) ** 2
            if d2 <= best_d2:
                best_d2 = d2
                best_id = nid
        return best_id

    def _on_motion(self, event: tk.Event) -> None:
        if self._drag_mode:
            return
        hit = self._hit_test(event.x, event.y)
        if hit != self.hovered_id:
            self.hovered_id = hit
            self.canvas.configure(cursor="hand2" if hit else "")
            self.redraw()

    def _on_leave(self, _event: tk.Event) -> None:
        if self.hovered_id is not None:
            self.hovered_id = None
            self.redraw()

    def _on_press(self, event: tk.Event) -> None:
        self._drag_start = (event.x, event.y)
        self._drag_moved = False
        hit = self._hit_test(event.x, event.y)
        if hit:
            self._drag_mode = "node"
            self._drag_node_id = hit
        else:
            self._drag_mode = "pan"
            self._drag_node_id = None

    def _on_drag(self, event: tk.Event) -> None:
        dx = event.x - self._drag_start[0]
        dy = event.y - self._drag_start[1]
        if abs(dx) > 2 or abs(dy) > 2:
            self._drag_moved = True
        if self._drag_mode == "pan":
            self.tx += dx
            self.ty += dy
            self._drag_start = (event.x, event.y)
            self._halo_cache_key = None
            self.redraw()
        elif self._drag_mode == "node" and self._drag_node_id:
            wx, wy = self._screen_to_world(event.x, event.y)
            self.positions[self._drag_node_id] = {"x": round(wx, 2), "y": round(wy, 2)}
            self._drag_start = (event.x, event.y)
            self._halo_cache_key = None
            self.redraw()

    def _on_release(self, event: tk.Event) -> None:
        if self._drag_mode == "node" and self._drag_moved and self.on_commit_positions:
            self.on_commit_positions(dict(self.positions))
        elif not self._drag_moved:
            hit = self._hit_test(event.x, event.y)
            if hit:
                self._show_detail_card(hit)
            else:
                self._hide_detail_card()
        self._drag_mode = None
        self._drag_node_id = None

    def _on_wheel(self, event: tk.Event) -> None:
        factor = 1.12 if event.delta > 0 else 0.89
        new_k = max(0.18, min(self.k * factor, 8.0))
        if abs(new_k - self.k) < 1e-6:
            return
        wx, wy = self._screen_to_world(event.x, event.y)
        self.k = new_k
        self.tx = event.x - wx * self.k
        self.ty = event.y - wy * self.k
        self._halo_cache_key = None
        self._update_zoom_badge()
        self.redraw()

    def _build_cluster_halo_photo(self, w: int, h: int) -> ImageTk.PhotoImage | None:
        reg = self.render_settings.get("regions") or {}
        if not reg.get("enabled", True):
            return None
        clusters = self.view_data.get("clusters", [])
        if not clusters:
            return None

        scale = 0.25  # render halo at 1/4 screen res for fast Gaussian blur
        bw = max(64, int(w * scale))
        bh = max(64, int(h * scale))
        key = (bw, bh, round(self.k, 3), round(self.tx, 1), round(self.ty, 1), len(clusters), len(self.positions))
        if self._halo_cache_key == key and self._halo_photo is not None:
            return self._halo_photo

        dilation_px = max(8.0, float(reg.get("dilation", 20.0)) * self.k * scale)
        blur_px = max(6.0, float(reg.get("blur", 40.0)) * self.k * scale)
        alpha_mult = float(reg.get("edgeAlpha", 0.20))

        # Composite per-cluster mask so overlapping members don't double-alpha within one cluster
        base = Image.new("RGBA", (bw, bh), (20, 20, 20, 0))
        node_adj: dict[str, list[str]] = {}
        for e in self.view_data.get("logicalEdges", []):
            node_adj.setdefault(e["from"], []).append(e["to"])

        for ci, cl in enumerate(clusters):
            members = cl.get("members", [])
            if len(members) < 2:
                continue
            r, g, b = CLUSTER_PALETTE[ci % len(CLUSTER_PALETTE)]
            mask = Image.new("L", (bw, bh), 0)
            draw = ImageDraw.Draw(mask)
            mset = set(members)
            rad = dilation_px
            for mid in members:
                pos = self.positions.get(mid)
                if not pos:
                    continue
                sx, sy = self._world_to_screen(pos["x"], pos["y"])
                mx, my = sx * scale, sy * scale
                draw.ellipse((mx - rad, my - rad, mx + rad, my + rad), fill=255)
                for nxt in node_adj.get(mid, ()):
                    if nxt in mset and nxt in self.positions:
                        p2 = self.positions[nxt]
                        sx2, sy2 = self._world_to_screen(p2["x"], p2["y"])
                        draw.line((mx, my, sx2 * scale, sy2 * scale), fill=255, width=max(4, int(rad * 1.4)))

            mask = mask.filter(ImageFilter.GaussianBlur(radius=blur_px))
            alpha_band = mask.point(lambda p: min(255, int(p * alpha_mult * 1.35)))
            layer = Image.new("RGBA", (bw, bh), (r, g, b, 0))
            layer.putalpha(alpha_band)
            base = Image.alpha_composite(base, layer)

        upscaled = base.resize((w, h), Image.Resampling.BILINEAR)
        self._halo_photo = ImageTk.PhotoImage(upscaled)
        self._halo_cache_key = key
        return self._halo_photo

    def redraw(self) -> None:
        self.canvas.delete("all")
        self._update_zoom_badge()
        w = max(self.canvas.winfo_width(), 800)
        h = max(self.canvas.winfo_height(), 540)

        # 1. Blurred cluster glow blobs
        photo = self._build_cluster_halo_photo(w, h)
        if photo is not None:
            self.canvas.create_image(0, 0, anchor="nw", image=photo)

        nodes = self.view_data.get("nodes", [])
        edges = self.view_data.get("edges", [])
        clusters = self.view_data.get("clusters", [])
        if not nodes:
            self.canvas.create_text(
                w * 0.5,
                h * 0.45,
                text="Your knowledge graph is empty.\nStart a teaching session or import notes / CodeGraph symbols.",
                fill=MUTED,
                font=self.fonts.prose,
                justify="center",
            )
            return

        node_r = max(2.6, min(9.0, float(self.render_settings.get("nodeSize", 2.0)) * self.k * 1.35))
        edge_w = max(1.0, float(self.render_settings.get("edgeWidth", 1.0)))
        arrow_len = max(6.0, float(self.render_settings.get("arrowLength", 2.0)) * 3.5)

        # Highlight set when hovering or searching
        highlight_ids: set[str] = set()
        if self.hovered_id:
            highlight_ids.add(self.hovered_id)
            for e in edges:
                if e["from"] == self.hovered_id or e["to"] == self.hovered_id:
                    highlight_ids.add(e["from"])
                    highlight_ids.add(e["to"])

        matching_ids: set[str] = set()
        if self.search_query:
            for cn in nodes:
                if cn.get("isImp"):
                    continue
                nd = cn.get("node") or {}
                hay = f"{nd.get('name', '')} {nd.get('statement', '')}".lower()
                if self.search_query in hay:
                    matching_ids.add(cn["id"])

        # 2. Edges
        for e in edges:
            p1 = self.positions.get(e["from"])
            p2 = self.positions.get(e["to"])
            if not p1 or not p2:
                continue
            x1, y1 = self._world_to_screen(p1["x"], p1["y"])
            x2, y2 = self._world_to_screen(p2["x"], p2["y"])
            if (x1 < -120 and x2 < -120) or (x1 > w + 120 and x2 > w + 120):
                continue

            is_hi = self.hovered_id is not None and (e["from"] in highlight_ids and e["to"] in highlight_ids)
            col = "#C8C8C8" if is_hi else "#4A4A4A"

            if e.get("arrow"):
                dx, dy = x2 - x1, y2 - y1
                dist = math.hypot(dx, dy) or 1.0
                pad = 0.0 if is_imp_node_id(e["to"]) else (node_r + 2.0)
                if dist > pad + 4.0:
                    ux, uy = dx / dist, dy / dist
                    ex = x2 - ux * pad
                    ey = y2 - uy * pad
                    self.canvas.create_line(
                        x1, y1, ex, ey,
                        fill=col,
                        width=edge_w * (1.3 if is_hi else 1.0),
                        arrow=tk.LAST,
                        arrowshape=(arrow_len, arrow_len + 2, max(3.0, arrow_len * 0.45)),
                    )
            else:
                self.canvas.create_line(x1, y1, x2, y2, fill=col, width=edge_w * (1.3 if is_hi else 1.0))

        # Subtle junction dots for arg_* implication nodes
        for cn in nodes:
            nid = cn["id"]
            if not is_imp_node_id(nid):
                continue
            pos = self.positions.get(nid)
            if not pos:
                continue
            jx, jy = self._world_to_screen(pos["x"], pos["y"])
            if jx < -40 or jx > w + 40 or jy < -40 or jy > h + 40:
                continue
            self.canvas.create_oval(jx - 2.0, jy - 2.0, jx + 2.0, jy + 2.0, fill="#6A6A6A", outline="")

        # 3. Zoom-gated mutual exclusion + subtle cluster headers in default view
        ratio = self.k_fit / max(self.k, 1e-4)
        label_zoom = float(self.render_settings.get("labelZoom", 0.5))
        show_node_labels = ratio <= (label_zoom * 2.4) or bool(matching_ids)
        cluster_labels_on = bool(self.render_settings.get("clusterLabels", True))
        show_cluster_labels = (not show_node_labels) and cluster_labels_on

        # Degree counts for label priority ranking
        degree: dict[str, int] = {}
        for e in edges:
            degree[e["from"]] = degree.get(e["from"], 0) + 1
            degree[e["to"]] = degree.get(e["to"], 0) + 1

        # 4. Nodes + collect label candidates (anti-collision)
        label_candidates: list[dict[str, Any]] = []
        occupied_boxes: list[tuple[float, float, float, float]] = []

        for cn in nodes:
            nid = cn["id"]
            if is_imp_node_id(nid):
                continue
            pos = self.positions.get(nid)
            if not pos:
                continue
            sx, sy = self._world_to_screen(pos["x"], pos["y"])
            if sx < -80 or sx > w + 80 or sy < -80 or sy > h + 80:
                continue

            is_match = nid in matching_ids
            is_hov = nid == self.hovered_id or nid == self.selected_id
            dimmed = bool(self.search_query) and not is_match and not is_hov

            if is_hov or is_match:
                halo_r = node_r + 6.0
                self.canvas.create_oval(
                    sx - halo_r, sy - halo_r, sx + halo_r, sy + halo_r,
                    outline="#E8B84B" if is_match else "#8D8D8D",
                    width=1.5,
                )

            fill_col = "#E8B84B" if is_match else ("#525252" if dimmed else "#E6E6E6")
            self.canvas.create_oval(
                sx - node_r, sy - node_r, sx + node_r, sy + node_r,
                fill=fill_col,
                outline="",
            )

            # Reserve small node dot hitbox so labels don't sit directly on top of dots
            occupied_boxes.append((sx - node_r - 2.0, sy - node_r - 2.0, sx + node_r + 2.0, sy + node_r + 2.0))

            if (show_node_labels and not dimmed) or is_hov or is_match:
                label_candidates.append({
                    "id": nid,
                    "sx": sx,
                    "sy": sy,
                    "label": cn["label"],
                    "node_r": node_r,
                    "priority": float(degree.get(nid, 0)),
                    "force": is_hov or is_match,
                    "is_hov": is_hov,
                    "is_match": is_match,
                })

        placed_labels = compute_label_placements(label_candidates, occupied=occupied_boxes)
        used_boxes = list(occupied_boxes)
        for item in placed_labels:
            used_boxes.append(item["box"])
            is_emph = item["is_hov"] or item["is_match"]
            lbl_col = FG if is_emph else "#C0C0C0"
            if is_emph:
                bx1, by1, bx2, by2 = item["box"]
                self.canvas.create_rectangle(
                    bx1 - 3, by1 - 1, bx2 + 3, by2 + 1,
                    fill=CARD_DARK,
                    outline=AMBER if item["is_match"] else BORDER,
                    width=1,
                )
            self.canvas.create_text(
                item["tx"],
                item["ty"],
                text=item["label"],
                fill=lbl_col,
                anchor=item["anchor"],
                font=(self.fonts.mono_family, 8, "bold" if is_emph else "normal"),
            )

        # 5. Cluster domain labels (prominent when zoomed out; subtle top-headers at default zoom)
        if show_cluster_labels:
            cl_font_size = max(10, int(round(float(self.render_settings.get("clusterLabelSize", 14)) * 0.8)))
            for cl in clusters:
                pts = [self.positions[m] for m in cl.get("members", []) if m in self.positions]
                if len(pts) < 2:
                    continue
                cx = sum(p["x"] for p in pts) / len(pts)
                cy = sum(p["y"] for p in pts) / len(pts)
                sx, sy = self._world_to_screen(cx, cy)
                self.canvas.create_text(
                    sx, sy,
                    text=cl.get("label", ""),
                    fill="#CFCFCF",
                    font=(self.fonts.prose_family, cl_font_size, "bold"),
                )
        elif cluster_labels_on:
            for ci, cl in enumerate(clusters):
                pts = [self.positions[m] for m in cl.get("members", []) if m in self.positions]
                if len(pts) < 2:
                    continue
                spts = [self._world_to_screen(p["x"], p["y"]) for p in pts]
                cx = sum(p[0] for p in spts) / len(spts)
                top_y = min(p[1] for p in spts) - 24.0
                cl_txt = str(cl.get("label", "")).upper()
                if not cl_txt:
                    continue
                cw = max(40.0, len(cl_txt) * 6.5)
                box = (cx - cw * 0.5, top_y - 8.0, cx + cw * 0.5, top_y + 8.0)
                if any(_rects_overlap(box, ub, pad=2.0) for ub in used_boxes):
                    top_y = min(p[1] for p in spts) - 38.0
                    box = (cx - cw * 0.5, top_y - 8.0, cx + cw * 0.5, top_y + 8.0)
                if not any(_rects_overlap(box, ub, pad=2.0) for ub in used_boxes):
                    used_boxes.append(box)
                    r, g, b = CLUSTER_PALETTE[ci % len(CLUSTER_PALETTE)]
                    tint = f"#{min(255, r + 70):02x}{min(255, g + 70):02x}{min(255, b + 70):02x}"
                    self.canvas.create_text(
                        cx,
                        top_y,
                        text=cl_txt,
                        fill=tint,
                        font=(self.fonts.mono_family, 8, "bold"),
                    )

    def _hide_detail_card(self) -> None:
        self.selected_id = None
        if self._detail_card is not None:
            self._detail_card.destroy()
            self._detail_card = None
        self.redraw()

    def _show_detail_card(self, node_id: str) -> None:
        self._hide_detail_card()
        cn = next((n for n in self.view_data.get("nodes", []) if n["id"] == node_id), None)
        if not cn or cn.get("isImp"):
            return
        self.selected_id = node_id
        self.redraw()
        nd = cn.get("node") or {}

        card = tk.Frame(self, bg=CARD, highlightbackground=BORDER, highlightthickness=1, padx=14, pady=12)
        card.place(relx=0.98, rely=0.14, anchor="ne", width=330)
        self._detail_card = card

        hdr = tk.Frame(card, bg=CARD)
        hdr.pack(fill="x")
        tk.Label(hdr, text=nd.get("name", node_id), bg=CARD, fg=FG, font=self.fonts.title_sm, anchor="w").pack(side="left", fill="x", expand=True)
        close_btn = tk.Label(hdr, text="✕", bg=CARD, fg=MUTED, font=self.fonts.ui_sm, cursor="hand2", padx=4)
        close_btn.pack(side="right")
        close_btn.bind("<Button-1>", lambda _e: self._hide_detail_card())

        tk.Label(
            card,
            text=nd.get("statement", ""),
            bg=CARD,
            fg=FG,
            font=(self.fonts.prose_family, 11),
            wraplength=298,
            justify="left",
            anchor="w",
        ).pack(fill="x", pady=(8, 6))

        aliases = nd.get("aliases") or []
        if aliases:
            tk.Label(
                card,
                text="Aliases: " + ", ".join(aliases),
                bg=CARD,
                fg=MUTED,
                font=self.fonts.ui_xs,
                wraplength=298,
                justify="left",
                anchor="w",
            ).pack(fill="x", pady=(0, 6))

        # Provenance sessions
        seen_chats: list[str] = []
        for p in nd.get("provenance", []):
            cid = p.get("chatId", "")
            if cid and cid not in seen_chats:
                seen_chats.append(cid)

        if seen_chats:
            tk.Label(card, text="PROVENANCE", bg=CARD, fg=MUTED, font=self.fonts.ui_xs, anchor="w").pack(fill="x", pady=(4, 2))
            for cid in seen_chats[:4]:
                title = self.source_titles.get(cid, cid)
                row = tk.Frame(card, bg=ACCENT, padx=8, pady=4)
                row.pack(fill="x", pady=2)
                tk.Label(row, text=title, bg=ACCENT, fg=FG, font=self.fonts.ui_xs, anchor="w").pack(side="left", fill="x", expand=True)
                if not cid.startswith("src_") and self.on_open_chat:
                    btn = tk.Label(row, text="Open →", bg=ACCENT, fg="#E8B84B", font=self.fonts.ui_xs, cursor="hand2")
                    btn.pack(side="right")
                    btn.bind("<Button-1>", lambda _e, c=cid: self.on_open_chat(c))

        actions_row = tk.Frame(card, bg=CARD)
        actions_row.pack(fill="x", pady=(10, 0))

        if self.on_study_node:
            tk.Button(
                actions_row,
                text="Study concept →",
                bg=ACCENT,
                fg=FG,
                activebackground="#3A3A3A",
                relief="flat",
                font=self.fonts.ui_xs,
                padx=8,
                pady=4,
                cursor="hand2",
                command=lambda n=nd: (self._hide_detail_card(), self.on_study_node(n)),
            ).pack(side="left", padx=(0, 6))

        if self.on_practice_cluster:
            cluster_match = next(
                (cl for cl in self.view_data.get("clusters", []) if node_id in cl.get("members", [])),
                None,
            )
            cl_title = str(cluster_match.get("label", nd.get("name", "Topic"))) if cluster_match else str(nd.get("name", "Topic"))
            cl_members = (
                [
                    n.get("node")
                    for n in self.view_data.get("nodes", [])
                    if not n.get("isImp") and n["id"] in cluster_match.get("members", []) and n.get("node")
                ]
                if cluster_match
                else [nd]
            )
            tk.Button(
                actions_row,
                text="Practice",
                bg=CARD_DARK,
                fg=AMBER,
                activebackground=ACCENT,
                relief="flat",
                font=self.fonts.ui_xs,
                padx=8,
                pady=4,
                cursor="hand2",
                command=lambda t=cl_title, m=cl_members: (self._hide_detail_card(), self.on_practice_cluster(t, m)),
            ).pack(side="left")

        if self.on_delete_target:
            del_btn = tk.Button(
                actions_row,
                text="Delete",
                bg=CARD,
                fg=DANGER,
                activebackground=ACCENT,
                activeforeground=DANGER,
                relief="flat",
                font=self.fonts.ui_xs,
                padx=6,
                pady=4,
                cursor="hand2",
                command=lambda: self._confirm_delete(node_id),
            )
            del_btn.pack(side="right")

    def _confirm_delete(self, target_id: str) -> None:
        if self.on_delete_target:
            self._hide_detail_card()
            self.on_delete_target(target_id)


class ChainsTableView(tk.Frame):
    """Tabular view of extracted reasoning chains (`Chains` button toggle)."""

    def __init__(
        self,
        parent: tk.Widget,
        fonts: ThemeFonts,
        on_delete_chain: Callable[[str], None] | None = None,
    ) -> None:
        super().__init__(parent, bg=BG)
        self.fonts = fonts
        self.on_delete_chain = on_delete_chain

        self.canvas = tk.Canvas(self, bg=BG, highlightthickness=0)
        self.vsb = ttk.Scrollbar(self, orient="vertical", command=self.canvas.yview, style="Vertical.TScrollbar")
        self.inner = tk.Frame(self.canvas, bg=BG, padx=24, pady=16)
        self.inner.bind("<Configure>", lambda _e: self.canvas.configure(scrollregion=self.canvas.bbox("all")))
        self._win_id = self.canvas.create_window((0, 0), window=self.inner, anchor="nw")
        self._wrap_px = 760
        self._last_args: tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, str]] | None = None
        self.canvas.bind("<Configure>", self._on_canvas_configure)
        self.canvas.configure(yscrollcommand=self.vsb.set)
        self.canvas.pack(side="left", fill="both", expand=True)
        self.vsb.pack(side="right", fill="y")
        bind_mousewheel_scoped(self, self.canvas)

    def _on_canvas_configure(self, event: tk.Event) -> None:
        self.canvas.itemconfigure(self._win_id, width=event.width)
        new_wrap = max(360, event.width - 170)
        if abs(new_wrap - self._wrap_px) >= 24:
            self._wrap_px = new_wrap
            for row in self.inner.winfo_children():
                for child in row.winfo_children():
                    for lbl in child.winfo_children():
                        if isinstance(lbl, tk.Label):
                            lbl.configure(wraplength=self._wrap_px)

    def update_fonts(self, fonts: ThemeFonts) -> None:
        self.fonts = fonts
        if self._last_args is not None:
            self.set_data(*self._last_args)

    def set_data(self, nodes: list[dict[str, Any]], chains: list[dict[str, Any]], source_titles: dict[str, str]) -> None:
        self._last_args = (nodes, chains, source_titles)
        for w in self.inner.winfo_children():
            w.destroy()
        by_id = {n["id"]: n["name"] for n in nodes}

        hdr = tk.Frame(self.inner, bg=BG)
        hdr.pack(fill="x", pady=(0, 12))
        tk.Label(hdr, text=f"Reasoning Chains ({len(chains)})", bg=BG, fg=FG, font=self.fonts.title_lg).pack(side="left")

        if not chains:
            tk.Label(self.inner, text="No reasoning chains extracted yet.", bg=BG, fg=MUTED, font=self.fonts.prose).pack(anchor="w")
            return

        for ch in chains:
            row = tk.Frame(self.inner, bg=CARD, highlightbackground=BORDER_SUBTLE, highlightthickness=1, padx=12, pady=8)
            row.pack(fill="x", pady=4)
            prem_names = " ∧ ".join(by_id.get(p, p) for p in ch.get("premises", []))
            conc_name = by_id.get(ch.get("conclusion", ""), ch.get("conclusion", ""))
            prov_chat = (ch.get("provenance") or [{}])[0].get("chatId", "")
            src_label = source_titles.get(prov_chat, prov_chat)

            left = tk.Frame(row, bg=CARD)
            left.pack(side="left", fill="x", expand=True)
            tk.Label(left, text=f"{prem_names}  ⟹  {conc_name}", bg=CARD, fg=FG, font=(self.fonts.prose_family, 12), anchor="w", wraplength=self._wrap_px, justify="left").pack(anchor="w")
            tk.Label(left, text=f"{ch['id']} · {src_label}", bg=CARD, fg=MUTED, font=self.fonts.ui_xs, anchor="w").pack(anchor="w", pady=(2, 0))

            if self.on_delete_chain:
                cid = ch["id"]
                tk.Button(
                    row,
                    text="Delete",
                    bg=CARD,
                    fg=DANGER,
                    activebackground=ACCENT,
                    relief="flat",
                    font=self.fonts.ui_xs,
                    cursor="hand2",
                    command=lambda c=cid: self.on_delete_chain(c),
                ).pack(side="right", padx=(8, 0))
