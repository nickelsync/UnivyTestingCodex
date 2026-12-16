import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';

export default async function RoomNotFound() {
  const [t, rooms] = await Promise.all([getTranslations('notFound'), getTranslations('rooms')]);
  return (
    <section className="grid justify-items-start gap-4 rounded-lg border bg-surface p-6">
      <h1 className="text-title font-bold">{t('title')}</h1>
      <Button asChild variant="outline"><Link href="/rooms">{rooms('back')}</Link></Button>
    </section>
  );
}
