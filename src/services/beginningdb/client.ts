import { BgngError } from '../../types.js';

export interface BeginningDbFetchDeps {
  fetchFn?: typeof fetch;
}

export interface BeginningDbRequestInput {
  baseUrl: string;
  tenantId?: number;
  token?: string;
  method?: string;
  path: string;
  headers?: Record<string, string>;
  body?: BodyInit;
}

export interface BeginningDbResponse {
  ok: boolean;
  status: number;
  text: string;
  headers: Headers;
}

export async function beginningDbRequest(
  input: BeginningDbRequestInput,
  deps: BeginningDbFetchDeps = {}
): Promise<BeginningDbResponse> {
  const fetchFn = deps.fetchFn ?? fetch;
  const url = joinBaseUrlAndPath(input.baseUrl, input.path);
  const headers = new Headers(input.headers);

  if (typeof input.tenantId === 'number') {
    headers.set('x-tenant-id', String(input.tenantId));
  }
  if (input.token) {
    headers.set('authorization', `Bearer ${input.token}`);
  }

  let response: Response;
  try {
    response = await fetchFn(url, {
      method: input.method ?? 'GET',
      headers,
      body: input.body,
    });
  } catch (error) {
    throw new BgngError(`BeginningDB request failed for ${url}: ${String(error)}`);
  }

  return {
    ok: response.ok,
    status: response.status,
    text: await response.text(),
    headers: response.headers,
  };
}

export async function beginningDbJsonRequest<T>(
  input: BeginningDbRequestInput,
  deps: BeginningDbFetchDeps = {}
): Promise<{ ok: boolean; status: number; text: string; json?: T; headers: Headers }> {
  const response = await beginningDbRequest(input, deps);
  if (!response.text) {
    return { ...response, json: undefined };
  }
  try {
    return {
      ...response,
      json: JSON.parse(response.text) as T,
    };
  } catch (error) {
    throw new BgngError(
      `BeginningDB returned malformed JSON for ${joinBaseUrlAndPath(input.baseUrl, input.path)}: ${String(error)}`
    );
  }
}

export function joinBaseUrlAndPath(baseUrl: string, path: string): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${normalizedBase}${normalizedPath}`;
}
