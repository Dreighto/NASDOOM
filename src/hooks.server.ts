// Server boot hooks. Starts the long-lived background workers once when the server module graph
// loads (adapter-node, single process). Both self-gate and are idempotent.
import { startGotifyBridge } from '$lib/server/v1/gotify-bridge';

// MIGRATED TO VAPOR (2026-07-10): the Live Activity + request pollers now run in nasdoom-vapor
// (gated behind VAPOR_POLLERS=true), so their imports/starts are removed here to avoid double-
// notifying. Only the (dormant) Gotify bridge remains on SvelteKit.
startGotifyBridge(); // forwards Gotify alerts to APNs (dormant until Gotify is configured)
