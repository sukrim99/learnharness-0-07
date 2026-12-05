"""Knowledge graph merger, chain simplification, cascade deletion, and view derivation."""

from __future__ import annotations

import hashlib
import os
from typing import Any


def new_node_id() -> str:
    return f"n_{os.urandom(6).hex()}"


def new_chain_id() -> str:
    return f"arg_{os.urandom(6).hex()}"


def is_imp_node_id(node_id: str) -> bool:
    return node_id.startswith("arg_")


def chain_key(premises: list[str], conclusion: str) -> str:
    return f"{'+'.join(sorted(premises))}>{conclusion}"


def compute_message_fingerprint(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()[:16]


def estimate_tokens(text: str) -> int:
    return max(1, (len(text) + 3) // 4) if text else 0


def message_teacher_prose(message: dict[str, Any]) -> str:
    """Extract only teacher prose text from an assistant message (tree-blind view)."""
    if message.get("role") != "assistant":
        return ""
    chunks: list[str] = []
    for part in message.get("parts", []):
        if part.get("type") == "text":
            t = str(part.get("text", "")).strip()
            if t:
                chunks.append(t)
    return "\n\n".join(chunks)


def uncovered_teacher_batches(
    chat_id: str,
    messages: list[dict[str, Any]],
    coverage_entries: list[dict[str, Any]],
    chunk_tokens: int,
) -> list[list[dict[str, Any]]]:
    """Return greedy token-budgeted batches of uncovered teacher messages for `chat_id`."""
    covered = {
        e["messageId"]: e.get("fingerprint", "")
        for e in coverage_entries
        if e.get("chatId") == chat_id and e.get("messageId")
    }
    uncovered: list[dict[str, Any]] = []
    for msg in messages:
        prose = message_teacher_prose(msg)
        if not prose:
            continue
        mid = str(msg.get("id", ""))
        fp = compute_message_fingerprint(prose)
        if covered.get(mid) == fp:
            continue
        uncovered.append({"messageId": mid, "text": prose, "fingerprint": fp, "tokens": estimate_tokens(prose)})

    total_tokens = sum(u["tokens"] for u in uncovered)
    if total_tokens < chunk_tokens:
        return []

    batches: list[list[dict[str, Any]]] = []
    cur: list[dict[str, Any]] = []
    cur_toks = 0
    for item in uncovered:
        if cur and cur_toks + item["tokens"] > chunk_tokens:
            batches.append(cur)
            cur = [item]
            cur_toks = item["tokens"]
        else:
            cur.append(item)
            cur_toks += item["tokens"]
    if cur:
        batches.append(cur)
    return batches


def fold_nodes(node_lines: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Merge append-only node ledger lines by id (aliases + provenance union)."""
    merged: dict[str, dict[str, Any]] = {}
    for line in node_lines:
        nid = line.get("id")
        if not isinstance(nid, str) or not nid:
            continue
        if nid not in merged:
            merged[nid] = {
                "id": nid,
                "name": str(line.get("name", "")).strip() or nid,
                "statement": str(line.get("statement", "")).strip(),
                "aliases": list(dict.fromkeys(str(a).strip() for a in line.get("aliases", []) if str(a).strip())),
                "provenance": list(line.get("provenance", [])),
                "createdAt": line.get("createdAt", ""),
            }
        else:
            cur = merged[nid]
            for a in line.get("aliases", []):
                sa = str(a).strip()
                if sa and sa not in cur["aliases"]:
                    cur["aliases"].append(sa)
            seen_p = {(p.get("chatId", ""), p.get("messageId", "")) for p in cur["provenance"]}
            for p in line.get("provenance", []):
                key = (p.get("chatId", ""), p.get("messageId", ""))
                if key not in seen_p:
                    seen_p.add(key)
                    cur["provenance"].append(p)
    return merged


def fold_chains(chain_lines: list[dict[str, Any]]) -> dict[str, dict[str, Any]]:
    """Merge append-only chain lines by arg_ id."""
    merged: dict[str, dict[str, Any]] = {}
    for line in chain_lines:
        cid = line.get("id")
        if not isinstance(cid, str) or not cid:
            continue
        if cid not in merged:
            merged[cid] = {
                "id": cid,
                "premises": list(line.get("premises", [])),
                "conclusion": str(line.get("conclusion", "")),
                "provenance": list(line.get("provenance", [])),
                "createdAt": line.get("createdAt", ""),
            }
        else:
            cur = merged[cid]
            seen_p = {(p.get("chatId", ""), p.get("messageId", "")) for p in cur["provenance"]}
            for p in line.get("provenance", []):
                key = (p.get("chatId", ""), p.get("messageId", ""))
                if key not in seen_p:
                    seen_p.add(key)
                    cur["provenance"].append(p)
    return merged


def _transitive_ancestors(
    kept_chains: list[dict[str, Any]],
    start_nodes: set[str],
) -> set[str]:
    by_conc: dict[str, list[set[str]]] = {}
    for ch in kept_chains:
        by_conc.setdefault(ch["conclusion"], []).append(set(ch["premises"]))
    covered = set(start_nodes)
    stack = list(start_nodes)
    while stack:
        nid = stack.pop()
        for prem_set in by_conc.get(nid, ()):
            for p in prem_set:
                if p not in covered:
                    covered.add(p)
                    stack.append(p)
    return covered


def simplify_chains(chains: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], int]:
    """
    Drop provably redundant chains: per conclusion group in (len(premises), createdAt)
    order, drop if a kept chain's premises are a subset OR every premise is covered
    by a kept chain's premises + transitive ancestry.
    """
    if not chains:
        return [], 0

    ordered = sorted(chains, key=lambda c: (len(c.get("premises", [])), str(c.get("createdAt", "")), c["id"]))
    kept: list[dict[str, Any]] = []
    by_conc: dict[str, list[dict[str, Any]]] = {}
    dropped = 0

    for ch in ordered:
        prem_set = set(ch.get("premises", []))
        conc = ch.get("conclusion", "")
        if not prem_set or not conc:
            dropped += 1
            continue

        redundant = False
        for k in by_conc.get(conc, ()):
            k_prem = set(k["premises"])
            if k_prem <= prem_set:
                redundant = True
                break
            anc = _transitive_ancestors(kept, k_prem)
            if prem_set <= anc:
                redundant = True
                break

        if redundant:
            dropped += 1
        else:
            kept.append(ch)
            by_conc.setdefault(conc, []).append(ch)

    return kept, dropped


def merge_findings(
    source_id: str,
    findings: dict[str, Any],
    verdicts: dict[str, Any],
    existing_nodes_list: list[dict[str, Any]],
    existing_chains_list: list[dict[str, Any]],
    folded_at: str,
) -> dict[str, Any]:
    """
    Deterministic merger (pipeline stage 3): resolves local proposition IDs via
    auditor `links`, builds new/link node lines and deduped chains, then runs
    simplify_chains over the full chain set.
    """
    existing_nodes = fold_nodes(existing_nodes_list)
    existing_chains = fold_chains(existing_chains_list)

    link_map: dict[str, str] = {}
    for link in verdicts.get("links", []):
        if isinstance(link, dict):
            loc = str(link.get("localId", "")).strip()
            target = str(link.get("linkTo", "")).strip()
            if loc and target in existing_nodes:
                link_map[loc] = target

    local_to_global: dict[str, str] = {}
    new_node_lines: list[dict[str, Any]] = []
    added_nodes = 0

    for prop in findings.get("propositions", []):
        if not isinstance(prop, dict):
            continue
        loc_id = str(prop.get("id", "")).strip()
        if not loc_id:
            continue
        name = str(prop.get("name", "")).strip() or loc_id
        statement = str(prop.get("statement", "")).strip() or name
        aliases = [str(a).strip() for a in prop.get("aliases", []) if str(a).strip()]
        msg_id = str(prop.get("messageId", "")).strip()
        prov = [{"chatId": source_id, "messageId": msg_id}]

        if loc_id in link_map:
            gid = link_map[loc_id]
            local_to_global[loc_id] = gid
            link_aliases = list(dict.fromkeys([statement, *aliases]))
            new_node_lines.append({
                "id": gid,
                "name": existing_nodes[gid]["name"],
                "statement": existing_nodes[gid]["statement"],
                "aliases": link_aliases,
                "provenance": prov,
                "createdAt": folded_at,
            })
        elif loc_id in existing_nodes:
            local_to_global[loc_id] = loc_id
        else:
            gid = new_node_id()
            local_to_global[loc_id] = gid
            added_nodes += 1
            node_rec = {
                "id": gid,
                "name": name,
                "statement": statement,
                "aliases": aliases,
                "provenance": prov,
                "createdAt": folded_at,
            }
            new_node_lines.append(node_rec)
            existing_nodes[gid] = fold_nodes([node_rec])[gid]

    def resolve_id(raw_id: str) -> str | None:
        rid = raw_id.strip()
        if rid in local_to_global:
            return local_to_global[rid]
        if rid in existing_nodes:
            return rid
        return None

    chains_by_key = {chain_key(c["premises"], c["conclusion"]): c for c in existing_chains.values()}
    new_chain_lines: list[dict[str, Any]] = []
    added_chains = 0

    for ch in findings.get("chains", []):
        if not isinstance(ch, dict):
            continue
        raw_prems = ch.get("premises", [])
        raw_conc = str(ch.get("conclusion", ""))
        conc = resolve_id(raw_conc)
        prems = [resolve_id(str(p)) for p in raw_prems]
        if not conc or any(p is None for p in prems) or not prems:
            continue
        clean_prems = list(dict.fromkeys(p for p in prems if p is not None and p != conc))
        if not clean_prems:
            continue
        ck = chain_key(clean_prems, conc)
        prov = [{"chatId": source_id, "messageId": ""}]
        if ck in chains_by_key:
            existing = chains_by_key[ck]
            new_chain_lines.append({
                "id": existing["id"],
                "premises": existing["premises"],
                "conclusion": existing["conclusion"],
                "provenance": prov,
                "createdAt": folded_at,
            })
        else:
            cid = new_chain_id()
            added_chains += 1
            rec = {
                "id": cid,
                "premises": clean_prems,
                "conclusion": conc,
                "provenance": prov,
                "createdAt": folded_at,
            }
            new_chain_lines.append(rec)
            chains_by_key[ck] = rec

    all_nodes = list(fold_nodes(existing_nodes_list + new_node_lines).values())
    all_chains_merged = list(fold_chains(existing_chains_list + new_chain_lines).values())
    simplified_chains, dropped_chains = simplify_chains(all_chains_merged)

    return {
        "nodes": all_nodes,
        "chains": simplified_chains,
        "newNodeLines": new_node_lines,
        "newChainLines": new_chain_lines,
        "stats": {
            "nodes": added_nodes,
            "chains": added_chains,
            "droppedChains": dropped_chains,
        },
    }


def cascade_delete(
    target_id: str,
    nodes: list[dict[str, Any]],
    chains: list[dict[str, Any]],
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Delete a proposition (cascading to referencing chains) or a single arg_ chain."""
    if is_imp_node_id(target_id):
        return nodes, [c for c in chains if c["id"] != target_id]
    kept_nodes = [n for n in nodes if n["id"] != target_id]
    kept_chains = [
        c for c in chains
        if c.get("conclusion") != target_id and target_id not in c.get("premises", [])
    ]
    return kept_nodes, kept_chains


def birth_session_partition(
    nodes: list[dict[str, Any]],
    source_titles: dict[str, str],
) -> list[dict[str, Any]]:
    """Group propositions by their earliest provenance chatId."""
    groups: dict[str, list[str]] = {}
    for n in nodes:
        prov = n.get("provenance", [])
        if not prov:
            continue
        birth_id = str(prov[0].get("chatId", ""))
        if not birth_id:
            continue
        groups.setdefault(birth_id, []).append(n["id"])

    clusters: list[dict[str, Any]] = []
    for cid, members in groups.items():
        if len(members) >= 1:
            clusters.append({
                "id": cid,
                "label": source_titles.get(cid, cid),
                "members": members,
            })
    return clusters


def derive_view(
    nodes_list: list[dict[str, Any]],
    chains_list: list[dict[str, Any]],
    source_titles: dict[str, str],
) -> dict[str, Any]:
    """
    Build the derived canvas view from stored nodes + chains:
    - Single-premise chain P -> C emits a direct arrowed edge.
    - Multi-premise chain [P1, P2...] -> C emits an invisible `arg_` implication
      node with headless edges P_i -> arg_ and one arrowed edge arg_ -> C.
    """
    nodes_by_id = {n["id"]: n for n in nodes_list}
    canvas_nodes: list[dict[str, Any]] = [
        {"id": n["id"], "label": n["name"], "isImp": False, "node": n}
        for n in nodes_list
    ]
    edges: list[dict[str, Any]] = []
    imp_links: list[dict[str, Any]] = []
    logical_edges: list[dict[str, str]] = []
    valid_chains: list[dict[str, Any]] = []

    for ch in chains_list:
        prems = [p for p in ch.get("premises", []) if p in nodes_by_id]
        conc = ch.get("conclusion", "")
        if not prems or conc not in nodes_by_id or len(prems) != len(ch.get("premises", [])):
            continue
        valid_chains.append(ch)
        for p in prems:
            logical_edges.append({"from": p, "to": conc})
        if len(prems) == 1:
            edges.append({"from": prems[0], "to": conc, "arrow": True, "chainId": ch["id"]})
        else:
            imp_id = ch["id"]
            canvas_nodes.append({"id": imp_id, "label": "⟹", "isImp": True, "chain": ch})
            imp_links.append({"id": imp_id, "premises": prems, "conclusion": conc})
            for p in prems:
                edges.append({"from": p, "to": imp_id, "arrow": False, "chainId": ch["id"]})
            edges.append({"from": imp_id, "to": conc, "arrow": True, "chainId": ch["id"]})

    clusters = birth_session_partition(nodes_list, source_titles)
    return {
        "nodes": canvas_nodes,
        "edges": edges,
        "logicalEdges": logical_edges,
        "impLinks": imp_links,
        "clusters": clusters,
        "chains": valid_chains,
    }
