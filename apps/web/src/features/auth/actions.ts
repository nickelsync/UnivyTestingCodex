'use server';

import { hasLocale } from 'next-intl';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getPathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';
import { authConfig, recoveryCookie } from './config';
import type { AuthMode, AuthState } from './form-state';
import { authClient } from './server';
import { readPreferences } from '@/features/profile/data';

function field(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
}

export async function submitAuth(mode: AuthMode, requestedLocale: string, _previous: AuthState, form: FormData): Promise<AuthState> {
  const email = field(form, 'email').trim();
  const password = field(form, 'password');
  if (mode !== 'update' && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { field: 'email', error: 'invalidEmail' };
  }
  if (mode === 'login' && !password) return { field: 'password', error: 'invalidLogin' };
  if (mode === 'register' || mode === 'update') {
    if ([...password].length < 8) return { field: 'password', error: 'passwordLength' };
    if (password !== field(form, 'confirmation')) return { field: 'confirmation', error: 'passwordMismatch' };
  }

  const config = authConfig();
  const supabase = await authClient({ writable: true });
  if (!config || !supabase) return { error: 'unavailable' };
  const locale = hasLocale(routing.locales, requestedLocale) ? requestedLocale : routing.defaultLocale;
  const callback = new URL(getPathname({ href: '/auth/callback', locale }), config.origin).href;
  const login = getPathname({ href: '/login', locale });

  switch (mode) {
    case 'login': {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error?.code === 'email_not_confirmed') return { error: 'unverified' };
      if (error || !data.user?.email_confirmed_at) return { error: 'invalidLogin' };
      const preferred = locale === routing.defaultLocale ? (await readPreferences())?.locale : locale;
      return redirect(getPathname({ href: '/home', locale: preferred ?? locale }));
    }
    case 'register': {
      const { error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: callback } });
      return error ? { error: 'failed' } : { notice: 'verificationSent' };
    }
    case 'verify': {
      const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: callback } });
      return error ? { error: 'failed' } : { notice: 'verificationSent' };
    }
    case 'reset': {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callback });
      return error ? { error: 'failed' } : { notice: 'recoverySent' };
    }
    case 'update': {
      const jar = await cookies();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || jar.get(recoveryCookie)?.value !== user.id) return { error: 'expired' };
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return { error: 'failed' };
      const { error: logoutError } = await supabase.auth.signOut({ scope: 'local' });
      jar.delete(recoveryCookie);
      redirect(logoutError ? getPathname({ href: '/home', locale }) : `${login}?notice=updated`);
    }
  }
}

export async function logout(requestedLocale: string) {
  const supabase = await authClient({ writable: true });
  const { error } = await supabase?.auth.signOut({ scope: 'local' }) ?? {};
  const locale = hasLocale(routing.locales, requestedLocale) ? requestedLocale : routing.defaultLocale;
  const jar = await cookies();
  if (error) redirect(`${getPathname({ href: '/profile', locale })}?notice=logout-failed`);
  jar.delete(recoveryCookie);
  redirect(getPathname({ href: '/login', locale }));
}
