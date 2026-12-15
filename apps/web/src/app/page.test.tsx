import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import RootPage from './page';

test('renders the product heading', () => {
  expect(renderToStaticMarkup(<RootPage />)).toContain('<h1>Univy</h1>');
});
