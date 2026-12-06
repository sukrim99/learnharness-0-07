"""PDF selectable-text extraction, batch folder collection, and Obsidian Markdown graph export."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
import re
from typing import Any

MAX_EXTRACT_BYTES = 25 * 1024 * 1024  # 25 MiB (matches v0.4.1+ / v0.7.0 cap)

TEXT_EXTENSIONS = {".md", ".markdown", ".txt", ".org", ".rst", ".tex", ".adoc"}
PDF_EXTENSIONS = {".pdf"}
SUPPORTED_EXTENSIONS = TEXT_EXTENSIONS | PDF_EXTENSIONS

IGNORED_DIRS = {
    ".obsidian",
    ".git",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".next",
    ".codegraph",
    "dist",
    "build",
}


def extract_text_from_pdf(path: Path, max_pages: int = 120) -> tuple[str, int]:
    """Extract selectable text from a PDF file via pypdf. Returns (text, page_count)."""
    try:
        import pypdf
    except ImportError as exc:
        raise RuntimeError(
            "PDF extraction requires `pypdf` (`pip install pypdf`)."
        ) from exc

    reader = pypdf.PdfReader(str(path))
    total_pages = len(reader.pages)
    parts: list[str] = []
    for idx, page in enumerate(reader.pages[:max_pages], start=1):
        txt = (page.extract_text() or "").strip()
        if txt:
            parts.append(f"## Page {idx}\n{txt}")
    return "\n\n".join(parts).strip(), total_pages


def extract_text_from_file(path: Path) -> dict[str, Any]:
    """Read a supported text or PDF file up to 25 MiB and return normalized metadata + text."""
    p = Path(path).resolve()
    if not p.is_file():
        raise FileNotFoundError(f"File not found: {p}")
    size = p.stat().st_size
    if size > MAX_EXTRACT_BYTES:
        raise ValueError(f"File exceeds 25 MiB limit ({size} bytes): {p.name}")

    ext = p.suffix.lower()
    if ext in PDF_EXTENSIONS:
        text, pages = extract_text_from_pdf(p)
        return {
            "path": str(p),
            "name": p.name,
            "kind": "pdf",
            "pages": pages,
            "text": text,
        }
    if ext in TEXT_EXTENSIONS:
        text = p.read_text(encoding="utf-8", errors="replace").strip()
        return {
            "path": str(p),
            "name": p.name,
            "kind": "text",
            "pages": 1,
            "text": text,
        }
    raise ValueError(f"Unsupported file type: {ext or '(none)'}")


def collect_extractable_files(root_path: Path, max_files: int = 60) -> list[Path]:
    """Collect extractable text/PDF files while skipping dot-dirs (.obsidian, .git, etc.)."""
    root = Path(root_path).resolve()
    if root.is_file():
        return [root] if root.suffix.lower() in SUPPORTED_EXTENSIONS else []
    if not root.is_dir():
        return []

    found: list[Path] = []
    for item in sorted(root.rglob("*")):
        if len(found) >= max_files:
            break
        rel_parts = item.relative_to(root).parts
        if any(part.startswith(".") or part in IGNORED_DIRS for part in rel_parts[:-1]):
            continue
        if item.name.startswith("."):
            continue
        if item.is_file() and item.suffix.lower() in SUPPORTED_EXTENSIONS:
            if item.stat().st_size <= MAX_EXTRACT_BYTES:
                found.append(item)
    return found


def _safe_slug(name: str) -> str:
    cleaned = re.sub(r'[<>:"/\\|?*]+', "", name).strip()
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned[:80] or "Untitled Concept"


def export_graph_to_markdown(
    nodes: list[dict[str, Any]],
    chains: list[dict[str, Any]],
    source_titles: dict[str, str] | None = None,
) -> dict[str, Any]:
    """
    Build Obsidian-ready Markdown content (both combined MOC + per-node note map)
    using [[wikilinks]] for premises and conclusions.
    """
    titles = source_titles or {}
    by_id: dict[str, dict[str, Any]] = {str(n.get("id")): n for n in nodes if n.get("id")}
    slug_by_id: dict[str, str] = {nid: _safe_slug(str(n.get("name") or nid)) for nid, n in by_id.items()}

    incoming: dict[str, list[list[str]]] = {nid: [] for nid in by_id}
    outgoing: dict[str, list[str]] = {nid: [] for nid in by_id}

    for ch in chains:
        conc = str(ch.get("conclusion") or "")
        prems = [str(p) for p in (ch.get("premises") or []) if str(p) in by_id]
        if conc in by_id and prems:
            incoming[conc].append(prems)
            for p in prems:
                if conc not in outgoing[p]:
                    outgoing[p].append(conc)

    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    files: dict[str, str] = {}
    clusters: dict[str, list[str]] = {}

    for nid, node in by_id.items():
        slug = slug_by_id[nid]
        prov = node.get("provenance") or []
        chat_id = str(prov[0].get("chatId") or "") if prov and isinstance(prov[0], dict) else ""
        cluster = titles.get(chat_id) or "General"
        clusters.setdefault(cluster, []).append(slug)

        lines = [
            "---",
            f"id: {nid}",
            f'cluster: "{cluster.replace(chr(34), chr(39))}"',
            f"exported: {now_iso}",
            "tags: [learnharness, knowledge-graph]",
            "---",
            "",
            f"# {node.get('name', slug)}",
            "",
            str(node.get("statement") or "").strip(),
            "",
        ]
        if incoming[nid]:
            lines.append("## Derived From (Premises)")
            for prem_group in incoming[nid]:
                links = " + ".join(f"[[{slug_by_id[p]}]]" for p in prem_group)
                lines.append(f"- {links}")
            lines.append("")
        if outgoing[nid]:
            lines.append("## Leads To (Conclusions)")
            for c_id in outgoing[nid]:
                lines.append(f"- [[{slug_by_id[c_id]}]]")
            lines.append("")
        files[f"{slug}.md"] = "\n".join(lines).strip() + "\n"

    moc_lines = [
        "---",
        f"exported: {now_iso}",
        f"nodes: {len(by_id)}",
        f"chains: {len(chains)}",
        "tags: [learnharness, moc]",
        "---",
        "",
        "# LearnHarness Knowledge Graph (MOC)",
        "",
    ]
    for cluster_name, slugs in sorted(clusters.items()):
        moc_lines.append(f"## {cluster_name}")
        for s in sorted(set(slugs)):
            moc_lines.append(f"- [[{s}]]")
        moc_lines.append("")

    moc_md = "\n".join(moc_lines).strip() + "\n"
    files["_MOC_LearnHarness.md"] = moc_md
    return {
        "moc": moc_md,
        "files": files,
        "nodeCount": len(by_id),
        "chainCount": len(chains),
    }
