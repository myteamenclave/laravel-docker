# Research: Reusable Laravel Docker Development Environment

**Phase**: 0 — Pre-design unknowns resolution  
**Date**: 2026-07-07  
**Feature**: [spec.md](spec.md)

---

## R-01: PHP Base Image

**Question**: Which PHP base image is most appropriate for a reusable local development template?

- `php:8.2-fpm-alpine` — ~40 MB, minimal, but musl libc can break extensions on some builds; longer initial image build.
- `php:8.2-fpm` (Debian) — ~200 MB, maximum extension compatibility, predictable build behaviour, shorter Dockerfile.

**Decision**: `php:8.2-fpm` (Debian)  
**Rationale**: A development template prioritises reliability and ease of onboarding over image size. Debian avoids musl libc compatibility surprises with PHP extensions (gd, zip, etc.) and produces a simpler Dockerfile. Alpine is the right trade-off for production images, not dev templates.  
**Alternatives considered**: `php:8.2-fpm-alpine` (rejected — libc compatibility risk for extension installs outweighs the size benefit in a dev context).

---

## R-02: Required PHP Extensions for Laravel

**Question**: Which PHP extensions must be compiled/enabled in the custom image?

| Extension | Purpose |
|-----------|---------|
| `pdo_mysql` | Laravel Eloquent / database connectivity |
| `mbstring` | Multibyte string handling (Laravel core dependency) |
| `xml`, `dom` | XML/HTML processing |
| `ctype` | Character type checks (Laravel string helpers) |
| `tokenizer` | PHP token-based parsing (Blade compiler) |
| `curl` | HTTP client (Laravel Http facade, Guzzle) |
| `zip` | Archive support (Composer, file uploads) |
| `bcmath` | Arbitrary precision math (payments, financial logic) |
| `gd` | Image processing |
| `opcache` | Bytecode caching (disabled in dev; see R-03) |
| `redis` (PECL) | Redis client for `predis` fallback / direct driver |

**Decision**: Install all of the above in the Dockerfile.  
**Rationale**: Covers the full standard Laravel feature set. Adding missing extensions post-setup is a common source of onboarding friction; pre-installing them prevents it.

---

## R-03: OPcache in Development (PHP Hot-Reload)

**Question**: Does OPcache prevent PHP hot-reload (bind mount) from working?

- With defaults OPcache caches compiled bytecode; file changes are not picked up until the cache is invalidated.
- `opcache.validate_timestamps=1` + `opcache.revalidate_freq=0` re-checks file timestamps on every request — enabling hot-reload at a small performance cost.
- Alternatively, `opcache.enable=0` disables caching entirely (simplest for development).

**Decision**: Disable OPcache in development (`opcache.enable=0` via a `docker/php/local.ini`)  
**Rationale**: Zero configuration complexity. For a local dev template, OPcache provides no benefit — every request is fast enough without it. Developers who want to test production performance can temporarily re-enable it.  
**Alternatives considered**: `validate_timestamps=1 / revalidate_freq=0` — valid but adds an ini knob that can be forgotten; disabling entirely is unambiguous.

---

## R-04: Bind Mount for PHP Hot-Reload

**Question**: Is a bind mount (`./:/var/www/html`) sufficient to make PHP file edits visible on page refresh?

- Yes. PHP-FPM reads source files from disk on each request. With `opcache.enable=0`, no caching layer sits in between.
- The bind mount maps the host project directory directly into the container at the Laravel web root. Changes saved on the host are immediately visible to PHP-FPM on the next request.

**Decision**: Bind mount `./` → `/var/www/html` in `docker-compose.yml`  
**Rationale**: Standard, well-understood mechanism. No additional tooling (e.g., file watchers, rsync) required.  
**Alternatives considered**: Named volume with sync daemon (rejected — over-engineered; native bind mount is sufficient for PHP).

---

## R-05: Nginx Configuration for Laravel

**Question**: What is the minimal correct Nginx vhost for serving a Laravel application?

Key requirements:
1. Document root must point to `public/` (not the project root).
2. `try_files $uri $uri/ /index.php?$query_string;` routes all non-file requests through Laravel's front controller.
3. PHP files are processed by PHP-FPM via TCP (`fastcgi_pass app:9000`).
4. Dot-file locations (`.env`, `.git`) must be denied.

**Decision**: Mount a custom Nginx vhost at `docker/nginx/default.conf`; override the `default.conf` in the `nginx:alpine` image.  
**Rationale**: Keeping the nginx config as a mounted file (not baked into an image) lets developers customise it per-project without modifying the Dockerfile.  
**Image choice**: `nginx:alpine` (lightweight; no PHP, no app code needed in the web image).  
**Alternatives considered**: Apache with `mod_php` (rejected — Nginx + PHP-FPM is the modern standard and more consistent with production deployments).

---

## R-06: Frontend Hot-Reload (Vite HMR in Docker)

**Question**: How does Vite HMR work when the Vite dev server runs inside a Docker container and the browser is on the host?

- Vite's HMR WebSocket connects from the browser (host) to the Vite dev server (container).
- The Vite server must bind to `0.0.0.0` inside the container, and the WebSocket host must be the host machine (e.g., `localhost`).
- The container must expose port `5173` to the host.
- `vite.config.js` must be configured:

  ```js
  server: {
    host: '0.0.0.0',
    hmr: { protocol: 'ws', host: 'localhost', port: 5173 }
  }
  ```

- Laravel's Vite helper (`@vite`) reads `VITE_DEV_SERVER_URL` if set, otherwise defaults to port 5173.

**Decision**: Provide a `vite.config.js` stub with the HMR configuration above; expose port `5173` in `docker-compose.yml` for the Node container.  
**Rationale**: Without `server.hmr.host = 'localhost'`, the WebSocket connection fails silently, making HMR appear broken even though Vite is running.  
**Alternatives considered**: Polka/Caddy tunnel (rejected — unnecessary complexity); running Vite in the PHP container (rejected — see R-08).

---

## R-07: Node.js / Vite — Same Container vs Separate Container

**Question**: Should Node.js run in the PHP-FPM container or in a dedicated container?

- **Co-located**: Simpler service count, but bloats the PHP image, requires a process supervisor (supervisord) to manage php-fpm + npm watch, harder to rebuild independently.
- **Separate container**: Cleaner separation of concerns; can be stopped/rebuilt without touching PHP; standard in modern Laravel setups; opt-in via Docker Compose profile.

**Decision**: Separate `node` container using `node:20-alpine` image, placed behind `profiles: ["frontend"]`  
**Rationale**: The base environment (4 core services) starts with `docker compose up -d` without needing Node.js. Projects that don't use Vite/npm skip the Node container entirely. Projects that do enable it with `docker compose --profile frontend up -d`. This satisfies the reusability requirement (FR-008, FR-009) — projects without frontend tooling are unaffected.  
**Alternatives considered**: Node in PHP container (rejected — Dockerfile complexity, process management overhead); always-on Node service (rejected — unnecessary for backend-only or API-only Laravel projects).

---

## R-08: Single `.env` File — Docker Compose + Laravel Dual Use

**Question**: Is it safe to use one `.env` file at the project root for both Docker Compose variable substitution and Laravel application configuration?

- Docker Compose reads the `.env` file in the same directory as `docker-compose.yml` for `${VAR}` substitution.
- Laravel reads `.env` via `vlucas/phpdotenv` for `env('VAR')` and `$_ENV['VAR']`.
- Both use simple `KEY=value` syntax.
- Pitfalls: Quoted values behave slightly differently; Docker does not expand variables within `.env`; comments must use `#` on a dedicated line.

**Decision**: Use a single `.env` file for both Docker Compose and Laravel configuration.  
**Rationale**: One file to edit per project. The convention of simple `KEY=value` works for both tools without conflict. Provide `.env.example` documenting all variables with safe defaults.  
**Pitfall mitigation**: Document in README — use unquoted values where possible; put `#` comments on their own line; do not use `${VAR}` references inside `.env` itself.  
**Alternatives considered**: Separate `docker.env` and `.env` (rejected — defeats the single-file configuration goal from FR-002).

---

## R-09: MySQL Storage — Named Volume vs Bind Mount

**Question**: Should MySQL data be stored in a named Docker volume or a bind mount?

- **Named volume**: Managed by Docker; stored in Docker's own storage layer; works reliably on all platforms (Windows/WSL2, macOS, Linux); no file permission issues.
- **Bind mount** (e.g., `./data/mysql:/var/lib/mysql`): Direct host filesystem access; manual inspection possible; but causes MySQL file permission errors on Windows/macOS Docker Desktop and cross-platform issues.

**Decision**: Named Docker volume (`db_data`)  
**Rationale**: The template must work on Windows (Docker Desktop + WSL2), macOS, and Linux without modification. Bind mounts for MySQL are a known source of `permission denied` and InnoDB corruption errors on Windows. Named volumes eliminate this class of problem entirely.  
**Wipe procedure**: `docker compose down -v` removes named volumes (fresh database). Document in README.  
**Alternatives considered**: Bind mount (rejected — Windows/macOS compatibility issues).

---

## R-10: Docker Compose Profiles for Optional Services

**Question**: How should optional services (Mailpit, Adminer, frontend Node) be integrated?

- Docker Compose `profiles:` (available since Compose 1.28) allow services to be opt-in: they only start when the named profile is activated with `--profile <name>`.
- Services without a profile always start with `docker compose up -d`.

**Decision**: Use profiles as follows:

| Profile | Service | Purpose |
|---------|---------|---------|
| `frontend` | `node` (node:20-alpine) | Vite HMR / npm watch |
| `mail` | `mailpit` (axllent/mailpit) | Local SMTP + web UI for email testing |

**Rationale**: Core environment (web, app, db, redis) starts without any flags — fast default. Optional services are cleanly separable. Adding a new profile does not affect existing project copies.  
**Alternatives considered**: Always-on optional services (rejected — bloats the default startup); separate docker-compose.override.yml (rejected — more complex than profiles for this use case).
