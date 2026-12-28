import type { components } from './schema.gen';

export type Health = components['schemas']['Health'];

/** 发送 GET 请求。类型取自 openapi.yaml，运行时不再检查 */
async function get<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(new URL(path, location.origin), { signal });
  if (!response.ok) throw new Error(`GET ${path}: ${String(response.status)}`);
  return (await response.json()) as T;
}

export const getHealth = (signal: AbortSignal) => get<Health>('/api/health', signal);
