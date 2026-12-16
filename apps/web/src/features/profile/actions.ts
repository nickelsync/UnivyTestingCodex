'use server';

import { avatarMaxBytes, deleteAccountSchema, preferencesSchema, profilePatchSchema } from '@univy/shared';
import { cookies } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { accountRequest } from '@/features/auth/api';
import { recoveryCookie, sessionCookie } from '@/features/auth/config';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

function localeOf(locale: string) {
  return hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
}

function labels(form: FormData, name: string) {
  return String(form.get(name) ?? '').split(/\r?\n/).map((label) => label.trim()).filter(Boolean);
}

export async function saveProfile(locale: string, form: FormData) {
  const nickname = form.get('nickname');
  const parsed = profilePatchSchema.safeParse({
    nickname: nickname === '' && form.get('nicknameRequired') !== 'yes' ? undefined : nickname,
    bio: form.get('bio') || null,
    tag: form.get('tag'),
    skills: labels(form, 'skills'),
    interests: labels(form, 'interests'),
  });
  if (!parsed.success) return 'invalidProfile' as const;
  if (!(await accountRequest('/me', parsed.data, 'PATCH'))?.ok) return 'failed' as const;
  revalidatePath('/[locale]/profile', 'page');
  redirect(`${getPathname({ href: '/profile', locale: localeOf(locale) })}?notice=saved`);
}

export async function saveAvatar(locale: string, form: FormData) {
  const file = form.get('file');
  if (!(file instanceof File) || !file.size || file.size > avatarMaxBytes) return 'invalidAvatar' as const;
  const payload = new FormData();
  payload.set('file', file);
  const response = await accountRequest('/uploads/avatar', payload);
  if (response?.status === 413 || response?.status === 415) return 'invalidAvatar' as const;
  if (!response?.ok) return 'failed' as const;
  revalidatePath('/[locale]/profile', 'page');
  redirect(`${getPathname({ href: '/profile', locale: localeOf(locale) })}?notice=avatar`);
}

export async function savePreferences(form: FormData) {
  const parsed = preferencesSchema.safeParse({
    discoverable: form.get('discoverable') === 'on',
    showSkillsInterests: form.get('showSkillsInterests') === 'on',
    locale: form.get('locale'),
    theme: form.get('theme'),
  });
  if (!parsed.success || !(await accountRequest('/me/preferences', parsed.data, 'PATCH'))?.ok) return 'failed' as const;
  revalidatePath('/[locale]', 'layout');
  redirect(`${getPathname({ href: '/settings', locale: parsed.data.locale })}?notice=saved`);
}

export async function deleteAccount(locale: string, form: FormData) {
  const parsed = deleteAccountSchema.safeParse({ password: form.get('password') });
  if (!parsed.success) return 'password' as const;
  const response = await accountRequest('/me', parsed.data, 'DELETE');
  if (!response?.ok) {
    const error = await response?.json().catch(() => null);
    if (error?.code === 'ROOM_OWNERSHIP_TRANSFER_REQUIRED') return 'ownershipTransferRequired' as const;
    return error?.code === 'INVALID_PASSWORD' ? 'password' as const : 'failed' as const;
  }
  const jar = await cookies();
  for (const { name } of jar.getAll()) {
    if (name === sessionCookie || name.startsWith(`${sessionCookie}.`) || name === recoveryCookie) jar.delete(name);
  }
  redirect(`${getPathname({ href: '/login', locale: localeOf(locale) })}?notice=deleted`);
}
