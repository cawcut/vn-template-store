import { test, expect } from "../support/fixtures.js";

test("hashtag lists paste as separate chips and keep validation atomic", async ({
  adminPage: page,
}) => {
  await page.goto("/admin/templates");
  await page
    .locator("tbody tr")
    .first()
    .getByRole("button", { name: /^Actions for/ })
    .click();
  await page.getByRole("menuitem", { name: "Edit", exact: true }).click();
  const field = page
    .getByRole("dialog", { name: "Edit Template", exact: true })
    .locator(".admin-input-tag");
  const input = field.locator("input");
  const chips = field.locator(".admin-input-tag-chip > span");
  const clear = async () => {
    const button = field.getByRole("button", {
      name: "Clear tags",
      exact: true,
    });
    if (await button.count()) await button.click();
    await input.focus();
  };
  const paste = async (text: string) => {
    await input.evaluate((element, text) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", text);
      element.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData,
          bubbles: true,
          cancelable: true,
        }),
      );
    }, text);
  };
  await expect(chips.first()).toBeVisible();
  await clear();
  await expect(chips).toHaveCount(0);
  await paste("#123, #562, #789, #1001");
  await expect(chips).toHaveText(["#123", "#562", "#789", "#1001"]);
  await expect(input).toHaveValue("");
  await paste("#123; #NEW\n#new\t#last");
  await expect(chips).toHaveText([
    "#123",
    "#562",
    "#789",
    "#1001",
    "#NEW",
    "#last",
  ]);
  await input.fill("ordinary tag");
  await input.press("Enter");
  await expect(chips.last()).toHaveText("#ordinary tag");
  await input.press("Backspace");
  await expect(chips).toHaveCount(6);
  await paste(`#valid, #${"a".repeat(31)}`);
  await expect(field.getByRole("alert")).toBeVisible();
  await expect(chips).toHaveCount(6);
  await expect(input).toHaveValue(`#valid, #${"a".repeat(31)}`);
  await clear();
  await paste(Array.from({ length: 31 }, (_, index) => `#${index}`).join(", "));
  await expect(field.getByRole("alert")).toBeVisible();
  await expect(chips).toHaveCount(0);
  await input.fill("#one, #two");
  await input.press("Enter");
  await expect(chips).toHaveText(["#one", "#two"]);
  await clear();
  await input.pressSequentially("#asd#xyz#");
  await expect(chips).toHaveText(["#asd", "#xyz"]);
  await expect(input).toHaveValue("#");
  await input.pressSequentially("ASD#");
  await expect(chips).toHaveText(["#asd", "#xyz"]);
  await expect(input).toHaveValue("#");
  await input.fill(`#${"a".repeat(31)}`);
  await input.pressSequentially("#");
  await expect(field.getByRole("alert")).toBeVisible();
  await expect(input).toHaveValue(`#${"a".repeat(31)}#`);
  await expect(chips).toHaveCount(2);
  await input.fill("#composing");
  await input.dispatchEvent("compositionstart");
  await input.pressSequentially("#");
  await expect(input).toHaveValue("#composing#");
  await expect(chips).toHaveCount(2);
  await input.dispatchEvent("compositionend");
  await input.fill("blur tag");
  await input.press("Tab");
  await expect(chips.last()).toHaveText("#blur tag");
});
