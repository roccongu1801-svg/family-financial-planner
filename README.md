# Family Financial Planner

A mobile-friendly, browser-only prototype for tracking a household budget, manually entered investment accounts, and simplified retirement growth scenarios.

## Run locally

Open `index.html` in a modern browser. No build step or external runtime dependencies are required. Planner data is saved in that browser's local storage; use **Export data** to download a JSON backup.

## Publish with GitHub Pages

In the repository, open **Settings → Pages**, choose **Deploy from a branch**, select `main` and `/ (root)`, then save. GitHub will show the published URL on that settings page.

## Privacy and limitations

This repository is public. The site does not send entered planner data to GitHub or a database; data stays in the current browser and does not sync to other devices. It has no login, cloud database, or encrypted backup service. Do not enter bank credentials or highly sensitive personal information.

The retirement output is a simplified estimate, not financial advice or a guarantee. A tax engine, Roth conversion analysis, RMDs, Social Security, pension benefit calculations, and withdrawal strategies are not implemented. Tax estimates should not be inferred from this prototype.
