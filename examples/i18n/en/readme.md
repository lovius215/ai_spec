# System Analysis Specification Workspace

This workspace is managed with `@loviusc/sa-spec`. Full workflow instructions and rule sets are served dynamically via the `sa-spec` CLI (no `skills/` or `rules/` folders are stored in this repository).

- `AGENTS.md`: AI assistant entrypoint and non-negotiable engineering guardrails.
- `project/system-spec.md`: System overview, locked language, and spec version.
- `project/index.md`: Requirement index (rebuilt deterministically with `sa-spec reindex`).
- `project/REQ-xxx-<name>/`: Confirmed requirement packages (`srs.md`, `uml/`, `openapi.yaml`, `db-schema.md`, `handoff.md`, `history.md`).

## Common Commands

- `sa-spec instructions <init|propose|analyze|commit|deprecate|restore|pdf|map>`: Load live workspace context and stage instructions
- `sa-spec rules [name|all]`: Read built-in analysis rule documents
- `sa-spec templates [name] [--lang <code>]`: Read built-in specification and UML templates
- `sa-spec check`: Validate workspace structure, spec version, requirement completeness, and duplicate IDs
- `sa-spec map [--focus <target>] [--puml] [--html]`: Inspect cross-requirement dependency & 1-hop/2-hop risk map
- `sa-spec pdf <REQ-001|file.md>`: Export specification PDF
