import { expect, test } from "@playwright/test";

test.describe("Auth Routing & Responsive Layout Smoke E2E", () => {
  test("unauthenticated visits to /teacher and /student redirect to /login", async ({
    page,
  }) => {
    await page.goto("/teacher");
    await expect(page).toHaveURL(/\/login/);

    await page.goto("/student");
    await expect(page).toHaveURL(/\/login/);
  });

  test("login page renders cleanly, switches role tabs, and validates empty inputs", async ({
    page,
  }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    await expect(
      page.getByRole("tab", { name: "Teacher Portal" }),
    ).toBeVisible();
    await expect(
      page.getByRole("tab", { name: "Student Portal" }),
    ).toBeVisible();

    await page.getByRole("tab", { name: "Student Portal" }).click();
    await expect(
      page.getByRole("button", { name: /Sign in as Student/i }),
    ).toBeVisible();

    // Submit empty form to confirm client-side validation error state renders
    await page.getByRole("button", { name: /Sign in as Student/i }).click();
    await expect(
      page.getByText("Please enter a valid institutional email."),
    ).toBeVisible();
  });

  test("login page has zero horizontal overflow on current viewport", async ({
    page,
  }) => {
    await page.goto("/login");
    const hasHorizontalOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);
  });
});
