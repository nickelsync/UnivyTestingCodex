import { getTranslations } from 'next-intl/server';
import { SwipeTabs } from '@/features/discovery/swipe-tabs';
import { requireNickname } from '@/features/onboarding/status';
import { authClient } from '@/features/auth/server';

export default async function SwipePage() {
  await requireNickname();
  const [t, auth] = await Promise.all([getTranslations('shell'), authClient()]);
  const { data } = await auth?.auth.getUser() ?? {};
  return (
    <div className="mx-auto grid w-full max-w-xl gap-6">
      <h1 className="text-title font-bold">{t('destinations.swipe')}</h1>
      {data?.user && <SwipeTabs userId={data.user.id} />}
    </div>
  );
}
