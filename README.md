# EcoPurify Business portal

The dashboard at https://business.ecopurify.io, its Android app download and the brochures.

Everything inside `site/` is the website. Any change pushed to `main` goes live by itself:
GitHub uploads the changed files to Hostinger and stamps a new version, so phones and
computers reload to it within 5 minutes or as soon as the app is reopened.

| File | What it is |
|---|---|
| `site/index.html` | The whole dashboard |
| `site/version.txt` | Version stamp, written by the deploy |
| `site/sw.js`, `site/manifest.json`, `site/icon-*.png` | Notifications and home-screen icon |
| `site/EcoPurify-Business.apk` | Android app (it loads the live site, so it rarely changes) |
| `site/*.pdf` | Product catalog and company profile |

Data is not stored here. It lives in the Google Sheet behind the Apps Script backend.
Never add the APK signing key, passwords or the Sheet's data to this repository.

## One-time setup

In this repository on GitHub: Settings → Secrets and variables → Actions → New repository secret.

| Secret | Value |
|---|---|
| `FTP_SERVER` | The FTP host shown in Hostinger → Files → FTP Accounts |
| `FTP_USERNAME` | The FTP username shown there |
| `FTP_PASSWORD` | The FTP password (set or reset it there) |
| `FTP_DIR` | Only if the FTP account does not open straight into the site's `public_html`, for example `domains/business.ecopurify.io/public_html/` |

To run a deploy by hand: Actions → Deploy to Hostinger → Run workflow.
