# Service verification and recovery access

Read-only audit: November 26, 2026, Los Angeles. Exact observations are in [services-20261126.json](services-20261126.json). No production settings, databases, credentials or DNS were changed. No paid AI, scrape, test email or upload was performed.

## Priority blocker: two main-app identities

| Evidence | Project |
| --- | --- |
| Live website JavaScript and tracked public frontend `.env` | `snlutvotzeijzqdwlank` |
| `supabase/config.toml` and accessible project named `game-changrs-app` | `tpiegapsjeetvwsybjiu` |
| Accessible analytics project | `azgebbtasywunltdhdby` |

The live frontend's Auth settings respond successfully and enable Google/email. The current management account cannot access that project. The configured project also responds successfully and has main-app tables/functions, but that does **not** make it the current production data owner. Keep both mappings unchanged until the owner confirms the intended relationship through Lovable/Supabase settings. A cutover could affect existing users, uploads and grants.

## What passed and what did not

| Service | Verified | Still needed |
| --- | --- | --- |
| GitHub | Public repo, default branch `main`, remote main SHA | Admin/write access, deployment hooks and branch protections |
| Published site | HTTP 200; actual frontend Auth/API host references | Exact deployed commit and signed-in feature checks |
| Render API | Health 200, DB query succeeds, 6 active configs; anonymous protected portal returns 401; expected CORS origin observed | Dashboard access, deployed revision, env bindings, build/start/root/auto-deploy settings, authorized reports |
| Supabase `tpieg…` | Healthy management status; Auth/REST metadata; 12 active functions; 2 public buckets | Whether it should be production; source/schema parity, object bytes, credential validity |
| Supabase analytics | Healthy; REST exposes threat-score/game-plan/report tables; Storage lists no buckets | Fresh DB capture/restore, Render DB binding, all schemas/RLS |
| Supabase `snlut…` | Public Auth settings and production bundle identity | Owning organization access, DB/Auth/Storage/functions/config backup |
| Google OAuth | Code use and provider enabled | Cloud client/project, consent settings, exact redirects and owner login |
| OpenAI/Lovable AI, Resend, Firecrawl | Code dependencies; selected secret names on accessible project | Actual live keys/account access and authorized operation tests |
| DNS | Apex A/NS/MX/SPF observed | Owner account/complete zone; `www` A/CNAME did not resolve in this check |
| Personal OneDrive | Local folder exists; latest date-named folder observed October 4 | Personal account/remote sync verification; new encrypted archive and independent key recovery |

The first Render health request timed out; a bounded retry succeeded. Storage on `tpieg…` initially returned 544, then 200. These observations do not establish the cause or guarantee availability.

The accessible `tpieg…` project names `OPENAI_API_KEY`, `PLATFORM_ADMIN_EMAIL`, `RESEND_API_KEY`, `SITE_URL` plus Supabase built-ins. It does **not** list `LOVABLE_API_KEY` or `FIRECRAWL_API_KEY`, although some functions require them. This is a configuration gap **on that project**, not evidence about the inaccessible live project. Secret values were not printed or persisted. Deployed function status/version is not source equivalence.

No learning tables appeared in the exposed analytics REST schema inspected. This is not proof of absence from every database schema; do not run migrations based solely on that observation.

## Owner access needed next

1. Sign into the Supabase organization that owns `snlutvotzeijzqdwlank`, or use the owning Lovable project to establish backend ownership. Record project IDs/settings without copying secrets into chat.
2. Sign into the actual Render service and Lovable project. Read the connected repository/branch, published/deployed revision, domain, build/root/start/health settings and environment **names**. Compare Auth URL/key project versus analytics DB host privately. Do not save changes.
3. Open the owning Google Cloud OAuth client and email/AI provider accounts. Record recovery ownership, callback/origin settings, sender/domain verification and key-recovery references. Test operations only when separately approved.
4. Verify the personal Microsoft account and independent encryption-key recovery before Stage 6. A local synced-folder path does not prove remote upload.

Credentials belong in an owner-approved password manager or the future encrypted recovery archive, with the archive key stored independently. Git contains names and recovery references, not credential values. A previously pasted password is not a reliable or safe recovery source.

## Hosting verification checklist

Render history/code suggests root `bay-area-u15` and start `npm run api:start`, but current dashboard values remain unverified. Capture actual build command, runtime, branch/auto-deploy setting, health path, env groups and secret ownership before creating a deployment blueprint. [Render's Blueprint reference](https://render.com/docs/blueprint-spec) describes the fields; it does not establish this service's values.

The historical Lovable project URL is `https://lovable.dev/projects/e14399ba-fbf2-42cf-bf82-4c38048ee762`. Treat it as an unverified lead. Confirm the actual project/repo/default-branch integration and published build through the account. [Lovable Git sync documentation](https://docs.lovable.dev/integrations/github) describes the integration, but a Git push is not evidence of this site's published revision.
