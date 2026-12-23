import type { Lang } from "./registry";

export const otherLang = (lang: Lang): Lang => (lang === "es" ? "en" : "es");

export const paths = {
  home: (lang: Lang): string => (lang === "es" ? "/" : "/en/"),
  directory: (lang: Lang): string => (lang === "es" ? "/directorio/" : "/en/directory/"),
  sources: (lang: Lang): string => (lang === "es" ? "/fuentes/" : "/en/sources/"),
  privacy: (lang: Lang): string => (lang === "es" ? "/privacidad/" : "/en/privacy/"),
  distro: (lang: Lang, id: string): string => (lang === "es" ? `/distro/${id}/` : `/en/distro/${id}/`),
  skyNode: (lang: Lang, id: string): string => `${lang === "es" ? "/" : "/en/"}?node=${id}`,
};

export const ui = {
  es: {
    siteName: "Árbol de Linux",
    home: "Inicio",
    directory: "Directorio",
    sources: "Fuentes",
    privacy: "Privacidad",
    openSky: "Abrir el cielo 3D",
    navAria: "Navegación del sitio",
    footerAria: "Enlaces del pie",
    langSwitch: "Ver esta página en inglés",
    footerBlurb: "Un mapa curado de las distribuciones de Linux. Diciembre de 2026.",
    homeAria: "Árbol de Linux, inicio",
  },
  en: {
    siteName: "Linux Tree",
    home: "Home",
    directory: "Directory",
    sources: "Sources",
    privacy: "Privacy",
    openSky: "Open the 3D sky",
    navAria: "Site navigation",
    footerAria: "Footer links",
    langSwitch: "View this page in Spanish",
    footerBlurb: "A curated map of Linux distributions. December 2026.",
    homeAria: "Linux Tree, home",
  },
} as const;

export type SiteUi = (typeof ui)[Lang];
