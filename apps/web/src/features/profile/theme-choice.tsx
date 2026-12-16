'use client';

import { useSyncExternalStore } from 'react';
import { useTranslations } from 'next-intl';
import { useTheme } from 'next-themes';
import type { Preferences } from '@univy/shared';
import { inputClass } from './profile-card';

const themes = ['dark', 'light', 'system'] as const;
const subscribe = () => () => {};

export function ThemeChoice({ preference }: { preference?: Preferences['theme'] }) {
  const t = useTranslations('profile');
  const { theme } = useTheme();
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const browserTheme = mounted ? themes.find((value) => value === theme) : undefined;
  const initial = preference ?? browserTheme ?? 'dark';
  return (
    <label className="grid gap-2">{t('theme')}
      <select key={initial} className={inputClass} name="theme" defaultValue={initial}>
        {themes.map((value) => <option key={value} value={value}>{t(value)}</option>)}
      </select>
    </label>
  );
}
