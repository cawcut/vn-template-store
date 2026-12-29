import { test, expect } from "../support/fixtures.js";

for (const width of [1440, 390]) {
  for (const deployment of ["aws_cloudformation", "docker_compose"]) {
    test(`software update states for ${deployment} at ${width}`, async ({
      adminPage: page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      let available = false;
      await page.route("**/api/admin/software-update", (route) =>
        route.fulfill({
          json: {
            current_version: "0.7.1",
            status: available ? "available" : "up_to_date",
            deployment_type: deployment,
            update_action:
              deployment === "aws_cloudformation" ? "in_app" : "manual",
            release: available
              ? {
                  version: "0.7.2",
                  notes:
                    "## Changed\n\n- **Release fixture notes**\n- Read the [guide](https://example.com/guide).\n\n```sh\ndocker compose pull\n```\n\n| Item | Status |\n| --- | --- |\n| Update | Ready |\n\n<script>window.releaseNotesInjected = true</script>",
                  minimum_version: "0.7.0",
                }
              : null,
            in_app_upgrade: deployment === "aws_cloudformation",
            upgrade_url: null,
          },
        }),
      );
      await page.goto("/admin/settings/software-updates");
      await expect(
        page.getByText("You're up to date.", { exact: true }),
      ).toBeVisible();
      const guide = page.getByRole("link", {
        name: "View Docker Update Guide",
      });
      await expect(guide).toHaveCount(deployment === "docker_compose" ? 1 : 0);
      available = true;
      await page.reload();
      await expect(
        page.getByText("Version 0.7.2 is available.", { exact: true }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "Release Notes", exact: true })
        .click();
      await expect(page.getByRole("dialog")).toContainText(
        "Release fixture notes",
      );
      const notes = page.getByRole("dialog");
      await expect(
        notes.getByRole("heading", { name: "Changed", exact: true }),
      ).toBeVisible();
      await expect(notes.getByRole("listitem")).toHaveCount(2);
      await expect(notes.locator("strong")).toHaveText("Release fixture notes");
      await expect(
        notes.getByRole("link", { name: "guide", exact: true }),
      ).toHaveAttribute("href", "https://example.com/guide");
      await expect(notes.locator("pre code")).toContainText(
        "docker compose pull",
      );
      await expect(notes.getByRole("table")).toBeVisible();
      await expect(notes.locator("script")).toHaveCount(0);
      await page.getByRole("button", { name: "Close", exact: true }).click();
      await expect(
        page.getByRole("button", { name: "Upgrade", exact: true }),
      ).toHaveCount(deployment === "aws_cloudformation" ? 1 : 0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (deployment !== "aws_cloudformation") return;
      let posts = 0;
      const execution = {
        execution_id: "11111111-1111-4111-8111-111111111111",
        target_version: "0.7.2",
        status: "running",
      };
      await page.route("**/api/admin/software-upgrade", async (route) => {
        posts++;
        expect(route.request().postDataJSON().target_version).toBe("0.7.2");
        await route.fulfill({ json: execution });
      });
      await page.route("**/api/admin/software-upgrade/*", (route) =>
        route.fulfill({ json: execution }),
      );
      await page.getByRole("button", { name: "Upgrade", exact: true }).click();
      await expect(
        page.getByText("Upgrading to 0.7.2...", { exact: true }),
      ).toBeVisible();
      await expect(page.getByRole("dialog")).toHaveCount(0);
      const progress = page.getByRole("progressbar", {
        name: "Upgrading to 0.7.2...",
        exact: true,
      });
      await expect(progress).toBeVisible();
      await expect(progress).not.toHaveAttribute("aria-valuenow");

      expect(posts).toBe(1);
      execution.status = "failed";
      await expect(
        page
          .getByRole("status")
          .filter({ hasText: "Upgrade to 0.7.2 failed." }),
      ).toBeVisible({ timeout: 10000 });
      execution.status = "running";
      await page.getByRole("button", { name: "Retry", exact: true }).click();
      await expect(
        page.getByText("Upgrading to 0.7.2...", { exact: true }),
      ).toBeVisible();
      expect(posts).toBe(2);
    });
  }
}

test("upgrade submission survives settings navigation before the request completes", async ({
  adminPage: page,
}) => {
  await page.route("**/api/admin/software-update", (route) =>
    route.fulfill({
      json: {
        current_version: "0.7.1",
        status: "available",
        deployment_type: "aws_cloudformation",
        update_action: "in_app",
        in_app_upgrade: true,
        upgrade_url: null,
        release: {
          version: "0.7.2",
          notes: "Fixture notes",
          minimum_version: "0.7.0",
        },
      },
    }),
  );
  const execution = {
    execution_id: "22222222-2222-4222-8222-222222222222",
    target_version: "0.7.2",
    status: "running",
  };
  let finishSubmission!: () => void;
  const submitted = new Promise<void>((resolve) => {
    finishSubmission = resolve;
  });
  let posts = 0;
  await page.route("**/api/admin/software-upgrade", async (route) => {
    posts++;
    await submitted;
    await route.fulfill({ json: execution });
  });
  await page.route("**/api/admin/software-upgrade/*", (route) =>
    route.fulfill({ json: execution }),
  );
  await page.goto("/admin/settings/software-updates");
  await page.getByRole("button", { name: "Upgrade", exact: true }).click();
  await expect(page.getByRole("progressbar")).toBeVisible();
  await page.getByRole("link", { name: "General", exact: true }).click();
  await page
    .getByRole("link", { name: "Software Updates", exact: true })
    .click();
  try {
    await expect(page.getByRole("progressbar")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Upgrade", exact: true }),
    ).toHaveCount(0);
  } finally {
    finishSubmission();
  }
  await expect(
    page.getByText("Upgrading to 0.7.2...", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "General", exact: true }).click();
  await page
    .getByRole("link", { name: "Software Updates", exact: true })
    .click();
  await expect(page.getByRole("progressbar")).toBeVisible();
  expect(posts).toBe(1);
  await page.reload();
  await expect(page.getByRole("progressbar")).toBeVisible();
  await page.getByRole("link", { name: "General", exact: true }).click();
  execution.status = "succeeded";
  await page
    .getByRole("link", { name: "Software Updates", exact: true })
    .click();
  await expect(
    page.getByText("You're up to date.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("0.7.2", { exact: true })).toBeVisible();
  await expect(page.getByText("0.7.1", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Upgrade", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Version 0.7.2 is available.", { exact: true }),
  ).toHaveCount(0);
});

test("upgrade completion remains visible without leaving the page", async ({
  adminPage: page,
}) => {
  const execution = {
    execution_id: "33333333-3333-4333-8333-333333333333",
    target_version: "0.7.2",
    status: "running",
  };
  let updateRequests = 0;
  let finishRefresh!: () => void;
  const refreshReady = new Promise<void>((resolve) => {
    finishRefresh = resolve;
  });
  await page.route("**/api/admin/software-update", async (route) => {
    updateRequests++;
    if (execution.status === "succeeded") await refreshReady;
    return route.fulfill({
      json: {
        current_version: "0.7.1",
        status: execution.status === "succeeded" ? "up_to_date" : "available",
        deployment_type: "aws_cloudformation",
        update_action: "in_app",
        in_app_upgrade: true,
        upgrade_url: null,
        release:
          execution.status === "succeeded"
            ? null
            : {
                version: "0.7.2",
                notes: "Fixture notes",
                minimum_version: "0.7.0",
              },
      },
    });
  });
  await page.route("**/api/admin/software-upgrade", (route) =>
    route.fulfill({ json: execution }),
  );
  await page.route("**/api/admin/software-upgrade/*", (route) =>
    route.fulfill({ json: execution }),
  );
  await page.goto("/admin/settings/software-updates");
  await page.getByRole("button", { name: "Upgrade", exact: true }).click();
  await expect(page.getByRole("progressbar")).toBeVisible();
  const requestsBeforeSuccess = updateRequests;
  execution.status = "succeeded";
  await expect(
    page.getByText("You're up to date.", { exact: true }),
  ).toBeVisible({
    timeout: 10000,
  });
  await expect
    .poll(() => updateRequests)
    .toBeGreaterThan(requestsBeforeSuccess);
  await expect(page.getByText("0.7.2", { exact: true })).toBeVisible();
  const refreshed = page.waitForResponse((response) =>
    response.url().endsWith("/api/admin/software-update"),
  );
  finishRefresh();
  await refreshed;
  await expect(page.getByText("0.7.2", { exact: true })).toBeVisible();
  await expect(page.getByText("0.7.1", { exact: true })).toHaveCount(0);
  await expect(
    page.getByRole("status").filter({ hasText: "You're up to date." }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Upgrade", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText("Version 0.7.2 is available.", { exact: true }),
  ).toHaveCount(0);
});
