import { userIdSchema } from '@univy/shared';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { readProfile } from '@/features/profile/data';
import { ProfileCard } from '@/features/profile/profile-card';
import { SafetyDialog } from '@/features/safety/safety-dialog';
import { authClient } from '@/features/auth/server';

export default async function UserPage({ params }: PageProps<'/[locale]/users/[id]'>) {
  const id = userIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const [profile, t, viewer, safety] = await Promise.all([
    readProfile(`/users/${id.data}`), getTranslations('profile'),
    authClient().then((client) => client?.auth.getUser()), getTranslations('safety'),
  ]);
  if (profile === 'missing') notFound();
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-title font-bold">{t('memberProfile')}</h1>
      {profile ? <ProfileCard profile={profile} /> : <p role="alert">{t('unavailable')}</p>}
      {profile && viewer?.data.user && viewer.data.user.id !== profile.id && (
        <div className="flex flex-wrap gap-2">
          <SafetyDialog action="block" id={profile.id} name={profile.nickname ?? safety('unnamed')} />
          <SafetyDialog action="report" id={profile.id} name={profile.nickname ?? safety('unnamed')} />
        </div>
      )}
    </div>
  );
}
