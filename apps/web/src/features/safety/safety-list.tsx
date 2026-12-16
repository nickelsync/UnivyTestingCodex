import { canonicalIdSchema, type ActiveMatch, type BlockedUser, type CursorPage } from '@univy/shared';
import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { accountRequest } from '@/features/auth/api';
import { panel } from '@/features/profile/profile-card';
import { Link } from '@/i18n/navigation';
import { SafetyDialog } from './safety-dialog';

export async function SafetyList({ kind, cursor }: { kind: 'matches' | 'blocks'; cursor: unknown }) {
  const start = canonicalIdSchema.safeParse(cursor);
  const params = new URLSearchParams(start.success ? { cursor: start.data } : {});
  const [response, t] = await Promise.all([accountRequest(`/${kind}?${params}`), getTranslations('safety')]);
  const page = (response?.ok ? await response.json().catch(() => null) : null) as CursorPage<ActiveMatch | BlockedUser> | null;
  const href = kind === 'matches' ? '/profile' : '/settings';
  const anchor = kind === 'matches' ? 'active-matches' : 'blocked-users';
  const titleId = `${anchor}-title`;
  return (
    <section id={anchor} className={`${panel} scroll-mt-28`} aria-labelledby={titleId}>
      <h2 id={titleId} tabIndex={-1} className="text-subheading font-semibold">{t(kind)}</h2>
      {!page ? <p role="alert">{t('loadError')}</p> : !page.items.length ? <p>{t(`${kind}Empty`)}</p> : (
        <ul className="divide-y">
          {page.items.map((item) => {
            const name = item.nickname ?? t('unnamed');
            return (
              <li key={item.userId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <span className="min-w-0 break-words">{name}</span>
                {'id' in item
                  ? <div className="flex flex-wrap gap-2">
                    <SafetyDialog action="unmatch" id={item.id} name={name} focusAfterRemoval={titleId} />
                    <SafetyDialog action="block" id={item.userId} name={name} />
                    <SafetyDialog action="report" id={item.userId} name={name} />
                  </div>
                  : <SafetyDialog action="unblock" id={item.userId} name={name} focusAfterRemoval={titleId} />}
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {start.success && <Button asChild variant="outline"><Link href={`${href}#${anchor}`}>{t('first')}</Link></Button>}
        {page?.nextCursor && <Button asChild variant="outline"><Link href={`${href}?safetyCursor=${page.nextCursor}#${anchor}`}>{t('next')}</Link></Button>}
        {!page && <Button asChild variant="outline"><a href="">{t('retry')}</a></Button>}
      </div>
    </section>
  );
}
