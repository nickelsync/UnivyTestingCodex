'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { getPathname, usePathname } from '@/i18n/navigation';

export function LanguageSwitcher() {
  const locale = useLocale();
  const t = useTranslations('shell');
  const pathname = usePathname();
  const router = useRouter();
  const nextLocale = locale === 'id' ? 'en' : 'id';
  const label = nextLocale.toUpperCase();

  function switchLanguage() {
    const { search, hash } = window.location;
    // Use the canonical path so the default locale redirect cannot drop the fragment.
    const localizedPathname = getPathname({ href: pathname, locale: nextLocale });
    router.push(`${localizedPathname}${search}${hash}`);
  }

  return (
    <Button variant="ghost" size="icon" aria-label={t('switchLanguage', { label })} onClick={switchLanguage}>
      {label}
    </Button>
  );
}
