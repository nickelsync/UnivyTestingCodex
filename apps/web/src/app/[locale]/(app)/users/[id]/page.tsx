import { userIdSchema } from '@univy/shared';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { readProfile } from '@/features/profile/data';
import { ProfileCard } from '@/features/profile/profile-card';

export default async function UserPage({ params }: PageProps<'/[locale]/users/[id]'>) {
  const id = userIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const [profile, t] = await Promise.all([readProfile(`/users/${id.data}`), getTranslations('profile')]);
  if (profile === 'missing') notFound();
  return (
    <div className="max-w-3xl space-y-4">
      <h1 className="text-title font-bold">{t('memberProfile')}</h1>
      {profile ? <ProfileCard profile={profile} /> : <p role="alert">{t('unavailable')}</p>}
    </div>
  );
}
