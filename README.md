# Arc Drive

A static navigation map for mobile browsers. No build step, package installation or API key is required.

## GitHub Pages

1. Put the contents of this directory in the repository root. Keep index.html beside app.js, arc.css, the manifest, icons, font, service worker, MapLibre files and licenses.
2. In Settings > Pages choose Deploy from a branch, select the branch and /(root), then save.
3. Open the HTTPS address shown by GitHub. Allow location in your browser. On Android, open Chrome's menu and select Add to Home screen if desired.

All local paths are relative, so a project URL under /repository-name/ works. Do not open index.html by double-clicking it. For local testing, run python -m http.server 8000 in this directory and visit http://localhost:8000 on the same computer.

## Use

Swipe up from the pill to search. Choose a result and tap the navigation icon to start. Use the crosshair to resume following after panning. The X beside the destination ends the route. Search starts near your GPS location or the center of the map and expands if nothing matches. During navigation, the pink line ends at the road access point for the destination. A solid pink pin marks the visible endpoint, and a pink dot marks an offscreen destination at the edge of the map. The N marker switches orientation. Day mode runs from 7 am to 7 pm local time.

The marker interpolates real GPS samples during navigation. It does not simulate driving. Map bends and junctions are stylized. Navigation requests a new route after consecutive accurate GPS fixes show that you have left the route. No traffic or voice guidance. Keep the app foregrounded. Test while parked.

## Police sightings

Enable Police sightings in the controls to see unverified community reports near the map center. Searches up to 3 km use [Troy I. Lien’s feed](https://troylien.me/developers.html) directly and respect its regional restrictions. The 5, 10, 20 and 31 mile options use [codriver’s community incidents feed](https://codriver.io/developers) through a relay. Both searches send the approximate map center while enabled and the page is visible. Reports disappear at expiry.

Run `node relay/local.mjs` from the repository and open [the local map](http://127.0.0.1:8080) to use the relay on this computer. Node.js 22 or newer is required.

GitHub Pages serves static files. To enable wide searches on the published site, deploy the relay with `npx wrangler deploy --config relay/wrangler.toml` from an authenticated Cloudflare account. Set the `codriver-endpoint` meta tag in `index.html` to the deployed Worker's HTTPS URL ending in `/api/codriver`, then publish the updated page. The Worker configuration permits the existing GitHub Pages origin. Until the relay URL is configured, the local options remain available on GitHub Pages and the wider options indicate that a relay is needed.

The codriver data is intended for personal, non-commercial use. [codriver terms](https://codriver.io/terms)

## Flock cameras

Enable Flock cameras in the controls and zoom in to see nearby license plate readers tagged as Flock Safety in OpenStreetMap. Camera lookups use a small area around the map center and are sent to Overpass while the overlay is enabled. The data depends on community mapping and may be incomplete. [OpenStreetMap contributors and license](https://www.openstreetmap.org/copyright)

## Data and hosting

Map tiles use OpenFreeMap and OpenStreetMap. Photon receives place searches and the search area. OSRM receives route endpoints for routing and automatic rerouting. Internet access is required. The service worker caches the interface only. Public endpoints have availability and usage limits. Review service policies and provision appropriate providers before higher-volume deployment. Keep map attribution and bundled licenses. GitHub Pages can expose the site publicly. No personal GPS tracks or account credentials are included.

