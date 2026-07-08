/**
 * Vite HMR configuration stub for Laravel projects running inside Docker.
 *
 * HOW TO USE:
 *   Merge the `server` block below into your project's vite.config.js.
 *   This is needed so the Vite dev server (running inside the Docker
 *   container) can deliver Hot Module Replacement (HMR) updates to your
 *   browser on the host machine.
 *
 * EXAMPLE (Laravel Vite plugin):
 *
 *   import { defineConfig } from 'vite';
 *   import laravel from 'laravel-vite-plugin';
 *
 *   export default defineConfig({
 *     plugins: [
 *       laravel({
 *         input: ['resources/css/app.css', 'resources/js/app.js'],
 *         refresh: true,
 *       }),
 *     ],
 *     server: {
 *       host: '0.0.0.0',          // Bind to all interfaces inside the container
 *       hmr: {
 *         protocol: 'ws',          // WebSocket (not wss — no TLS in local dev)
 *         host: 'localhost',       // The host machine's address as seen by the browser
 *         port: 5173,              // Must match VITE_PORT in .env / docker-compose.yml
 *       },
 *     },
 *   });
 *
 * If you changed VITE_PORT in .env, update the port value above to match.
 */
const viteDockerServerConfig = {
  host: '0.0.0.0',
  hmr: {
    protocol: 'ws',
    host: 'localhost',
    port: 5173,
  },
};

module.exports = { viteDockerServerConfig };
