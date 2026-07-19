import { expect, test } from "@playwright/test";

import {
  startDatabase,
  stopDatabase,
} from "./database-control.js";

test("shows loading before the API becomes healthy", async ({ page }) => {
  await page.route("**/api/v1/health/ready", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 200));
    await route.continue();
  });

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Service status" })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Checking API");
  await expect(page.getByRole("status")).toHaveText("API healthy");
});

test("recovers through the visible retry flow after a database outage", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("API healthy");

  await stopDatabase();
  await page.reload();
  await expect(page.getByRole("status")).toHaveText("API unavailable");

  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("status")).toHaveText("API unavailable");

  await startDatabase();
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByRole("status")).toHaveText("API healthy");

  const visibleText = await page.locator("body").innerText();
  expect(visibleText).not.toContain("API_INTERNAL_URL");
  expect(visibleText).not.toContain("postgresql://");
  expect(visibleText).not.toContain("SELECT 1");
});
