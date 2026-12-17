import { NextIntlClientProvider } from 'next-intl';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { HomeOffline } from '@/features/search/home-offline';
import en from '../../messages/en.json';
import id from '../../messages/id.json';

test.each([
  { locale: 'id', messages: id },
  { locale: 'en', messages: en },
] as const)('renders the home status region in $locale', ({ locale, messages }) => {
  const markup = renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      <HomeOffline />
    </NextIntlClientProvider>,
  );

  expect(markup).toBe('<div role="status"></div>');
});

test('keeps the catalog keys in sync', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(id).sort());
  expect(Object.keys(en.shell).sort()).toEqual(Object.keys(id.shell).sort());
  expect(Object.keys(en.shell.destinations).sort()).toEqual(Object.keys(id.shell.destinations).sort());
  expect(Object.keys(en.notFound).sort()).toEqual(Object.keys(id.notFound).sort());
  expect(Object.keys(en.profile).sort()).toEqual(Object.keys(id.profile).sort());
  expect(Object.keys(en.home).sort()).toEqual(Object.keys(id.home).sort());
  expect(Object.keys(en.search).sort()).toEqual(Object.keys(id.search).sort());
  expect(Object.keys(en.rooms).sort()).toEqual(Object.keys(id.rooms).sort());
});
