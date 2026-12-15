import { ShellPage } from '@/components/app-shell/shell-page';
import { Button } from '@/components/ui/button';
import { logout } from '@/features/auth/actions';
import { getLocale, getTranslations } from 'next-intl/server';

export default async function ProfilePage({ searchParams }: PageProps<'/[locale]/profile'>) {
  const t = await getTranslations('auth');
  const signOut = logout.bind(null, await getLocale());
  return (
    <>
      <ShellPage heading="destinations.profile" />
      <form action={signOut} className="mt-6">
        {(await searchParams).notice === 'logout-failed' && <p role="alert" className="mb-3 text-destructive">{t('failed')}</p>}
        <Button type="submit" variant="outline">{t('logout')}</Button>
      </form>
    </>
  );
}
