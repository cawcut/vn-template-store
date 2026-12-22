import assert from "node:assert/strict";
import test from "node:test";
import { PUBLIC_URL, publishTemplate, signInReady, startServer } from "./helpers/server.js";

test("tags aggregate legacy and prefixed tags, count templates, and hide unlisted tags", async (t) => {
  const app = await startServer(t);
  await publishTemplate(app, { title: "One", tags: "Travel,#travel,#Ocean" });
  await publishTemplate(app, { title: "Two", tags: "#Travel" });
  const hidden = await publishTemplate(app, {
    title: "Hidden",
    tags: "Secret",
  });
  const cookie = await signInReady(app);
  const update = await app.inject({
    method: "PATCH",
    url: `/api/admin/templates/${hidden.id}`,
    headers: { cookie, origin: PUBLIC_URL },
    payload: { status: "unlisted" },
  });
  assert.equal(update.statusCode, 200);
  const response = await app.inject("/api/public/tags");
  assert.equal(response.statusCode, 200);
  assert.deepEqual(
    response
      .json()
      .items.map((tag: { name: string; template_count: number }) => [
        tag.name.toLowerCase(),
        tag.template_count,
      ]),
    [
      ["#travel", 2],
      ["#ocean", 1],
    ],
  );
  assert.equal(
    (await app.inject("/api/public/tags?q=%23TRAV&limit=1")).json().items
      .length,
    1,
  );
  assert.deepEqual(
    (await app.inject("/api/public/tags?q=missing")).json().items,
    [],
  );
  assert.equal((await app.inject("/api/public/tags?limit=0")).statusCode, 400);
  assert.equal((await app.inject("/api/public/tags?q=a&q=b")).statusCode, 400);
  assert.equal((await app.inject("/api/admin/tags")).statusCode, 401);
  const admin = await app.inject({
    url: "/api/admin/tags?q=secret",
    headers: { cookie, origin: PUBLIC_URL },
  });
  assert.equal(admin.json().items[0].name, "#Secret");
  const search = await app.inject("/api/public/templates/search?tag=%23travel");
  assert.equal(search.json().total, 2);
  const bulk = await app.inject({ method: 'PATCH', url: '/api/admin/templates', headers: { cookie, origin: PUBLIC_URL }, payload: { ids: [hidden.id], remove_tags: ['#Secret'], add_tags: ['#Travel'] } });
  assert.equal(bulk.statusCode, 200);
  const detail = await app.inject({ url: `/api/admin/templates/${hidden.id}`, headers: { cookie } });
  assert.deepEqual(detail.json().tags, ['#Travel']);

});
