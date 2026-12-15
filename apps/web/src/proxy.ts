import createMiddleware from 'next-intl/middleware';
import { routing } from '@/i18n/routing';

export default createMiddleware(routing);

export const config = {
  // Keep the locale available when an explicitly English URL contains a dot.
  matcher: ['/((?!api|_next|.*\\..*).*)', '/en/:path*'],
};
