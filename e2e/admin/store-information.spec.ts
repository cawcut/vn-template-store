import { test, expect } from "../support/fixtures.js";

test("general store information validates, saves and appears in the footer", async ({
  adminPage: page,
}) => {
  await page.goto("/admin/settings/general");
  const operator = page.getByRole("textbox", {
    name: "Store Operator",
    exact: true,
  });
  await expect(operator).toHaveAttribute(
    "placeholder",
    "Company, team, or individual name",
  );
  await operator.fill("Sample Studio");
  const terms = page.getByRole("textbox", {
    name: "Terms of Service URL",
    exact: true,
  });
  await terms.fill("ftp://example.com/terms");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(
    page.getByText("Enter a valid URL starting with http:// or https://.", {
      exact: true,
    }),
  ).toBeVisible();
  await terms.fill("http://intranet/terms");
  await page
    .getByRole("textbox", { name: "Support Contact", exact: true })
    .fill("support@example.com");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Save Changes", exact: true }),
  ).toHaveCount(0);
  await page.reload();
  await expect(operator).toHaveValue("Sample Studio");
  await page.goto("/");
  await expect(page.locator("footer")).toContainText(
    "Operated by Sample Studio",
  );
  await expect(
    page.locator("footer").getByRole("link", { name: "Contact Support" }),
  ).toHaveAttribute("href", "mailto:support@example.com");
  await expect(
    page
      .locator("footer")
      .getByRole("link", { name: "Terms of Service", exact: true }),
  ).toHaveAttribute("href", "http://intranet/terms");
  await page.setViewportSize({ width: 390, height: 844 });
  const footer = page.locator("footer");
  const selectors = [
    ".showcase-footer-brand",
    ".showcase-footer-operator",
    ".showcase-footer-actions",
    "nav",
  ];
  let previousBottom = 0;
  for (const selector of selectors) {
    const box = await footer.locator(selector).boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y).toBeGreaterThanOrEqual(previousBottom);
    expect(box!.x + box!.width).toBeLessThanOrEqual(390);
    previousBottom = box!.y + box!.height;
  }
});

test("saving another general field preserves contact updated after the form loaded", async ({
  adminPage: page,
  adminApi,
}) => {
  await page.goto("/admin/settings/general");
  const operator = page.getByRole("textbox", {
    name: "Store Operator",
    exact: true,
  });
  await expect(operator).toBeEnabled();
  await operator.fill("Concurrent Update Studio");
  const latest = await (await adminApi.get("/api/admin/presentation")).json();
  const response = await adminApi.put("/api/admin/presentation", {
    data: { ...latest, contact: "new-contact@example.com" },
  });
  expect(response.ok()).toBeTruthy();
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Save Changes", exact: true }),
  ).toHaveCount(0);
  const saved = await (await adminApi.get("/api/admin/presentation")).json();
  expect(saved.operator).toBe("Concurrent Update Studio");
  expect(saved.contact).toBe("new-contact@example.com");
});

test("admin tab title follows saved store name and survives refresh", async ({
  adminPage: page,
}) => {
  await page.goto("/admin/settings/general");
  await page
    .getByRole("textbox", { name: "Name", exact: true })
    .fill("Studio Tab Name");
  await page.getByRole("button", { name: "Save Changes", exact: true }).click();
  await expect(page).toHaveTitle("Studio Tab Name");
  await page.reload();
  await expect(page).toHaveTitle("Studio Tab Name");
});
