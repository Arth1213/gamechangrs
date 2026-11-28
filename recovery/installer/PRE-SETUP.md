# Pre-setup checklist

Use this before recovery. Do not buy new hosting, replace a working project, rotate credentials or change production settings merely to check a box. The menu's access confirmations are **your statements of access**, not automated connection tests.

## Required before local file recovery

- [ ] Mac account you control; enough space: 40 GiB free minimum, 60 GiB recommended for the full stack.
- [ ] Git: open Terminal and run `git --version`. If the Mac offers Command Line Tools, install them; otherwise use [Apple's developer downloads](https://developer.apple.com/download/all/).
- [ ] Python 3.12 or newer for the recovery engine: `python3 --version`. See [Python Mac downloads](https://www.python.org/downloads/macos/). **ML dependency preparation is pinned separately to Python 3.12.14**, the tested version. Do not replace system Python.
- [ ] age: `age --version`. Install via [age's official instructions](https://github.com/FiloSottile/age#installation), for example `brew install age` if [Homebrew](https://brew.sh/) is already installed. The original archive was created with age 1.3.1.
- [ ] Three matching `.tar.age` files downloaded to Downloads, not online-only placeholders. Menu option 2 verifies them.
- [ ] Password-manager item **GameChangrs recovery 2026-11-27**, checked on another device; private local key file prepared using README.md.

## Required only for dependency preparation

- [ ] Node **25.8.0** and npm **11.11.0**, the existing app's recorded tested versions. Check `node --version` and `npm --version`. [Exact Node release files](https://nodejs.org/dist/v25.8.0/) include checksums. Verify downloads and use the matching architecture. Do not silently upgrade/downgrade an existing developer environment.
- [ ] Python **3.12.14** available as `python3.12`: `python3.12 --version`. [Python source releases](https://www.python.org/downloads/source/) and your trusted version manager can provide it. If installed outside the standard PATH, menu option 4 accepts its exact absolute executable path. A different patch version needs a compatibility review; do not guess that installation passed.
- [ ] Internet access to the public package registries. Menu option 4 asks consent before downloads. It uses lockfiles, ignores npm lifecycle scripts and does not use your global package credentials.
- [ ] Tool versions above record previous testing, **not a claim of current security support**. Before a new production release, review supported versions and security advisories separately. The installer refuses unreviewed runtime drift rather than upgrading production.

## Required before hosted operation, not offline recovery

| Service | Open this | What to check or recover privately | When needed |
| --- | --- | --- | --- |
| GitHub | [Arth1213/gamechangrs](https://github.com/Arth1213/gamechangrs) | Owner/admin access, Settings, hosting app authorization, protections. No personal token in the bundle. | Before reconnecting CI/hosting or pushing |
| Lovable | [Game Changer Hub](https://lovable.dev/projects/e14399ba-fbf2-42cf-bf82-4c38048ee762) | Correct workspace/project, Cloud database/Storage, GitHub binding, domain and publish access | Before restoring/reconnecting the hosted main app |
| Supabase analytics | [Analytics project](https://supabase.com/dashboard/project/azgebbtasywunltdhdby) | DB credentials from password manager or authorized dashboard; correct project; local import does not need its live password | Before hosted API reconnect |
| Google | [Google Auth clients](https://console.cloud.google.com/auth/clients?project=data-watch-480500-e2) | Correct project `data-watch-480500-e2`, `game-changrs` web client, client ID/secret, origins, redirect URIs, consent/audience settings | Before Google login tests/cutover |
| Render | [gamechangrs-cricket-api](https://dashboard.render.com/web/srv-d7nofd0k1i2s739qidl0) | Service ownership; repository/main binding; root/build/start; environment values privately; auto-deploy behavior | Before publishing the API |
| Resend | [API keys](https://resend.com/api-keys), [domains](https://resend.com/domains) | GameChangrs sending key, authorized sender, DNS verification, account/billing limits | Before real email tests |
| OpenAI | [API keys](https://platform.openai.com/api-keys) | Correct account/project, usable API key, billing/limits | Before paid AI tests |
| Lovable AI | Same Lovable project | Confirm the app's AI connection and required secret provisioning | Before AI features using this integration |
| Firecrawl | [Dashboard](https://www.firecrawl.dev/app) | Correct account/key and quota; Lovable connection if applicable | Before scraping/ingestion |
| Domain/DNS | [IONOS sign-in](https://login.ionos.com/) | Ownership of `game-changrs.com`, full zone including MX/SPF/DKIM/DMARC, existing routing | Before any domain cutover |
| OneDrive | [Personal OneDrive](https://onedrive.live.com/) | Personal account containing `Game-Changrs-Backup`, not an unrelated work/SharePoint account | Before download and later encrypted backup upload |

Dashboard labels can change. Use the linked service and verify its exact project identity; do not edit a similarly named project. Keep values in your password manager and, only when needed, the appropriate provider's secret store. Never put service-role keys or DB passwords in frontend `VITE_` variables.

## Do not mix these projects

- **Main application/Auth:** Lovable-managed `snlutvotzeijzqdwlank`.
- **Analytics database:** `azgebbtasywunltdhdby`. It is intentionally separate.
- **Separate historical CLI target:** `tpiegapsjeetvwsybjiu`. It is **not** a replacement production backend. Do not deploy using the repository CLI target without confirming the intended target.
- Existing production Google origin: `https://game-changrs.com`.
- Existing production Google callback: `https://snlutvotzeijzqdwlank.supabase.co/auth/v1/callback`.
- A new backend needs its **own** callback and paired Auth URL/key. Do not change the current live callback during local restore.

## Render values to preserve for the later approved deployment

- Root: `bay-area-u15`; branch: `main`; start: `npm run api:start`.
- Server-only environment names: `DATABASE_URL`, `DATABASE_SSL_MODE`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `OPENAI_API_KEY`, `RESEND_API_KEY`, `PORT`, `PLAYWRIGHT_BROWSERS_PATH`.
- `PLAYWRIGHT_BROWSERS_PATH=0` must apply during build and runtime. Install Chromium during the backend build and verify offline launch/PDF generation. The repository's recovered `docs/recovery/SERVICES.md` contains the exact build smoke command.
- `DATABASE_URL` points to analytics. `SUPABASE_URL`/Auth key must agree with the frontend's main Auth project. Do not interchange them.
- The bundle does not automatically recover/reuse production keys or apply a Render Blueprint. This prevents an installer from accidentally overwriting the current service.

## Final owner approval before going live

- [ ] Operator gives a dated restore verification report, with remaining NOT TESTED items visible.
- [ ] New service URLs/keys are matched; required secrets provisioned privately; external tests explicitly authorized.
- [ ] New databases, Storage and Edge Functions are verified; local code and hosted deployments identified separately.
- [ ] Production backup/rollback point retained; old service stays available during cutover.
- [ ] You approve the exact push, deployment and any DNS changes. Until then, leave main and production untouched.

References: [Google web OAuth](https://developers.google.com/identity/protocols/oauth2/web-server), [Lovable external deployment](https://docs.lovable.dev/tips-tricks/external-deployment-hosting), [Supabase local workflow](https://supabase.com/docs/guides/local-development/cli-workflows), [Render environment variables](https://render.com/docs/configure-environment-variables).
