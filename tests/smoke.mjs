import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import pg from "pg";
import { createServer } from "node:http";

const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3217";
const password = "temporary-test-password";
const identifier = crypto.randomUUID();
const databaseUrl = process.env.TEST_DATABASE_URL;
if (!databaseUrl) throw new Error("TEST_DATABASE_URL must point to a disposable database");

class Client {
  cookies = new Map();

  async request(path, options = {}) {
    const headers = new Headers(options.headers);
    headers.set("origin", base);
    headers.set("x-vercel-forwarded-for", `test-${identifier}`);
    if (this.cookies.size) {
      headers.set("cookie", [...this.cookies].map(([key, value]) => `${key}=${value}`).join("; "));
    }

    const response = await fetch(new URL(path, base), { ...options, headers, redirect: "manual" });
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const separator = pair.indexOf("=");
      this.cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
    }

    return response;
  }

  async submit(path, field, values, suppliedHtml) {
    let html = suppliedHtml;
    if (!html) {
      const page = await this.request(path);
      assert.equal(page.status, 200);
      html = await page.text();
    }
    const forms = html.match(/<form\b[\s\S]*?<\/form>/g) ?? [];
    const form = forms.find(item => field instanceof RegExp ? field.test(item) : item.includes(`name="${field}"`));
    assert.ok(form, `Form with ${field} was not found`);
    const data = new FormData();
    const actionInputs = (form.match(/<input\b[^>]*>/g) ?? []).filter((input) => /name="\$ACTION_/.test(input));
    assert.ok(actionInputs.length, "Server action was not found");
    for (const input of actionInputs) {
      const name = input.match(/name="([^"]+)"/)?.[1];
      const value = input.match(/value="([^"]*)"/)?.[1] ?? "";
      assert.ok(name);
      data.set(name, value.replaceAll("&quot;", '"').replaceAll("&#x27;", "'").replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&"));
    }
    for (const [name, value] of Object.entries(values)) data.set(name, value);

    return this.request(path, { method: "POST", body: data });
  }
}

async function signupAndLogin(client, email) {
  const signup = await client.submit("/signup", "confirmPassword", { email, password, confirmPassword: password });
  assert.equal(signup.status, 303);
  assert.match(signup.headers.get("location") ?? "", /\/login\?registered=1/);

  const login = await client.submit("/login", "password", { email, password });
  assert.equal(login.status, 303);
  assert.match(login.headers.get("location") ?? "", /\/collection/);
}

const first = new Client();
const second = new Client();
const firstEmail = `first-${identifier}@example.invalid`;
await signupAndLogin(first, firstEmail);
await signupAndLogin(second, `second-${identifier}@example.invalid`);
assert.equal((await new Client().request("/profile")).status, 307);
const profile = await first.submit("/profile", "timezone", { displayName: "Test gardener", timezone: "Europe/Madrid" });
assert.match(profile.headers.get("location") ?? "", /\/profile\?saved=1/);
assert.match(await (await first.request("/profile")).text(), /Test gardener/);
assert.doesNotMatch(await (await second.request("/profile")).text(), /Test gardener/);

const created = await first.submit("/collection", "species", {
  species: `Acer-${identifier}`, alias: "Private test tree", acquired: "", notes: "Sunny terrace",
});
assert.equal(created.status, 303);
const collection = await (await first.request("/collection")).text();
assert.match(collection, new RegExp(identifier));
assert.match(await (await first.request("/collection?q=private%20TEST")).text(), new RegExp(identifier));
assert.match(await (await first.request("/collection?q=acer-")).text(), new RegExp(identifier));
assert.doesNotMatch(await (await first.request("/collection?q=nomatch")).text(), new RegExp(identifier));
assert.doesNotMatch(await (await first.request("/collection?q=%25")).text(), new RegExp(identifier));
assert.doesNotMatch(await (await second.request(`/collection?q=${identifier}`)).text(), new RegExp(`Acer-${identifier}`));
const detailPath = collection.match(/href="(\/collection\/[0-9a-f-]{36})"/)?.[1];
assert.ok(detailPath, "Created bonsai detail link was not found");
assert.equal((await second.request(detailPath)).status, 404);
const ownerDetail = await (await first.request(detailPath)).text();
assert.doesNotMatch(ownerDetail, /class="tree-agenda"|href="#(?:journal|photos)"|aria-controls="photos"/);
assert.match(ownerDetail, /aria-controls="add-reminder"/);
const forbiddenUpdate = await second.submit(detailPath, "species", {
  species: "Unauthorized", alias: "", origin: "", acquired: "", price: "", notes: "",
}, ownerDetail);
assert.equal(forbiddenUpdate.status, 404);
const entry = await first.submit(detailPath, "kind", { kind: "repotting", performed: "2025-02-28", notes: "Journal test" });
assert.equal(entry.status, 303);
assert.match(await (await first.request(detailPath)).text(), /Journal test/);
assert.match(await (await first.request("/collection?q=terrace")).text(), new RegExp(identifier));
assert.match(await (await first.request("/collection?q=JOURNAL")).text(), new RegExp(`${detailPath}#entry-`));
assert.doesNotMatch(await (await second.request("/collection?q=journal")).text(), /#entry-/);
assert.doesNotMatch(await (await second.request("/collection")).text(), new RegExp(identifier));
assert.equal((await new Client().request("/collection")).status, 307);
assert.equal((await new Client().request("/api/species?q=Acer")).status, 401);

const response = await first.request("/api/species?q=Acer");
assert.equal(response.status, 200);
const suggestions = await response.json();
assert.ok(suggestions.some((suggestion) => suggestion.name.startsWith("Acer")));

const language = await second.submit("/collection", "locale", { locale: "ar" });
assert.equal(language.status, 200);
assert.match(await (await second.request("/collection")).text(), /dir="rtl"/);

const database = new pg.Client({ connectionString: databaseUrl });
await database.connect();
try {
  const photoId = crypto.randomUUID();
  const bonsaiId = detailPath.split("/").at(-1);
  await database.query(
    'INSERT INTO "Photo" (id, "bonsaiId", pathname, "takenOn") VALUES ($1, $2, $3, CURRENT_DATE)',
    [photoId, bonsaiId, `test/${photoId}`],
  );
  assert.equal((await new Client().request(`/api/photos/${photoId}`)).status, 401);
  assert.equal((await second.request(`/api/photos/${photoId}`)).status, 404);
  assert.equal((await first.request("/api/photos/not-a-uuid")).status, 404);
  assert.match(await (await first.request("/collection")).text(), new RegExp(photoId));
  const photoDetail = await (await first.request(detailPath)).text();
  assert.match(photoDetail, new RegExp(`class="tree-portrait" href="/api/photos/${photoId}"`));
  assert.match(photoDetail, /aria-controls="photos"/);
  assert.match(photoDetail, /<dialog id="photos"/);
  const sameDayId = crypto.randomUUID();
  await database.query(
    'INSERT INTO "Photo" (id, "bonsaiId", pathname, "takenOn") SELECT $1, "bonsaiId", $2, "takenOn" FROM "Photo" WHERE id = $3',
    [sameDayId, `test/${sameDayId}`, photoId],
  );
  const grouped = await (await first.request(detailPath)).text();
  const groups = grouped.match(/<div class="event-photos">[\s\S]*?<\/div>/g) ?? [];
  assert.equal(groups.length, 1);
  assert.ok(groups[0].includes(photoId) && groups[0].includes(sameDayId));
  await database.query('DELETE FROM "Photo" WHERE id = $1', [sameDayId]);
  const upload = new FormData();
  upload.set("bonsaiId", bonsaiId);
  upload.set("takenOn", "2025-02-28");
  upload.set("photo", new Blob(["not a valid photo"], { type: "image/png" }), "bad.png");
  const options = { method: "POST", body: upload, headers: { "x-photo-upload": "1" } };
  assert.equal((await second.request("/api/photos", options)).status, 404);
  assert.equal((await first.request("/api/photos", options)).status, 415);
  assert.equal((await first.request("/api/cron/daily")).status, 401);

  const today = new Date().toISOString().slice(0, 10);
  const reminder = { bonsaiId, title: "Trim branches", recurrence: "daily", startOn: today, notes: "Test notes" };
  const future = { title: "Winter inspection", recurrence: "once", startOn: "2099-12-19" };
  assert.equal((await second.submit(detailPath, "title", future, ownerDetail)).status, 404);
  const added = await first.submit(detailPath, "title", future, ownerDetail);
  assert.equal(added.status, 303);
  assert.ok(added.headers.get("location")?.endsWith(detailPath));
  assert.match(await (await first.request(detailPath)).text(), /<aside[^>]*>.*2099-12-19.*Winter inspection.*<\/aside>/s);
  const agenda = await (await first.request("/agenda")).text();
  assert.doesNotMatch(agenda, />Email reminders<\/a>/);
  assert.equal((await second.submit("/agenda", "bonsaiId", reminder, agenda)).status, 404);
  assert.equal((await first.submit("/agenda", "bonsaiId", reminder, agenda)).status, 303);
  const treeAgenda = (await (await first.request(detailPath)).text()).match(/<aside[^>]*>[\s\S]*?<\/aside>/)?.[0] ?? "";
  assert.match(treeAgenda, /Trim branches.*Winter inspection/s);
  assert.equal(treeAgenda.match(/Trim branches/g)?.length, 1);
  const pending = await (await first.request("/agenda")).text();
  assert.match(pending, /Trim branches/);
  for (const term of ["branches", "notes"]) {
    assert.match(await (await first.request(`/collection?q=${term}`)).text(), /href="\/agenda#task-/);
    assert.doesNotMatch(await (await second.request(`/collection?q=${term}`)).text(), /Trim branches/);
  }
  assert.doesNotMatch(await (await second.request("/agenda")).text(), /Trim branches/);
  const completion = { dueOn: today, kind: "pruning", addToJournal: "on" };
  assert.equal((await second.submit("/agenda", "dueOn", completion, pending)).status, 404);
  const attempts = await Promise.all([1, 2].map(() => first.submit("/agenda", "dueOn", completion, pending)));
  assert.deepEqual(attempts.map(res => res.status), [303, 303]);
  const work = await database.query('SELECT id FROM "Entry" WHERE "bonsaiId" = $1 AND kind = $2', [bonsaiId, "pruning"]);
  assert.equal(work.rowCount, 1);
  const updated = await (await first.request("/agenda")).text();
  assert.match(updated.replaceAll("<!-- -->", ""), /Completed: 1/);
  const afterCompletion = (await (await first.request(detailPath)).text()).match(/<aside[^>]*>[\s\S]*?<\/aside>/)?.[0] ?? "";
  const tomorrow = new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10);
  assert.match(afterCompletion, new RegExp(`datetime="${tomorrow}".*Trim branches`, "is"));
  await database.query('DELETE FROM "Photo" WHERE id = $1', [photoId]);
  assert.equal((await database.query('SELECT 1 FROM "BlobCleanup" WHERE pathname = $1', [`test/${photoId}`])).rowCount, 1);

  if (process.env.TEST_LOCAL_PROVIDERS === "1") {
    assert.equal(base, "http://127.0.0.1:3217");
    const emails = [];
    const deleted = [];
    const server = createServer(async (req, res) => {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      res.setHeader("Content-Type", "application/json");
      if (req.method === "PUT") {
        const pathname = new URL(req.url, base).searchParams.get("pathname");
        res.end(JSON.stringify({ pathname, url: `https://local.private.blob.vercel-storage.com/${pathname}`, contentType: "image/png" }));
      } else if (req.url === "/delete") {
        deleted.push(...JSON.parse(body).urls);
        res.end("{}");
      } else if (req.url === "/emails") {
        emails.push({ ...JSON.parse(body), key: req.headers["idempotency-key"] });
        if (emails.length === 1) {
          res.writeHead(429).end(JSON.stringify({ name: "rate_limit_exceeded", message: "Retry" }));

          return;
        }
        res.end(JSON.stringify({ id: crypto.randomUUID() }));
      } else {
        res.writeHead(404).end();
      }
    });
    await new Promise((resolve, reject) => server.once("error", reject).listen(3218, "127.0.0.1", resolve));
    try {
      const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
      upload.set("photo", new Blob([png], { type: "image/png" }), "tree.png");
      upload.set("kind", "repotting");
      upload.set("performed", "2025-02-30");
      upload.set("notes", "Spring roots");
      assert.equal((await first.request("/api/photos", options)).status, 400);
      upload.set("performed", "2025-03-01");
      const attached = await first.request("/api/photos", options);
      assert.equal(attached.status, 201);
      const { entryId } = await attached.json();
      assert.ok(entryId);
      upload.delete("kind");
      upload.delete("performed");
      upload.delete("notes");
      upload.set("entryId", entryId);
      assert.equal((await first.request("/api/photos", options)).status, 201);
      const linked = await database.query(
        `SELECT p.id FROM "Photo" p JOIN "Entry" e ON e.id = p."entryId"
         WHERE e.id = $1 AND e.notes = 'Spring roots' AND e.kind = 'repotting' AND e."performedOn" = '2025-03-01'`,
        [entryId],
      );
      assert.equal(linked.rowCount, 2);
      upload.delete("entryId");
      const standalone = await first.request("/api/photos", options);
      assert.equal(standalone.status, 201);
      assert.equal((await standalone.json()).entryId, null);
      const timeline = await (await first.request(detailPath)).text();
      assert.match(timeline, new RegExp(`id="entry-${entryId}"`));
      const portrait = timeline.match(/class="tree-portrait" href="\/api\/photos\/([^"]+)"/)?.[1];
      assert.ok(linked.rows.some(photo => photo.id === portrait));
      assert.match(timeline, new RegExp(`<dialog id="edit-${entryId}"`));
      assert.match(timeline, /id="photo-[a-f0-9-]+"/);
      upload.set("entryId", work.rows[0].id);
      assert.equal((await first.request("/api/photos", options)).status, 201);
      const stored = await database.query('SELECT id, pathname FROM "Photo" WHERE "entryId" = $1', [work.rows[0].id]);
      assert.equal(stored.rowCount, 1);
      assert.match(await (await first.request(detailPath)).text(), new RegExp(stored.rows[0].id));
      const run = () => first.request("/api/cron/daily", { headers: { authorization: "Bearer local-test-only" } });
      assert.equal((await run()).status, 200);
      assert.equal(emails.length, 0);
      assert.ok(deleted.includes(`test/${photoId}`));
      assert.ok(!deleted.includes(stored.rows[0].pathname));
      const prefs = await first.submit("/profile", "timezone", { timezone: "UTC", emailReminders: "on" });
      assert.equal(prefs.status, 303);
      assert.equal((await run()).status, 500);
      const runs = await Promise.all([run(), run()]);
      assert.deepEqual(runs.map(res => res.status), [200, 200]);
      assert.equal((await run()).status, 200);
      assert.equal(emails.length, 2);
      assert.equal(emails[0].key, emails[1].key);
      assert.match(emails[0].key, /^agenda\//);
      assert.match(emails[0].text, /Trim branches/);
      assert.ok(emails[0].to.includes(firstEmail));
      const sender = process.env.RESEND_FROM_EMAIL?.trim() || "Bonsais <onboarding@resend.dev>";
      assert.equal(emails[0].from, sender);
      assert.ok(emails[0].text.includes(`${base}/agenda`));
      const recovery = await first.submit("/forgot-password", "email", { email: firstEmail });
      assert.match(recovery.headers.get("location") ?? "", /forgot-password\?sent=1/);
      assert.equal(emails.length, 3);
      assert.equal(emails[2].from, sender);
      assert.ok(emails[2].text.includes(`${base}/reset-password?token=`));
      assert.equal((await first.submit("/profile", "timezone", { timezone: "UTC" })).status, 303);

      const photos = await database.query('SELECT pathname FROM "Photo" WHERE "bonsaiId" = $1', [bonsaiId]);
      const paths = photos.rows.map(row => row.pathname);
      const before = deleted.length;
      const treeForm = /class="[^"]*confirm-delete/;
      assert.equal((await second.submit(detailPath, treeForm, {}, timeline)).status, 404);
      assert.equal(deleted.length, before);
      assert.equal((await first.submit(detailPath, treeForm, {}, timeline)).status, 303);
      assert.deepEqual(deleted.slice(before).sort(), paths.sort());
      assert.equal((await database.query('SELECT 1 FROM "BlobCleanup" WHERE pathname = ANY($1)', [paths])).rowCount, 0);
    } finally {
      server.close();
    }
  }

  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  await database.query('UPDATE "User" SET "resetTokenHash" = $1, "resetExpiresAt" = NOW() + INTERVAL \'1 hour\' WHERE email = $2', [tokenHash, firstEmail]);
  const path = `/reset-password?token=${token}`;
  const newPassword = "another-temporary-test-password";
  const reset = await first.submit(path, "confirmPassword", { token, password: newPassword, confirmPassword: newPassword });
  assert.match(reset.headers.get("location") ?? "", /\/login\?reset=1/);
  assert.equal((await first.request("/collection")).status, 307);
  const replay = await first.submit(path, "confirmPassword", { token, password: newPassword, confirmPassword: newPassword });
  assert.match(replay.headers.get("location") ?? "", /\/reset-password\?error=invalid/);
  const owner = new Client();
  const relogin = await owner.submit("/login", "password", { email: firstEmail, password: newPassword });
  assert.match(relogin.headers.get("location") ?? "", /\/collection/);
  const change = { password, confirmPassword: password };
  const rejected = await owner.submit("/profile", "currentPassword", { ...change, currentPassword: "incorrect" });
  assert.match(rejected.headers.get("location") ?? "", /\/profile\?error=password/);
  const changed = await owner.submit("/profile", "currentPassword", { ...change, currentPassword: newPassword });
  assert.match(changed.headers.get("location") ?? "", /\/login\?reset=1/);
  assert.equal((await owner.request("/profile")).status, 307);
  const afterChange = await owner.submit("/login", "password", { email: firstEmail, password });
  assert.match(afterChange.headers.get("location") ?? "", /\/collection/);
} finally {
  await database.end();
}

console.log("Accounts, private collection, photos, agenda, species search and RTL checks passed.");
