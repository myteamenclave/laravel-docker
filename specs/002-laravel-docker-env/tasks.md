---
description: "Task list for Reusable Laravel Docker Development Environment"
---

# Tasks: Reusable Laravel Docker Development Environment

**Input**: Design documents from `specs/002-laravel-docker-env/`

**Prerequisites**: [plan.md](plan.md) · [spec.md](spec.md) · [research.md](research.md) · [quickstart.md](quickstart.md)

**Tests**: Not requested — validation is manual per [quickstart.md](quickstart.md) scenarios.

**Organization**: Tasks are grouped by user story to enable independent implementation and testing.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: User story this task belongs to (US1–US6)
- Exact file paths included in every description

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Create the directory scaffolding that all subsequent tasks write into.

- [x] T001 Create `docker/nginx/` and `docker/php/` subdirectories at repository root

**Checkpoint**: Directory structure exists — foundational files can now be written in parallel.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Docker build context files that MUST exist before `docker-compose.yml` can reference them. All three tasks operate on different files and can run in parallel.

**⚠️ CRITICAL**: No user story implementation can begin until T002, T003, and T004 are complete.

- [x] T002 [P] Write `docker/php/Dockerfile` — base `php:8.2-fpm`; install system packages (`libpng-dev libzip-dev libxml2-dev curl unzip git`); install PHP extensions via `docker-php-ext-install` (`pdo_mysql mbstring xml dom ctype tokenizer curl zip bcmath gd opcache`) and PECL `redis`; install Composer 2 via official installer; set `WORKDIR /var/www/html`
- [x] T003 [P] Write `docker/php/local.ini` — PHP dev overrides: `opcache.enable=0`, `display_errors=1`, `error_reporting=E_ALL`, `log_errors=1`
- [x] T004 [P] Write `docker/nginx/default.conf` — Laravel Nginx vhost: `listen 80`, `root /var/www/html/public`, `index index.php`, `try_files $uri $uri/ /index.php?$query_string`, `fastcgi_pass app:9000` with `fastcgi_params` + `SCRIPT_FILENAME`, `deny all` for dot-file locations

**Checkpoint**: Foundation complete — T005 can now reference these files.

---

## Phase 3: User Story 1 — Instant Environment Bootstrap (Priority: P1) 🎯 MVP

**Goal**: `docker compose up -d` starts all four core services and the Laravel application is reachable in a browser.

**Independent Test**: Run `docker compose up -d` on a machine with Docker only. Run `docker compose ps` — all four services (`web`, `app`, `db`, `redis`) must show status `Up`. Open `http://localhost` in a browser — the Laravel welcome page (or application) must load. Run `docker compose exec app php artisan about` — must exit 0 and report database connection: **connected**.

- [x] T005 [US1] Write `docker-compose.yml` — Compose format `3.8`; define services `web` (`nginx:alpine`, mounts `docker/nginx/default.conf:/etc/nginx/conf.d/default.conf`, depends on `app`, port `${APP_PORT:-80}:80`), `app` (build `docker/php`, bind mount `./:/var/www/html`, mounts `docker/php/local.ini:/usr/local/etc/php/conf.d/local.ini`, environment vars for Laravel DB/cache from `.env`), `db` (`mysql:8.0`, named volume `db_data:/var/lib/mysql`, env `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`, port `${DB_PORT:-3306}:3306`), `redis` (`redis:alpine`, port `${REDIS_PORT:-6379}:6379`); define named volume `db_data`; define shared network `laravel`
- [x] T006 [P] [US1] Write `.gitignore` — ignore `.env`, `vendor/`, `node_modules/`, `storage/logs/*.log`, `/public/hot`, `/public/build`, `.DS_Store`, `Thumbs.db`, `*.swp`

**Checkpoint**: US1 complete — single command starts all services; application is reachable.

---

## Phase 4: User Story 2 — Per-project Configuration via .env (Priority: P1)

**Goal**: All project-specific settings (ports, credentials, app name) are driven entirely by `.env` — no other file requires editing per project.

**Independent Test**: Edit `APP_PORT` to `8080` and `MYSQL_DATABASE` to `myapp` in `.env`, run `docker compose down && docker compose up -d`. Verify app is reachable at `http://localhost:8080` and `docker compose exec app php artisan tinker --execute="echo DB::connection()->getDatabaseName();"` prints `myapp`. Confirm `docker-compose.yml` and `docker/` files are unmodified (`git diff` shows no changes).

- [x] T007 [US2] Write `.env.example` — document all variable groups with inline comments and safe defaults: `COMPOSE_PROJECT_NAME` (project-slug, used for volume/network naming), Docker ports (`APP_PORT=80`, `DB_PORT=3306`, `REDIS_PORT=6379`, `VITE_PORT=5173`, `MAIL_UI_PORT=8025`), MySQL init (`MYSQL_DATABASE=laravel`, `MYSQL_USER=laravel`, `MYSQL_PASSWORD=secret`, `MYSQL_ROOT_PASSWORD=secret`), Laravel app (`APP_NAME=Laravel`, `APP_ENV=local`, `APP_KEY=`, `APP_DEBUG=true`, `APP_URL=http://localhost`), Laravel DB (`DB_CONNECTION=mysql`, `DB_HOST=db`, `DB_PORT=3306`, `DB_DATABASE=laravel`, `DB_USERNAME=laravel`, `DB_PASSWORD=secret`), Laravel cache (`CACHE_DRIVER=redis`, `SESSION_DRIVER=redis`, `QUEUE_CONNECTION=redis`, `REDIS_HOST=redis`, `REDIS_PORT=6379`), Laravel mail (`MAIL_MAILER=smtp`, `MAIL_HOST=mailpit`, `MAIL_PORT=1025`, `MAIL_FROM_ADDRESS=hello@example.com`)

**Checkpoint**: US2 complete — developer copies `.env.example` to `.env`, edits values, and all services pick up the new configuration.

---

## Phase 5: User Story 3 — Persistent Database Storage (Priority: P1)

**Goal**: MySQL data survives `docker compose down` / `docker compose up -d` cycles. Developer can also wipe data intentionally via `docker compose down -v`.

**Independent Test**: Run quickstart.md Scenario 3 — insert a row, run `docker compose down`, run `docker compose up -d`, verify row still exists. Then run `docker compose down -v` and verify a fresh migration produces an empty table.

- [x] T008 [US3] Amend `docker-compose.yml` — add `depends_on` with health-check condition to the `app` service: `db: condition: service_healthy`; add `healthcheck` block to `db` service (`test: ["CMD", "mysqladmin", "ping", "-h", "localhost", "-u", "root", "-p${MYSQL_ROOT_PASSWORD}"]`, `interval: 10s`, `timeout: 5s`, `retries: 5`, `start_period: 30s`) to ensure `app` waits for MySQL to be ready before starting

**Checkpoint**: US3 complete — data persists across restarts; health check prevents premature connection errors on cold boot.

---

## Phase 6: User Story 4 — Live Code Editing During Development (Priority: P2)

**Goal**: PHP source edits appear on next browser refresh (no container restart); Vite HMR delivers frontend asset changes automatically.

**Independent Test**: With environment running, add a test route to `routes/web.php`, refresh browser — change is visible without any docker command. Separately, run `docker compose --profile frontend up -d`, run `npm run dev` inside node container, edit a CSS file — change appears in browser automatically.

- [x] T009 [US4] Amend `docker-compose.yml` — add `node` service: image `node:20-alpine`, `profiles: [frontend]`, working_dir `/var/www/html`, volumes `./:/var/www/html`, command `npm run dev`, port `${VITE_PORT:-5173}:5173`, `depends_on: [app]`; add `environment` entry `VITE_APP_URL: http://localhost` to the `node` service
- [x] T010 [P] [US4] Create `docker/node/vite.config.stub.js` — Vite HMR stub for Docker: export a `server` block with `host: '0.0.0.0'` and `hmr: { protocol: 'ws', host: 'localhost', port: 5173 }` with a comment explaining it must be merged into the project's `vite.config.js`

**Checkpoint**: US4 complete — PHP files hot-reload via bind mount; Vite HMR works with the frontend profile.

---

## Phase 7: User Story 5 — Reuse and Extension for Future Projects (Priority: P2)

**Goal**: The environment can be copied into a new Laravel project and started by editing only `.env`. Optional services can be added without affecting existing copies.

**Independent Test**: Run quickstart.md Scenario 6 — copy environment files to a second project, set a unique `COMPOSE_PROJECT_NAME` and port, start it, verify it runs independently. Run Scenario 7 — start mailpit via `--profile mail`, verify inbox UI, verify stopping it leaves core services unaffected.

- [x] T011 [US5] Amend `docker-compose.yml` — add `mailpit` service: image `axllent/mailpit`, `profiles: [mail]`, ports `1025:1025` (SMTP) and `${MAIL_UI_PORT:-8025}:8025` (web UI), restart `unless-stopped`; add a comment block above the `node` and `mailpit` services explaining the profile system and how to add new optional services following the same pattern

**Checkpoint**: US5 complete — base environment copies cleanly; optional services are safely opt-in via `--profile`.

---

## Phase 8: User Story 6 — Guided Setup via README (Priority: P3)

**Goal**: A developer unfamiliar with this environment reads the README and reaches a running application without outside help.

**Independent Test**: Run quickstart.md Scenario 8 — give a developer only the repository and `README.md`; they must reach a running application by following the documented steps alone.

- [x] T012 [US6] Write `README.md` — include the following sections: **Prerequisites** (Docker Desktop version, container runtime), **Quick Start** (copy .env.example, single startup command, first-run commands: composer install, key:generate, migrate), **Services** table (service name, role, default port), **Common Commands** (stop, wipe database, run artisan, open shell, view logs, rebuild image), **Frontend Hot-Reload** (enable frontend profile, install npm deps, run dev server), **Mail Testing** (enable mail profile, Mailpit web UI URL), **Adapting for a New Project** (which files to copy, which values to change in `.env`, `COMPOSE_PROJECT_NAME` guidance), **Adding New Services** (profile pattern example), **Troubleshooting** (port conflicts, permission errors, volume collision)

**Checkpoint**: US6 complete — README covers all setup paths and common developer workflows.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Validate the full implementation against all quickstart scenarios and clean up.

- [x] T013 Run all eight quickstart.md validation scenarios and mark each as pass/fail; fix any failing items before marking T013 complete

---

## Dependencies & Execution Order

### Phase Dependencies

```
Phase 1 (T001)
    └─→ Phase 2 (T002 ∥ T003 ∥ T004)
            └─→ Phase 3 (T005, T006∥T005)
                    └─→ Phase 4 (T007)
                            └─→ Phase 5 (T008)
                                    └─→ Phase 6 (T009, T010∥T009)
                                            └─→ Phase 7 (T011)
                                                    └─→ Phase 8 (T012)
                                                            └─→ Phase 9 (T013)
```

### docker-compose.yml Amendment Order (single file — must be sequential)

`T005` → `T008` → `T009` → `T011`

### User Story Dependencies

| Story | Depends on | Can start after |
|-------|-----------|-----------------|
| US1 (T005–T006) | Foundational (T002–T004) | Phase 2 complete |
| US2 (T007) | US1 (T005) | T005 complete |
| US3 (T008) | US1 (T005) | T005 complete |
| US4 (T009–T010) | US3 (T008) | T008 complete |
| US5 (T011) | US4 (T009) | T009 complete |
| US6 (T012) | All prior stories | T011 complete |
| Polish (T013) | US6 (T012) | T012 complete |

### Parallel Opportunities per Phase

**Phase 2** — all three tasks are fully parallel (different files, no cross-dependencies):
```
T002 docker/php/Dockerfile
T003 docker/php/local.ini        ← run together
T004 docker/nginx/default.conf
```

**Phase 3** — T006 can run in parallel with T005 (different files):
```
T005 docker-compose.yml  ∥  T006 .gitignore
```

**Phase 6** — T010 can run in parallel with T009 (different files):
```
T009 docker-compose.yml (node service)  ∥  T010 docker/node/vite.config.stub.js
```

---

## Implementation Strategy

**MVP scope** (US1 only): Complete Phases 1–3 (T001–T006). At this point the environment starts with a single command and is fully usable for backend development.

**Full P1 scope**: Complete Phases 1–5 (T001–T008). Adds configuration isolation and reliable MySQL startup, making the environment safe to use across projects.

**Full delivery**: All 13 tasks (T001–T013). Includes hot-reload, optional services, README, and validation.

**Suggested delivery order for a single developer**:
1. T001 (seconds)
2. T002 + T003 + T004 in parallel (10–15 min)
3. T005 + T006 in parallel (20–30 min) — first runnable MVP
4. T007 (10 min)
5. T008 (5 min) — P1 complete
6. T009 + T010 in parallel (15 min)
7. T011 (5 min) — P2 complete
8. T012 (20–30 min)
9. T013 (15–20 min validation) — full delivery

---

## Phase 10: Convergence

- [x] T014 Fix frontend first-time setup: replace `docker compose exec node npm install` in `README.md` (Frontend Hot-Reload step 3) with `docker compose run --rm node npm install`, because the `node` service exits immediately when `node_modules/` is absent (making `exec` unavailable) — alternatively update `docker-compose.yml` node service `command` to `sh -c "npm install && npm run dev"` per FR-007, US4/AC2 (partial)
- [x] T015 Review and resolve `laravel/` subdirectory at repository root — not present in `plan.md` project structure or spec; if retained, extend `.gitignore` with `laravel/vendor/` and `laravel/node_modules/` entries; if not needed, remove it per plan: project structure (unrequested)
