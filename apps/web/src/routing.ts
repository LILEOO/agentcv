export type AppRoute = 'editor' | 'resumes' | 'templates';

export function parseHashRoute(hash: string): AppRoute {
  const cleaned = (hash || '')
    .trim()
    .replace(/^#/, '')
    .replace(/^\/+/, '')
    .split(/[?#]/)[0]
    .toLowerCase();

  if (cleaned === 'resumes') return 'resumes';
  if (cleaned === 'templates') return 'templates';
  return 'editor';
}

export function routeToHash(route: AppRoute): string {
  switch (route) {
    case 'resumes':
      return '#/resumes';
    case 'templates':
      return '#/templates';
    default:
      return '#/editor';
  }
}
