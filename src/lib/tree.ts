import { distros, distroById } from "../data/distros";
import { ERAS, FAMILY_BY_ID, eraForYear, type EraId } from "../data/eras";
import { FAMILY_IDS, type Distro, type EdgeType } from "./schema";

export const YEAR_START = 1991;
export const YEAR_END = 2026;
export const PX_PER_YEAR = 196;
export const X0 = 260;
export const TIMELINE_H = 92;
export const ROOT_LANE_H = 158;
export const LANE_HEAD_H = 60;
export const ROW_H = 72;
export const LANE_BOTTOM = 24;
export const MAX_ROWS = 4;
export const MIN_GAP = 172;
export const LANE_ORDER = FAMILY_IDS;
export const WORLD_WIDTH = X0 + (YEAR_END - YEAR_START) * PX_PER_YEAR + 540;

export function yearToX(year: number): number {
  return X0 + (year - YEAR_START) * PX_PER_YEAR;
}

export interface TreeNode {
  id: string;
  name: string;
  label: string;
  born: number;
  family: string;
  familyName: string;
  kind: Distro["kind"];
  status: Distro["status"];
  major: boolean;
  era: EraId;
  eraName: string;
  color: string;
  rgb: string;
  x: number;
  y: number;
  r: number;
  row: number;
  tagline: string;
  summary: string;
  history: string;
  why: string;
  parents: { id: string; type: EdgeType }[];
  children: string[];
  official?: string;
  wikipedia: string;
  tags: string[];
}

export interface TreeEdge {
  id: string;
  from: string;
  to: string;
  type: EdgeType;
  color: string;
  rgb: string;
}

export interface TreeLane {
  id: string;
  name: string;
  sub: string;
  description: string;
  top: number;
  height: number;
  rows: number;
  count: number;
}

export interface EraBand {
  id: EraId;
  name: string;
  range: string;
  blurb: string;
  color: string;
  rgb: string;
  start: number;
  width: number;
}

export interface TreeModel {
  nodes: TreeNode[];
  edges: TreeEdge[];
  lanes: TreeLane[];
  eras: EraBand[];
  width: number;
  height: number;
  x0: number;
  timelineHeight: number;
  yearStart: number;
  yearEnd: number;
  pxPerYear: number;
}

const localDepthMemo = new Map<string, number>();
function localDepth(distro: Distro, stack = new Set<string>()): number {
  if (localDepthMemo.has(distro.id)) return localDepthMemo.get(distro.id)!;
  if (distro.family === "root") return 0;
  if (stack.has(distro.id)) {
    throw new Error(`Lineage cycle detected at ${distro.id}`);
  }
  stack.add(distro.id);
  const sameFamilyParents = distro.parents
    .map((p) => distroById.get(p.id))
    .filter((p): p is Distro => Boolean(p) && p!.family === distro.family);
  const depth =
    sameFamilyParents.length === 0
      ? 0
      : 1 +
        Math.max(
          ...sameFamilyParents.map((parent) => localDepth(parent, stack)),
        );
  stack.delete(distro.id);
  localDepthMemo.set(distro.id, depth);
  return depth;
}

function buildTree(): TreeModel {
  const children = new Map<string, string[]>();
  for (const distro of distros) {
    for (const parent of distro.parents) {
      const list = children.get(parent.id) ?? [];
      list.push(distro.id);
      children.set(parent.id, list);
    }
  }

  const rowsById = new Map<string, number>();
  const xById = new Map<string, number>();
  const laneRows = new Map<string, number>();
  const laneMetrics = new Map<string, { top: number; height: number }>();

  let cursorY = TIMELINE_H;
  for (const familyId of LANE_ORDER) {
    const members = distros
      .filter((d) => d.family === familyId)
      .map((d) => ({
        distro: d,
        x: yearToX(d.born),
        depth: localDepth(d),
      }))
      .sort(
        (a, b) =>
          a.x - b.x ||
          a.depth - b.depth ||
          a.distro.name.localeCompare(b.distro.name),
      );

    let usedRows = 1;
    if (familyId === "root") {
      const only = members[0];
      rowsById.set(only.distro.id, 0);
      xById.set(only.distro.id, only.x);
      const top = cursorY;
      laneMetrics.set(familyId, { top, height: ROOT_LANE_H });
      laneRows.set(familyId, 1);
      cursorY += ROOT_LANE_H;
    } else {
      const lastX: number[] = Array(MAX_ROWS).fill(Number.NEGATIVE_INFINITY);
      for (const member of members) {
        const preferred = Math.min(member.depth, MAX_ROWS - 1);
        let row: number | null = null;
        for (let r = preferred; r < MAX_ROWS; r++) {
          if (member.x - lastX[r] >= MIN_GAP) {
            row = r;
            break;
          }
        }
        if (row === null) {
          row = preferred;
          for (let r = preferred + 1; r < MAX_ROWS; r++) {
            if (lastX[r] < lastX[row]) row = r;
          }
        }
        lastX[row] = member.x;
        rowsById.set(member.distro.id, row);
        xById.set(member.distro.id, member.x);
        usedRows = Math.max(usedRows, row + 1);
      }
      const height = LANE_HEAD_H + usedRows * ROW_H + LANE_BOTTOM;
      laneMetrics.set(familyId, { top: cursorY, height });
      laneRows.set(familyId, usedRows);
      cursorY += height;
    }
  }

  const height = cursorY;

  const nodes: TreeNode[] = distros.map((d) => {
    const lane = laneMetrics.get(d.family)!;
    const row = rowsById.get(d.id) ?? 0;
    const era = eraForYear(d.born);
    const kidCount = children.get(d.id)?.length ?? 0;
    const r =
      d.family === "root"
        ? 25
        : d.major
          ? 9.5 + Math.min(5.5, Math.sqrt(kidCount) * 2.1)
          : 6.8 + Math.min(2.2, Math.sqrt(kidCount) * 1.6);
    const y =
      d.family === "root"
        ? lane.top + 94
        : lane.top + LANE_HEAD_H + row * ROW_H + ROW_H / 2;
    return {
      id: d.id,
      name: d.name,
      label: d.label ?? d.name,
      born: d.born,
      family: d.family,
      familyName: FAMILY_BY_ID[d.family].name,
      kind: d.kind,
      status: d.status,
      major: Boolean(d.major),
      era: era.id,
      eraName: era.name,
      color: era.color,
      rgb: era.rgb,
      x: xById.get(d.id)!,
      y,
      r: Number(r.toFixed(2)),
      row,
      tagline: d.tagline,
      summary: d.summary,
      history: d.history,
      why: d.why,
      parents: d.parents,
      children: children.get(d.id) ?? [],
      official: d.official,
      wikipedia: d.wikipedia,
      tags: d.tags,
    };
  });

  const edges: TreeEdge[] = [];
  for (const d of distros) {
    const era = eraForYear(d.born);
    for (const parent of d.parents) {
      edges.push({
        id: `${parent.id}->${d.id}`,
        from: parent.id,
        to: d.id,
        type: parent.type,
        color: era.color,
        rgb: era.rgb,
      });
    }
  }

  const lanes: TreeLane[] = LANE_ORDER.map((familyId) => {
    const meta = FAMILY_BY_ID[familyId];
    const metric = laneMetrics.get(familyId)!;
    return {
      id: familyId,
      name: meta.name,
      sub: meta.sub,
      description: meta.description,
      top: metric.top,
      height: metric.height,
      rows: laneRows.get(familyId) ?? 1,
      count: distros.filter((d) => d.family === familyId).length,
    };
  });

  const eras: EraBand[] = ERAS.map((era) => {
    const start = yearToX(era.from) - PX_PER_YEAR / 2;
    const end = yearToX(era.to) + PX_PER_YEAR / 2;
    const width = era.id === "e5" ? WORLD_WIDTH - start : end - start;
    return {
      id: era.id,
      name: era.name,
      range: era.range,
      blurb: era.blurb,
      color: era.color,
      rgb: era.rgb,
      start: Math.max(0, start),
      width,
    };
  });

  return {
    nodes,
    edges,
    lanes,
    eras,
    width: WORLD_WIDTH,
    height,
    x0: X0,
    timelineHeight: TIMELINE_H,
    yearStart: YEAR_START,
    yearEnd: YEAR_END,
    pxPerYear: PX_PER_YEAR,
  };
}

export const tree: TreeModel = buildTree();
export const nodeById = new Map(tree.nodes.map((node) => [node.id, node]));

export function ancestorsOf(id: string): string[] {
  const result = new Set<string>();
  const queue = [id];
  while (queue.length) {
    const current = queue.shift()!;
    const node = nodeById.get(current);
    if (!node) continue;
    for (const parent of node.parents) {
      if (!result.has(parent.id)) {
        result.add(parent.id);
        queue.push(parent.id);
      }
    }
  }
  return [...result];
}

export function descendantsOf(id: string): string[] {
  const result = new Set<string>();
  const queue = [id];
  while (queue.length) {
    const current = queue.shift()!;
    const node = nodeById.get(current);
    if (!node) continue;
    for (const child of node.children) {
      if (!result.has(child)) {
        result.add(child);
        queue.push(child);
      }
    }
  }
  return [...result];
}

export function relationLabel(type: EdgeType): string {
  switch (type) {
    case "kernel":
      return "sobre el kernel";
    case "derive":
      return "derivada directa";
    case "fork":
      return "bifurcación";
    case "rebuild":
      return "reconstrucción binaria";
    case "continuation":
      return "continuación";
    case "based":
      return "base tecnológica";
    case "origin":
      return "origen histórico";
    case "legacy":
      return "legado";
  }
}
