import { Button } from '@/components/ui/button';
import { logout } from '@/features/auth/actions';
import { AccountForm } from '@/features/profile/account-form';
import { saveAvatar, saveProfile } from '@/features/profile/actions';
import { readProfile } from '@/features/profile/data';
import { inputClass, panel, ProfileCard } from '@/features/profile/profile-card';
import { Link } from '@/i18n/navigation';
import { Suspense } from 'react';
import { SafetyList } from '@/features/safety/safety-list';
import { getLocale, getTranslations } from 'next-intl/server';

export default async function ProfilePage({ searchParams }: PageProps<'/[locale]/profile'>) {
  const [profile, locale, t, auth, shell, { notice, safetyCursor }, safety] = await Promise.all([
    readProfile('/me'), getLocale(), getTranslations('profile'), getTranslations('auth'),
    getTranslations('shell'), searchParams, getTranslations('safety'),
  ]);
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-title font-bold">{shell('destinations.profile')}</h1>
        <div className="flex flex-wrap gap-2">
          {profile && profile !== 'missing' && <Button asChild variant="secondary"><a href="#edit-profile">{t('edit')}</a></Button>}
          <Button asChild variant="outline"><Link href="/settings">{t('settings')}</Link></Button>
        </div>
      </header>
      {(notice === 'saved' || notice === 'avatar') && <p role="status">{t(notice === 'saved' ? 'profileSaved' : 'avatarSaved')}</p>}
      {!profile || profile === 'missing' ? <p role="alert">{t('unavailable')}</p> : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <ProfileCard profile={profile} />
          <div className="min-w-0 space-y-4">
            <section id="edit-profile" className={`${panel} scroll-mt-28`}>
              <h2 className="text-subheading font-semibold">{t('edit')}</h2>
              <AccountForm action={saveProfile.bind(null, locale)} label={t('save')}>
                {profile.nickname && <input type="hidden" name="nicknameRequired" value="yes" />}
                <label className="grid gap-2">{t('nickname')}
                  <input name="nickname" required={Boolean(profile.nickname)} defaultValue={profile.nickname ?? ''} autoComplete="nickname" className={inputClass} />
                </label>
                <label className="grid gap-2">{t('bio')}
                  <textarea name="bio" rows={3} defaultValue={profile.bio ?? ''} className={inputClass} />
                </label>
                <label className="grid gap-2">{t('tag')}
                  <select name="tag" defaultValue={profile.tag} className={inputClass}>
                    <option value="student">{t('student')}</option>
                    <option value="mentor">{t('mentor')}</option>
                  </select>
                </label>
                <p id="profile-list-hint" className="text-sm text-muted-foreground">{t('listHint')}</p>
                {(['skills', 'interests'] as const).map((key) => (
                  <label key={key} className="grid gap-2">{t(key)}
                    <textarea name={key} aria-describedby="profile-list-hint" rows={3} defaultValue={profile[key]?.join('\n')} className={inputClass} />
                  </label>
                ))}
              </AccountForm>
            </section>
            <section className={panel}>
              <h2 className="text-subheading font-semibold">{t('avatar')}</h2>
              <AccountForm action={saveAvatar.bind(null, locale)} label={t('upload')}>
                <label className="grid gap-2">{t('imageFile')}
                  <input type="file" name="file" required accept="image/jpeg,image/png,image/webp" aria-describedby="avatar-hint" className={inputClass} />
                </label>
                <p id="avatar-hint" className="text-sm text-muted-foreground">{t('avatarHint')}</p>
              </AccountForm>
            </section>
          </div>
        </div>
      )}
      <Suspense fallback={<p role="status">{safety('loading')}</p>}><SafetyList kind="matches" cursor={safetyCursor} /></Suspense>
      <form action={logout.bind(null, locale)}>
        {notice === 'logout-failed' && <p role="alert" className="mb-3 text-destructive">{auth('failed')}</p>}
        <Button type="submit" variant="outline">{auth('logout')}</Button>
      </form>
    </div>
  );
}
