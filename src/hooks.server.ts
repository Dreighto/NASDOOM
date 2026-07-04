// Server boot hooks. Starts the long-lived background workers once when the server module graph
// loads (adapter-node, single process). Both self-gate and are idempotent.
import { startLiveActivityPoller } from '$lib/server/v1/live-activity-poller';
import { startGotifyBridge } from '$lib/server/v1/gotify-bridge';
import { startRequestPoller } from '$lib/server/v1/request-poller';

startLiveActivityPoller(); // pushes Dynamic Island updates/end when the app is closed
startGotifyBridge(); // forwards Gotify alerts to APNs (dormant until Gotify is configured)
startRequestPoller(); // pings the operator on new Jellyseerr requests (reliable, webhook-independent)
