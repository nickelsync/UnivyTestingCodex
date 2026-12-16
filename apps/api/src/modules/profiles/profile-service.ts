import { randomUUID } from 'node:crypto';
import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  preferenceDefaults,
  type PreferencesPatch,
  type ProfilePatch,
  type UserProfile,
} from '@univy/shared';
import { Database } from '../../common/database';
import { ApiException } from '../../common/http/api-exception-filter';
import { discoverableFrom } from '../../common/user-pair';
import { lockProfileAccount } from '../../common/profile-lock';
import type { Prisma } from '../../generated/prisma/client';
import { ProfileSupabase } from './profile-supabase';
import { cleanAvatar } from './clean-avatar';

function cleanAvatarPrefix(userId: string) {
  return `${userId}/clean-v1-`;
}

const visibleProfile = {
  id: true,
  nickname: true,
  bio: true,
  tag: true,
  avatarPath: true,
} satisfies Prisma.ProfileSelect;

const ownProfile = {
  ...visibleProfile,
  skills: { select: { name: true }, orderBy: { slot: 'asc' } },
  interests: { select: { name: true }, orderBy: { slot: 'asc' } },
} satisfies Prisma.ProfileSelect;

export const discoverableProfileSelect = {
  ...ownProfile,
  user: { select: { preferences: { select: { showSkillsInterests: true } } } },
} satisfies Prisma.ProfileSelect;

const preferences = {
  discoverable: true,
  showSkillsInterests: true,
  locale: true,
  theme: true,
} satisfies Prisma.UserPreferencesSelect;

type ProfileData = Prisma.ProfileGetPayload<{ select: typeof visibleProfile }> & {
  skills?: { name: string }[];
  interests?: { name: string }[];
};

@Injectable()
export class ProfileService {
  private readonly logger = new Logger(ProfileService.name);

  constructor(
    private readonly database: Database,
    private readonly supabase: ProfileSupabase,
  ) {}

  private async toProfile({ avatarPath, skills, interests, ...profile }: ProfileData): Promise<UserProfile> {
    return {
      ...profile,
      avatarUrl: await this.readAvatar(profile.id, avatarPath),
      ...(skills && { skills: skills.map(({ name }) => name) }),
      ...(interests && { interests: interests.map(({ name }) => name) }),
    };
  }

  async me(userId: string) {
    const profile = await this.database.client.profile.findUnique({ where: { id: userId }, select: ownProfile });
    return this.toProfile(profile ?? {
      id: userId, nickname: null, bio: null, tag: 'student', avatarPath: null, skills: [], interests: [],
    });
  }

  async user(viewerId: string, userId: string) {
    if (viewerId === userId) return this.me(userId);

    const result = await this.database.client.profile.findFirst({
      where: { id: userId, user: discoverableFrom(viewerId) },
      select: discoverableProfileSelect,
    });
    if (!result) throw new ApiException({ code: 'PROFILE_NOT_FOUND', message: 'Profile not found' }, HttpStatus.NOT_FOUND);
    return this.toDiscoverableProfile(result);
  }

  toDiscoverableProfile({ user, skills, interests, ...profile }: Prisma.ProfileGetPayload<{
    select: typeof discoverableProfileSelect;
  }>) {
    return this.toProfile(user.preferences?.showSkillsInterests ? { ...profile, skills, interests } : profile);
  }

  async updateProfile(userId: string, { skills, interests, ...fields }: ProfilePatch) {
    const profile = await this.withActiveAccount(userId, async (db) => {
      await db.profile.createMany({ data: { id: userId }, skipDuplicates: true });
      return db.profile.update({
        where: { id: userId },
        data: {
          ...fields,
          skills: skills && { deleteMany: {}, create: skills.map((name, index) => ({ name, slot: index + 1 })) },
          interests: interests && { deleteMany: {}, create: interests.map((name, index) => ({ name, slot: index + 1 })) },
        },
        select: ownProfile,
      });
    });
    return this.toProfile(profile);
  }

  async getPreferences(userId: string) {
    const saved = await this.database.client.userPreferences.findUnique({
      where: { userId }, select: preferences,
    });
    return { preferences: saved ?? preferenceDefaults, saved: saved !== null };
  }

  async updatePreferences(userId: string, fields: PreferencesPatch) {
    return this.withActiveAccount(userId, (db) => db.userPreferences.upsert({
      where: { userId }, create: { userId, ...fields }, update: fields, select: preferences,
    }));
  }

  private async readAvatar(userId: string, path: string | null) {
    if (!path?.startsWith(`${userId}/`)) return null;
    if (path.startsWith(cleanAvatarPrefix(userId))) return this.supabase.signAvatar(path);

    // Never sign an original. Upgrade legacy avatars on read, keeping concurrent uploads intact.
    try {
      const original = await this.supabase.downloadLegacyAvatar(path);
      const cleaned = original && await cleanAvatar(original);
      return cleaned ? (await this.uploadAvatar(userId, cleaned, path)).avatarUrl : null;
    } catch {
      this.logger.warn('Legacy avatar upgrade failed; keeping the original private');
      return null;
    }
  }

  async uploadAvatar(userId: string, buffer: Buffer, legacyPath?: string) {
    const path = `${cleanAvatarPrefix(userId)}${randomUUID()}.webp`;
    let uploaded = false;
    try {
      const { previous, avatarUrl } = await this.withActiveAccount(userId, async (db) => {
        const profile = await db.profile.findUnique({ where: { id: userId }, select: { avatarPath: true } });
        if (legacyPath && profile?.avatarPath !== legacyPath) {
          const current = profile?.avatarPath;
          return {
            previous: null,
            avatarUrl: current?.startsWith(cleanAvatarPrefix(userId)) ? await this.supabase.signAvatar(current) : null,
          };
        }
        await this.supabase.uploadAvatar(path, buffer, 'image/webp');
        uploaded = true;
        const avatarUrl = await this.supabase.signAvatar(path);
        if (!avatarUrl) throw new ApiException(
          { code: 'PROFILE_SERVICE_UNAVAILABLE', message: 'Profile service unavailable' },
          HttpStatus.SERVICE_UNAVAILABLE,
          'The uploaded avatar could not be read via Supabase Storage',
        );
        await db.profile.upsert({
          where: { id: userId }, create: { id: userId, avatarPath: path }, update: { avatarPath: path },
        });
        return { previous: profile?.avatarPath, avatarUrl };
      });
      if (previous?.startsWith(`${userId}/`)) await this.removeUnusedAvatar(userId, previous);
      return { avatarUrl };
    } catch (error) {
      if (uploaded) await this.removeUnusedAvatar(userId, path);
      throw error;
    }
  }

  private async removeUnusedAvatar(userId: string, path: string) {
    try {
      // A failed transaction response can be ambiguous. Preserve the object if the update committed.
      const profile = await this.database.client.profile.findUnique({ where: { id: userId }, select: { avatarPath: true } });
      if (profile?.avatarPath !== path) await this.supabase.removeAvatars([path]);
    } catch {
      this.logger.warn('Avatar cleanup incomplete; account deletion will retry the Storage prefix');
    }
  }

  async deleteAccount(userId: string, password: string) {
    await this.supabase.confirmPassword(userId, password);
    const failure = await this.withActiveAccount(userId, async (db) => {
      const ownedRoom = await db.roomMember.findFirst({
        where: { userId, role: 'owner' }, select: { roomId: true },
      });
      if (ownedRoom) throw new ApiException(
        { code: 'ROOM_OWNERSHIP_TRANSFER_REQUIRED', message: 'Transfer room ownership before deleting your account' },
        HttpStatus.CONFLICT,
      );
      // Keep the account retryable if Storage is unavailable; deleting Auth cascades application rows.
      await this.supabase.removeAccountAvatars(userId);
      try {
        await this.supabase.deleteAuthUser(userId);
      } catch (cause) {
        // Storage succeeded. Keep the existing account usable without a stale avatar reference.
        await db.profile.updateMany({ where: { id: userId }, data: { avatarPath: null } });
        return { cause };
      }
      return null;
    });
    if (failure) throw failure.cause;
  }

  private withActiveAccount<T>(userId: string, run: (db: Prisma.TransactionClient) => Promise<T>) {
    return this.database.client.$transaction(async (db) => {
      // Serialize per-account writes without holding a row lock across the separate Auth admin request.
      await lockProfileAccount(db, userId);
      const account = await db.supabaseAuthUser.findUnique({
        where: { id: userId }, select: { profile: { select: { suspendedAt: true } } },
      });
      if (!account) throw new ApiException(
        { code: 'INVALID_TOKEN', message: 'Account is no longer available' }, HttpStatus.UNAUTHORIZED,
      );
      if (account.profile?.suspendedAt) throw new ApiException(
        { code: 'ACCOUNT_SUSPENDED', message: 'Account is suspended' }, HttpStatus.FORBIDDEN,
      );
      return run(db);
    }, { timeout: 30_000 });
  }
}
