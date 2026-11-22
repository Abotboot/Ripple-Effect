# Deploy Ripple without Netlify

Target domain: `arippleeffectinitiative.org`. The current code is a Next.js application with Node.js API routes and a PostgreSQL database, not a WordPress theme or a static export. The domain's Porkbun WordPress preview cannot run this application unchanged. DNS alone does not replace hosting.

## Server deployment

Use a host supporting a persistent Node.js process, HTTPS, environment variables and outbound PostgreSQL connectivity. Build from the repository root:

```sh
npm ci --include=dev
npm run build
npm start
```

`npm ci` runs the Prisma client-generation postinstall hook; it does not run database migrations or seed data. The installed Next.js version requires Node.js 20.9 or later. Set `PORT` to the host's assigned port and `NODE_ENV=production`. Put the application behind the host's HTTPS reverse proxy; forward all routes, including `/api/*`, `/_next/*` and `/images/*`.

Runtime environment:

- `DATABASE_URL` and `DIRECT_URL`: current PostgreSQL connection settings, transferred through the selected host's secret settings. Never include these values in Git, browser bundles, or a public archive.
- `TRUSTED_ORIGINS` is optional. Set a comma-separated list of full origins, such as `https://arippleeffectinitiative.org,https://www.arippleeffectinitiative.org`.
  Each write request must match an entry exactly. When unset, use `X-Forwarded-Host` if present and `Host` otherwise, including the port on localhost.
- A non-empty `ADMIN_PASSWORD` takes precedence over the password argument to `scripts/maintenance/create-admin.ts`. Use at least 12 characters.
  Set it privately when running the script. The application does not need it at runtime.

Database: the blog needs one additive table. Run `prisma/migrations/20261025_blog_posts/migration.sql` once (for example in Neon's SQL editor); it is safe to run again. Until it has run, the site works and simply shows no announcements, and the crew desk says the table is missing. Do not run `db:push`, `db:reset` or `db:seed` against production.

Admin accounts and sessions live in PostgreSQL, shared with the full site: anyone who could sign in to the old admin page signs in to the crew desk (`/admin`) with the same email and password. New accounts: `scripts/maintenance/create-admin.ts`.

## Cutover prerequisites

### Prepared free deployment

The existing Neon `Ripple` production branch contains the application's tables and is on the Free plan. Render service `arei-web` (`srv-danjglajnfac738rpj00`) uses Node 22, GitHub `Abotboot/Ripple-Effect`, branch `main`, Ohio region, build `npm ci --include=dev && npm run build`, start `npm start`, and `PORT=10000`. Including development dependencies explicitly keeps TypeScript and Tailwind available when `NODE_ENV=production` is set. Preview: `https://arei-web.onrender.com`. Credentials are configured privately with the user's approval; they are not stored in this document.

Render Free sleeps after idle periods and shares workspace limits. At preparation the dashboard showed 750 instance hours, 5 GB bandwidth, 500 build minutes, and two included custom domains per month. This removes the Netlify dependency, not usage limits. No payment method or paid compute is needed for this configuration. Confirm deployment succeeds and the database connection works before changing DNS.

1. Select and authorize the replacement hosting account. No replacement hosting plan or subscription has been purchased.
2. Deploy this same application to the host's preview URL and securely configure its runtime environment.
3. Verify the home page, the blog, crew sign-in at `/admin`, publishing and removing an announcement, and HTTPS. Local browser checks do not verify production database connectivity.
4. Save the existing DNS records, then change only the app's web records to the host's supplied destination. Preserve mail and unrelated records. Set up the root domain and `www` with a single canonical redirect after certificate issuance.
5. Verify public access independently of the WordPress administrator's session. The current Porkbun draft is unpublished and is not a working deployment of Ripple.

No DNS records, WordPress content, database records, or hosting subscriptions were changed during preparation.
