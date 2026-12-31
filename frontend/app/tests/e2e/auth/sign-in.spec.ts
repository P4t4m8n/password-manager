import { expect } from '@playwright/test';
import { test } from '../../fixtures/auth.fixture';
import { deleteUser } from '../../helpers/clean-up';

test.describe('Auth - Sign In Flow', () => {
  let createdUserId: string | null = null;

  test.beforeEach(async ({ page }) => {
    createdUserId = null;
    page.on('response', async (resp) => {
      if (resp.url().toLowerCase().includes('sign-up') && resp.status() === 201) {
        createdUserId = (await resp.json()).data?.user?.id ?? null;
      }
    });
  });

  test.afterEach(async () => {
    if (createdUserId) {
      await deleteUser(createdUserId);
    }
  });

  test('should unlock with the correct master password', async ({ authPage, testUser }) => {
    await authPage.goto();
    await authPage.signUp(testUser);
    await authPage.signOut();

    await authPage.signIn(testUser.email, testUser.password, testUser.masterPassword);

    await expect(authPage.page).toHaveURL(/.*\/entries/);
    await expect(authPage.unlockMasterPasswordDialog).not.toBeVisible();
  });

  test('should reject a wrong master password and prompt again', async ({ authPage, testUser }) => {
    await authPage.goto();
    await authPage.signUp(testUser);
    await authPage.signOut();

    await authPage.submitSignInForm(testUser.email, testUser.password);
    await authPage.unlockWithMasterPassword('NotTheMasterPassword');

    const unlockDialog = authPage.unlockMasterPasswordDialog;
    await expect(unlockDialog.getByText('Incorrect master password')).toBeVisible();
    await expect(authPage.page).toHaveURL(/.*\/auth/);

    await authPage.unlockWithMasterPassword(testUser.masterPassword);
    await expect(authPage.page).toHaveURL(/.*\/entries/);
  });

  test('should ask to set up a master password when setup was never finished', async ({
    authPage,
    testUser,
  }) => {
    await authPage.goto();
    await authPage.fillSignUpForm(testUser);
    await authPage.submitButton.click();
    await expect(authPage.setupMasterPasswordDialog).toBeVisible();

    // Leave before finishing setup, then come back and sign in
    await authPage.clearCookies();
    await authPage.goto();
    await authPage.submitSignInForm(testUser.email, testUser.password);

    await expect(authPage.setupMasterPasswordDialog).toBeVisible();
    await expect(authPage.unlockMasterPasswordDialog).not.toBeVisible();

    await authPage.setupMasterPassword(testUser.masterPassword);
    await authPage.dismissPostSetupDialogs();
    await expect(authPage.page).toHaveURL(/.*\/entries/);
  });
});
