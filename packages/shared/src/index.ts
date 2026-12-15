import { z } from 'zod';

export const APP_NAME = 'Univy';
export const termsVersion = '1.0';
export const privacyVersion = '1.0';

export const consentSchema = z.strictObject({
  acceptDocuments: z.literal(true),
  confirmAge: z.literal(true),
  termsVersion: z.literal(termsVersion),
  privacyVersion: z.literal(privacyVersion),
});
export type Consent = z.infer<typeof consentSchema>;

const nickname = z.string().trim().refine((value) => {
  const length = [...value].length;
  return !value.includes('\0') && length >= 3 && length <= 30;
});

export const onboardingSchema = z.discriminatedUnion('intent', [
  z.strictObject({ intent: z.literal('skip') }),
  z.strictObject({ intent: z.literal('save'), nickname, tag: z.enum(['student', 'mentor']) }),
]);
export type Onboarding = z.infer<typeof onboardingSchema>;
export const onboardingStatusSchema = z.enum(['new', 'skipped', 'complete']);

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}
