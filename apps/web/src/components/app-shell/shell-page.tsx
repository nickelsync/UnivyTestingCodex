import { APP_NAME } from '@univy/shared';
import { useTranslations, type Messages } from 'next-intl';

type Heading = 'searchTitle' | 'notifications' | `destinations.${keyof Messages['shell']['destinations']}`;

export function ShellPage({ heading }: { heading?: Heading }) {
  const t = useTranslations('shell');

  return (
    <section className="flex flex-col gap-3 border-b pb-6">
      <h1 className="wrap-anywhere text-display leading-tight font-bold tracking-tight">
        {heading ? t(heading) : APP_NAME}
      </h1>
      <p className="text-body text-muted-foreground">{t(heading ? 'destinationPending' : 'tagline')}</p>
    </section>
  );
}
