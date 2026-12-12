import { API_BASE_PATH, appInfoSchema, type AppInfo } from '@ripple/shared';

/** Typed API access. Every response is validated against the shared Zod contract. */
export async function fetchAppInfo(signal?: AbortSignal): Promise<AppInfo> {
  const res = await fetch(`${API_BASE_PATH}/meta`, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Request failed with status ${res.status}`);
  return appInfoSchema.parse(await res.json());
}
