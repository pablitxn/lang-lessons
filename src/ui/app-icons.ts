import { DEFAULT_SETTINGS, type AppIcon } from '../contracts';

export const iconNames: Record<AppIcon, string> = {
  duo: 'Dúo', pipo: 'Pipo', orbita: 'Órbita', lucero: 'Lucero', librito: 'Librito',
  eco: 'Eco', brote: 'Brote', comillas: 'Comillas', michi: 'Michi', vuelo: 'Vuelo',
};

export function appIconUrl(icon: AppIcon, format: 'svg' | 'ico' | 'png' = 'svg') {
  if (icon === DEFAULT_SETTINGS.appIcon) return format === 'png' ? '/apple-touch-icon.png' : `/favicon.${format}`;
  return `/app-icons/${icon}.${format}`;
}

export function setDocumentIcon(icon: AppIcon) {
  for (const [selector, format] of [
    ['link[rel="icon"][type="image/x-icon"]', 'ico'],
    ['link[rel="icon"][type="image/svg+xml"]', 'svg'],
    ['link[rel="apple-touch-icon"]', 'png'],
  ] as const) {
    const link = document.head.querySelector<HTMLLinkElement>(selector);
    const url = appIconUrl(icon, format);
    if (link && link.getAttribute('href') !== url) link.setAttribute('href', url);
  }
}
