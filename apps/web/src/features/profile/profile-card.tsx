import Image from 'next/image';
import { UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { UserProfile } from '@univy/shared';

export const panel = 'grid min-w-0 gap-4 rounded-lg border bg-surface p-4 md:p-6';
export const inputClass = 'min-h-11 w-full rounded-md border bg-background px-3 py-2';

export function ProfileCard({ profile }: { profile: UserProfile }) {
  const t = useTranslations('profile');
  return (
    <div className="min-w-0 space-y-4">
      <section className={panel}>
        <header className="flex min-w-0 flex-wrap items-center gap-4">
          <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full border bg-surface-raised text-muted-foreground">
            {profile.avatarUrl ? (
              <Image alt="" src={profile.avatarUrl} width={80} height={80} unoptimized referrerPolicy="no-referrer" className="size-full object-cover" />
            ) : <UserRound aria-hidden="true" className="size-8" />}
          </div>
          <div className="min-w-0 space-y-2">
            <h2 className="break-words text-heading font-bold">{profile.nickname ?? t('noNickname')}</h2>
            <p className="w-fit rounded-full bg-accent px-3 py-1 text-label font-semibold text-accent-text">{t(profile.tag)}</p>
          </div>
        </header>
        <p className="whitespace-pre-wrap break-words text-muted-foreground">{profile.bio || t('noBio')}</p>
      </section>
      {(['skills', 'interests'] as const).map((field) => profile[field] && (
        <section key={field} className={panel}>
          <h2 className="text-subheading font-semibold">{t(field)}</h2>
          {profile[field].length ? (
            <ul className="flex flex-wrap gap-2">
              {profile[field].map((label) => <li key={label} className="min-w-0 max-w-full break-words rounded-lg bg-surface-raised px-3 py-1 text-label">{label}</li>)}
            </ul>
          ) : <p className="text-muted-foreground">{t('emptyList')}</p>}
        </section>
      ))}
    </div>
  );
}
