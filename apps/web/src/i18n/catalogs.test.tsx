import { NextIntlClientProvider } from 'next-intl';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import HomePage from '@/app/[locale]/(app)/home/page';
import en from '../../messages/en.json';
import id from '../../messages/id.json';

test.each([
  { locale: 'id', messages: id, tagline: 'Geser. Temukan teman. Belajar bersama.' },
  { locale: 'en', messages: en, tagline: 'Swipe. Match. Learn.' },
] as const)('renders the home heading and $locale tagline', ({ locale, messages, tagline }) => {
  const markup = renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      <HomePage />
    </NextIntlClientProvider>,
  );

  expect(markup).toMatch(/<h1\b[^>]*>Univy<\/h1>/);
  expect(markup).toContain(tagline);
});

test('keeps the catalog keys in sync', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(id).sort());
  expect(Object.keys(en.shell).sort()).toEqual(Object.keys(id.shell).sort());
  expect(Object.keys(en.shell.destinations).sort()).toEqual(Object.keys(id.shell.destinations).sort());
  expect(Object.keys(en.notFound).sort()).toEqual(Object.keys(id.notFound).sort());
  expect(Object.keys(en.profile).sort()).toEqual(Object.keys(id.profile).sort());
});
