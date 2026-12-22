import { test, expect } from "../support/fixtures.js";
import { collectionRow } from "../support/actions.js";

test("collection template counts link to templates only when nonzero", async ({
  adminPage: page,
  data,
}) => {
  const row = collectionRow(page, data.travel.name);
  const link = row.getByRole("button", { name: /templates in/ });
  await expect(link).toHaveText("30");
  await expect(link).toHaveClass(/ui-button-inline/);
  await expect(link).toHaveAttribute("data-tone", "emphasis");
  await expect(row.locator("td").last().getByRole("link")).toHaveCount(0);
  await expect(row.locator("td").last()).toHaveCSS("width", "48px");
  await link.click();
  await expect(page).toHaveURL(
    new RegExp(`/admin/collections/${data.travel.id}/templates$`),
  );
  await expect(
    page.getByRole("dialog", { name: "Edit Collection" }),
  ).toHaveCount(0);
  await page.goto("/admin/collections");
  const emptyRow = collectionRow(page, data.empty.name);
  await expect(emptyRow.getByRole("gridcell", { name: "0", exact: true })).toHaveText("0");
  await expect(emptyRow.getByRole("button", { name: /templates in/ })).toHaveCount(0);
});
