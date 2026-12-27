# EcoPurify Business portal

The dashboard at https://business.ecopurify.io, its Android app download and the brochures.

Everything inside `site/` is the website. Any change pushed to `main` goes live by itself on
GitHub Pages, and a new version number is stamped so phones, the Android app and computers
reload to it within 5 minutes or as soon as the app is reopened. No laptop and no Hostinger
upload are needed.

| File | What it is |
|---|---|
| `site/index.html` | The whole dashboard |
| `site/version.txt` | Version stamp, written on every publish |
| `site/sw.js`, `site/manifest.json`, `site/icon-*.png` | Notifications and home-screen icon |
| `site/EcoPurify-Business.apk` | Android app. It opens the live site, so it updates with it |
| `site/sales/` | Sales app for leads, at https://business.ecopurify.io/sales/. See `sales-app/README.md` |
| `site/*.pdf` | Product catalog and company profile |

The data is not stored here. It lives in the Google Sheet behind the Apps Script backend, and
only signed-in directors can read it. Never add the APK signing key, passwords or the Sheet's
data to this repository: it is public.

## Setup (once)

1. Settings → Pages → Build and deployment → Source: **GitHub Actions**.
2. Settings → Pages → Custom domain: `business.ecopurify.io`, then tick **Enforce HTTPS** once it is offered.
3. DNS at Hostinger for ecopurify.io: record `business` → `CNAME` → `ecopurify-io.github.io`.

`Backup upload to Hostinger (manual)` can still copy the site to Hostinger by FTP if ever needed.
It needs the secrets `FTP_SERVER`, `FTP_USERNAME` and `FTP_PASSWORD`.
