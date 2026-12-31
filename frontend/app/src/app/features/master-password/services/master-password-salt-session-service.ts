import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type TMasterPasswordVerification = {
  verification: string;
  verificationIV: string;
};

@Injectable({
  providedIn: 'root',
})
export class MasterPasswordSaltSessionService {
  #masterPasswordSalt = new BehaviorSubject<string | null>(null);

  get masterPasswordSalt$() {
    return this.#masterPasswordSalt.asObservable();
  }

  set masterPasswordSalt(salt: string | null) {
    this.#masterPasswordSalt.next(salt);
  }

  get currentSalt(): string | null {
    return this.#masterPasswordSalt.getValue();
  }

  checkSaltInitialized(): this is { currentSalt: string } {
    return this.currentSalt !== null;
  }

  /** Encrypted token used to check that a typed master password is the right one. */
  verification: TMasterPasswordVerification | null = null;

  setVerification(verification?: string | null, verificationIV?: string | null): void {
    this.verification = verification && verificationIV ? { verification, verificationIV } : null;
  }

  clear(): void {
    this.masterPasswordSalt = null;
    this.verification = null;
  }
}
