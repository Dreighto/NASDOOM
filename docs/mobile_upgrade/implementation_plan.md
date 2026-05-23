# Upgrade Nasdoom to Mobile App Quality

Nasdoom is currently a barebones web page (`min-h-screen bg-black text-white p-8`). To make it feel like a true native application on mobile, we need to implement several PWA (Progressive Web App) and mobile-first CSS strategies. 

## User Review Required

> [!IMPORTANT]
> To fully feel like a native app on iOS/Android, it's recommended to disable pinch-to-zoom (`user-scalable=0`) and text selection (`user-select: none`) on UI elements. This sacrifices some accessibility for a native feel. Please confirm if you are okay with these trade-offs.

## Proposed Changes

### Configuration & HTML

#### [MODIFY] [app.html](file:///D:/dev/nasdoom/src/app.html)
- Update viewport meta tag to `width=device-width, initial-scale=1, maximum-scale=1, user-scalable=0, viewport-fit=cover`. This prevents zooming on input focus and handles safe areas (notches).
- Add `theme-color` meta tag (e.g., `#000000`).
- Add iOS-specific meta tags (`apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`).
- Add a link to a `manifest.json`.

#### [NEW] [manifest.json](file:///D:/dev/nasdoom/static/manifest.json)
- Create a basic Web App Manifest in `static/manifest.json` to allow "Add to Home Screen" with a standalone display mode.

### CSS & Layout Architecture

#### [MODIFY] [app.css](file:///D:/dev/nasdoom/src/app.css)
- Apply `overscroll-behavior: none;` to `body` and `html` to prevent the native pull-to-refresh and bounce effects on mobile browsers.
- Add utility classes to disable text selection and tap highlight colors:
  ```css
  html, body {
    overscroll-behavior-y: none; /* Stops pull-to-refresh */
    -webkit-tap-highlight-color: transparent; /* Removes blue tap highlight */
  }
  
  .app-ui {
    user-select: none; /* Prevents text selection */
    -webkit-touch-callout: none; /* Prevents long-press menu on iOS */
  }
  ```

#### [MODIFY] [+layout.svelte](file:///D:/dev/nasdoom/src/routes/+layout.svelte)
- Wrap the app in a fixed layout container (`h-[100dvh] w-full overflow-hidden flex flex-col bg-black text-white`) that uses `dvh` (dynamic viewport height) so the UI doesn't jump when the browser address bar hides/shows.
- Establish a slot for fixed bottom navigation (if you plan to add one).

#### [MODIFY] [+page.svelte](file:///D:/dev/nasdoom/src/routes/+page.svelte)
- Convert from a basic page to a scrollable area inside the fixed layout.
- Use safe area insets (e.g., `pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]`) if padding is needed.

## Verification Plan

### Manual Verification
- Deploy or run locally and view the app on your mobile device.
- Add the app to the Home Screen on iOS/Android.
- Try overscrolling (pulling down from the top) to verify the bounce effect is gone.
- Try tapping rapidly to ensure no blue highlight boxes appear.
- Verify that the layout perfectly fits the screen height even when the mobile browser's address bar shrinks/expands (using `100dvh`).
