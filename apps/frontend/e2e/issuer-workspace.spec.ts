import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Milestone F3 Issuer Workspace Flows", () => {
  test("navigates /issuer and /issuer/registry, tests wizard steps, claims editor, and axe-core", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    // Select University Issuer demo persona
    await page.getByRole("button", { name: "Choose demo role" }).click();
    await page.getByRole("menuitem", { name: /University Issuer/i }).click();
    await expect(page).toHaveURL(/\/issuer$/);
    await expect(page.getByRole("heading", { name: "Issue Credentials" })).toBeVisible();

    const issuerAxe = await new AxeBuilder({ page }).analyze();
    expect(issuerAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    // Step 1 -> Step 2 in wizard
    await page.getByRole("button", { name: "Use Alice demo wallet" }).click();
    await page.getByRole("button", { name: /Preset: Academic Degree/i }).click();
    await page.getByRole("button", { name: /Next: Document & Claims/i }).click();
    await expect(page.getByText(/Selective Disclosure Claims/i)).toBeVisible();

    // Navigate to Issued Registry
    await page.getByRole("link", { name: "Issued Registry", exact: true }).click();
    await expect(page).toHaveURL(/\/issuer\/registry$/);
    await expect(page.getByRole("heading", { name: "Issued Registry" })).toBeVisible();

    const registryAxe = await new AxeBuilder({ page }).analyze();
    expect(registryAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    expect(errors).toEqual([]);
  });
});
