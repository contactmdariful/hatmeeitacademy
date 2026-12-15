# Hatmee IT Academy — React/Supabase → Laravel/MySQL migration plan

Source: `contactmdariful/hatmee-learning-hub` (TanStack Start + Supabase/Postgres).
Target: this repo — Laravel 13, MySQL 8, Inertia + React + TypeScript, cPanel first, VPS later.

## Inventory of the source system
- 60 tables, 67 SQL functions, 100+ triggers, 118 RLS policies, ~26 RPC calls, ~400 TS/TSX files.
- Auth: Supabase Auth (bcrypt hashes are importable into Laravel unchanged).
- Storage: private `media` bucket served through `/media/*`.
- Payments: bKash, PayStation (server verification, locked finalize function).
- Comms: Resend email, BulkSMS BD, outbox with retries. Tracking: Meta CAPI, TikTok, GA4.

## Mapping
| Supabase / Postgres | Laravel / MySQL |
|---|---|
| RLS policies, `has_permission`, `has_role` | Policies, Gates, permission middleware |
| SECURITY DEFINER RPCs (finalize_payment, save_course_builder, change_account_role …) | Service classes in DB transactions with `lockForUpdate()` |
| Triggers (audit, guards, slug redirects, page versions) | Model observers + DB constraints; MySQL triggers only where atomic integrity needs them |
| pg_cron scheduled publish | Laravel Scheduler (cron every minute) |
| Supabase Auth + portals (admin / student / mentor) | Sessions for web, Sanctum tokens for the mobile app |
| Storage bucket | `storage/app` private disk + signed/sandboxed media route |
| Realtime / SSE chat | Polling now (cPanel); Reverb on VPS later |
| `jsonb` | MySQL `JSON` |
| Encrypted `integration_credentials` (AES-GCM, SHA-256 of key) | Re-implemented decrypt to import old rows, then Laravel `Crypt` |

## Phases
1. **Foundation** — Laravel skeleton, deploy workflow, MySQL config (this commit).
2. **Schema** — 60 tables as Laravel migrations (utf8mb4), seeders for roles/permissions.
3. **Data import** — one-off command on the server pulls from Supabase (pooler URL) into MySQL; row counts and money totals verified per table. Storage files copied with checksums. Never committed to Git.
4. **Auth & RBAC** — exclusive access types, active-profile checks, separate portals.
5. **Public site & CMS** — pages, blog, FAQ, redirects, SEO (sitemap/robots/manifest), homepage sections.
6. **LMS** — courses, builder, lessons, quizzes, assignments, certificates, previews.
7. **Checkout & payments** — bKash/PayStation, verified finalize, refunds, membership.
8. **Mentor & finance** — compensation terms, immutable earnings, payouts.
9. **Support & comms** — tickets/live chat, outbox, Resend/SMS, tracking/CAPI.
10. **Parity testing & cutover** — compare against the old system, rehearse, then switch DNS.
11. **Android app** — after VPS; reuses the same API.

## Rules carried over from the old project
- Server owns price/auth/enrollment; Purchase events only from verified payments.
- Provider credentials are write-only and encrypted; no page receives a secret.
- Append-only privacy/consent records; audit log for sensitive actions.
- Bangla/English content in single text fields (no per-language columns).
