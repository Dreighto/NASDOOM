# Project Overview — NASDOOM Dashboard

## What We're Building

A mobile-first SvelteKit dashboard hosted on the K12 machine that unifies control of the Plex
media stack running on the NAS. Replaces the need to open Sonarr, Radarr, SABnzbd, Plex, and
Tautulli individually from a phone.

Accessed from an iPhone as a PWA over Tailscale. No cloud dependency. No database.

## Goals

1. One tap to see what's downloading, what's queued, and whether the stack is healthy
2. Search and add shows or movies from the phone without opening a browser
3. Browse and manage the existing library (monitor, unmonitor, delete)
4. Monitor library stats and Plex user activity from Tautulli
5. Control downloads (pause, resume, delete) and view completed history
6. Restart services and check disk space from the phone

## Network Architecture

```
iPhone (PWA via Tailscale)
        ↓
K12 machine — SvelteKit server
        ↓ Local LAN
NAS — Sonarr / Radarr / SABnzbd / NZBGet / Plex / Tautulli
```

The K12 acts as a server-side proxy. The iPhone talks to the K12; the K12 talks to the NAS.
API credentials and NAS IPs live in `.env.local` on the K12. They are never sent to the client.

**Remote access:** iPhone → Tailscale → K12. No port forwarding. No public exposure.
**Local access:** same URL, Tailscale handles routing transparently.

## Services on the NAS

| Service  | Port  | Purpose                          |
| -------- | ----- | -------------------------------- |
| Sonarr   | 7882  | TV show management               |
| Radarr   | 7881  | Movie management                 |
| SABnzbd  | 8171  | Primary download client          |
| NZBGet   | TBD   | Secondary download client        |
| Plex     | 32400 | Media server                     |
| Tautulli | 8181  | Plex analytics + user monitoring |

## Machine Roles

| Machine | Role |
| ------- | ---- |
| K12 (GMKtec NucBox K12) | Hosts the SvelteKit server. Ryzen 7, 32GB DDR5, Radeon 780M. |
| NAS | Runs all media services (Sonarr, Radarr, SABnzbd, NZBGet, Plex, Tautulli). |
| iPhone | Accesses the dashboard as a PWA. Primary client. |

## Design Philosophy

Dark, dense, fast. Neon Vault / Inferno palette — a cyberpunk control panel aesthetic.

- Data is always visible. No loading skeletons that linger.
- Mobile-first: every interaction is thumb-reachable.
- Installed as a PWA: no browser chrome, fullscreen, standalone display mode.
- Orange is the primary accent. It means "active" or "primary action."
- Pink means live or alerting. Blue means interactive. Amber means stats or warnings.
