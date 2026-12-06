import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Milestone F4 Admin & Security Console Flows", () => {
  test("navigates all 6 admin routes with interactive checks and axe-core", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    await page.getByRole("button", { name: "Choose demo role" }).click();
    await page.getByRole("menuitem", { name: /Deployer Admin/i }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole("heading", { name: "Pending approvals" })).toBeVisible();

    const adminAxe = await new AxeBuilder({ page }).analyze();
    expect(adminAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    for (const [label, urlPattern, heading] of [
      ["Users & Roles", /\/admin\/users$/, "Users & Roles"],
      ["Access & Resources", /\/admin\/access$/, "Resources & Access Controls"],
      ["Audit & Integrity", /\/admin\/audit$/, "Audit & Merkle Integrity"],
      ["Security & Policy", /\/admin\/security$/, "Security & Policy Engine"],
      ["System Health", /\/admin\/health$/, "System Health & Telemetry"],
    ] as const) {
      await page.getByRole("link", { name: label, exact: true }).click();
      await expect(page).toHaveURL(urlPattern);
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();

      const axeRes = await new AxeBuilder({ page }).analyze();
      expect(axeRes.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);
    }

    expect(errors).toEqual([]);
  });
});
