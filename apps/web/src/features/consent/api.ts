import 'server-only';
import { accountRequest } from '@/features/auth/api';

export async function consentRequest(body?: object) {
  return accountRequest('/me/consent', body);
}

export async function consentStatus() {
  const response = await consentRequest();
  if (response?.status === 403) return 'denied';
  if (!response?.ok) return 'unavailable';
  const status = await response.json().catch(() => null);
  return status?.accepted === true ? 'accepted' : status?.accepted === false ? 'required' : 'unavailable';
}
