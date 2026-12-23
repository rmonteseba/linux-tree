import raw from "../data/registry.json";

export type Lang = "es" | "en";
export interface Loc {
  es: string;
  en: string;
}
export interface RegistryNode {
  id: string;
  name: string;
  label?: string;
  born: number;
  family: string;
  kind: string;
  status: string;
  major?: boolean;
  logo?: string;
  tagline: Loc;
  summary: Loc;
  history: Loc;
  why: Loc;
  parents: { id: string; type: string }[];
  official?: string | null;
  wikipedia?: string;
  tags?: string[];
}
export interface Registry {
  version: string;
  updated: string;
  nodes: RegistryNode[];
}
export interface Era {
  id: string;
  index: number;
  from: number;
  to: number;
  range: string;
  color: string;
  rgb: string;
  name: Loc;
}

export const registry = raw as unknown as Registry;
export const nodes: RegistryNode[] = registry.nodes;
export const nodeById: Map<string, RegistryNode> = new Map(nodes.map((node) => [node.id, node]));
export const rootNode: RegistryNode = nodes.find((node) => node.family === "root") ?? nodes[0];

export const ERAS: Era[] = [
  { id: "e1", index: 0, from: 1991, to: 1994, range: "1991—1994", color: "#F2B45C", rgb: "242,180,92", name: { es: "Origen", en: "Origin" } },
  { id: "e2", index: 1, from: 1995, to: 2003, range: "1995—2003", color: "#FF7A86", rgb: "255,122,134", name: { es: "Raíces", en: "Roots" } },
  { id: "e3", index: 2, from: 2004, to: 2009, range: "2004—2009", color: "#49D6E9", rgb: "73,214,233", name: { es: "Explosión", en: "Explosion" } },
  { id: "e4", index: 3, from: 2010, to: 2016, range: "2010—2016", color: "#A78BFA", rgb: "167,139,250", name: { es: "Bifurcaciones", en: "Branches" } },
  { id: "e5", index: 4, from: 2017, to: 2026, range: "2017—2026", color: "#6EE7B7", rgb: "110,231,183", name: { es: "Nueva ola", en: "New wave" } },
];

const FAMILY_NAMES: Record<string, Loc> = {
  root: { es: "Kernel", en: "Kernel" },
  debian: { es: "Debian", en: "Debian" },
  redhat: { es: "Red Hat", en: "Red Hat" },
  suse: { es: "SUSE", en: "SUSE" },
  slackware: { es: "Slackware", en: "Slackware" },
  arch: { es: "Arch", en: "Arch" },
  gentoo: { es: "Gentoo", en: "Gentoo" },
  independent: { es: "Independientes", en: "Independents" },
  embedded: { es: "Embebidos y móviles", en: "Embedded & mobile" },
};
export const FAMILY_ORDER = ["root", "debian", "redhat", "suse", "slackware", "arch", "gentoo", "independent", "embedded"];

const KIND_NAMES: Record<string, Loc> = {
  kernel: { es: "Núcleo", en: "Kernel" },
  distro: { es: "Distribución", en: "Distribution" },
  platform: { es: "Plataforma", en: "Platform" },
  project: { es: "Proyecto", en: "Project" },
};
const STATUS_NAMES: Record<string, Loc> = {
  active: { es: "Activo", en: "Active" },
  archived: { es: "Descontinuado", en: "Discontinued" },
};
const RELATION_NAMES: Record<string, Loc> = {
  kernel: { es: "Enlace con el kernel", en: "Kernel link" },
  derive: { es: "Derivación directa", en: "Direct derivative" },
  fork: { es: "Bifurcación", en: "Fork" },
  rebuild: { es: "Reconstrucción binaria", en: "Binary rebuild" },
  continuation: { es: "Continuación", en: "Continuation" },
  based: { es: "Base tecnológica", en: "Technology base" },
  origin: { es: "Origen histórico", en: "Historical origin" },
  legacy: { es: "Legado", en: "Legacy" },
};

export const tr = (value: Loc | undefined, lang: Lang): string => (value ? value[lang] || value.es || "" : "");
export const nodeLabel = (node: RegistryNode): string => node.label ?? node.name;
export const familyName = (family: string, lang: Lang): string => (FAMILY_NAMES[family] ? FAMILY_NAMES[family][lang] : family);
export const kindLabel = (kind: string, lang: Lang): string => (KIND_NAMES[kind] ? KIND_NAMES[kind][lang] : kind);
export const statusLabel = (status: string, lang: Lang): string => (STATUS_NAMES[status] ? STATUS_NAMES[status][lang] : status);
export const relationLabel = (type: string, lang: Lang): string => (RELATION_NAMES[type] ? RELATION_NAMES[type][lang] : type);
export const eraForYear = (year: number): Era => ERAS.find((era) => year >= era.from && year <= era.to) ?? ERAS[ERAS.length - 1];
export const byBorn = (a: RegistryNode, b: RegistryNode): number => a.born - b.born || nodeLabel(a).localeCompare(nodeLabel(b));

export const stats = {
  nodes: nodes.length,
  projects: nodes.filter((node) => node.kind !== "kernel").length,
  families: new Set(nodes.map((node) => node.family)).size,
  edges: nodes.reduce((sum, node) => sum + node.parents.length, 0),
  archived: nodes.filter((node) => node.status === "archived").length,
};

export function childrenOf(id: string): RegistryNode[] {
  return nodes.filter((node) => node.parents.some((parent) => parent.id === id)).sort(byBorn);
}

export function mainChain(node: RegistryNode): RegistryNode[] {
  const chain: string[] = [node.id];
  const guard = new Set<string>([node.id]);
  let current = node;
  while (current.parents.length > 0) {
    const preferred = current.parents.find((parent) => parent.type !== "legacy") ?? current.parents[0];
    if (guard.has(preferred.id)) break;
    const parent = nodeById.get(preferred.id);
    if (!parent) break;
    chain.unshift(parent.id);
    guard.add(parent.id);
    current = parent;
  }
  return chain.map((id) => nodeById.get(id)).filter((item): item is RegistryNode => Boolean(item));
}

export function relatedNodes(node: RegistryNode, limit = 4): RegistryNode[] {
  const ids = new Set<string>();
  for (const child of childrenOf(node.id).slice(0, 3)) ids.add(child.id);
  for (const parent of node.parents) {
    if (ids.size < limit) ids.add(parent.id);
  }
  const neighbours = nodes
    .filter((item) => item.family === node.family && item.id !== node.id && !ids.has(item.id))
    .sort((a, b) => Math.abs(a.born - node.born) - Math.abs(b.born - node.born) || a.born - b.born);
  for (const item of neighbours) {
    if (ids.size >= limit) break;
    ids.add(item.id);
  }
  return [...ids].map((id) => nodeById.get(id)).filter((item): item is RegistryNode => Boolean(item)).slice(0, limit);
}

// Registry invariants checked at build time: unique ids, existing parents and
// complete Spanish/English prose. A broken discovery import fails the build.
const registryProblems: string[] = [];
const seenIds = new Set<string>();
for (const node of nodes) {
  if (seenIds.has(node.id)) registryProblems.push(`duplicate id: ${node.id}`);
  seenIds.add(node.id);
  for (const field of ["tagline", "summary", "history", "why"] as const) {
    for (const language of ["es", "en"] as const) {
      if (!node[field]?.[language]?.trim()) registryProblems.push(`${node.id}: missing ${field}.${language}`);
    }
  }
  for (const parent of node.parents) {
    if (parent.id === node.id) registryProblems.push(`${node.id}: self-parent`);
    if (!nodeById.has(parent.id)) registryProblems.push(`${node.id}: missing parent ${parent.id}`);
  }
}
if (registryProblems.length > 0) {
  throw new Error(`registry.json validation failed:\n${registryProblems.join("\n")}`);
}
