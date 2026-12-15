'use client';

import { ThemeProvider as NextThemesProvider } from 'next-themes';
import type { ReactNode } from 'react';

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableColorScheme={false}
      enableSystem
      storageKey="univy-theme"
    >
      {children}
    </NextThemesProvider>
  );
}
