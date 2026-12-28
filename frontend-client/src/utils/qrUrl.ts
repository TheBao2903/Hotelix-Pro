export function buildClientHashUrl(hashPath: string): string {
  if (typeof window === 'undefined') {
    return hashPath;
  }
  const normalized = hashPath.startsWith('/') ? hashPath : `/${hashPath}`;
  const cleanPath = window.location.pathname.endsWith('/')
    ? window.location.pathname
    : `${window.location.pathname}/`;
  return `${window.location.origin}${cleanPath}#${normalized}`;
}
