# Hatmee IT Academy

Laravel 13 · MySQL 8 · Inertia + React + TypeScript.

- Migration plan: `docs/MIGRATION_PLAN.md`
- cPanel deployment: `docs/DEPLOY_CPANEL.md`

```sh
composer install && npm install
cp .env.example .env && php artisan key:generate
php artisan migrate && npm run dev
```
