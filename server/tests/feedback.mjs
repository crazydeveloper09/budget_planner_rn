import assert from "node:assert/strict";
import test from "node:test";
import router from "../src/routes/feedback.ts";

const route = router.stack.find(layer => layer.route?.path === "/feedback").route;
const handle = route.stack.at(-1).handle;
const feedback = {
  kind: "issue", title: " Błąd w ustawieniach ", description: " Opis błędu ",
  email: "tester@example.com", version: "1.0", platform: "ios",
};

async function submit(body) {
  const result = {};
  await handle({ body }, {
    status(code) { result.status = code; return this; },
    json(data) { result.json = data; },
  });
  return result;
}

test("feedback creates typed ClickUp tasks and handles invalid or unavailable submissions", async (t) => {
  const originalToken = process.env.CLICKUP_API_TOKEN;
  const originalList = process.env.CLICKUP_LIST_ID;
  t.after(() => {
    for (const [name, value] of [["CLICKUP_API_TOKEN", originalToken], ["CLICKUP_LIST_ID", originalList]]) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  delete process.env.CLICKUP_API_TOKEN;
  const upstream = t.mock.method(globalThis, "fetch", async () => ({ ok: true }));
  assert.equal((await submit({ ...feedback, email: "invalid" })).status, 400);
  assert.equal((await submit(feedback)).status, 503);
  assert.equal(upstream.mock.callCount(), 0);

  process.env.CLICKUP_API_TOKEN = "test-token";
  process.env.CLICKUP_LIST_ID = "123";
  assert.equal((await submit(feedback)).status, 201);
  assert.equal((await submit({ ...feedback, kind: "suggestion", email: "" })).status, 201);
  const [url, options] = upstream.mock.calls[0].arguments;
  assert.equal(url, "https://api.clickup.com/api/v2/list/123/task");
  assert.equal(options.headers.Authorization, "test-token");
  assert.deepEqual(JSON.parse(options.body), {
    name: "[Uwaga] Błąd w ustawieniach",
    description: "Opis błędu\n\nPlatforma: ios\nWersja aplikacji: 1.0\nE-mail kontaktowy: tester@example.com",
  });
  const suggestion = JSON.parse(upstream.mock.calls[1].arguments[1].body);
  assert.match(suggestion.name, /^\[Pomysł\]/);
  assert.doesNotMatch(suggestion.description, /E-mail/);

  upstream.mock.mockImplementation(async () => ({ ok: false }));
  assert.equal((await submit(feedback)).status, 502);
});
