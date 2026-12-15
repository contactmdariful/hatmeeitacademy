# Deploying to cPanel with GitHub Actions

Workflow: `.github/workflows/deploy.yml` (runs on push to `main`, or manually).
It builds PHP + frontend on GitHub, uploads via SSH/rsync, then runs `scripts/server-post-deploy.sh`.

## Repository secrets (Settings → Secrets and variables → Actions)
Already set: `SSH_HOST`, `SSH_PORT`, `SSH_USER`, `SSH_PRIVATE_KEY`, `SSH_KEY_PASSPHRASE`,
`DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`, `SUPABASE_URL`, `SUPABASE_DB_URL`, `SUPABASE_SERVICE_ROLE_KEY`.

Still needed:
| Secret | Meaning |
|---|---|
| `DEPLOY_PATH` | Absolute app folder on the server, e.g. `/home/CPANELUSER/hatmee_app` (outside `public_html`) |
| `APP_URL` | Final site URL, e.g. `https://yourdomain.com` |
| `PHP_BIN` | Optional. PHP 8.3 binary if `php` is older, e.g. `/opt/cpanel/ea-php83/root/usr/bin/php` |
| `CREDENTIALS_ENCRYPTION_KEY` (+ `_NEXT`) | From the old project, to import saved provider credentials |

## One-time cPanel setup
1. PHP 8.3 selected for the domain (MultiPHP Manager); enable `pdo_mysql`, `mbstring`, `intl`, `gd`, `zip`, `fileinfo`.
2. Domain document root → `DEPLOY_PATH/public` (Domains → Manage). If not changeable, symlink `public_html` → `DEPLOY_PATH/public`.
3. MySQL database + user created and attached (values already in secrets).
4. Cron job every minute: `cd DEPLOY_PATH && php artisan schedule:run >> /dev/null 2>&1`
5. Queue (no Supervisor on shared hosting) runs from the scheduler with `--stop-when-empty`.

## Notes
- `.env` is created once on the server from `.env.example` + secrets and is never overwritten.
- Never commit database dumps or `.env`. Keep this repository **private**.
