# Nasdoom Mobile App Quality Upgrade

I have applied the proposed CSS and HTML structure changes to make Nasdoom behave and feel like a native application on mobile devices.

## What Was Changed

1. **PWA Support Added**
   - We updated the `<meta name="viewport">` in [app.html](file:///D:/dev/nasdoom/src/app.html) to include `viewport-fit=cover`, `user-scalable=0`, and `maximum-scale=1` to prevent unwanted pinch-to-zoom on inputs and manage notches properly.
   - We added `apple-mobile-web-app-capable` and `theme-color` meta tags.
   - We created [manifest.json](file:///D:/dev/nasdoom/static/manifest.json) in the `static` directory so the app can be added to the mobile home screen as a standalone application.

2. **Mobile Layout Constraints**
   - We updated [app.css](file:///D:/dev/nasdoom/src/app.css) to set `overscroll-behavior-y: none` on `html` and `body`. This strictly stops the browser from doing the rubber-band "pull-to-refresh" effect when swiping down or up.
   - We also added the `.app-ui` utility class which sets `user-select: none` and `-webkit-touch-callout: none` to stop text selection highlights and the iOS copy/paste popup menu on long press.

3. **Responsive App Structure**
   - In [+layout.svelte](file:///D:/dev/nasdoom/src/routes/+layout.svelte), we wrapped the entire application in a container set to `h-[100dvh] w-full overflow-hidden flex flex-col`. Using `100dvh` ensures the UI remains anchored to the exact viewport height without jumping when mobile browser toolbars collapse.
   - In [+page.svelte](file:///D:/dev/nasdoom/src/routes/+page.svelte), we changed the root container to `flex-1 overflow-y-auto`. This means the page content can scroll internally within the fixed layout wrapper, similar to a native app view. We also added padding leveraging `env(safe-area-inset-top)` to handle notches on newer phones seamlessly.

## Validation

- Start your local dev server with `npm run dev` and navigate to it on your phone (or use mobile emulation in Chrome DevTools).
- You can now try saving it to your Home Screen.
- Attempting to pinch-zoom or overscroll the page should now feel completely solid, like a true native application.
