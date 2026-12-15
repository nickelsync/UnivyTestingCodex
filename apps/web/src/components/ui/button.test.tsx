import { renderToStaticMarkup } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Button } from './button';

test('keeps both typography and color on a non-submitting button by default', () => {
  const markup = renderToStaticMarkup(<Button>Continue</Button>);

  expect(markup).toMatch(/^<button\b/);
  expect(markup).toContain('type="button"');
  expect(markup).toContain('text-label');
  expect(markup).toContain('text-primary-foreground');
  expect(markup).toContain('min-h-touch');
});

test('uses the child link with the semantic link color', () => {
  const markup = renderToStaticMarkup(
    <Button asChild variant="link">
      <a href="https://example.com/">Guide</a>
    </Button>,
  );

  expect(markup).toMatch(/^<a\b/);
  expect(markup).toContain('href="https://example.com/"');
  expect(markup).toContain('text-accent-text');
});
