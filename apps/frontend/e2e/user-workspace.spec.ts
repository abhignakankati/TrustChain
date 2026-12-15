import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Milestone F2 User Workspace Flows", () => {
  test("navigates /dashboard, /credentials, /credentials/:id, /access, /activity, /profile with axe-core", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    // Select Active Member demo persona
    await page.getByRole("button", { name: "Choose demo role" }).click();
    await page.getByRole("menuitem", { name: /Alice \(Member\)/i }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
    await expect(page.getByText("Security Posture Score")).toBeVisible();

    const dashAxe = await new AxeBuilder({ page }).analyze();
    expect(dashAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    // Sidebar navigation to Credentials -> Detail
    await page.getByRole("link", { name: "Credentials", exact: true }).click();
    await expect(page).toHaveURL(/\/credentials$/);
    await expect(page.getByText("B.Tech Computer Science Degree")).toBeVisible();

    await page.getByRole("link", { name: /Share & Claims/i }).first().click();
    await expect(page).toHaveURL(/\/credentials\//);
    await expect(page.getByText("Selective Disclosure Builder (Merkle Tree)")).toBeVisible();

    // Sidebar navigation to Resource Access
    await page.getByRole("link", { name: "Resource Access" }).click();
    await expect(page).toHaveURL(/\/access$/);
    await expect(page.getByText("Campus Knowledge Base")).toBeVisible();

    // Sidebar navigation to Approvals
    await page.getByRole("link", { name: "Approvals" }).click();
    await expect(page).toHaveURL(/\/approvals$/);
    await expect(page.getByRole("heading", { name: "Designated Approvals" })).toBeVisible();

    // Sidebar navigation to My Activity
    await page.getByRole("link", { name: "My Activity" }).click();
    await expect(page).toHaveURL(/\/activity$/);
    await expect(page.getByRole("heading", { name: "My Activity" })).toBeVisible();

    // Sidebar navigation to Profile & Security
    await page.getByRole("link", { name: "Profile & Security" }).click();
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByText("Active SIWE Sessions")).toBeVisible();

    const profileAxe = await new AxeBuilder({ page }).analyze();
    expect(profileAxe.violations.filter((v) => v.impact === "critical" || v.impact === "serious")).toEqual([]);

    expect(errors).toEqual([]);
  });
});
