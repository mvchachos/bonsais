# Bonsais

An in-progress, multilingual web application for keeping a private bonsai collection.
It is **not ready for production**.

## Current status

Implemented: email/password accounts, password recovery, per-user collection
creation, editing and search, journal entries, scientific-name suggestions, and interface
translations for English, Spanish, Chinese, Hindi, Arabic and Portuguese.
Arabic uses a right-to-left layout.

Still to implement: private image uploads and photo comparison, reminders,
recurring tasks, email digests, deployment configuration,
and production hardening. The database includes preliminary models for some of
these features; their presence does not mean the features are available.

## Local development

Requirements: Node.js 22.12 or newer and a PostgreSQL database. Use a disposable
database for tests. Configure environment variables in a local `.env` file using
`.env.example` as a reference. Never commit credentials.

- `DATABASE_URL`: PostgreSQL connection string.
- `AUTH_SECRET`: a randomly generated secret, for example generated with
  `openssl rand -base64 32`.
- `AUTH_URL`: application origin, e.g. `http://localhost:3000`.
- `APP_URL`: trusted application origin used to construct password-reset links.
- `RESEND_API_KEY` and `RESEND_FROM_EMAIL`: required for password-reset email;
  the sending domain must be verified with Resend.

`BLOB_READ_WRITE_TOKEN` and `CRON_SECRET` are reserved for future work and are
not yet used. Do not configure production services until the remaining work has
been completed and reviewed.

```sh
npm install
npx prisma migrate deploy
npm run dev
```

Prisma reads `.env` through `prisma.config.ts`. Next.js also reads `.env.local`;
if using that file, provide `DATABASE_URL` to Prisma separately.
The build does not require `DATABASE_URL`, but the application needs it at
runtime for authentication and collection operations, and migrations need it
when they run. Configure it for each deployed environment, such as Vercel
Production and Preview, before using those features.

## Checks

```sh
npm test
npm run test:build
npm run typecheck
npm run build
```

For the HTTP smoke test, first start the application on port 3217 against a
**disposable test database**, then set `TEST_DATABASE_URL` to that same database
and run `npm run test:smoke`. The test creates accounts and records and makes a
live request to GBIF. Do not run it against production or personal data.

## Species attribution

Name suggestions use [Catalogue of Life through GBIF](https://www.gbif.org/dataset/7ddf754f-d193-4cc9-b351-99906754a03b),
licensed under CC BY 4.0. Manual species names continue to work if the service
is unavailable.
