# Stitch to React Components Skill

## Source

Adapted locally from `google-labs-code/stitch-skills` (`plugins/stitch-build/skills/react-components`) for LearnHarness isolated workspace use.

## Example Prompt

```text
Convert my Landing Page screen in my Stitch Project to a React component system.
```

## Skill Structure

This repository follows the **Agent Skills** open standard. Each skill is self-contained with its own logic, validation scripts, and design tokens.

```text
stitch-react-components/
├── SKILL.md           — Core instructions & workflow
├── package.json       — Validator dependencies
├── scripts/           — Networking & AST validation
├── resources/         — Style guides & API references
└── examples/          — Gold-standard code samples
```

## How it Works

When activated, the agent follows a high-fidelity engineering pipeline:

1. **Retrieval**: Uses the Stitch MCP `file_get` / `download_file` tool (with an authenticated `scripts/fetch-stitch.sh` fallback) to fetch screen HTML and full-resolution screenshots.
2. **Mapping**: Cross-references Stitch metadata with the local `style-guide.json` to ensure token consistency.
3. **Generation**: Scaffolds components using a strict Atomic Design pattern.
4. **Validation**: Runs an automated AST check using `@swc/core` to prevent hardcoded hex values or missing interfaces.
5. **Audit**: Performs a final self-correction check against the architecture checklist.
