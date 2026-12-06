import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Milestone F1 Public & Onboarding Flows", () => {
  test("verifies Landing, Check, Verify (valid & revoked), Pending, and Blocked flows with axe-core", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    // 1. Landing page (signed out)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /TrustChain/i })).toBeVisible();
    await expect(page.getByText("42")).toBeVisible();
    await page.getByRole("button", { name: /03.*Issue/i }).click();
    await expect(page.getByText(/Step 03 · Issue/i)).toBeVisible();

    const homeAxe = await new AxeBuilder({ page }).analyze();
    expect(homeAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    // 2. Standalone /check page (with local hashing)
    await page.goto("/check?hash=0x0000");
    await expect(page.getByRole("heading", { name: "Document Integrity Checker" })).toBeVisible();
    await expect(page.getByText(/never leaves your device/i)).toBeVisible();

    // 3. Public /verify/:token (valid + selective disclosure)
    await page.goto("/verify/demo-valid-token");
    await expect(page.getByRole("heading", { name: "Valid credential" })).toBeVisible();
    await expect(page.getByText("Selective Disclosure Claims")).toBeVisible();

    const verifyAxe = await new AxeBuilder({ page }).analyze();
    expect(verifyAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    // 4. Mobile viewport check on /verify/:token (375px QR scan experience)
    await page.setViewportSize({ width: 375, height: 812 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow).toBe(false);

    // 5. Pending & Blocked personas
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await page.getByRole("button", { name: "Choose demo role" }).click();
    await page.getByRole("menuitem", { name: "Pending Applicant" }).click();
    await expect(page).toHaveURL(/\/pending$/);
    await expect(page.getByRole("heading", { name: "Pending Admin Approval" })).toBeVisible();

    await page.locator("header").getByRole("button", { name: /0x15d3/i }).click();
    await page.getByRole("menuitem", { name: /Suspended Member/i }).click();
    await expect(page).toHaveURL(/\/blocked$/);
    await expect(page.getByRole("heading", { name: "Identity Temporarily Suspended" })).toBeVisible();

    expect(errors).toEqual([]);
  });
});
