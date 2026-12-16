'use client';

import { useEffect } from 'react';
import { useTheme } from 'next-themes';
import type { Preferences } from '@univy/shared';

export function PreferredTheme({ preference }: { preference?: Preferences['theme'] }) {
  const { setTheme } = useTheme();
  useEffect(() => {
    if (preference) setTheme(preference);
  }, [preference, setTheme]);
  return null;
}
