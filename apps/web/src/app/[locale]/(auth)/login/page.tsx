import { AuthScreen } from '@/features/auth/auth-screen';

export default async function LoginPage({ searchParams }: PageProps<'/[locale]/login'>) {
  return <AuthScreen mode="login" notice={(await searchParams).notice} />;
}
