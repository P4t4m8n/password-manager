import { expect, Page, Locator } from '@playwright/test';
import { BasePage } from './base.page';

export class AuthPage extends BasePage {
  readonly emailInput: Locator;
  readonly passwordInput: Locator;
  readonly usernameInput: Locator;
  readonly confirmPasswordInput: Locator;

  readonly submitButton: Locator;
  readonly toggleAuthModeLink: Locator;

  readonly setupMasterPasswordDialog: Locator;
  readonly unlockMasterPasswordDialog: Locator;
  readonly recoveryKeyDialog: Locator;
  readonly navigateToSettingsDialog: Locator;

  constructor(page: Page) {
    super(page);

    this.emailInput = page.locator('#email');
    this.passwordInput = page.locator('#password');
    this.usernameInput = page.locator('#username');
    this.confirmPasswordInput = page.locator('#confirmPassword');

    this.submitButton = page.locator('button[type="submit"]');
    this.toggleAuthModeLink = page.locator('.toggle-btn');

    // The master password is no longer part of the auth form: it is asked for in a dialog.
    this.setupMasterPasswordDialog = this.dialog('Set Up Master Password');
    this.unlockMasterPasswordDialog = this.dialog('Enter Master Password');
    this.recoveryKeyDialog = this.dialog('Your Recovery Key');
    this.navigateToSettingsDialog = this.dialog('Navigate to Settings');
  }

  async goto() {
    await this.page.goto('/auth');
  }

  dialog(title: string): Locator {
    return this.page.locator('.dialog').filter({ hasText: title });
  }

  /** Fills and submits the sign-in form. The unlock dialog opens once the request succeeds. */
  async submitSignInForm(email: string, password: string) {
    await this.switchToSignIn();
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }

  async unlockWithMasterPassword(masterPassword: string) {
    const dialog = this.unlockMasterPasswordDialog;
    await dialog.getByPlaceholder('Master Password', { exact: true }).fill(masterPassword);
    await dialog.getByRole('button', { name: 'Unlock' }).click();
  }

  async signIn(email: string, password: string, masterPassword: string) {
    await this.submitSignInForm(email, password);
    await this.unlockWithMasterPassword(masterPassword);
    await this.page.waitForURL(/\/entries/);
  }

  async fillSignUpForm({
    username,
    email,
    password,
  }: {
    username: string;
    email: string;
    password: string;
  }) {
    await this.switchToSignUp();

    await this.usernameInput.fill(username);
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.confirmPasswordInput.fill(password);
  }

  /**
   * The submit button is disabled while the form is invalid and untouched,
   * so touch a field first; submitting then shows every validation error.
   */
  async submitEmptyForm() {
    await expect(async () => {
      await this.emailInput.focus();
      await this.emailInput.blur();
      await expect(this.submitButton).toBeEnabled({ timeout: 1000 });
    }).toPass();
    await this.submitButton.click();
  }

  /** Fills the setup dialog that opens after a successful sign-up. */
  async fillMasterPasswordSetup(masterPassword: string, confirmMasterPassword = masterPassword) {
    const dialog = this.setupMasterPasswordDialog;
    await dialog.getByPlaceholder('Master Password', { exact: true }).fill(masterPassword);
    await dialog.getByPlaceholder('Confirm Master Password').fill(confirmMasterPassword);
  }

  async setupMasterPassword(masterPassword: string) {
    await this.fillMasterPasswordSetup(masterPassword);
    await this.setupMasterPasswordDialog.getByRole('button', { name: 'Set Password' }).click();
  }

  /** Closes the recovery key dialog and declines the navigation to settings. */
  async dismissPostSetupDialogs() {
    await this.recoveryKeyDialog.getByRole('button', { name: 'Close' }).click();
    await this.navigateToSettingsDialog.getByRole('button', { name: 'Cancel' }).click();
    await this.page.waitForURL(/\/entries/);
  }

  async signUp(user: { username: string; email: string; password: string; masterPassword: string }) {
    await this.fillSignUpForm(user);
    await this.submitButton.click();
    await this.setupMasterPassword(user.masterPassword);
    await this.dismissPostSetupDialogs();
  }

  async signOut() {
    await this.page.getByRole('button', { name: 'Sign Out' }).click();
    await this.page.waitForURL(/\/auth/);
  }

  async switchToSignIn() {
    const headerText = await this.page.locator('h2').textContent();
    if (headerText?.includes('SIGN UP')) {
      await this.toggleAuthModeLink.click();
      await this.page.waitForTimeout(300);
    }
  }

  async switchToSignUp() {
    const headerText = await this.page.locator('h2').textContent();
    if (headerText?.includes('SIGN-IN')) {
      await this.toggleAuthModeLink.click();
      await this.page.waitForTimeout(300);
    }
  }

  async getErrorMessage(fieldName: string): Promise<string> {
    const errorSpan = this.page.locator(
      `li:has(input[formcontrolname="${fieldName}"]) .error-message`
    );
    return (await errorSpan.textContent()) || '';
  }

  async isSubmitDisabled(): Promise<boolean> {
    return await this.submitButton.isDisabled();
  }

  async isSignInMode(): Promise<boolean> {
    const headerText = await this.page.locator('h2').textContent();
    return headerText?.includes('SIGN-IN') || false;
  }

  async isSignUpMode(): Promise<boolean> {
    const headerText = await this.page.locator('h2').textContent();
    return headerText?.includes('SIGN UP') || false;
  }
}
