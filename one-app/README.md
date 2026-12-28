# EcoPurify One

One app for the whole team, live at https://business.ecopurify.io/one/. The login decides what each person sees:
One master Admin login (creates logins, sets and changes access; nobody else can, and no second Admin can be made from the app), Director (leads, jobs, reports, Business button), Sales (leads, jobs, reports), Technician (only their own jobs).

Leads, jobs and saved places stay in the Google Sheet. Job photos and signatures go to a private Drive folder. Nothing about customers is kept in this repository.

- `site/one/` is the app. To release a change, raise the version in `index.html` (all places) and `version.txt`, then push. Every phone updates itself.
- `one-app/apps-script/` is the code attached to the leads sheet (Code.gs then One.gs, together in one `Code.gs` there, plus the manifest). After a change: Deploy > Manage deployments > "EcoPurify Sales app" > new version. Leave the website form's own deployment alone.
- `one-app/android/` builds the APK. It rarely needs a new version. The signing key is kept privately, never here.
