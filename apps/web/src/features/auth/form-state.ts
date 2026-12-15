export type AuthMode = 'login' | 'register' | 'reset' | 'update' | 'verify';

export type AuthState = {
  field?: 'email' | 'password' | 'confirmation';
  error?: 'invalidEmail' | 'passwordLength' | 'passwordMismatch' | 'invalidLogin' | 'unverified' | 'unavailable' | 'failed' | 'expired';
  notice?: 'verificationSent' | 'recoverySent';
};
