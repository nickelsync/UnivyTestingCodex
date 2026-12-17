'use client';

import { useMutation } from '@tanstack/react-query';
import { roomCodeSchema, type RoomSummary } from '@univy/shared';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { inputClass, panel } from '@/features/profile/profile-card';
import { roomAction } from '@/features/rooms/actions';
import { RoomForm } from '@/features/rooms/room-form';
import { RoomMeta } from '@/features/rooms/room-meta';
import { RoomCard } from './room-card';

export function CodeLookup({ online }: { online: boolean }) {
  const locale = useLocale();
  const t = useTranslations('search');
  const rooms = useTranslations('rooms');
  const [code, setCode] = useState('');
  const [invalid, setInvalid] = useState(false);
  const lookup = useMutation({
    gcTime: 0,
    mutationFn: async (value: string): Promise<RoomSummary | null> => {
      const response = await fetch('/api/search/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: value }),
      });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error('Room code lookup failed');
      return response.json();
    },
  });
  const result = lookup.data;
  const status = lookup.isPending ? t('loading')
    : result ? t('foundCode', { name: result.name })
    : result === null ? t('missingCode') : '';

  return (
    <section className={panel} aria-labelledby="code-heading">
      <h2 id="code-heading" className="text-subheading font-semibold">{t('codeTitle')}</h2>
      <form className="grid min-w-0 gap-3" onSubmit={(event) => {
        event.preventDefault();
        if (!online || lookup.isPending) return;
        if (!roomCodeSchema.safeParse(code).success) {
          setInvalid(true);
          return;
        }
        lookup.mutate(code);
      }}>
        <label className="grid min-w-0 gap-1">
          {rooms('code')}
          <input
            className={`${inputClass} font-mono`}
            value={code}
            onChange={(event) => {
              setCode(event.target.value);
              setInvalid(false);
              lookup.reset();
            }}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-invalid={invalid}
            aria-describedby={invalid ? 'invalid-room-code' : undefined}
          />
        </label>
        {invalid && <p id="invalid-room-code" role="alert">{t('invalidCode')}</p>}
        <Button type="submit" variant="outline" aria-disabled={!online || lookup.isPending}>{t('findCode')}</Button>
      </form>
      <p role="status" aria-atomic="true" className={result || !status ? 'sr-only' : undefined}>{status}</p>
      {lookup.isError && <p role="alert">{t('error')}</p>}
      {result && (
        result.visibility === 'public' || result.role
          ? <RoomCard room={result} />
          : <div className="grid min-w-0 gap-3 border-t pt-3">
              <h3 className="wrap-anywhere font-semibold">{result.name}</h3>
              <RoomMeta room={result} />
              <RoomForm key={code} action={roomAction.bind(null, locale, 'codeJoin', result.id, null)} label={rooms('joinWithCode')}>
                <input type="hidden" name="code" value={code} />
              </RoomForm>
            </div>
      )}
    </section>
  );
}
