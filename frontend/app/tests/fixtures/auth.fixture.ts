import { test as base, Page } from '@playwright/test';
import { AuthPage } from '../page-objects/auth.page';
import { createTestUser, type TTestUser } from './data.fixture';

type AuthFixtures = {
  authenticatedPage: Page;
  testUser: TTestUser;
  authPage: AuthPage;
};

/**
 * tests that require a logged-in user
 */
export const test = base.extend<AuthFixtures>({
  testUser: async ({}, use) => {
    const user = createTestUser();
    await use(user);
  },

  authPage: async ({ page }, use) => {
    const authPage = new AuthPage(page);
    await use(authPage);
  },

  authenticatedPage: async ({ page, testUser }, use) => {
    const authPage = new AuthPage(page);

    await authPage.goto();
    await authPage.signUp(testUser);

    await page.waitForURL(/\/entries/);

    await use(page);
  },
});

