import { SetMetadata } from '@nestjs/common';

export const PUBLIC_ROUTE = Symbol('public route');
export const ALLOW_WITHOUT_CONSENT = Symbol('allow without consent');

export const Public = (): MethodDecorator => SetMetadata(PUBLIC_ROUTE, true);
export const AllowWithoutConsent = (): MethodDecorator => SetMetadata(ALLOW_WITHOUT_CONSENT, true);

export interface AuthenticatedUser {
  id: string;
}
