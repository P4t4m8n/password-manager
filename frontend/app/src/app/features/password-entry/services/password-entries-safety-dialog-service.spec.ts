import { TestBed } from '@angular/core/testing';
import { describe, beforeEach, it, expect } from 'vitest';
import { PasswordEntriesSafetyDialogService } from './password-entries-safety-dialog-service';

describe('PasswordEntriesSafetyDialogService', () => {
  let service: PasswordEntriesSafetyDialogService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PasswordEntriesSafetyDialogService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
