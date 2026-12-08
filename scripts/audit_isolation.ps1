<#
.SYNOPSIS
    Audit LearnHarness strict repository isolation and Antigravity/agentskills.io compliance.
.DESCRIPTION
    Checks .git, .geminiignore, all 6 rules, 18 skills, 9 agents, JSON configs under .agents/,
    zero legacy parent-agent references, and runs `agy plugin validate --strict`.
#>
[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

function Resolve-LhPython {
    param([Parameter(Mandatory = $true)][string]$Root)
    $venvPy = Join-Path $Root "app\.venv\Scripts\python.exe"
    if (Test-Path $venvPy) {
        return $venvPy
    }
    $fallbackPy = "C:\Users\darma\.local\bin\python.exe"
    if (Test-Path $fallbackPy) {
        return $fallbackPy
    }
    throw "Python interpreter not found at '$venvPy' or '$fallbackPy'."
}

$Py = Resolve-LhPython -Root $RepoRoot

$AuditScript = @'
import json
from pathlib import Path
import re
import sys

repo_root = Path(sys.argv[1]).resolve()
agents_dir = repo_root / ".agents"
errors: list[str] = []

if not (repo_root / ".git").is_dir():
    errors.append("Missing .git directory at repo root.")
if not (repo_root / ".geminiignore").is_file():
    errors.append("Missing .geminiignore file at repo root.")

def parse_frontmatter(text: str) -> tuple[dict[str, object] | None, str]:
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return None, text
    end_idx = None
    for i in range(1, len(lines)):
        if lines[i].strip() == "---":
            end_idx = i
            break
    if end_idx is None:
        return None, text
    fm_lines = lines[1:end_idx]
    body = "\n".join(lines[end_idx + 1:])
    data: dict[str, object] = {}
    i = 0

    def unquote(s: str) -> object:
        s = s.strip()
        if (s.startswith('"') and s.endswith('"')) or (s.startswith("'") and s.endswith("'")):
            return s[1:-1]
        if s == "true":
            return True
        if s == "false":
            return False
        if s.startswith("[") and s.endswith("]"):
            inner = s[1:-1].strip()
            if not inner:
                return []
            return [str(unquote(part.strip())) for part in inner.split(",") if part.strip()]
        return s

    while i < len(fm_lines):
        raw = fm_lines[i]
        if not raw.strip() or raw.lstrip().startswith("#"):
            i += 1
            continue
        if ":" not in raw:
            i += 1
            continue
        key, val_part = raw.split(":", 1)
        key = key.strip()
        val_str = val_part.strip()
        if val_str == "" or val_str in ("|", ">"):
            # Nested dict or list
            if val_str in ("|", ">"):
                block_lines: list[str] = []
                i += 1
                while i < len(fm_lines) and (fm_lines[i].startswith(" ") or fm_lines[i].startswith("\t") or fm_lines[i].strip() == ""):
                    block_lines.append(fm_lines[i].strip())
                    i += 1
                data[key] = " ".join(x for x in block_lines if x)
                continue
            nested_dict: dict[str, object] = {}
            nested_list: list[object] = []
            i += 1
            while i < len(fm_lines) and (fm_lines[i].startswith(" ") or fm_lines[i].startswith("\t")):
                sub = fm_lines[i].strip()
                if sub.startswith("- "):
                    nested_list.append(unquote(sub[2:]))
                elif ":" in sub:
                    sk, sv = sub.split(":", 1)
                    nested_dict[sk.strip()] = unquote(sv.strip())
                i += 1
            data[key] = nested_list if nested_list and not nested_dict else nested_dict
            continue
        data[key] = unquote(val_str)
        i += 1
    return data, body

# 1. Rules (6 expected)
expected_rules = [
    "00-isolation-and-boundaries.md",
    "01-python-backend.md",
    "02-react-frontend.md",
    "03-mechanics-and-pedagogy.md",
    "04-verification-and-git.md",
    "05-learning-and-pedagogy-quality.md",
]
valid_triggers = {"always_on", "glob", "model_decision", "manual"}
for rname in expected_rules:
    rpath = agents_dir / "rules" / rname
    if not rpath.is_file():
        errors.append(f"Missing expected rule: {rpath}")
        continue
    fm, _ = parse_frontmatter(rpath.read_text(encoding="utf-8"))
    if fm is None:
        errors.append(f"Rule {rname} missing YAML frontmatter.")
        continue
    trig = fm.get("trigger")
    if trig not in valid_triggers:
        errors.append(f"Rule {rname} invalid trigger {trig!r}.")
    if trig == "glob":
        globs = fm.get("globs")
        if not isinstance(globs, str) or not globs.strip():
            errors.append(f"Rule {rname} with trigger=glob must define non-empty string 'globs'.")

# 2. Skills (18 expected)
expected_skills = [
    "react-best-practices",
    "web-design-guidelines",
    "systematic-debugging",
    "verification-before-completion",
    "exam-prep-active-recall",
    "lh-dev-bootstrap",
    "lh-patch-cycle",
    "lh-agy-token-tuning",
    "lh-ui-verify",
    "lh-build-release",
    "lh-maintenance-audit",
    "lh-docs-sync",
    "lh-pedagogy-prompt-lab",
    "lh-learner-profile-engine",
    "lh-kg-pdf-obsidian",
    "lh-practice-fsrs-tuning",
    "lh-codebase-study-mode",
    "lh-session-replay-audit",
]
skill_name_re = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
link_re = re.compile(r"\]\(([^)]+)\)")

def check_skill_file(sname: str, spath: Path, expected_origins: set[str] | None = None) -> None:
    if not spath.is_file():
        errors.append(f"Missing expected skill: {spath}")
        return
    raw_text = spath.read_text(encoding="utf-8")
    if len(raw_text.splitlines()) > 500:
        errors.append(f"Skill {sname} exceeds 500 lines.")
    fm, body = parse_frontmatter(raw_text)
    if fm is None:
        errors.append(f"Skill {sname} missing YAML frontmatter.")
        return
    if fm.get("name") != sname or not skill_name_re.match(sname) or len(sname) > 64:
        errors.append(f"Skill {sname} invalid name {fm.get('name')!r}.")
    desc = fm.get("description")
    if not isinstance(desc, str) or not desc.strip() or len(desc) > 1024 or "<" in desc or ">" in desc:
        errors.append(f"Skill {sname} invalid description.")
    if expected_origins is not None:
        meta = fm.get("metadata")
        origin = meta.get("origin") if isinstance(meta, dict) else None
        if origin not in expected_origins:
            errors.append(f"Skill {sname} metadata.origin must be in {sorted(expected_origins)}, got {origin!r}.")
    if not any(line.lstrip().startswith("## ") for line in body.splitlines()):
        errors.append(f"Skill {sname} must contain at least one '## ' section heading.")
    for m in link_re.finditer(body):
        target = m.group(1).strip()
        if target.startswith("file:///") or ".." in Path(target.split("#", 1)[0]).parts:
            errors.append(f"Skill {sname} contains unsafe markdown link {target!r}.")

for sname in expected_skills:
    check_skill_file(sname, agents_dir / "skills" / sname / "SKILL.md", {"adapted", "custom"})

runtime_skills_dir = repo_root / "app" / "runtime_agents" / ".agents" / "skills"
for rt_name in ("lh-rt-diagnostic-probing", "lh-rt-socratic-teaching", "lh-rt-active-recall-coach", "lh-rt-kg-extraction"):
    check_skill_file(rt_name, runtime_skills_dir / rt_name / "SKILL.md", {"adapted", "custom"})

# 3. Agents (9 expected)
expected_agents = [
    "lh-orchestrator.md",
    "lh-backend-engine.md",
    "lh-frontend-ui.md",
    "lh-qa-verifier.md",
    "lh-release-maintainer.md",
    "lh-pedagogy-architect.md",
    "lh-knowledge-curator.md",
    "lh-assessment-coach.md",
    "lh-learning-evaluator.md",
]
required_agent_headings = [
    "## Role & Mission",
    "## Strict Boundaries",
    "## Operating Protocol",
    "## Handoff Contract",
    "## Done-Bar",
]
existing_skill_dirs = {p.name for p in (agents_dir / "skills").iterdir() if p.is_dir()} if (agents_dir / "skills").is_dir() else set()
for aname in expected_agents:
    apath = agents_dir / "agents" / aname
    if not apath.is_file():
        errors.append(f"Missing expected agent: {apath}")
        continue
    fm, body = parse_frontmatter(apath.read_text(encoding="utf-8"))
    if fm is None:
        errors.append(f"Agent {aname} missing YAML frontmatter.")
        continue
    if fm.get("inheritCustomizations") is not False:
        errors.append(f"Agent {aname} must set inheritCustomizations: false.")
    if fm.get("inheritMcp") is not False:
        errors.append(f"Agent {aname} must set inheritMcp: false.")
    if fm.get("mainAgent") is not True:
        errors.append(f"Agent {aname} must set mainAgent: true.")
    if fm.get("subagent") is not True:
        errors.append(f"Agent {aname} must set subagent: true.")
    tools = fm.get("tools")
    if not isinstance(tools, list) or not tools:
        errors.append(f"Agent {aname} must define a non-empty tools list.")
    skills = fm.get("skills", [])
    if isinstance(skills, list):
        for ref_skill in skills:
            if ref_skill not in existing_skill_dirs:
                errors.append(f"Agent {aname} references unknown skill {ref_skill!r}.")
    plugins = fm.get("plugins", [])
    existing_plugin_dirs = {p.name for p in (agents_dir / "plugins").iterdir() if p.is_dir()} if (agents_dir / "plugins").is_dir() else set()
    if isinstance(plugins, list):
        for ref_plugin in plugins:
            if ref_plugin not in existing_plugin_dirs:
                errors.append(f"Agent {aname} references unknown local plugin {ref_plugin!r}.")
    for heading in required_agent_headings:
        if heading not in body:
            errors.append(f"Agent {aname} missing heading '{heading}'.")

# 4. JSON files under .agents/, discovery exclusion manifests & mcp_config.json isolation
for mname in ("plugins.json", "skills.json", "agents.json"):
    mpath = agents_dir / mname
    if not mpath.is_file():
        errors.append(f"Missing discovery exclusion manifest: .agents/{mname}")

for jpath in agents_dir.rglob("*.json"):
    try:
        json.loads(jpath.read_text(encoding="utf-8"))
    except Exception as exc:
        errors.append(f"Invalid JSON in {jpath.relative_to(repo_root)}: {exc}")

mcp_path = agents_dir / "mcp_config.json"
if not mcp_path.is_file():
    errors.append("Missing .agents/mcp_config.json.")
else:
    mcp_raw = mcp_path.read_text(encoding="utf-8")
    for banned in ("ai-memory", "claude-mem"):
        if banned in mcp_raw.lower():
            errors.append(f"Forbidden memory MCP reference '{banned}' found in .agents/mcp_config.json.")
    try:
        mcp_obj = json.loads(mcp_raw)
        servers = mcp_obj.get("mcpServers", {})
        if not isinstance(servers, dict) or not servers:
            errors.append(".agents/mcp_config.json missing non-empty mcpServers.")
        else:
            for sname in servers:
                if not str(sname).startswith("lh-"):
                    errors.append(f"MCP server '{sname}' must start with 'lh-'.")
    except Exception as exc:
        errors.append(f"Failed parsing mcp_config.json: {exc}")

# 5. Zero references to forbidden parent-agent path (constructed dynamically)
forbidden_path = ("D:" + "\\CODE-REPO\\" + ".agent").lower()
scan_targets = [repo_root / "GEMINI.md"]
for folder in ("rules", "skills", "agents", "plugins"):
    sub = agents_dir / folder
    if sub.exists():
        scan_targets.extend(p for p in sub.rglob("*") if p.is_file())
scripts_dir = repo_root / "scripts"
if scripts_dir.exists():
    scan_targets.extend(p for p in scripts_dir.rglob("*") if p.is_file())

for target in scan_targets:
    if not target.is_file():
        continue
    try:
        txt = target.read_text(encoding="utf-8", errors="ignore").lower()
    except Exception:
        continue
    if forbidden_path in txt:
        errors.append(f"Forbidden legacy parent-agent path reference found in {target.relative_to(repo_root)}.")

if errors:
    print(f"ISOLATION AUDIT FAILED ({len(errors)} issue(s)):")
    for err in errors:
        print(f"  - {err}")
    sys.exit(1)

print("Python isolation & schema audit PASSED (6 rules, 18 skills, 9 agents, JSON & MCP verified).")
'@

Write-Host "[1/2] Running repository isolation & agentskills.io audit..." -ForegroundColor Cyan
$AuditScript | & $Py - $RepoRoot
if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Host "[2/2] Running agy plugin validate --strict on all 3 local plugins..." -ForegroundColor Cyan
foreach ($pName in @("learnharness-ops", "lh-superpowers", "lh-ponytail")) {
    $PluginDir = Join-Path $RepoRoot ".agents\plugins\$pName"
    agy plugin validate --strict $PluginDir
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }
}

Write-Host "audit_isolation.ps1 PASSED." -ForegroundColor Green
exit 0
