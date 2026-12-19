# Bonsais

A multilingual web application for keeping a private bonsai collection.

## Current status

Implemented: email/password accounts, password recovery, per-user collection
creation, editing and search, journal entries, scientific-name suggestions, and interface
translations for English, Spanish, Chinese, Hindi, Arabic and Portuguese.
Arabic uses a right-to-left layout.

Search covers your trees, tree notes, journal notes and work types, and agenda
titles and notes. Results link directly to matching timeline entries and tasks.
On desktop, the magnifying glass beside the language selector opens quick search.
On mobile, the bottom bar opens the collection, search and agenda.
The sign-in scene loops through day and night. Enable reduced motion on
your device for a static illustration.
The full-width tree header blends the chosen cover or latest photo into the
yellow background. Select the cover to open the photo viewer. The journal groups
standalone photos by day and keeps attached photos with their entries. Open a
photo from the cover, journal or gallery to browse the tree's photos by swiping,
using the arrows or pressing the left and right keys. Escape closes the viewer.
Open Photos in the journal heading to compare pictures or manage the cover.
Use the calendar button on a tree to add a reminder without leaving its page.
Above the journal, each active reminder links to its agenda entry and shows
its next uncompleted date from today onward, in the account's time zone.
Overdue occurrences remain available in Agenda.
Add and edit actions open dialogs; deletion has a
separate confirmation. Dialogs block interaction with the page until dismissed. Use the close button
or Escape to return to the previous screen. Date fields support keyboard
entry and a localized calendar with month and year selectors.
Each form disables its submit buttons while its request is pending. Other
forms remain available, and invalid input can be corrected and resubmitted.

Upload up to eight JPEG, PNG or WebP photos (20 MB each) per selection. The
browser resizes images over 4 MB before sending them individually. Photos can
be dated, attached to a saved journal entry, compared in pairs and set as a
cover. Add photos to any new journal entry, or use Add photo without choosing
a journal entry to show the photo on its own date in the timeline. The latest
photo is the default cover. Deleting an entry keeps its photos on the timeline.

Agenda supports one-off, daily, weekly, monthly and yearly reminders. Each
occurrence can create a journal entry on completion. After the first completion
the schedule is locked to preserve history. Open My account from the user icon
to set your display name, time zone and daily email preferences (UTC and off
by default). Changing your password signs you out of all sessions.

## Collection backups

Open **My account → Collection backup** to download a private `.bonsais` file.
It includes the entire collection regardless of search filters: tree details,
journal entries, original stored images, covers and links, reminders, schedules
and completion history. It excludes account settings and credentials. The file
is signed, not encrypted; keep it somewhere safe. Restoration requires the
same account ID and `AUTH_SECRET`. Back up that secret separately before a
server migration; rotating it invalidates existing backups.

Restore with **Keep current data** to add missing records, or **Overwrite**
to replace matching IDs. Neither mode removes records created since export.
Conflicting schedules that would invalidate completed tasks stop the restore.
Keep the tab open during upload. The browser sends up to three photo-sized
parts at a time. PostgreSQL tracks verified parts for 48 hours from the start;
select the same file and mode to resume. Starting another upload replaces an
unfinished upload. Once the server acknowledges the last part, the tab can
close. The server commits the collection and job result atomically. Reopen
My account to check progress. Profile checks and the daily cron reclaim
interrupted processing after a two-minute lease. The cron also removes expired
jobs and abandoned blobs. A failed restore leaves the collection unchanged.

The same dialog accepts portable initial collections. These are **add-only**,
even in overwrite mode. The file contains concatenated photo bytes, then
`INITIAL1` and a UTF-8 JSON array, then the index length (including `INITIAL1`)
as a four-byte unsigned big-endian integer. Each tree has a stable UUID `key`,
`species`, nullable `alias` and `photos` in file order. Each photo has a UTC
`date` (`YYYY-MM-DDTHH:mm:ssZ`), `size` in bytes, MIME `type` and lowercase
SHA-256 hex `digest`. IDs are derived separately for each importing account.

## Local development

Requirements: Node.js 22.12 or newer and a PostgreSQL database. Use a disposable
database for tests. Configure environment variables in a local `.env` file using
`.env.example` as a reference. Never commit credentials.

- `DATABASE_URL`: PostgreSQL connection string.
- `DATABASE_URL_UNPOOLED`: optional direct Neon connection to the same database
  for Prisma on Vercel Production, so migration locks stay on one connection.
  The app continues to use `DATABASE_URL`.
- `AUTH_SECRET`: a randomly generated secret, for example generated with
  `openssl rand -base64 32`.
- `AUTH_URL`: application origin, e.g. `http://localhost:3000`.
- `APP_URL`: optional email link origin. Defaults to `AUTH_URL`, then
  `https://bonsais.mvcha.com` in Vercel Production.
- `RESEND_API_KEY`: required for password resets and daily summaries.
- `RESEND_FROM_EMAIL`: optional sender. `Bonsais <onboarding@resend.dev>`
  only delivers to the Resend account owner. Use a verified domain for other recipients.

- `BLOB_READ_WRITE_TOKEN`: connect a **private** Vercel Blob store or use
  Vercel's OIDC integration with `BLOB_STORE_ID`. Never expose credentials to clients.
- `CRON_SECRET`: generate separately from `AUTH_SECRET` with `openssl rand -hex 32`.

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

## Vercel production

Use the build command from `vercel.json`. Set `AUTH_URL` to
`https://bonsais.mvcha.com` and configure the variables above in Production.
Redeploy after changes. `MissingSecret` means Auth.js cannot see `AUTH_SECRET`;
`RESEND_API_KEY` is unrelated. Do not rotate a working secret on each build.

`npm run vercel-build` checks production authentication and database configuration,
builds Next.js, then checks `prisma migrate status` **only in Production**.
An up-to-date database needs no migration lock. Otherwise the build runs
`prisma migrate deploy` with locking enabled and verifies the status again.
Confirm `DATABASE_URL` targets the intended Neon database and schema and has DDL
permissions. Use an isolated, already migrated database for previews. If `RateLimit`
is missing, check `npx prisma migrate status` against the target. For a non-empty
unmanaged schema, reconcile migration history before retrying; never reset production.
Keep Neon restore points and separate private object backups; restore both to
matching points and verify photo paths before enabling cleanup.

Vercel invokes `/api/cron/daily` around 07:00 UTC. It retries queued Blob
deletions (up to 500/run) and sends nonempty summaries for overdue work, today
and the next seven days (first 100 pending dates per reminder). Deleted photos
become inaccessible immediately. After a tree deletion commits, the app attempts
to delete that tree's files from Blob immediately. Failed batches stay queued
for the daily retry. Failed uploads become eligible for cleanup after
one hour. Monitor cron errors and provider quotas. A failed run can be replayed
with an authenticated GET (`Authorization: Bearer` with the cron secret);
stale claims are reclaimable after 15 minutes. Daily delivery keys are per user
and local date. A missed day rolls outstanding work into the next summary,
not a backdated email. Delivery is best effort, not exactly once.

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
For provider tests start the local app with dummy credentials only,
`CRON_SECRET=local-test-only`, `VERCEL_BLOB_API_URL=http://127.0.0.1:3218`,
`RESEND_BASE_URL=http://127.0.0.1:3218` and a local `AUTH_URL`. Leave
`APP_URL` and `RESEND_FROM_EMAIL` unset to exercise the defaults. Set
`TEST_LOCAL_PROVIDERS=1` on the smoke command. This simulates writes,
deletions, email failure and deduplicated retries, not actual Blob downloads
or inbox delivery.

## Species attribution

Name suggestions use [Catalogue of Life through GBIF](https://www.gbif.org/dataset/7ddf754f-d193-4cc9-b351-99906754a03b),
licensed under CC BY 4.0. Manual species names continue to work if the service
is unavailable.
