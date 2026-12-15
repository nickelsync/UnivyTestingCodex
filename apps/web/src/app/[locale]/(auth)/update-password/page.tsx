import { getLocale } from 'next-intl/server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AuthScreen } from '@/features/auth/auth-screen';
import { recoveryCookie } from '@/features/auth/config';
import { authClient } from '@/features/auth/server';
import { getPathname } from '@/i18n/navigation';

export default async function UpdatePasswordPage() {
  const supabase = await authClient();
  const marker = (await cookies()).get(recoveryCookie)?.value;
  const result = marker ? await supabase?.auth.getUser() : undefined;
  if (!marker || result?.data.user?.id !== marker) {
    redirect(getPathname({ href: '/reset-password', locale: await getLocale() }));
  }
  return <AuthScreen mode="update" />;
}
