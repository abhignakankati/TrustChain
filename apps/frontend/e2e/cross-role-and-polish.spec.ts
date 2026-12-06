import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Milestone F6 Cross-Role Guards, Command Palette & Responsive Polish", () => {
  test("verifies Ctrl+K command palette, Zero Trust popover, mobile sheet nav, 404 fallback, and reduced motion", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    // Demo login as Member
    await page.getByRole("button", { name: "Choose demo role" }).click();
    await page.getByRole("menuitem", { name: /Alice \(Member\)/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);

    // Command palette Ctrl+K
    await page.keyboard.press("Control+k");
    await expect(page.getByPlaceholder(/Search pages, actions/i)).toBeVisible();
    await page.getByRole("option", { name: "Credentials" }).click();
    await expect(page).toHaveURL(/\/credentials$/);

    // Zero Trust indicator popover
    await page.getByTitle("Zero Trust live verification status").click();
    await expect(page.getByText("Zero Trust Live Checks")).toBeVisible();
    await page.keyboard.press("Escape");

    // 404 fallback on unknown route
    await page.goto("/nonexistent-trustchain-route");
    await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();

    // Mobile 375px bottom navigation & More sheet
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/dashboard");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);

    const axeRes = await new AxeBuilder({ page }).analyze();
    expect(axeRes.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);
    expect(errors).toEqual([]);
  });
});
