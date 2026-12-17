import { createContext, useContext } from 'react';

export type Branding = {
  companyName: string;
  copyrightText: string;
  primaryColor: string;
  backgroundColor: string;
  secondaryColor: string;
  headerLogo: string;
  footerLogo: string;
  favicon: string;
  loadingGif: string;
  appLogo: string;
};

export const DEFAULT_BRANDING: Branding = {
  companyName: 'Renttrust', copyrightText: '© Renttrust. All rights reserved.',
  primaryColor: '#0f766e', backgroundColor: '#e0f0ec', secondaryColor: '#143c32',
  headerLogo: '', footerLogo: '', favicon: '', loadingGif: '', appLogo: '',
};

export const BrandingContext = createContext<{ branding: Branding; setBranding: (branding: Branding) => void }>({
  branding: DEFAULT_BRANDING, setBranding: () => undefined,
});
export const useBranding = () => useContext(BrandingContext);

function lighten(hex: string, amount = 0.88) {
  const value = hex.replace('#','');
  if (!/^[\da-f]{6}$/i.test(value)) return '#e0f0ec';
  return `#${[0,2,4].map((i) => Math.round(parseInt(value.slice(i,i+2),16) * (1-amount) + 255 * amount).toString(16).padStart(2,'0')).join('')}`;
}

export function applyBranding(branding: Partial<Branding>) {
  const root = document.documentElement;
  root.style.setProperty('--rt-primary', branding.primaryColor || DEFAULT_BRANDING.primaryColor);
  root.style.setProperty('--rt-primary-soft', lighten(branding.primaryColor || DEFAULT_BRANDING.primaryColor));
  root.style.setProperty('--rt-background', branding.backgroundColor || DEFAULT_BRANDING.backgroundColor);
  root.style.setProperty('--rt-secondary', branding.secondaryColor || DEFAULT_BRANDING.secondaryColor);
  root.dataset.loadingGif = branding.loadingGif || '';
  if (branding.favicon !== undefined) {
    let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!icon) { icon = document.createElement('link'); icon.rel = 'icon'; document.head.appendChild(icon); }
    if (branding.favicon) icon.href = branding.favicon;
    else icon.removeAttribute('href');
  }
  if (branding.companyName) document.title = `${branding.companyName}: Rent with trust`;
}

export function toBranding(general: Record<string, any>): Branding {
  return {
    companyName: String(general.companyName ?? DEFAULT_BRANDING.companyName),
    copyrightText: String(general.copyrightText ?? DEFAULT_BRANDING.copyrightText),
    primaryColor: String(general.primaryColor ?? DEFAULT_BRANDING.primaryColor),
    backgroundColor: String(general.backgroundColor ?? DEFAULT_BRANDING.backgroundColor),
    secondaryColor: String(general.secondaryColor ?? DEFAULT_BRANDING.secondaryColor),
    headerLogo: String(general.headerLogo ?? ''), footerLogo: String(general.footerLogo ?? ''),
    favicon: String(general.favicon ?? ''), loadingGif: String(general.loadingGif ?? ''), appLogo: String(general.appLogo ?? ''),
  };
}
