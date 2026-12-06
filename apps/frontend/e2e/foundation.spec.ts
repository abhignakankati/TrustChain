import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Milestone F0 Foundation & Component Gallery", () => {
  test("renders component gallery, interactive visuals, dark mode, command palette, and passes axe-core", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/dev/components");

    await expect(page.getByRole("heading", { name: "Component Gallery" })).toBeVisible();
    await expect(page.getByText("Demo data").first()).toBeVisible();

    // Verify Interactive Visuals tab
    await page.getByRole("tab", { name: "Interactive Visuals" }).click();
    await expect(page.getByRole("heading", { name: "Risk Gauge" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Merkle Tree Selective Disclosure" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Hash-Chain Audit Timeline" })).toBeVisible();

    // Toggle a Merkle claim
    await expect(page.getByText("2 of 5 disclosed")).toBeVisible();
    await page.getByRole("switch", { name: "Disclose CGPA" }).click();
    await expect(page.getByText("3 of 5 disclosed")).toBeVisible();

    // Run hash-chain integrity check
    await page.getByRole("button", { name: "Run check" }).click();
    await expect(page.getByText("batch-003")).toBeVisible();

    // Verify Data & States tab + DataTable filtering
    await page.getByRole("tab", { name: "Data & States" }).click();
    const filterInput = page.getByPlaceholder("Filter audit events…").first();
    await filterInput.fill("CredentialIssued");
    await expect(page.locator("table").getByText("CredentialIssued")).toBeVisible();

    // Back to Tokens & Badges for accessibility audit in Light mode
    await page.getByRole("tab", { name: "Tokens & Badges" }).click();
    const lightAxe = await new AxeBuilder({ page }).analyze();
    const lightSevere = lightAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    expect(lightSevere).toEqual([]);

    // Toggle Dark mode
    await page.getByRole("button", { name: /Change theme/i }).click();
    await page.getByRole("menuitem", { name: "Dark" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    const darkAxe = await new AxeBuilder({ page }).analyze();
    const darkSevere = darkAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious");
    expect(darkSevere).toEqual([]);

    // Demo wallet sign-in + Zero Trust indicator + Admin workspace isolation
    await page.getByRole("button", { name: "Connect Wallet" }).click();
    await expect(page.getByRole("button", { name: /Zero Trust status/i })).toBeVisible();
    const sidebar = page.getByRole("navigation", { name: "Sidebar navigation" });
    await expect(sidebar).toBeVisible();
    await expect(sidebar).toContainText("Pending Approvals");
    await expect(sidebar).not.toContainText("Credentials");

    // Switch to Member persona -> isolated User workspace + /admin redirect guard
    await page.locator("header").getByRole("button", { name: /0xf39f/i }).click();
    await page.getByRole("menuitem", { name: /Alice/i }).click();
    await expect(sidebar).toContainText("Credentials");
    await expect(sidebar).not.toContainText("Pending Approvals");
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/dashboard$/);

    // Open Command Palette via Ctrl+K
    await page.keyboard.press("Control+k");
    await expect(page.getByPlaceholder("Search pages, actions, or security tools…")).toBeVisible();
    await page.keyboard.press("Escape");

    // 404 route
    await page.goto("/nonexistent-route");
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();

    // Check responsive viewports (375px and 768px) for zero horizontal overflow
    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/dev/components");
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(hasOverflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });
});
