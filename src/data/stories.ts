import type { EraId } from "../data/eras";

export interface StoryScene {
  id: string;
  era: EraId;
  title: string;
  body: string;
  focus: string[];
  dim: boolean;
  overview?: boolean;
  activeLabel?: string;
}

export const STORY_SCENES: StoryScene[] = [
  {
    id: "kernel",
    era: "e1",
    title: "Un kernel no es un sistema.",
    body: "El 25 de agosto de 1991, Linus Torvalds contó en un grupo de noticias que estaba haciendo un sistema operativo «sólo por diversión». Lo que faltaba era todo lo demás: herramientas, bibliotecas, instalador. Ese hueco lo llenaron las distribuciones.",
    focus: ["linux"],
    dim: false,
  },
  {
    id: "roots",
    era: "e1",
    title: "Cuatro raíces, cuatro caracteres.",
    body: "Slackware (1993), Debian (1993), SUSE (1994) y Red Hat Linux (1995) no son las primeras distribuciones, pero sí las que definieron el mapa. Una nace de SLS, otra de una comunidad sin empresa dueña, otra de Slackware y otra de una caja vendida en tiendas. Casi todo lo que viene después desciende de alguna de ellas.",
    focus: ["slackware", "debian", "suse", "redhat-linux"],
    dim: true,
  },
  {
    id: "build",
    era: "e2",
    title: "Aprender a construirlo todo.",
    body: "Entre 1999 y 2003, Linux deja de ser una curiosidad. Knoppix demuestra que se puede probar sin instalar; Red Hat separa comunidad (Fedora) y empresa (RHEL); Gentoo propone compilar cada paquete; Arch apuesta por una base mínima. Linux From Scratch recuerda que todo esto se puede construir desde cero.",
    focus: ["knoppix", "rhel", "fedora", "gentoo", "arch", "lfs"],
    dim: true,
  },
  {
    id: "boom",
    era: "e3",
    title: "La explosión.",
    body: "Ubuntu (2004) acerca Linux al escritorio; Mint (2006) lo pule; openSUSE abre la comunidad de SUSE; NixOS y Alpine inventan otras formas de entender el sistema. En 2008, Android lleva el kernel a los teléfonos y OpenWrt lo mete en los routers. Linux deja de caber en una sola categoría.",
    focus: ["ubuntu", "mint", "opensuse", "nixos", "alpine", "android"],
    dim: true,
  },
  {
    id: "branches",
    era: "e4",
    title: "Bifurcaciones.",
    body: "La década siguiente se especializa. Arch se vuelve una familia con Manjaro; Debian se bifurca por systemd con Devuan; la seguridad encuentra su distro en Kali; ChromeOS esconde un Linux debajo de un navegador. También llega el primer SteamOS, que no cuaja… todavía.",
    focus: ["manjaro", "devuan", "kali", "chromeos", "elementary", "steamos"],
    dim: true,
  },
  {
    id: "new-wave",
    era: "e5",
    title: "Del escritorio a la nube (y de vuelta).",
    body: "Tras la sacudida de CentOS nacen Rocky y Alma. SteamOS vuelve, ahora sobre Arch; Bazzite lleva la imagen inmutable al gaming; Nura estira la vida de los móviles. Las derivadas ya no sólo cambian el escritorio: cambian cómo se construye, se actualiza y se mantiene un sistema.",
    focus: ["centos-stream", "rocky", "alma", "steamos-3", "bazzite", "nura"],
    dim: true,
  },
  {
    id: "forest",
    era: "e5",
    title: "Esto no es un árbol. Es un bosque.",
    body: "Cada rama tiene cientos de derivadas más y este mapa es una selección de 60 proyectos. Arrastra, acerca y sigue cualquier hilo: cada nodo guarda su historia, sus fuentes y sus descendientes. El resto del bosque lo sigues tú.",
    focus: ["__all__"],
    dim: false,
    overview: true,
  },
];
