"""Pure, validated DAG plan-tree operations and status derivation."""

from __future__ import annotations

from typing import Any


class PlanTreeError(ValueError):
    """Agent-readable validation error for plan_init."""


def empty_tree() -> dict[str, Any]:
    return {"nodes": [], "edges": [], "version": 0}


def _assert_valid_node(node: dict[str, Any]) -> None:
    if not isinstance(node, dict) or not isinstance(node.get("id"), str) or not node["id"].strip():
        raise PlanTreeError("Every node needs a non-empty `id` (a stable slug like 'chain-rule-intuition').")
    if not isinstance(node.get("title"), str) or not node["title"].strip():
        raise PlanTreeError(f'Node "{node["id"]}" needs a non-empty `title`.')


def _creates_cycle(edges: list[dict[str, str]], src: str, dst: str) -> bool:
    adj: dict[str, list[str]] = {}
    for e in edges:
        adj.setdefault(e["from"], []).append(e["to"])
    stack = [dst]
    seen: set[str] = set()
    while stack:
        cur = stack.pop()
        if cur == src:
            return True
        if cur in seen:
            continue
        seen.add(cur)
        stack.extend(adj.get(cur, ()))
    return False


def create_tree(nodes: list[dict[str, Any]], edges: list[dict[str, str]], version: int = 1) -> dict[str, Any]:
    """Validate nodes and edges as an acyclic DAG and return a fresh plan tree."""
    seen_ids: set[str] = set()
    clean_nodes: list[dict[str, Any]] = []
    for n in nodes:
        _assert_valid_node(n)
        nid = n["id"].strip()
        if nid in seen_ids:
            raise PlanTreeError(f'Duplicate node id "{nid}" — node ids must be unique.')
        seen_ids.add(nid)
        clean_nodes.append({"id": nid, "title": n["title"].strip()})

    accepted: list[dict[str, str]] = []
    seen_edges: set[tuple[str, str]] = set()
    for e in edges:
        if not isinstance(e, dict):
            raise PlanTreeError("Every edge must be an object with `from` and `to`.")
        src = str(e.get("from", "")).strip()
        dst = str(e.get("to", "")).strip()
        if src not in seen_ids:
            raise PlanTreeError(f'Edge `from` references unknown node id "{src}" — it is not in the tree.')
        if dst not in seen_ids:
            raise PlanTreeError(f'Edge `to` references unknown node id "{dst}" — it is not in the tree.')
        if src == dst:
            raise PlanTreeError(f'Edge "{src}" → "{dst}" is a self-loop — a node can\'t require itself.')
        if (src, dst) in seen_edges:
            raise PlanTreeError(f'Edge "{src}" → "{dst}" already exists — duplicate edges are not allowed.')
        if _creates_cycle(accepted, src, dst):
            raise PlanTreeError(
                f'Edge "{src}" → "{dst}" would create a cycle: "{dst}" already leads back to "{src}". '
                '"from" must be understood before "to" — the tree is a DAG.'
            )
        seen_edges.add((src, dst))
        accepted.append({"from": src, "to": dst})

    return {"nodes": clean_nodes, "edges": accepted, "version": version}


def topological_order(tree: dict[str, Any]) -> list[str]:
    """Return node IDs in deterministic topological order (Kahn's algorithm)."""
    nodes = [n["id"] for n in tree.get("nodes", [])]
    node_set = set(nodes)
    indeg = {nid: 0 for nid in nodes}
    adj: dict[str, list[str]] = {nid: [] for nid in nodes}
    for e in tree.get("edges", []):
        src, dst = e.get("from"), e.get("to")
        if src in node_set and dst in node_set:
            adj[src].append(dst)
            indeg[dst] += 1

    queue = [nid for nid in nodes if indeg[nid] == 0]
    order: list[str] = []
    while queue:
        cur = queue.pop(0)
        order.append(cur)
        for nxt in adj[cur]:
            indeg[nxt] -= 1
            if indeg[nxt] == 0:
                queue.append(nxt)
    for nid in nodes:
        if nid not in order:
            order.append(nid)
    return order


def derive_plan_statuses(tree: dict[str, Any], messages: list[dict[str, Any]]) -> dict[str, str]:
    """
    Derive 'done' / 'current' / 'next' / 'upcoming' for each plan node from
    nodeId-tagged quiz/explain tool parts in the transcript.
    """
    order = topological_order(tree)
    if not order:
        return {}

    touched_order: list[str] = []
    answered_nodes: set[str] = set()
    pending_nodes: set[str] = set()

    for msg in messages:
        for part in msg.get("parts", []):
            ptype = part.get("type")
            if ptype not in ("tool-quiz", "tool-explain"):
                continue
            inp = part.get("input")
            if not isinstance(inp, dict):
                continue
            nid = inp.get("nodeId")
            if not isinstance(nid, str) or not nid:
                continue
            if nid not in touched_order:
                touched_order.append(nid)
            if part.get("state") == "output-available":
                answered_nodes.add(nid)
            else:
                pending_nodes.add(nid)

    # Current node: latest pending tagged quiz, else latest touched node
    current_id: str | None = None
    for nid in reversed(touched_order):
        if nid in pending_nodes:
            current_id = nid
            break
    if current_id is None and touched_order:
        current_id = touched_order[-1]

    preds: dict[str, list[str]] = {nid: [] for nid in order}
    for e in tree.get("edges", []):
        if e["to"] in preds:
            preds[e["to"]].append(e["from"])

    statuses: dict[str, str] = {}
    for nid in order:
        if nid == current_id:
            statuses[nid] = "current"
        elif nid in answered_nodes or nid in touched_order:
            statuses[nid] = "done"

    for nid in order:
        if nid in statuses:
            continue
        if all(statuses.get(p) in ("done", "current") for p in preds.get(nid, [])):
            statuses[nid] = "next" if current_id is not None or not touched_order else "upcoming"
        else:
            statuses[nid] = "upcoming"

    if current_id is None and order:
        # Before first tagged quiz: highlight the first root as next
        for nid in order:
            if statuses[nid] == "next":
                break
        else:
            statuses[order[0]] = "next"

    return statuses
