# Copilot Instructions

## Project Overview

This repository is a **reusable Laravel Docker development environment** — a template that developers can clone or copy into any Laravel project to get a fully working local environment (web server, PHP runtime, database, cache) running with a single `docker compose up -d` command.

## Speckit Workflow

This project uses **speckit** (v0.12.5) with the **copilot** integration for spec-driven development.

### Key Commands (run in Copilot Chat)

| Command | Purpose |
|---|---|
| `/speckit.plan` | Generate implementation plan, research, and design artifacts |
| `/speckit.tasks` | Break the plan into a task list (`tasks.md`) |
| `/speckit.implement` | Execute tasks from `tasks.md` |
| `/speckit.checklist` | Generate/validate domain checklists |

### Workflow State

- **Spec**: `specs/001-laravel-docker-env/spec.md` — ✅ Complete (6 user stories, all P1/P2/P3 priorities)
- **Checklist**: `specs/001-laravel-docker-env/checklists/requirements.md` — ✅ All items pass
- **Plan**: Not yet created — run `/speckit.plan` next
- **Tasks**: Not yet created — run `/speckit.tasks` after plan
- **Implementation**: Not started

### Document Locations

```
specs/001-laravel-docker-env/
├── spec.md              # Feature specification (source of truth)
├── checklists/
│   └── requirements.md  # Spec quality checklist (all passed)
├── plan.md              # Created by /speckit.plan
├── research.md          # Created by /speckit.plan
├── data-model.md        # Created by /speckit.plan (if applicable)
├── quickstart.md        # Created by /speckit.plan (if applicable)
└── tasks.md             # Created by /speckit.tasks
```

## Feature Summary

**Goal**: A Docker Compose environment for Laravel that supports:
1. Single-command startup (`docker compose up -d`)
2. Per-project configuration via `.env`
3. Persistent database storage via Docker volumes
4. Hot reload / live code updates during development
5. Easy reuse and extension for future Laravel projects
6. Clear README documentation

**User Stories** (from spec.md):
- **US1** (P1): Instant environment bootstrap — single command brings up all services
- **US2** (P1): Per-project `.env` configuration
- **US3** (P1): Persistent database (Docker volume survives restart)
- **US4** (P2): Live code editing / hot reload
- **US5** (P2): Reuse and extension for new projects
- **US6** (P3): Guided setup via README

## Speckit Configuration

- **Integration**: copilot
- **Script runner**: PowerShell (`ps`)
- **Feature directory**: `specs/001-laravel-docker-env`
- **Workflows**: `.specify/workflows/speckit/workflow.yml`
- **Templates**: `.specify/templates/`
- **Scripts**: `.specify/scripts/powershell/`
