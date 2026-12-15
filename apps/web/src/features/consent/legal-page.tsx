import { useTranslations } from 'next-intl';
import { privacyVersion, termsVersion } from '@univy/shared';
import { Link } from '@/i18n/navigation';

const sections = ['account', 'conduct', 'content', 'access'] as const;

export function LegalPage({ document }: { document: 'terms' | 'privacy' }) {
  const t = useTranslations('consent');
  const content = document === 'terms' ? 'termsContent' : 'privacyContent';
  return (
    <main className="mx-auto grid max-w-xl gap-4 px-4 py-10 md:px-8">
      <h1 className="text-title font-bold">{t(document)}</h1>
      <p className="text-muted-foreground">{t('version', { version: document === 'terms' ? termsVersion : privacyVersion })}</p>
      {sections.map((section) => (
        <section key={section} className="grid gap-2">
          <h2 className="text-lg font-bold">{t(`${content}.${section}.heading`)}</h2>
          <p>{t(`${content}.${section}.body`)}</p>
        </section>
      ))}
      <Link href="/consent" className="w-fit text-accent-text underline">{t('back')}</Link>
    </main>
  );
}
