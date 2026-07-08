# Laravel Docker Environment

A reusable Docker Compose development environment for Laravel. Clone or copy this into any Laravel project and get a fully working local stack running with a single command.

**Stack**: Nginx · PHP 8.2-FPM · MySQL 8 · Redis  
**Optional**: Vite/Node HMR (frontend hot-reload) · Mailpit (email testing)

---

## Prerequisites

- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (Windows / macOS) or Docker Engine + Compose plugin (Linux)
- No PHP, Nginx, MySQL, or Node.js installation required on your host machine

---

## Quick Start

### 1. Copy environment configuration

```bash
cp .env.example .env
```

Edit `.env` and set at minimum:

| Variable | Description |
|----------|-------------|
| `COMPOSE_PROJECT_NAME` | Unique slug for this project (e.g. `myapp`) |
| `MYSQL_DATABASE` / `DB_DATABASE` | Database name |
| `MYSQL_USER` / `DB_USERNAME` | Database user |
| `MYSQL_PASSWORD` / `DB_PASSWORD` | Database password |
| `MYSQL_ROOT_PASSWORD` | MySQL root password |

### 2. Start the environment

```bash
docker compose up -d
```

All four services (`web`, `app`, `db`, `redis`) will start. The first run pulls and builds images — this takes a few minutes. Subsequent starts are fast.

### 3. First-time setup (new project)

```bash
# Install PHP dependencies
docker compose exec app composer install

# Generate Laravel application key
docker compose exec app php artisan key:generate

# Run database migrations
docker compose exec app php artisan migrate
```

### 4. Open in browser

```
http://localhost
```

If you changed `APP_PORT` in `.env`, use that port: `http://localhost:8080`

---

## Services

| Service | Role | Default port |
|---------|------|--------------|
| `web` | Nginx HTTP server | `APP_PORT` (default: `80`) |
| `app` | PHP 8.2-FPM application runtime | *(internal)* |
| `db` | MySQL 8 database | `DB_PORT` (default: `3306`) |
| `redis` | Cache, session, and queue backend | `REDIS_PORT` (default: `6379`) |

---

## Common Commands

```bash
# Start all core services
docker compose up -d

# Stop all services (data is preserved)
docker compose down

# Wipe the database and start fresh
docker compose down -v
docker compose up -d
docker compose exec app php artisan migrate

# Run any Artisan command
docker compose exec app php artisan <command>

# Open a shell inside the PHP container
docker compose exec app bash

# View live logs for all services
docker compose logs -f

# View logs for a specific service
docker compose logs -f app

# Rebuild the PHP image (after editing docker/php/Dockerfile)
docker compose build app
docker compose up -d
```

---

## Frontend Hot-Reload (Vite HMR)

The `node` service runs the Vite dev server with Hot Module Replacement. It is **opt-in** via the `frontend` profile.

### Setup

**1. Configure Vite for Docker**

Merge the HMR configuration from `docker/node/vite.config.stub.js` into your project's `vite.config.js`:

```js
// vite.config.js
export default defineConfig({
  plugins: [laravel({ /* ... */ })],
  server: {
    host: '0.0.0.0',
    hmr: {
      protocol: 'ws',
      host: 'localhost',
      port: 5173,         // Must match VITE_PORT in .env
    },
  },
});
```

**2. Start the environment with the frontend profile**

```bash
docker compose --profile frontend up -d
```

**3. Install npm dependencies (first time)**

```bash
docker compose run --rm node npm install
```

Then restart the node container so Vite picks up the installed packages:

```bash
docker compose --profile frontend restart node
```

Vite starts automatically. Edit any frontend file — changes appear in the browser instantly via HMR.

**Stop the Node container only**

```bash
docker compose stop node
```

---

## Mail Testing (Mailpit)

[Mailpit](https://github.com/axllent/mailpit) captures all outgoing email in a web UI — no real email is sent.

### Start with Mailpit

```bash
docker compose --profile mail up -d
```

Open the inbox at `http://localhost:8025` (or `MAIL_UI_PORT` from `.env`).

Laravel is pre-configured to use Mailpit (see `MAIL_HOST=mailpit` in `.env.example`). No changes needed in `config/mail.php`.

---

## Adapting for a New Project

To reuse this environment in another Laravel project:

1. **Copy** the following files into the new project root:
   - `docker-compose.yml`
   - `.env.example`
   - `.gitignore`
   - `docker/` directory (entire)

2. **Copy** `.env.example` to `.env` in the new project.

3. **Edit `.env` only** — set:
   - `COMPOSE_PROJECT_NAME` — a unique slug (e.g. `blog`, `api`) to avoid volume name collisions
   - `APP_PORT` — a unique port if running both projects simultaneously
   - `DB_PORT` — a unique port if running both projects simultaneously
   - Database credentials

4. **Do not modify** `docker-compose.yml` or any file under `docker/` — those are shared and should remain identical across all project copies.

5. Start the environment: `docker compose up -d`

> **Tip**: If you run two projects at the same time, make sure each has a different `APP_PORT`, `DB_PORT`, and `COMPOSE_PROJECT_NAME` to avoid conflicts.

---

## Adding New Optional Services

The environment uses Docker Compose [profiles](https://docs.docker.com/compose/profiles/) to keep optional services opt-in. To add a new service (e.g. Adminer, Redis Commander):

**1. Add the service to `docker-compose.yml` with a profile**

```yaml
services:
  adminer:
    image: adminer:latest
    profiles:
      - tools                  # choose a profile name
    ports:
      - "8080:8080"
    networks:
      - laravel
```

**2. Start it when needed**

```bash
docker compose --profile tools up -d
```

**3. Projects that don't use the profile are unaffected** — they continue to run with `docker compose up -d` as normal.

---

## Troubleshooting

### Port already in use

Change the conflicting port in `.env` (e.g. `APP_PORT=8080`) and restart:

```bash
docker compose down
docker compose up -d
```

### MySQL container exits immediately

The most common cause is a credentials mismatch after a previous volume was created with different settings. Wipe the volume and restart:

```bash
docker compose down -v
docker compose up -d
```

### Volume collision between projects

If two project copies share the same `COMPOSE_PROJECT_NAME`, they will share Docker volumes (including the database). Set a unique `COMPOSE_PROJECT_NAME` in each project's `.env`.

### "Connection refused" when running migrations

The app container waits for MySQL's health check before starting, but migrations may run before MySQL has finished initialising its schema. Wait a few seconds and retry:

```bash
docker compose exec app php artisan migrate
```

### Permission errors on Linux

PHP-FPM runs as `www-data`. If your project files are owned by root or another user, you may see permission errors. Fix with:

```bash
sudo chown -R $USER:$USER .
```
