# Quickstart Validation Guide: Reusable Laravel Docker Development Environment

**Purpose**: Prove each user story works end-to-end after implementation.  
**Date**: 2026-07-07  
**Design references**: [plan.md](plan.md) · [research.md](research.md) · [spec.md](spec.md)

---

## Prerequisites

Before running any scenario, verify:

- [ ] Docker Desktop (Windows/macOS) or Docker Engine + Compose plugin (Linux) is installed and running.
- [ ] The repository has been cloned/copied to a local directory.
- [ ] A Laravel application's source code is present at the repository root (i.e., `artisan` exists at `./artisan`).
- [ ] No process is already bound to the default ports: `80`, `3306`, `6379`.

---

## Scenario 1 — Instant Environment Bootstrap (US1, P1)

**Goal**: Confirm all four core services start and the application is reachable from a browser.

```bash
# 1. Copy the example env file (first time only)
cp .env.example .env

# 2. Start all core services
docker compose up -d

# 3. Install PHP dependencies (first time only)
docker compose exec app composer install

# 4. Generate Laravel application key (first time only)
docker compose exec app php artisan key:generate

# 5. Run database migrations (first time only)
docker compose exec app php artisan migrate
```

**Expected outcome**:
- `docker compose ps` shows `web`, `app`, `db`, `redis` with status `Up`.
- Opening `http://localhost` (or `http://localhost:${APP_PORT}`) in a browser shows the Laravel welcome page or application homepage.
- `docker compose exec app php artisan about` exits with code 0 and shows database connection: **connected**.

---

## Scenario 2 — Per-Project Configuration via .env (US2, P1)

**Goal**: Confirm that changing a port and database name in `.env` takes effect without editing any other file.

```bash
# 1. Edit .env: change APP_PORT to 8080 and MYSQL_DATABASE to myapp
#    (use any editor; only .env is modified)

# 2. Restart the environment to apply changes
docker compose down
docker compose up -d
docker compose exec app php artisan migrate --force
```

**Expected outcome**:
- Application is now reachable at `http://localhost:8080`.
- `docker compose exec app php artisan tinker --execute="echo DB::connection()->getDatabaseName();"` prints `myapp`.
- `docker-compose.yml` and all files under `docker/` are **unmodified** (verified with `git diff`).

---

## Scenario 3 — Persistent Database Storage (US3, P1)

**Goal**: Confirm database data survives a full container stop + start cycle.

```bash
# 1. Create a test record
docker compose exec app php artisan tinker --execute="
  DB::table('users')->insert(['name'=>'Test','email'=>'persist@test.com','password'=>bcrypt('secret'),'created_at'=>now(),'updated_at'=>now()]);
  echo 'Inserted: ' . DB::table('users')->where('email','persist@test.com')->count();
"
# Expected output: Inserted: 1

# 2. Stop and remove containers (NOT volumes)
docker compose down

# 3. Start again
docker compose up -d

# 4. Verify the record is still present
docker compose exec app php artisan tinker --execute="
  echo 'Found: ' . DB::table('users')->where('email','persist@test.com')->count();
"
# Expected output: Found: 1
```

**Expected outcome**: Record count is `1` after restart. The named volume `db_data` retained the data.

**Bonus — wipe verification**:
```bash
# Wipe database volumes and confirm clean start
docker compose down -v
docker compose up -d
docker compose exec app php artisan migrate
docker compose exec app php artisan tinker --execute="
  echo 'Found: ' . DB::table('users')->where('email','persist@test.com')->count();
"
# Expected output: Found: 0  (fresh database)
```

---

## Scenario 4 — PHP Hot-Reload (US4, P2)

**Goal**: Confirm a PHP source code change appears on browser refresh with no rebuild.

```bash
# Environment must already be running: docker compose up -d
```

1. Open `http://localhost` in a browser and note the current page content.
2. On the **host machine** (not inside the container), open any PHP file in the Laravel project — for example `routes/web.php` — and add a new route or change a response string:
   ```php
   Route::get('/ping', fn() => 'pong-' . now());
   ```
3. Save the file.
4. Open `http://localhost/ping` in the browser **without running any docker command**.

**Expected outcome**: The browser shows `pong-<current timestamp>`. No `docker compose restart` or `docker compose build` was needed.

---

## Scenario 5 — Frontend Vite HMR (US4, P2)

**Goal**: Confirm frontend asset changes appear in the browser without a manual rebuild.

**Prerequisites**: The Laravel project has Vite configured (standard `vite.config.js` with the HMR stub from [plan.md](plan.md#vite-hmr-configuration)).

```bash
# Start the environment including the frontend container
docker compose --profile frontend up -d

# (First time) Install npm dependencies
docker compose exec node npm install

# Confirm Vite dev server is running
docker compose exec node npm run dev
```

1. Open `http://localhost` in a browser — the Vite dev server should serve hot assets.
2. On the host machine, edit a frontend source file (e.g., `resources/js/app.js` or a CSS file).
3. Save the file.

**Expected outcome**: The browser reflects the change automatically (HMR) without a page reload, or at worst after a single browser refresh — no `npm run build` was required.

---

## Scenario 6 — Reuse for a Second Project (US5, P2)

**Goal**: Confirm the environment works for an unrelated Laravel project by editing only `.env`.

```bash
# 1. Copy the docker/ directory, docker-compose.yml, and .env.example into the second project root
# 2. In the second project, copy .env.example to .env
# 3. Edit .env: set unique APP_PORT, DB_PORT, MYSQL_DATABASE, MYSQL_USER, MYSQL_PASSWORD,
#    COMPOSE_PROJECT_NAME (to avoid volume name collision with the first project)
# 4. Start the second project's environment
docker compose up -d
docker compose exec app composer install
docker compose exec app php artisan key:generate
docker compose exec app php artisan migrate
```

**Expected outcome**:
- Second project is reachable at its configured port.
- First project (if still running) is unaffected — verify by opening its URL.
- `docker compose.yml` and `docker/` files in the second project are **identical** to the originals (no edits required).

---

## Scenario 7 — Adding an Optional Service (US5, P2)

**Goal**: Confirm Mailpit can be added and removed without affecting the core environment.

```bash
# Start with Mailpit
docker compose --profile mail up -d

# Verify Mailpit web UI is accessible
# Open http://localhost:8025 (or MAIL_UI_PORT from .env) in a browser
# Expected: Mailpit inbox UI is visible

# Send a test email via artisan
docker compose exec app php artisan tinker --execute="
  Mail::raw('Hello', function(\$m){ \$m->to('test@test.com')->subject('Test'); });
  echo 'Sent';
"
# Open http://localhost:8025 — email should appear in inbox

# Stop Mailpit (profile services only)
docker compose --profile mail stop mailpit

# Verify core services are still running
docker compose ps
# Expected: web, app, db, redis still Up; mailpit is stopped/absent
```

---

## Scenario 8 — README-Only Setup (US6, P3)

**Goal**: Confirm a developer with no prior knowledge can set up the environment using only the README.

**Test method**: Give a developer (or a reviewer) only the repository and its `README.md`. Ask them to reach a running application without any external help.

**Expected outcome**:
- Developer reaches a working application at `http://localhost` by following README steps alone.
- Developer can successfully run `php artisan migrate` and `php artisan tinker` commands as documented.

---

## Common Commands Reference

```bash
# Start core environment
docker compose up -d

# Start with frontend hot-reload
docker compose --profile frontend up -d

# Start with mail testing
docker compose --profile mail up -d

# Stop all containers (data preserved)
docker compose down

# Wipe database and start fresh
docker compose down -v
docker compose up -d
docker compose exec app php artisan migrate

# Run artisan commands
docker compose exec app php artisan <command>

# Open a shell in the PHP container
docker compose exec app bash

# View logs
docker compose logs -f

# Rebuild PHP image after Dockerfile changes
docker compose build app
docker compose up -d
```
