# Tech Stack — NASDOOM Dashboard

## Core

| Layer       | Choice         | Notes                                      |
| ----------- | -------------- | ------------------------------------------ |
| Framework   | SvelteKit      | Full-stack, server-side proxy, file routing |
| Language    | TypeScript     | Strict mode throughout                     |
| Styling     | Tailwind CSS   | Utilities for layout; CSS vars for color   |
| Deployment  | adapter-node   | Local on K12, served via Node.js           |
| Runtime     | Node.js        | Long-running server process on K12         |

## No Database

This project has no database. All data comes live from service APIs. Do not introduce
SQLite, localStorage, file-based stores, or any persistence layer without operator authorization.

## Design Tokens

All tokens are CSS custom properties defined in `src/app.css`. Always use them — never hardcode
color or spacing values in components.

```css
/* Backgrounds */
--base:    #080a0d;   /* page background */
--nav:     #0d1018;   /* navigation bars */
--surface: #111520;   /* card backgrounds */
--tile:    #151b28;   /* stat tiles, inner cards */
--muted:   #1c2235;   /* muted sections */
--burg:    #6b1a10;   /* deep structural accent */

/* Borders */
--border:  rgba(255, 107, 53, 0.1);

/* Accents */
--orange:  #ff6b35;   /* primary — CTAs, active states */
--pink:    #ff2d7a;   /* secondary — live indicators, alerts */
--blue:    #3d8fff;   /* interactive — links, buttons */
--amber:   #ffb800;   /* stats, gauges, warnings */

/* Text */
--text:    #dde4f0;   /* primary text */
--subtle:  #3a4560;   /* secondary text, labels, timestamps */
```

## Typography

| Use                               | Font       | Weight   |
| --------------------------------- | ---------- | -------- |
| Headings, body text, UI labels    | Rajdhani   | 400, 600 |
| Data, counts, sizes, timestamps   | Space Mono | 400      |

- All numeric data uses Space Mono. All UI copy uses Rajdhani.
- Never mix fonts within a single semantic unit.
- Load fonts via `static/fonts/` (self-hosted) or Google Fonts CDN.

## Tailwind Usage Rules

Use Tailwind for layout, spacing, flexbox, grid, and responsive breakpoints.
Use CSS custom properties for all brand colors.

```svelte
<!-- Correct -->
<div class="flex flex-col gap-3 p-4 rounded-lg" style="background: var(--surface);">

<!-- Wrong — Tailwind color utilities bypass the design token system -->
<div class="flex flex-col gap-3 p-4 rounded-lg bg-gray-900">
```

## Mobile-First Constraints

- **Touch targets:** minimum 44×44px for all interactive elements
- **No hover-only interactions** — everything must work on touch
- **Bottom navigation** is the primary nav — no sidebar, no hamburger menu
- **Safe area insets:** account for iPhone notch (`env(safe-area-inset-top)`) and home bar
- **PWA display mode:** `standalone` — no browser chrome visible
- **Viewport:** design at 390px wide (iPhone 14 Pro reference), test at 375px minimum

## PWA Requirements

Defined in `static/manifest.json`:
- `display: "standalone"`
- `background_color` and `theme_color` set to `--base` (`#080a0d`)
- Icons at 192px and 512px
- `start_url: "/"`

Service worker handles offline shell only — no data caching (data is always live).
