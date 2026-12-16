import { useTranslations } from 'next-intl';

export default function Loading() {
  const t = useTranslations('profile');
  return <p role="status" className="text-muted-foreground">{t('loading')}</p>;
}
