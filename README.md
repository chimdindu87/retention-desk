# Retention Desk

A retention desk for a private wealth firm. It ranks clients in their first 120 days by AUM at risk, shows who to call, and tracks calls and outcomes.

Live page: https://chimdindu87.github.io/retention-desk/

## Data

Built on Tableau's public **WealthandAssetManagement** sample datasource (5,000 clients, data to 2 Nov 2026). `data.js` is a snapshot prepared from that file. Every figure in the app is calculated from it in the browser.

## How it works

- `index.html` loads the page, the fonts and four scripts.
- `runtime.js` is a small renderer for the app's template (no libraries).
- `template.js` is the app's markup; `app.js` is its logic. Both are generated from the design source, so edit the source and rebuild rather than editing these by hand.
- Calls and statuses you log are saved in your own browser only (`localStorage`). Nothing is sent anywhere.

## Fonts

Inter, served from `fonts/`, under the SIL Open Font License (`fonts/OFL.txt`).
