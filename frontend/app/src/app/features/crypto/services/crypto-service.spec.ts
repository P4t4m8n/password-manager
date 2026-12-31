import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CryptoService } from './crypto-service';
import { MasterPasswordDialogService } from '../../master-password/services/master-password-dialog-service';
import { MasterPasswordSaltSessionService } from '../../master-password/services/master-password-salt-session-service';

describe('CryptoService master password verification', () => {
  const MASTER_PASSWORD = 'CorrectMasterPassword1!';

  let service: CryptoService;
  let saltSession: MasterPasswordSaltSessionService;
  let openDialog: ReturnType<typeof vi.fn>;
  let credentials: { salt: string; verification: string; verificationIV: string };

  const createStorageStub = () => {
    const items = new Map<string, string>();
    return {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
      removeItem: (key: string) => void items.delete(key),
    };
  };

  beforeEach(async () => {
    // The unit-test environment has no Web Storage.
    vi.stubGlobal('localStorage', createStorageStub());
    vi.stubGlobal('sessionStorage', createStorageStub());

    openDialog = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: MasterPasswordDialogService, useValue: { openDialog } }],
    });
    service = TestBed.inject(CryptoService);
    saltSession = TestBed.inject(MasterPasswordSaltSessionService);

    const created = await service.handleMasterPasswordCreation(MASTER_PASSWORD);
    credentials = {
      salt: created.masterPasswordSalt,
      verification: created.masterPasswordVerification,
      verificationIV: created.masterPasswordVerificationIV,
    };
    service.clearSensitiveData();
  });

  it('accepts the correct master password', async () => {
    const isValid = await service.unlockWithMasterPassword({
      masterPassword: MASTER_PASSWORD,
      ...credentials,
    });

    expect(isValid).toBe(true);
    expect(await service.checkEncryptionKeyInitialized()).toBe(true);
  });

  it('rejects a wrong master password and keeps the vault locked', async () => {
    const isValid = await service.unlockWithMasterPassword({
      masterPassword: 'WrongMasterPassword',
      ...credentials,
    });

    expect(isValid).toBe(false);
    expect(await service.checkEncryptionKeyInitialized()).toBe(false);
  });

  it('re-prompts on a wrong master password, then decrypts with the right one', async () => {
    await service.unlockWithMasterPassword({ masterPassword: MASTER_PASSWORD, ...credentials });
    saltSession.masterPasswordSalt = credentials.salt;
    saltSession.setVerification(credentials.verification, credentials.verificationIV);
    const { encrypted, iv } = await service.encryptPassword('entry-secret');
    service.clearSensitiveData();

    openDialog.mockResolvedValueOnce('WrongMasterPassword').mockResolvedValueOnce(MASTER_PASSWORD);

    const decrypted = await service.decryptPassword(
      service.arrayBufferToBase64(encrypted),
      service.arrayBufferToBase64(iv),
    );

    expect(decrypted).toBe('entry-secret');
    expect(openDialog).toHaveBeenCalledTimes(2);
    expect(openDialog.mock.calls[0][0].errorMessage).toBeUndefined();
    expect(openDialog.mock.calls[1][0].errorMessage).toBe('Incorrect master password');
  });

  it('fails when the unlock prompt is dismissed', async () => {
    saltSession.masterPasswordSalt = credentials.salt;
    saltSession.setVerification(credentials.verification, credentials.verificationIV);
    openDialog.mockResolvedValueOnce(null);

    await expect(service.encryptPassword('entry-secret')).rejects.toThrow(
      'Master password is required',
    );
  });

  it('fails without prompting when the salt is missing', async () => {
    await expect(service.encryptPassword('entry-secret')).rejects.toThrow(
      'Master password salt is missing.',
    );
    expect(openDialog).not.toHaveBeenCalled();
  });
});
