"""Deterministic force-directed layout & Tarjan SCC inference depths."""

from __future__ import annotations

import hashlib
import math
from typing import Any

from .graph import is_imp_node_id

LINK_DISTANCE = 40.0
CHARGE_STRENGTH = -240.0
ANCHOR_RETENTION = 0.85
BOOTSTRAP_GRAVITY = 0.20
INCREMENTAL_GRAVITY = 0.12
CLUSTER_PULL_STRENGTH = 0.15


def _seeded_unit_pos(node_id: str) -> tuple[float, float]:
    h = hashlib.sha256(node_id.encode("utf-8")).digest()
    angle = (int.from_bytes(h[:4], "little") / 2**32) * 2.0 * math.pi
    radius = 30.0 + (int.from_bytes(h[4:8], "little") / 2**32) * 140.0
    return math.cos(angle) * radius, math.sin(angle) * radius


def inference_depths(
    nodes: list[dict[str, Any]],
    edges: list[dict[str, str]],
) -> dict[str, int]:
    """Iterative Tarjan SCC condensation + longest path depth."""
    valid = [n["id"] for n in nodes]
    valid_set = set(valid)
    adj: dict[str, list[str]] = {nid: [] for nid in valid}
    for e in edges:
        src, dst = e.get("from", ""), e.get("to", "")
        if src != dst and src in valid_set and dst in valid_set:
            adj[src].append(dst)

    num: dict[str, int] = {}
    low: dict[str, int] = {}
    on_stack: set[str] = set()
    stack: list[str] = []
    comp: dict[str, int] = {}
    counter = 0
    comp_count = 0

    for start in valid:
        if start in num:
            continue
        num[start] = counter
        low[start] = counter
        counter += 1
        stack.append(start)
        on_stack.add(start)
        work: list[list[Any]] = [[start, 0]]
        while work:
            frame = work[-1]
            v = frame[0]
            outs = adj[v]
            if frame[1] < len(outs):
                w = outs[frame[1]]
                frame[1] += 1
                if w not in num:
                    num[w] = counter
                    low[w] = counter
                    counter += 1
                    stack.append(w)
                    on_stack.add(w)
                    work.append([w, 0])
                elif w in on_stack:
                    low[v] = min(low[v], num[w])
            else:
                work.pop()
                if low[v] == num[v]:
                    while True:
                        w = stack.pop()
                        on_stack.remove(w)
                        comp[w] = comp_count
                        if w == v:
                            break
                    comp_count += 1
                if work:
                    parent = work[-1][0]
                    low[parent] = min(low[parent], low[v])

    preds: list[set[int]] = [set() for _ in range(comp_count)]
    for e in edges:
        a = comp.get(e.get("from", ""))
        b = comp.get(e.get("to", ""))
        if a is not None and b is not None and a != b:
            preds[b].add(a)

    depth = [0] * comp_count
    for c in range(comp_count - 1, -1, -1):
        d = 0
        for p in preds[c]:
            d = max(d, depth[p] + 1)
        depth[c] = d

    return {nid: depth[comp[nid]] for nid in valid}


def settle_layout(
    canvas_nodes: list[dict[str, Any]],
    edges: list[dict[str, Any]],
    clusters: list[dict[str, Any]],
    existing_positions: dict[str, dict[str, float]] | None = None,
    physics: dict[str, Any] | None = None,
    iterations: int = 160,
) -> dict[str, dict[str, float]]:
    """
    Deterministic d3-force-equivalent layout solver:
    - Hooke link springs (imp nodes use 0.5 * linkDistance)
    - Pairwise inverse-distance charge repulsion
    - Center gravity + cluster centroid pull
    - Position-space anchor retention (0.85) for pre-positioned nodes
    """
    if not canvas_nodes:
        return {}

    phy = physics or {}
    link_dist = float(phy.get("linkDistance", LINK_DISTANCE))
    link_strength_mult = float(phy.get("linkStrength", 1.0))
    charge = float(phy.get("chargeStrength", CHARGE_STRENGTH))
    gravity = float(phy.get("gravity", INCREMENTAL_GRAVITY if existing_positions else BOOTSTRAP_GRAVITY))
    cluster_pull = float(phy.get("clusterPull", CLUSTER_PULL_STRENGTH))
    vel_decay = float(phy.get("velocityDecay", 0.4))

    existing = existing_positions or {}
    ids = [n["id"] for n in canvas_nodes]
    idx_of = {nid: i for i, nid in enumerate(ids)}
    n_count = len(ids)

    x = [0.0] * n_count
    y = [0.0] * n_count
    vx = [0.0] * n_count
    vy = [0.0] * n_count
    anchored: list[bool] = [False] * n_count
    anchor_x = [0.0] * n_count
    anchor_y = [0.0] * n_count

    # Seed positions deterministically, warm-starting from existing_positions
    for i, nid in enumerate(ids):
        if nid in existing and "x" in existing[nid] and "y" in existing[nid]:
            x[i] = float(existing[nid]["x"])
            y[i] = float(existing[nid]["y"])
            anchored[i] = True
            anchor_x[i] = x[i]
            anchor_y[i] = y[i]
        else:
            sx, sy = _seeded_unit_pos(nid)
            x[i] = sx
            y[i] = sy

    # Spread clusters radially when bootstrapping from scratch so domains separate cleanly
    if not existing and len(clusters) > 1:
        cluster_idx_by_node: dict[str, int] = {}
        for ci, cl in enumerate(clusters):
            for mid in cl.get("members", []):
                cluster_idx_by_node[mid] = ci
        for i, nid in enumerate(ids):
            ci = cluster_idx_by_node.get(nid)
            if ci is not None:
                ang = (2.0 * math.pi * ci) / len(clusters)
                x[i] += math.cos(ang) * 180.0
                y[i] += math.sin(ang) * 180.0

    # Build degree and spring list
    degree = [0] * n_count
    springs: list[tuple[int, int, float]] = []
    for e in edges:
        a = idx_of.get(e.get("from", ""))
        b = idx_of.get(e.get("to", ""))
        if a is None or b is None or a == b:
            continue
        degree[a] += 1
        degree[b] += 1
        dist = link_dist * 0.5 if (is_imp_node_id(ids[a]) or is_imp_node_id(ids[b])) else link_dist
        springs.append((a, b, dist))

    cluster_indices: list[list[int]] = []
    for cl in clusters:
        idxs = [idx_of[m] for m in cl.get("members", []) if m in idx_of]
        if len(idxs) >= 2:
            cluster_indices.append(idxs)

    alpha = 1.0
    alpha_decay = 1.0 - (0.001 ** (1.0 / max(1, iterations)))

    for _ in range(iterations):
        alpha += (0.0 - alpha) * alpha_decay

        # 1. Link springs
        for a, b, rest in springs:
            dx = x[b] - x[a]
            dy = y[b] - y[a]
            d = math.hypot(dx, dy) or 1e-6
            k = (1.0 / max(1, min(degree[a], degree[b]))) * link_strength_mult
            f = ((d - rest) / d) * alpha * k
            fx = dx * f
            fy = dy * f
            bias = degree[a] / max(1, degree[a] + degree[b])
            vx[b] -= fx * bias
            vy[b] -= fy * bias
            vx[a] += fx * (1.0 - bias)
            vy[a] += fy * (1.0 - bias)

        # 2. Many-body repulsion (exact pairwise; fast for <1000 nodes)
        for i in range(n_count):
            xi, yi = x[i], y[i]
            for j in range(i + 1, n_count):
                dx = x[j] - xi
                dy = y[j] - yi
                d2 = dx * dx + dy * dy
                if d2 < 1.0:
                    d2 = 1.0
                inv_d2 = 1.0 / d2
                # charge is negative; positive repulsion pushes apart
                s = charge * alpha * inv_d2
                vx[i] += dx * s
                vy[i] += dy * s
                vx[j] -= dx * s
                vy[j] -= dy * s

        # 3. Gravity toward (0,0)
        g_k = gravity * alpha
        for i in range(n_count):
            vx[i] += -x[i] * g_k
            vy[i] += -y[i] * g_k

        # 4. Cluster centroid pull
        if cluster_pull > 0.0:
            cp_k = cluster_pull * alpha
            for idxs in cluster_indices:
                cx = sum(x[i] for i in idxs) / len(idxs)
                cy = sum(y[i] for i in idxs) / len(idxs)
                for i in idxs:
                    vx[i] += (cx - x[i]) * cp_k
                    vy[i] += (cy - y[i]) * cp_k

        # 5. Integrate + velocity decay + anchor retention
        damp = 1.0 - vel_decay
        for i in range(n_count):
            vx[i] *= damp
            vy[i] *= damp
            x[i] += vx[i]
            y[i] += vy[i]
            if anchored[i]:
                x[i] = anchor_x[i] + (x[i] - anchor_x[i]) * ANCHOR_RETENTION
                y[i] = anchor_y[i] + (y[i] - anchor_y[i]) * ANCHOR_RETENTION

    return {ids[i]: {"x": round(x[i], 2), "y": round(y[i], 2)} for i in range(n_count)}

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
