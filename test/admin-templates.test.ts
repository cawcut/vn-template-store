import assert from "node:assert/strict";
import test from "node:test";

import {
  PUBLIC_URL,
  type StoreApp,
  publishTemplate,
  signInReady,
  startServer,
} from "./helpers/server.js";

async function setup(t: test.TestContext) {
  const app = await startServer(t);
  const cookie = await signInReady(app);
  const admin = (
    method: "GET" | "PATCH" | "DELETE",
    url: string,
    payload?: unknown,
  ) =>
    app.inject({
      method,
      url,
      headers: { cookie, origin: PUBLIC_URL },
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
  return { app, admin };
}

async function appDetail(
  app: StoreApp,
  template: { id: number; uuid: string },
) {
  const byId = (
    await app.inject({
      method: "GET",
      url: `/vnflow/api/v1/public/template/${template.id}`,
    })
  ).json();
  const byUuid = (
    await app.inject({
      method: "GET",
      url: `/vnflow/api/v1/public/template/unique_id/${template.uuid}`,
    })
  ).json();
  return { byId, byUuid };
}

test("the admin list shows every template, listed or not, newest first", async (t) => {
  const { app, admin } = await setup(t);
  const first = await publishTemplate(
    app,
    { title: "First", tags: "x" },
    { cover: true },
  );
  const second = await publishTemplate(app, { title: "Second" });
  await admin("PATCH", `/api/admin/templates/${first.id}`, {
    status: "unlisted",
  });

  const list = (
    await admin("GET", "/api/admin/templates?page=1&page_size=10")
  ).json();
  assert.equal(list.total, 2);
  assert.deepEqual(
    list.items.map((item: { id: number; status: string }) => [
      item.id,
      item.status,
    ]),
    [
      [second.id, "listed"],
      [first.id, "unlisted"],
    ],
  );
  const item = list.items[1];
  assert.equal(item.title, "First");
  assert.deepEqual(item.tags, ["x"]);
  assert.equal(item.cover_url, first.background);
  assert.ok(item.created_at);

  const unlisted = (
    await admin("GET", "/api/admin/templates?status=unlisted")
  ).json();
  assert.deepEqual(
    unlisted.items.map((entry: { id: number }) => entry.id),
    [first.id],
  );
});

test("admin detail previews an unlisted template without exposing it publicly", async (t) => {
  const { app, admin } = await setup(t);
  const template = await publishTemplate(
    app,
    { title: "Preview only" },
    { cover: true },
  );
  await admin("PATCH", `/api/admin/templates/${template.id}`, {
    status: "unlisted",
  });

  const detail = await admin("GET", `/api/admin/templates/${template.id}`);
  assert.equal(detail.statusCode, 200);
  assert.equal(detail.json().title, "Preview only");
  assert.equal(detail.json().status, "unlisted");
  assert.equal(detail.json().cover_url, template.background);
  assert.equal(
    (
      await app.inject({
        method: "GET",
        url: `/api/public/templates/${template.id}`,
      })
    ).statusCode,
    404,
  );
  assert.equal(
    (
      await app.inject({
        method: "GET",
        url: `/api/admin/templates/${template.id}`,
      })
    ).statusCode,
    401,
  );
});

test("editing title, description and tags shows everywhere", async (t) => {
  const { app, admin } = await setup(t);
  const template = await publishTemplate(app, {
    title: "Old",
    description: "old text",
    tags: "a,b",
  });

  const edited = await admin("PATCH", `/api/admin/templates/${template.id}`, {
    title: "  New title ",
    description: "New description",
    tags: [" travel ", "summer", ""],
  });
  assert.equal(edited.statusCode, 200);
  assert.equal(edited.json().title, "New title");
  assert.deepEqual(edited.json().tags, ["travel", "summer"]);

  const { byId } = await appDetail(app, template);
  assert.equal(byId.data.title, "New title");
  assert.equal(byId.data.description, "New description");
  assert.equal(byId.data.tags, "travel,summer");
  const showcase = (
    await app.inject({
      method: "GET",
      url: `/api/public/templates/${template.id}`,
    })
  ).json();
  assert.equal(showcase.title, "New title");

  // Fields left out stay as they were.
  await admin("PATCH", `/api/admin/templates/${template.id}`, {
    title: "Only title",
  });
  const after = (await admin("GET", "/api/admin/templates")).json().items[0];
  assert.equal(after.title, "Only title");
  assert.equal(after.description, "New description");
});

test("edits use the same limits as publishing", async (t) => {
  const { app, admin } = await setup(t);
  const template = await publishTemplate(app);
  const cases: Array<[string, unknown]> = [
    ["an empty title", { title: "  " }],
    ["a title over 128 characters", { title: "x".repeat(129) }],
    ["a description over 512 characters", { description: "x".repeat(513) }],
    [
      "more than 30 tags",
      { tags: Array.from({ length: 31 }, (_, i) => `t${i}`) },
    ],
    ["a tag over 30 characters", { tags: ["x".repeat(31)] }],
    ["a tag with a comma", { tags: ["a,b"] }],
    ["tags that are not a list", { tags: "a,b" }],
    ["an unknown status", { status: "hidden" }],
  ];
  for (const [name, payload] of cases) {
    const response = await admin(
      "PATCH",
      `/api/admin/templates/${template.id}`,
      payload,
    );
    assert.equal(response.statusCode, 400, name);
  }
});

test("an unlisted template disappears for the public and the app until listed again", async (t) => {
  const { app, admin } = await setup(t);
  const template = await publishTemplate(app);
  await admin("PATCH", `/api/admin/templates/${template.id}`, {
    status: "unlisted",
  });

  const hidden = await appDetail(app, template);
  assert.equal(hidden.byId.code, 302000003);
  assert.equal(hidden.byUuid.code, 302000003);
  assert.equal(
    (
      await app.inject({
        method: "GET",
        url: `/api/public/templates/${template.id}`,
      })
    ).statusCode,
    404,
  );
  assert.equal(
    (await app.inject({ method: "GET", url: "/api/public/templates" })).json()
      .total,
    0,
  );
  await app.inject({
    method: "POST",
    url: `/vnflow/api/v1/public/template/apply/${template.id}`,
  });

  await admin("PATCH", `/api/admin/templates/${template.id}`, {
    status: "listed",
  });
  const shown = await appDetail(app, template);
  assert.equal(shown.byId.code, 1);
  assert.equal(
    shown.byId.data.apply_num,
    0,
    "Use reports while unlisted do not count",
  );
});

test("a deleted template is gone everywhere and cannot be edited", async (t) => {
  const { app, admin } = await setup(t);
  const template = await publishTemplate(app);
  const deleted = await admin("DELETE", `/api/admin/templates/${template.id}`);
  assert.equal(deleted.statusCode, 204);

  assert.equal((await admin("GET", "/api/admin/templates")).json().total, 0);
  assert.equal((await appDetail(app, template)).byUuid.code, 302000003);
  assert.equal(
    (
      await admin("PATCH", `/api/admin/templates/${template.id}`, {
        title: "Back",
      })
    ).statusCode,
    404,
  );
  assert.equal(
    (await admin("DELETE", `/api/admin/templates/${template.id}`)).statusCode,
    404,
  );
});

test("unknown templates are a 404", async (t) => {
  const { admin } = await setup(t);
  assert.equal(
    (await admin("PATCH", "/api/admin/templates/999", { title: "x" }))
      .statusCode,
    404,
  );
  assert.equal(
    (await admin("DELETE", "/api/admin/templates/abc")).statusCode,
    404,
  );
});

test("admin search matches all pages, respects status, and treats wildcard characters literally", async (t) => {
  const { app, admin } = await setup(t);
  const first = await publishTemplate(app, {
    title: "Alpha 100%",
    description: "Winter",
    tags: "holiday",
  });
  const second = await publishTemplate(app, { title: "Alpha_beta" });
  await publishTemplate(app, { title: "Other" });
  await admin("PATCH", `/api/admin/templates/${first.id}`, {
    status: "unlisted",
  });
  const search = (query: string) =>
    admin("GET", `/api/admin/templates?${query}`).then((response) => {
      assert.equal(response.statusCode, 200);
      return response.json();
    });
  const byId = await search(`q=${first.id}`);
  assert.equal(byId.total, 1);
  assert.deepEqual(
    byId.items.map((item: { id: number }) => item.id),
    [first.id],
  );
  assert.equal((await search(`q=${first.id}&status=listed`)).total, 0);
  assert.equal((await search(`q=%20${first.id}%20&status=unlisted`)).total, 1);
  assert.equal((await search("q=999999999")).total, 0);
  const page = await search("q=ALPHA&page_size=1&page=2");
  assert.equal(page.total, 2);
  assert.deepEqual(
    page.items.map((item: { id: number }) => item.id),
    [first.id],
  );
  const filtered = await search("q=alpha&status=listed");
  assert.equal(filtered.total, 1);
  assert.equal(filtered.items[0].id, second.id);
  for (const query of ["100%", "winter", "HOLIDAY"]) {
    const result = await search(`q=${encodeURIComponent(query)}`);
    assert.equal(result.total, 1);
    assert.equal(result.items[0].id, first.id);
  }
  assert.equal((await search("q=_")).total, 1);
  assert.equal((await search("q=missing")).total, 0);
  assert.equal((await search("q=%20%20")).total, 3);
});

test("admin header sorting applies before pagination and retains filters", async (t) => {
  const { app, admin } = await setup(t);
  await publishTemplate(app, { title: "Bravo", tags: "sorting" });
  await publishTemplate(app, { title: "alpha", tags: "sorting" });
  await publishTemplate(app, { title: "Charlie", tags: "sorting" });
  const titles = async (query: string) => {
    const response = await admin("GET", `/api/admin/templates?${query}`);
    assert.equal(response.statusCode, 200);
    return response.json().items.map((item: { title: string }) => item.title);
  };
  assert.deepEqual(
    await titles("sort_by=title&sort_direction=asc&page_size=1&page=1"),
    ["alpha"],
  );
  assert.deepEqual(
    await titles("sort_by=title&sort_direction=asc&page_size=1&page=2"),
    ["Bravo"],
  );
  assert.deepEqual(await titles("sort_by=title&q=sorting&status=listed"), [
    "Charlie",
    "Bravo",
    "alpha",
  ]);
  assert.deepEqual(await titles("sort_by=category&sort_direction=asc"), [
    "Charlie",
    "alpha",
    "Bravo",
  ]);
  assert.equal(
    (await admin("GET", "/api/admin/templates?sort_by=title;DROP")).statusCode,
    400,
  );
  assert.equal(
    (await admin("GET", "/api/admin/templates?sort_direction=invalid"))
      .statusCode,
    400,
  );
});

test("Admin saves a Korean slug and preserves the template ID and mobile app link", async (t) => {
  const { app, admin } = await setup(t);
  const template = await publishTemplate(
    app,
    { title: "街头写真" },
    { cover: true },
  );
  const edit = `/api/admin/templates/${template.id}`;
  const detail = `/api/public/templates/${template.id}`;
  const initial = (await app.inject(detail)).json();
  assert.equal(
    initial.path,
    `/template/${encodeURIComponent("街头写真")}/${template.id}`,
  );
  assert.equal((await admin("GET", edit)).json().slug, "街头写真");

  const result = await admin("PATCH", edit, {
    title: "스트리트 스냅",
    slug: null,
  });
  assert.equal(result.statusCode, 200, result.body);
  assert.equal(result.json().slug, "스트리트-스냅");
  const updated = (await app.inject(detail)).json();
  assert.equal(
    updated.path,
    `/template/${encodeURIComponent("스트리트-스냅")}/${template.id}`,
  );
  assert.equal(updated.app_link, initial.app_link);
  const old = await app.inject(initial.path);
  assert.equal(old.statusCode, 404);
  assert.equal(old.headers.location, undefined);

  const other = await publishTemplate(app, { title: "Another template" });
  const otherEdit = `/api/admin/templates/${other.id}`;
  assert.equal(
    (
      await admin("PATCH", otherEdit, {
        title: "Should not change",
        slug: "스트리트-스냅",
      })
    ).statusCode,
    409,
  );
  assert.equal(
    (await admin("GET", otherEdit)).json().title,
    "Another template",
  );
  assert.equal(
    (await admin("PATCH", otherEdit, { slug: "letters/slash" })).statusCode,
    400,
  );
  const generated = await admin("PATCH", otherEdit, {
    title: "스트리트 스냅",
    slug: null,
  });
  assert.equal(generated.json().slug, `스트리트-스냅-${other.id}`);
});
