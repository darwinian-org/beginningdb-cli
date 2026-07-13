export function normalizeBaseUrl(value: string): string {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('baseUrl must not contain credentials, query tokens, or fragments');
  }
  return url.toString().replace(/\/$/, '');
}

export function normalizePath(value: string | undefined): string {
  const trimmed = (value ?? '/').trim();
  if (!trimmed) {
    return '/';
  }
  const withLeadingSlash = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return withLeadingSlash.replace(/\/{2,}/g, '/');
}

export function normalizePathPrefix(value: string | undefined): string {
  const normalized = normalizePath(value);
  return normalized === '/' ? '/' : normalized.replace(/\/+$/, '');
}

export function resolveBgdbPath(pathPrefix: string, userPath: string, input: { rawPaths?: boolean } = {}): string {
  const normalized = normalizePath(userPath);
  const normalizedPrefix = normalizePathPrefix(pathPrefix);
  if (input.rawPaths || normalizedPrefix === '/') {
    return normalized;
  }
  if (normalized === normalizedPrefix || normalized.startsWith(`${normalizedPrefix}/`)) {
    return normalized;
  }
  if (normalized === '/') {
    return normalizedPrefix;
  }
  return `${normalizedPrefix}${normalized}`;
}

export function resolveBgdbSearchPrefix(
  pathPrefix: string,
  explicitPrefix?: string,
  input: { rawPaths?: boolean } = {}
): string | undefined {
  if (explicitPrefix) {
    const resolved = input.rawPaths ? normalizePathPrefix(explicitPrefix) : normalizePathPrefix(resolveBgdbPath(pathPrefix, explicitPrefix));
    return resolved === '/' ? undefined : ensureTrailingSlash(resolved);
  }
  const normalizedPrefix = normalizePathPrefix(pathPrefix);
  if (input.rawPaths || normalizedPrefix === '/') {
    return undefined;
  }
  return ensureTrailingSlash(normalizedPrefix);
}

function ensureTrailingSlash(value: string): string {
  return value.endsWith('/') ? value : `${value}/`;
}
