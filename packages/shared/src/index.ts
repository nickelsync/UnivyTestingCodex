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

const profileTag = z.enum(['student', 'mentor']);
const profileLabels = z.array(z.string().trim().min(1).max(120).refine((value) => !value.includes('\0')))
  .max(10).refine((values) => new Set(values).size === values.length, 'Labels must be unique');

export const profilePatchSchema = z.strictObject({
  nickname: nickname.optional(),
  bio: z.string().trim().refine((value) => [...value].length <= 300 && !value.includes('\0')).nullable().optional(),
  tag: profileTag.optional(),
  skills: profileLabels.optional(),
  interests: profileLabels.optional(),
}).refine((input) => Object.keys(input).length > 0, 'Provide at least one profile field');
export type ProfilePatch = z.infer<typeof profilePatchSchema>;

export const preferenceDefaults = {
  discoverable: false,
  showSkillsInterests: false,
  locale: 'id',
  theme: 'dark',
} as const;
export const preferencesSchema = z.strictObject({
  discoverable: z.boolean(),
  showSkillsInterests: z.boolean(),
  locale: z.enum(['id', 'en']),
  theme: z.enum(['dark', 'light', 'system']),
});
export const preferencesPatchSchema = preferencesSchema.partial()
  .refine((input) => Object.keys(input).length > 0, 'Provide at least one preference');
export type Preferences = z.infer<typeof preferencesSchema>;
export type PreferencesPatch = z.infer<typeof preferencesPatchSchema>;
export const deleteAccountSchema = z.strictObject({ password: z.string().min(1) });
export type DeleteAccount = z.infer<typeof deleteAccountSchema>;
export const userIdSchema = z.uuid();
export const avatarMaxBytes = 5 * 1024 * 1024;

export interface UserProfile {
  id: string;
  nickname: string | null;
  bio: string | null;
  tag: z.infer<typeof profileTag>;
  avatarUrl: string | null;
  skills?: string[];
  interests?: string[];
}

export const onboardingSchema = z.discriminatedUnion('intent', [
  z.strictObject({ intent: z.literal('skip') }),
  z.strictObject({ intent: z.literal('save'), nickname, tag: profileTag }),
]);
export type Onboarding = z.infer<typeof onboardingSchema>;
export const onboardingStatusSchema = z.enum(['new', 'skipped', 'complete']);

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}
