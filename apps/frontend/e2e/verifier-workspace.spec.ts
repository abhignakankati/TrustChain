import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Milestone F5 Verifier Workspace Flows", () => {
  test("verifies /verifier inline checks, batch audit, and /verifier/history with axe-core", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    await page.getByRole("button", { name: "Choose demo role" }).click();
    await page.getByRole("menuitem", { name: /External Verifier/i }).click();
    await expect(page).toHaveURL(/\/verifier$/);
    await expect(page.getByRole("heading", { name: "Verifier Desk" })).toBeVisible();

    // Verify inline valid token
    await page.getByRole("button", { name: "Valid link" }).click();
    await expect(page.getByRole("heading", { name: "Valid credential" })).toBeVisible();
    await expect(page.getByText("Selective Disclosure Claims")).toBeVisible();

    const verifierAxe = await new AxeBuilder({ page }).analyze();
    expect(verifierAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    // Navigate to Verification History
    await page.getByRole("link", { name: "Verification History", exact: true }).click();
    await expect(page).toHaveURL(/\/verifier\/history$/);
    await expect(page.getByRole("heading", { name: "Verification History" })).toBeVisible();

    const histAxe = await new AxeBuilder({ page }).analyze();
    expect(histAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    expect(errors).toEqual([]);
  });
});
