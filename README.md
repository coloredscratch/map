# Arc Drive

A static navigation map for mobile browsers. No build step, package installation or API key is required.

## GitHub Pages

1. Put the contents of this directory in the repository root. Keep index.html beside app.js, arc.css, the manifest, icons, font, service worker, MapLibre files and licenses.
2. In Settings > Pages choose Deploy from a branch, select the branch and /(root), then save.
3. Open the HTTPS address shown by GitHub. Allow location in your browser. On Android, open Chrome's menu and select Add to Home screen if desired.

All local paths are relative, so a project URL under /repository-name/ works. Do not open index.html by double-clicking it. For local testing, run python -m http.server 8000 in this directory and visit http://localhost:8000 on the same computer.

## Use

Swipe up from the pill to search. Choose a result and tap the navigation icon to start. Use the crosshair to resume following after panning. The X beside the destination ends the route. The pink dot sits at the selected destination when visible and points toward it at the screen edge when outside the view. The N marker switches orientation. Day mode runs from 7 am to 7 pm local time.

The marker interpolates real GPS samples during navigation. It does not simulate driving. Map bends and junctions are stylized. The link from an off-road position to the route is a visual connection, not a driving instruction. No traffic, automatic rerouting or voice guidance. Keep the app foregrounded. Test while parked.

## Data and hosting

Map tiles use OpenFreeMap and OpenStreetMap. Photon receives place searches. OSRM receives route endpoints. Internet access is required. The service worker caches the interface only. Public endpoints have availability and usage limits. Review service policies and provision appropriate providers before higher-volume deployment. Keep map attribution and bundled licenses. GitHub Pages can expose the site publicly. No personal GPS tracks or account credentials are included.

