import { z } from 'zod';
import type { RoomRole } from './room-permissions';
import { roomRoleSchema } from './room-permissions';

export * from './room-permissions';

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

export const canonicalIdSchema = userIdSchema.transform((id) => id.toLowerCase());
export const cursorPageQuerySchema = z.strictObject({
  cursor: canonicalIdSchema.optional(),
  limit: z.string().regex(/^\d{1,3}$/).transform(Number).pipe(z.int().min(1).max(100)).default(30),
});
export type CursorPageQuery = z.infer<typeof cursorPageQuerySchema>;
export const roomListQuerySchema = cursorPageQuerySchema.extend({ scope: z.literal('mine').optional() });
export type RoomListQuery = z.infer<typeof roomListQuerySchema>;
export const peopleCandidatesQuerySchema = cursorPageQuerySchema;
export type PeopleCandidatesQuery = z.infer<typeof peopleCandidatesQuerySchema>;
export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}
export type PeopleCandidatesPage = CursorPage<UserProfile>;

export const peopleSwipeSchema = z.strictObject({
  targetId: canonicalIdSchema,
  decision: z.enum(['like', 'pass']),
});
export type PeopleSwipe = z.infer<typeof peopleSwipeSchema>;
export interface PeopleSwipeResult {
  matchId: string | null;
}

export const blockUserSchema = z.strictObject({ userId: canonicalIdSchema });
export type BlockUser = z.infer<typeof blockUserSchema>;
export interface BlockedUser {
  userId: string;
  nickname: string | null;
}
export interface ActiveMatch {
  id: string;
  userId: string;
  nickname: string | null;
}
export const userReportSchema = z.strictObject({
  targetKind: z.literal('user'),
  targetId: canonicalIdSchema,
  reason: z.string().trim().min(1).max(1000).refine((value) => !value.includes('\0')),
});
export type UserReport = z.infer<typeof userReportSchema>;
export interface UserReportResult {
  reportId: string;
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

const roomText = z.string().trim().refine((value) => !value.includes('\0'));
const roomLabel = roomText.refine((value) => value.length > 0, 'Expected non-empty text');
export const createRoomSchema = z.strictObject({
  name: roomLabel,
  description: roomText.nullish(),
  category: roomLabel,
  tags: z.array(roomLabel).default([]),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  visibility: z.enum(['public', 'private']),
  capacity: z.int().min(1).max(200).default(50),
});
export type CreateRoom = z.infer<typeof createRoomSchema>;
export type CreatedRoom = Omit<CreateRoom, 'description'> & {
  id: string;
  description: string | null;
  members: { userId: string; role: 'owner' }[];
  channels: { id: string; name: string }[];
};

export const roomCodeSchema = z.string().regex(/^[A-Za-z0-9_-]{22}$/);
const searchText = z.string().trim().max(120).refine((value) => !value.includes('\0'));
export const userSearchQuerySchema = cursorPageQuerySchema.extend({ q: searchText.optional(), tag: profileTag.optional() });
export const roomSearchQuerySchema = cursorPageQuerySchema.extend({
  q: searchText.optional(), category: searchText.optional(), tag: searchText.optional(), level: createRoomSchema.shape.level.optional(),
});
export const roomCodeLookupSchema = z.strictObject({ code: roomCodeSchema });
export type UserSearchQuery = z.infer<typeof userSearchQuerySchema>;
export type RoomSearchQuery = z.infer<typeof roomSearchQuerySchema>;
export const joinRoomSchema = z.union([
  z.strictObject({ code: roomCodeSchema }),
  z.strictObject({ inviteId: canonicalIdSchema }),
  z.strictObject({}),
]).default({});
export const createRoomCodeSchema = z.strictObject({ expiresAt: z.iso.datetime().optional() }).default({});
export const inviteRoomUserSchema = z.strictObject({ userId: canonicalIdSchema });
export const resolveRoomInviteSchema = z.strictObject({ decision: z.enum(['declined', 'revoked']) });
export const reviewRoomRequestSchema = z.strictObject({ decision: z.enum(['approved', 'rejected']) });
export const changeRoomMemberRoleSchema = z.strictObject({ role: roomRoleSchema.exclude(['owner']) });
export const transferRoomOwnershipSchema = z.strictObject({ userId: canonicalIdSchema });
export const roomChannelNameSchema = z.strictObject({ name: z.string().trim().min(1).max(64).regex(/^[^\p{Cc}]+$/u) });
export type ChangeRoomMemberRole = z.infer<typeof changeRoomMemberRoleSchema>;
export type TransferRoomOwnership = z.infer<typeof transferRoomOwnershipSchema>;
export type RoomChannelName = z.infer<typeof roomChannelNameSchema>;
export type RoomMemberSummary = { userId: string; nickname: string | null; role: RoomRole };
export type RoomChannelSummary = { id: string; name: string };
export type JoinRoom = z.infer<typeof joinRoomSchema>;
export type CreateRoomCode = z.infer<typeof createRoomCodeSchema>;
export type RoomInviteDecision = z.infer<typeof resolveRoomInviteSchema>['decision'];
export type RoomRequestDecision = z.infer<typeof reviewRoomRequestSchema>['decision'];
export type RoomSummary = Pick<CreatedRoom, 'id' | 'name' | 'category' | 'tags' | 'level' | 'visibility' | 'capacity'> & {
  memberCount: number;
  role: RoomRole | null;
};
export type RoomDetail = RoomSummary & Pick<CreatedRoom, 'description' | 'channels'> & { canManageAdmissions: boolean };
