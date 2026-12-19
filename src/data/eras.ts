export type EraId = "e1" | "e2" | "e3" | "e4" | "e5";

export interface Era {
  id: EraId;
  index: number;
  name: string;
  range: string;
  from: number;
  to: number;
  color: string;
  rgb: string;
  blurb: string;
}

export const ERAS: Era[] = [
  {
    id: "e1",
    index: 0,
    name: "Origen",
    range: "1991—1994",
    from: 1991,
    to: 1994,
    color: "#F2B45C",
    rgb: "242,180,92",
    blurb: "El kernel y las primeras raíces.",
  },
  {
    id: "e2",
    index: 1,
    name: "Raíces",
    range: "1995—2003",
    from: 1995,
    to: 2003,
    color: "#FF7A86",
    rgb: "255,122,134",
    blurb: "Aprender a construir el sistema.",
  },
  {
    id: "e3",
    index: 2,
    name: "Explosión",
    range: "2004—2009",
    from: 2004,
    to: 2009,
    color: "#49D6E9",
    rgb: "73,214,233",
    blurb: "Linux sale al escritorio y a todos lados.",
  },
  {
    id: "e4",
    index: 3,
    name: "Bifurcaciones",
    range: "2010—2016",
    from: 2010,
    to: 2016,
    color: "#A78BFA",
    rgb: "167,139,250",
    blurb: "Especialización, comunidad y desacuerdos.",
  },
  {
    id: "e5",
    index: 4,
    name: "Nueva ola",
    range: "2017—2026",
    from: 2017,
    to: 2026,
    color: "#6EE7B7",
    rgb: "110,231,183",
    blurb: "Inmutables, gaming, nube y móviles.",
  },
];

export const ERA_BY_ID: Record<EraId, Era> = Object.fromEntries(
  ERAS.map((era) => [era.id, era]),
) as Record<EraId, Era>;

export function eraForYear(year: number): Era {
  return (
    ERAS.find((era) => year >= era.from && year <= era.to) ??
    ERAS[ERAS.length - 1]
  );
}

export interface FamilyMeta {
  id: string;
  name: string;
  sub: string;
  description: string;
}

export const FAMILIES: FamilyMeta[] = [
  {
    id: "root",
    name: "Kernel",
    sub: "el origen",
    description: "El núcleo Linux, punto de partida de todas las ramas.",
  },
  {
    id: "debian",
    name: "Debian",
    sub: "y su constelación",
    description:
      "La familia más fértil del mapa: Ubuntu, Mint, Kali, Tails y compañía.",
  },
  {
    id: "redhat",
    name: "Red Hat",
    sub: "Fedora y la empresa",
    description:
      "De Red Hat Linux a RHEL, Fedora, CentOS Stream, Rocky y AlmaLinux.",
  },
  {
    id: "suse",
    name: "SUSE",
    sub: "openSUSE y empresa",
    description: "La gran rama alemana: SUSE, SLES y openSUSE.",
  },
  {
    id: "slackware",
    name: "Slackware",
    sub: "la más antigua",
    description: "La distribución viva más antigua y sus pocas derivadas.",
  },
  {
    id: "arch",
    name: "Arch",
    sub: "rolling release",
    description:
      "La familia rolling: Manjaro, EndeavourOS, CachyOS, SteamOS 3 y más.",
  },
  {
    id: "gentoo",
    name: "Gentoo",
    sub: "compilar y elegir",
    description: "Gentoo y las derivadas que heredan Portage o su filosofía.",
  },
  {
    id: "independent",
    name: "Independientes",
    sub: "de cero",
    description:
      "Proyectos que no descienden de otra distribución: NixOS, Alpine, Void, Solus…",
  },
  {
    id: "embedded",
    name: "Embebidos y móviles",
    sub: "fuera del escritorio",
    description:
      "Routers, teléfonos y dispositivos: OpenWrt, Android, Ubuntu Touch y Nura.",
  },
];

export const FAMILY_BY_ID: Record<string, FamilyMeta> = Object.fromEntries(
  FAMILIES.map((family) => [family.id, family]),
);
