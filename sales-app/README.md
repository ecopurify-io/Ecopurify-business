# EcoPurify Sales app

Live at https://business.ecopurify.io/sales/. Leads stay in the Google Sheet; nothing about customers is kept in this repository.

- `site/sales/` is the app. To release a change, raise the version in `index.html` (all places) and `version.txt`, then push. Every phone updates itself.
- `sales-app/apps-script/` is the code attached to the leads sheet (both files sit together in one `Code.gs` there). After a change: Deploy > Manage deployments > "EcoPurify Sales app" > new version. Leave the website form's own deployment alone.
- `sales-app/android/` builds the APK, which shows the live app and checks for new leads. It rarely needs a new version. The signing key is kept privately, never here.
