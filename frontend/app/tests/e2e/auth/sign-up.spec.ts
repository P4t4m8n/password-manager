import { test, expect } from '@playwright/test';
import { deleteUser } from '../../helpers/clean-up';
import { AuthPage } from '../../page-objects/auth.page';

test.describe('Auth - Sign Up Flow', () => {
  let createdUserId: string | null = null;
  // Usernames and emails are unique in the database, so every test gets its own user.
  const createUser = () => {
    const unique = `${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
    return {
      username: `TestUser_${unique}`,
      email: `test_user_${unique}@example.com`,
      password: 'Password123!',
      masterPassword: 'MasterPassword123!',
    };
  };
  let testUser = createUser();

  test.beforeEach(() => {
    createdUserId = null;
    testUser = createUser();
  });

  test.afterEach(async () => {
    if (createdUserId) {
      await deleteUser(createdUserId);
    }
  });

  test('Sign-up flow - should succeed and return correct data', async ({ page }) => {
    const authPage = new AuthPage(page);
    await authPage.goto();

    await authPage.fillSignUpForm(testUser);

    const signUpResponsePromise = page.waitForResponse((resp) =>
      resp.url().toLowerCase().includes('sign-up')
    );
    await authPage.submitButton.click();
    const signUpResponse = await signUpResponsePromise;
    const body = await signUpResponse.json();

    createdUserId = body.data?.user?.id;

    const returnedUser = body.data.user;

    expect(returnedUser.username).toBe(testUser.username);
    expect(returnedUser.email).toBe(testUser.email);

    expect(returnedUser.id).toBeTruthy();

    const settings = returnedUser.settings;
    expect(settings).toBeDefined();
    expect(settings.userId).toBe(returnedUser.id);
    expect(settings.masterPasswordTTLInMinutes).toEqual(expect.any(Number));
    expect(settings.autoLockTimeInMinutes).toEqual(expect.any(Number));

    expect(settings.theme).toEqual(expect.any(String));
    expect(settings.minimumPasswordStrength).toEqual(expect.any(String));
    expect(settings.masterPasswordStorageMode).toEqual(expect.any(String));

    expect(settings.createdAt).toBeTruthy();
    expect(settings.updatedAt).toBeTruthy();

    expect(body.data.masterPasswordSalt).toBeDefined();

    await expect(authPage.setupMasterPasswordDialog).toBeVisible();
    const setupResponsePromise = page.waitForResponse((resp) =>
      resp.url().toLowerCase().includes('master-password-recovery/setup')
    );
    await authPage.setupMasterPassword(testUser.masterPassword);
    expect((await setupResponsePromise).status()).toBe(201);

    const recoveryDialog = page.locator('.dialog').filter({ hasText: 'Your Recovery Key' });
    await expect(recoveryDialog).toBeVisible();
    await expect(recoveryDialog.locator('.copy-con p')).not.toBeEmpty();

    await recoveryDialog.getByRole('button', { name: 'Close' }).click();
    await expect(recoveryDialog).not.toBeVisible();

    const confirmDialog = page.locator('.dialog').filter({ hasText: 'Navigate to Settings' });
    await expect(confirmDialog).toBeVisible();

    await confirmDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirmDialog).not.toBeVisible();

    await expect(page).toHaveURL(/.*\/entries/);
  });

  test.describe('Sign Up Form Validation', () => {
    let authPage: AuthPage;

    test.beforeEach(async ({ page }) => {
      authPage = new AuthPage(page);
      await authPage.goto();
      await authPage.toggleAuthModeLink.click();
      // Wait for the sign-up form to replace the sign-in form
      await expect(authPage.usernameInput).toBeVisible();
      // Submit the empty form to trigger validation on all fields
      await authPage.submitEmptyForm();
    });

    test('should validate Username field', async () => {
      const errorMsg = authPage.page.getByText('Username is required');
      await expect(errorMsg).toBeVisible();

      await authPage.usernameInput.fill('MyUser');
      await expect(errorMsg).not.toBeVisible();
    });

    test('should validate Email field', async () => {
      const requiredMsg = authPage.page.getByText('Email is required');
      const invalidMsg = authPage.page.getByText('Please enter a valid email address');

      await expect(requiredMsg).toBeVisible();

      // Invalid format
      await authPage.emailInput.fill('bad-email');
      await expect(requiredMsg).not.toBeVisible();
      await expect(invalidMsg).toBeVisible();

      // Valid format
      await authPage.emailInput.fill('good@email.com');
      await expect(invalidMsg).not.toBeVisible();
    });

    test('should validate Password field', async () => {
      const errorMsg = authPage.page.getByText('Password is required', { exact: true });
      await expect(errorMsg).toBeVisible();

      await authPage.passwordInput.fill('SomePass');
      await expect(errorMsg).not.toBeVisible();
    });

    test('should validate Confirm Password field', async () => {
      const errorMsg = authPage.page.getByText('Confirm Password is required', { exact: true });
      await expect(errorMsg).toBeVisible();

      await authPage.confirmPasswordInput.fill('SomePass');
      await expect(errorMsg).not.toBeVisible();
    });

    test('should validate Password Mismatch', async () => {
      await authPage.passwordInput.fill('Password123');
      await authPage.confirmPasswordInput.fill('Password456');

      await authPage.confirmPasswordInput.blur();

      const errorMsg = authPage.page.getByText('Passwords do not match');
      await expect(errorMsg).toBeVisible();

      await authPage.confirmPasswordInput.fill('Password123');
      await expect(errorMsg).not.toBeVisible();
    });

    test('should validate Username Max Length', async () => {
      const longUsername = 'a'.repeat(101);
      await authPage.usernameInput.fill(longUsername);
      await authPage.usernameInput.blur();

      const errorMsg = authPage.page.getByText('Username cannot exceed 100 characters');
      await expect(errorMsg).toBeVisible();
    });
  });

  test('should validate the Master Password setup dialog', async ({ page }) => {
    const authPage = new AuthPage(page);
    await authPage.goto();
    await authPage.fillSignUpForm(testUser);

    const signUpResponsePromise = page.waitForResponse((resp) =>
      resp.url().toLowerCase().includes('sign-up')
    );
    await authPage.submitButton.click();
    createdUserId = (await (await signUpResponsePromise).json()).data?.user?.id;

    const setupDialog = authPage.setupMasterPasswordDialog;
    const setPasswordButton = setupDialog.getByRole('button', { name: 'Set Password' });
    const mismatchMsg = setupDialog.getByText('Passwords do not match');

    await expect(setupDialog).toBeVisible();
    // Setup cannot be skipped: no Cancel button, and nothing to submit yet
    await expect(setupDialog.getByRole('button', { name: 'Cancel' })).toHaveCount(0);
    await expect(setPasswordButton).toBeDisabled();

    await authPage.fillMasterPasswordSetup('MySecret', 'OtherSecret');
    await expect(mismatchMsg).toBeVisible();
    await expect(setPasswordButton).toBeDisabled();

    await authPage.fillMasterPasswordSetup('MySecret');
    await expect(mismatchMsg).not.toBeVisible();
    await expect(setPasswordButton).toBeEnabled();
  });

  test('should trim whitespace from Username and Email', async ({ page }) => {
    const authPage = new AuthPage(page);
    const time = Date.now();
    const untrimmedUser = {
      ...testUser,
      username: `  SpaceUser_${time}  `,
      email: `  space_user_${time}@example.com  `,
    };

    await authPage.goto();

    await authPage.fillSignUpForm(untrimmedUser);

    const signUpResponsePromise = page.waitForResponse((resp) =>
      resp.url().toLowerCase().includes('sign-up')
    );
    await authPage.submitButton.click();
    const signUpResponse = await signUpResponsePromise;
    const body = await signUpResponse.json();

    createdUserId = body.data?.user?.id;

    expect(body.data.user.username).toBe(untrimmedUser.username.trim());
    expect(body.data.user.email).toBe(untrimmedUser.email.trim());
  });

  test('should return error when signing up with an existing email', async ({ page }) => {
    const authPage = new AuthPage(page);
    const email = `duplicate_${Date.now()}@test.com`;
    const user1User = { ...testUser, email };

    await authPage.goto();
    await authPage.fillSignUpForm(user1User);

    const successResponsePromise = page.waitForResponse(
      (resp) => resp.url().toLowerCase().includes('sign-up') && resp.status() === 201
    );
    await authPage.submitButton.click();

    const successResponse = await successResponsePromise;
    const body = await successResponse.json();
    createdUserId = body.data?.user?.id;

    // Finish master password setup, then close recovery and confirm dialogs
    await authPage.setupMasterPassword(user1User.masterPassword);
    await authPage.dismissPostSetupDialogs();

    // Sign Out after first successful sign-up
    await authPage.signOut();

    // Now attempt to sign up again with the SAME email
    await authPage.goto();

    await authPage.fillSignUpForm({ ...user1User, username: `Other_${testUser.username}` });

    const errorResponsePromise = page.waitForResponse(
      (resp) => resp.url().toLowerCase().includes('sign-up') && resp.status() !== 201
    );
    await authPage.submitButton.click();
    const errorResponse = await errorResponsePromise;

    expect(errorResponse.status()).toBe(409);

    // const errorBody = await errorResponse.json();
  });

  test('should handle XSS and Injection payloads safely', async ({ page }) => {
    const authPage = new AuthPage(page);

    const xssPayload = `<script>alert('XSS_${Date.now()}_${Math.random().toString(36).substring(2, 8)}')</script>`;

    const maliciousUser = {
      ...testUser,
      username: xssPayload,
      email: `security_${Date.now()}@test.com`,
    };

    await authPage.goto();
    await authPage.fillSignUpForm(maliciousUser);

    const responsePromise = page.waitForResponse((resp) =>
      resp.url().toLowerCase().includes('sign-up')
    );

    await authPage.submitButton.click();
    const response = await responsePromise;

    expect(response.status()).not.toBe(500);

    if (response.status() === 201) {
      const body = await response.json();
      createdUserId = body.data?.user?.id;

      const returnedUsername = body.data.user.username;

      console.log('Returned Username for Security Test:', returnedUsername);
      expect(returnedUsername).toBeDefined();
    } else {
      expect(response.status()).toBe(400);
    }
  });
});
