import { test, expect } from "@playwright/test";

const collections = Array.from({ length: 5 }, (_, index) => ({
  id: index + 1,
  uuid: `mobile-${index + 1}`,
  name: `Mobile collection ${index + 1}`,
  featured: false,
  cover_url: "",
  banner_url: "",
  description: "",
  template_count: 1,
}));

for (const interaction of ["tap", "swipe"]) {
  test(`mobile ${interaction} keeps animation during browser toolbar resize`, async ({
    page,
    context,
    browserName,
  }) => {
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.route(/\/api\/public\/collections(?:\?.*)?$/, (route) =>
      route.fulfill({ json: { items: collections } }),
    );
    await page.goto("/");
    await page.addStyleTag({
      content: ".collection-featured { --duration-collection-carousel: .5s; }",
    });
    const stage = page.locator(".collection-carousel-stage");
    await expect(stage.locator("[data-current] .collection-card")).toHaveCount(
      1,
    );
    if (interaction === "tap") {
      await page
        .getByRole("button", { name: "Next collection", exact: true })
        .tap();
    } else if (browserName === "webkit") {
      await stage.locator("[data-current]").evaluate((element) => {
        const dispatch = (type: string, key: string, x: number) => {
          const event = new Event(type, { bubbles: true });
          Object.defineProperty(event, key, {
            value: [{ identifier: 1, clientX: x, clientY: 200 }],
          });
          element.dispatchEvent(event);
        };
        dispatch("touchstart", "touches", 320);
        dispatch("touchend", "changedTouches", 60);
      });
    } else {
      const bounds = await stage.boundingBox();
      const client = await context.newCDPSession(page);
      const y = bounds!.y + 60;
      await client.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [{ x: 320, y }],
      });
      for (const x of [280, 220, 160, 100, 60]) {
        await client.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x, y }],
        });
      }
      await client.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
      await client.detach();
    }
    await expect(stage).toHaveAttribute("data-animating", "true");
    await stage.evaluate((element) => {
      element.getAnimations({ subtree: true }).forEach((animation) => {
        if (
          animation.effect instanceof KeyframeEffect &&
          animation.effect.target instanceof HTMLElement &&
          animation.effect.target.matches("[data-current], [data-outgoing]")
        ) {
          if (animation.effect.getTiming().duration !== 500)
            throw new Error("Carousel duration must be 500 milliseconds");
          animation.pause();
          animation.currentTime = 120;
        }
      });
    });
    const size = page.viewportSize()!;
    await page.setViewportSize({ width: size.width, height: size.height - 48 });
    await page.evaluate(() => window.dispatchEvent(new Event("resize")));
    await expect(stage).toHaveAttribute("data-animating", "true");
    expect(
      await stage
        .locator("[data-current]")
        .evaluate(
          (element) => new DOMMatrix(getComputedStyle(element).transform).m41,
        ),
    ).toBeGreaterThan(0);
    await stage.evaluate((element) =>
      element
        .getAnimations({ subtree: true })
        .forEach((animation) => animation.play()),
    );
    await expect(stage).not.toHaveAttribute("data-animating", "true");
    await expect(stage.locator("[data-current] h2")).toHaveText(
      "Mobile collection 2",
    );
  });
}
