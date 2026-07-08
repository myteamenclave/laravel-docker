# Implementation Plan: Reusable Laravel Docker Development Environment

**Branch**: `002-laravel-docker-env` | **Date**: 2026-07-07 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/002-laravel-docker-env/spec.md`

## Summary

Build a Docker Compose-based local development environment for Laravel that starts with a single `docker compose up -d` command, persists database data in a named Docker volume, loads all project-specific settings from one `.env` file, supports PHP hot-reload via bind mount, supports Vite HMR for frontend assets via an opt-in Node container, and can be reused across projects by copying the environment files and editing only `.env`.

**Core stack** (always on): Nginx (web), PHP 8.2-FPM (app), MySQL 8 (database), Redis (cache/queue).  
**Optional stack** (profile-gated): Node 20 + Vite (frontend HMR), Mailpit (mail testing).

## Technical Context

**Language/Version**: PHP 8.2 (`php:8.2-fpm` Debian), Docker Compose v3.8+

**Primary Dependencies**:
- `nginx:alpine` — HTTP server
- `php:8.2-fpm` + extensions (`pdo_mysql`, `mbstring`, `xml`, `dom`, `ctype`, `tokenizer`, `curl`, `zip`, `bcmath`, `gd`, `opcache`, PECL `redis`) — application runtime
- Composer 2 (installed in PHP image via `curl | bash`)
- `mysql:8.0` — relational database
- `redis:alpine` — cache and queue backend
- `node:20-alpine` (optional, `frontend` profile) — Vite dev server / npm watch

**Storage**: MySQL 8 with named Docker volume `db_data`

**Testing**: Manual validation — `docker compose up -d`, browser smoke test, `docker compose exec app php artisan` commands. No automated test suite for the environment itself.

**Target Platform**: Local developer machine — Docker Desktop (Windows WSL2, macOS), Docker Engine (Linux)

**Project Type**: Developer tooling / reusable environment template

**Performance Goals**: Cold start (first pull + build) < 5 minutes on standard broadband; warm start (images cached) < 30 seconds

**Constraints**:
- Zero host installs beyond Docker Desktop / Docker Engine
- Per-project configuration confined to `.env` only — no other file requires editing
- Must work unchanged on Windows, macOS, and Linux
- Local development only — no production hardening in scope

**Scale/Scope**: One developer machine per project copy; no shared state between copies

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

The project constitution (`/.specify/memory/constitution.md`) is unpopulated — it contains only the unfilled template. No binding governance rules, required patterns, or gated principles exist.

**Pre-research gate**: PASS — no violations.  
**Post-design gate** (Phase 1): PASS — design is minimal, purposeful, and contains no unjustified complexity.

## Project Structure

### Documentation (this feature)

```text
specs/002-laravel-docker-env/
├── plan.md              # This file
├── research.md          # Phase 0 research findings
├── quickstart.md        # Validation guide
└── tasks.md             # Created by /speckit.tasks (not this command)
```

*(data-model.md and contracts/ are not created — this is a developer tool with no application entities or external API.)*

### Source Code (repository root)

```text
/                                  # Repository root (also Laravel project root)
├── docker-compose.yml             # All services: web, app, db, redis; profiles: frontend, mail
├── .env.example                   # All Docker + Laravel variables, documented with safe defaults
├── .gitignore                     # Ignores: .env, vendor/, node_modules/, storage/logs/
├── README.md                      # Prerequisites, first-time setup, common commands, extension guide
└── docker/
    ├── nginx/
    │   └── default.conf           # Nginx vhost: root /public, try_files, fastcgi_pass app:9000
    └── php/
        ├── Dockerfile             # php:8.2-fpm + extensions + Composer 2
        └── local.ini              # Dev php.ini overrides: opcache.enable=0
```

## Service Design

### Services

| Service | Image | Role | Default Ports (host:container) | Profile |
|---------|-------|------|--------------------------------|---------|
| `web` | `nginx:alpine` | HTTP server | `${APP_PORT:-80}:80` | *(always on)* |
| `app` | custom (`docker/php/Dockerfile`) | PHP-FPM 8.2 runtime | *(internal only)* | *(always on)* |
| `db` | `mysql:8.0` | MySQL database | `${DB_PORT:-3306}:3306` | *(always on)* |
| `redis` | `redis:alpine` | Cache / queue backend | `${REDIS_PORT:-6379}:6379` | *(always on)* |
| `node` | `node:20-alpine` | Vite dev server / HMR | `${VITE_PORT:-5173}:5173` | `frontend` |
| `mailpit` | `axllent/mailpit` | SMTP + web UI | `1025:1025`, `${MAIL_UI_PORT:-8025}:8025` | `mail` |

### Volume & Mount Strategy

| Mount | Type | Host path → Container path | Purpose |
|-------|------|---------------------------|---------|
| Application code | bind mount | `./` → `/var/www/html` | PHP hot-reload on every request |
| MySQL data | named volume | `db_data` → `/var/lib/mysql` | Persistent database storage |

### `.env` Variable Groups

| Group | Key variables |
|-------|--------------|
| **Docker ports** | `APP_PORT=80`, `DB_PORT=3306`, `REDIS_PORT=6379`, `VITE_PORT=5173`, `MAIL_UI_PORT=8025` |
| **MySQL init** | `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` |
| **Laravel app** | `APP_NAME`, `APP_ENV=local`, `APP_KEY`, `APP_DEBUG=true`, `APP_URL=http://localhost` |
| **Laravel DB** | `DB_CONNECTION=mysql`, `DB_HOST=db`, `DB_PORT=3306`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` |
| **Laravel cache** | `CACHE_DRIVER=redis`, `SESSION_DRIVER=redis`, `QUEUE_CONNECTION=redis`, `REDIS_HOST=redis`, `REDIS_PORT=6379` |
| **Laravel mail** | `MAIL_MAILER=smtp`, `MAIL_HOST=mailpit`, `MAIL_PORT=1025` |

### PHP Dockerfile Layers

1. Base: `php:8.2-fpm`
2. System packages: `libpng-dev`, `libzip-dev`, `libxml2-dev`, `curl`, `unzip`, `git`
3. PHP extensions: `pdo_mysql`, `mbstring`, `xml`, `dom`, `ctype`, `tokenizer`, `curl`, `zip`, `bcmath`, `gd`, `opcache`
4. PECL extensions: `redis`
5. Composer 2: installed via official installer script
6. Working directory: `/var/www/html`

### Nginx vhost (`docker/nginx/default.conf`)

```
server {
    listen 80;
    root /var/www/html/public;
    index index.php;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    location ~ \.php$ {
        fastcgi_pass app:9000;
        include fastcgi_params;
        fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
        fastcgi_param PATH_INFO $fastcgi_path_info;
    }

    location ~ /\. {
        deny all;
    }
}
```

### Vite HMR Configuration (`vite.config.js` stub for Laravel projects)

```js
server: {
    host: '0.0.0.0',
    hmr: { protocol: 'ws', host: 'localhost', port: 5173 }
}
```

## Design Decisions Cross-Reference

| Decision | Research entry | Rationale summary |
|----------|---------------|-------------------|
| `php:8.2-fpm` (Debian, not Alpine) | R-01 | Max extension compatibility for dev; Alpine libc issues |
| OPcache disabled in dev | R-03 | Ensures PHP hot-reload with zero config complexity |
| Bind mount for code | R-04 | Simplest hot-reload; no extra tooling needed |
| Named volume for MySQL | R-09 | Avoids Windows/macOS permission errors |
| Separate Node container | R-07/R-08 | Clean separation; opt-in via `frontend` profile |
| Single `.env` file | R-08 | Satisfies FR-002 (one file only); safe with simple `KEY=value` convention |
| Nginx + PHP-FPM (not Apache) | R-05 | Modern standard; consistent with typical production setup |
| Compose profiles for optional services | R-10 | Projects without frontend/mail tooling are unaffected |
