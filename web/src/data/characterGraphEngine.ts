import {
  BackupCharacter,
  BackupCharacterRelation,
  CharacterRole,
  RelationType,
} from "../models/types";

export interface RoleMeta {
  key: CharacterRole;
  label: string;
  color: string;
  order: number;
}

export interface RelTypeMeta {
  key: RelationType;
  label: string;
  color: string;
}

export const DEFAULT_ROLES: RoleMeta[] = [
  { key: "PROTAGONIST", label: "Protagonista", color: "#6366F1", order: 0 },
  { key: "ANTAGONIST", label: "Antagonista", color: "#EF4444", order: 6 },
  { key: "ALLY", label: "Aliado", color: "#14B8A6", order: 4 },
  { key: "FAMILY", label: "Família", color: "#F59E0B", order: 1 },
  { key: "MENTOR", label: "Mentor", color: "#8B5CF6", order: 3 },
  { key: "ROMANCE", label: "Romance", color: "#EC4899", order: 2 },
  { key: "RIVAL", label: "Rival", color: "#F97316", order: 5 },
  { key: "HISTORICAL", label: "Histórico / Filósofo", color: "#06B6D4", order: 7 },
  { key: "FACTION", label: "Facção / Grupo", color: "#10B981", order: 8 },
  { key: "SUPPORTING", label: "Secundário", color: "#94A3B8", order: 9 },
];

export const RELATION_TYPES: RelTypeMeta[] = [
  { key: "FAMILY", label: "Família", color: "#F59E0B" },
  { key: "ROMANCE", label: "Romance", color: "#EC4899" },
  { key: "ALLY", label: "Aliado", color: "#14B8A6" },
  { key: "CONFLICT", label: "Conflito", color: "#EF4444" },
  { key: "NEUTRAL", label: "Outro", color: "#94A3B8" },
];

export const CUSTOM_PALETTE = [
  "#8B5CF6",
  "#06B6D4",
  "#10B981",
  "#F59E0B",
  "#EC4899",
  "#F97316",
  "#3B82F6",
  "#E11D48",
];

// Exact physics constants matching Android v1.3 CharacterGraphPhysics.kt & Desktop
export const MIN_SEP_X = 200;
export const MIN_SEP_Y = 86;
export const LAYER_STEP_Y = 176;
export const GRID_STEP_Y = 96;
export const NODE_W = 160;
export const NODE_H = 56;

export interface GraphNode {
  id: number;
  name: string;
  alias: string;
  description: string;
  role: CharacterRole;
  customGroup: string | null;
  customColorHex: string | null;
  posX: number;
  posY: number;
  createdAt: number;
  updatedAt: number;
}

export interface GraphEdge {
  id: number;
  fromId: number;
  toId: number;
  label: string;
  relationType: RelationType;
  isDirected: boolean;
  createdAt: number;
}

export interface Viewport {
  scale: number;
  panX: number;
  panY: number;
}

export interface CanvasTheme {
  bg: string;
  card: string;
  soft: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  dot: string;
}

export function roleInfo(role: CharacterRole): RoleMeta {
  return DEFAULT_ROLES.find((r) => r.key === role) || DEFAULT_ROLES[DEFAULT_ROLES.length - 1];
}

export function relTypeInfo(type: RelationType): RelTypeMeta {
  return RELATION_TYPES.find((r) => r.key === type) || RELATION_TYPES[RELATION_TYPES.length - 1];
}

export function nodeColor(ch: Pick<GraphNode, "role" | "customColorHex">): string {
  if (ch.customColorHex && /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(ch.customColorHex.trim())) {
    return ch.customColorHex.trim();
  }
  return roleInfo(ch.role).color;
}

export function nodeRoleLabel(ch: Pick<GraphNode, "role" | "customGroup">): string {
  return ch.customGroup && ch.customGroup.trim() ? ch.customGroup.trim() : roleInfo(ch.role).label;
}

export function backupToGraph(
  chars: BackupCharacter[],
  rels: BackupCharacterRelation[]
): { nodes: GraphNode[]; edges: GraphEdge[]; nextId: number } {
  let nextId = 1;
  const now = Date.now();
  const idByNorm = new Map<string, number>();
  const nodes: GraphNode[] = [];

  for (const c of chars) {
    const clean = c.name.trim();
    if (!clean) continue;
    const norm = clean.toLowerCase();
    if (idByNorm.has(norm)) continue;
    const id = nextId++;
    idByNorm.set(norm, id);
    nodes.push({
      id,
      name: clean,
      alias: c.alias || "",
      description: c.description || "",
      role: c.role || "SUPPORTING",
      customGroup: c.customGroup || null,
      customColorHex: c.customColorHex || null,
      posX: Number.isFinite(c.posX) ? c.posX : 0,
      posY: Number.isFinite(c.posY) ? c.posY : 0,
      createdAt: c.createdAt || now,
      updatedAt: c.updatedAt || now,
    });
  }

  const edges: GraphEdge[] = [];
  for (const r of rels) {
    const fromId = idByNorm.get(r.fromName.trim().toLowerCase());
    const toId = idByNorm.get(r.toName.trim().toLowerCase());
    if (!fromId || !toId || fromId === toId) continue;
    edges.push({
      id: nextId++,
      fromId,
      toId,
      label: r.label.trim() || relTypeInfo(r.relationType).label,
      relationType: r.relationType || "NEUTRAL",
      isDirected: Boolean(r.isDirected),
      createdAt: r.createdAt || now,
    });
  }

  return { nodes, edges, nextId };
}

export function graphToBackup(
  nodes: GraphNode[],
  edges: GraphEdge[]
): { characters: BackupCharacter[]; characterRelations: BackupCharacterRelation[] } {
  const nameById = new Map<number, string>();
  const characters: BackupCharacter[] = nodes
    .filter((n) => n.name.trim().length > 0)
    .map((n) => {
      const clean = n.name.trim();
      nameById.set(n.id, clean);
      return {
        name: clean,
        alias: n.alias.trim() || null,
        description: n.description.trim(),
        role: n.role,
        customGroup: n.customGroup?.trim() || null,
        customColorHex: n.customColorHex?.trim() || null,
        posX: Number(n.posX.toFixed(1)),
        posY: Number(n.posY.toFixed(1)),
        createdAt: n.createdAt,
        updatedAt: n.updatedAt,
      };
    });

  const characterRelations: BackupCharacterRelation[] = edges
    .map((e) => {
      const fromName = nameById.get(e.fromId);
      const toName = nameById.get(e.toId);
      if (!fromName || !toName || fromName === toName) return null;
      return {
        fromName,
        toName,
        label: e.label.trim() || relTypeInfo(e.relationType).label,
        relationType: e.relationType,
        isDirected: e.isDirected,
        createdAt: e.createdAt,
      };
    })
    .filter((x): x is BackupCharacterRelation => x !== null);

  return { characters, characterRelations };
}

function resolveAllOverlaps(pos: Map<number, { x: number; y: number }>, fixedId: number | null, iterations: number) {
  const ids = Array.from(pos.keys());
  for (let iter = 0; iter < iterations; iter++) {
    let anyMoved = false;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const aId = ids[i];
        const bId = ids[j];
        const pa = pos.get(aId)!;
        const pb = pos.get(bId)!;
        let dx = pb.x - pa.x;
        let dy = pb.y - pa.y;
        const overlapX = MIN_SEP_X - Math.abs(dx);
        const overlapY = MIN_SEP_Y - Math.abs(dy);
        if (overlapX > 0 && overlapY > 0) {
          anyMoved = true;
          if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
            dx = 1;
            dy = 0;
          }
          let pushX = 0;
          let pushY = 0;
          if (overlapX * MIN_SEP_Y < overlapY * MIN_SEP_X) {
            pushX = (dx >= 0 ? 1 : -1) * (overlapX + 2);
          } else {
            pushY = (dy >= 0 ? 1 : -1) * (overlapY + 2);
          }
          if (aId === fixedId) {
            pos.set(bId, { x: pb.x + pushX, y: pb.y + pushY });
          } else if (bId === fixedId) {
            pos.set(aId, { x: pa.x - pushX, y: pa.y - pushY });
          } else {
            pos.set(aId, { x: pa.x - pushX * 0.5, y: pa.y - pushY * 0.5 });
            pos.set(bId, { x: pb.x + pushX * 0.5, y: pb.y + pushY * 0.5 });
          }
        }
      }
    }
    if (!anyMoved) break;
  }
}

export function applyDragRepulsion(
  nodes: GraphNode[],
  draggedId: number,
  targetX: number,
  targetY: number
): GraphNode[] {
  const pos = new Map<number, { x: number; y: number }>();
  for (const n of nodes) pos.set(n.id, { x: n.posX, y: n.posY });
  pos.set(draggedId, { x: targetX, y: targetY });
  resolveAllOverlaps(pos, draggedId, 6);
  const now = Date.now();
  return nodes.map((n) => {
    const p = pos.get(n.id);
    if (!p) return n;
    return {
      ...n,
      posX: Number(p.x.toFixed(1)),
      posY: Number(p.y.toFixed(1)),
      updatedAt: n.id === draggedId ? now : n.updatedAt,
    };
  });
}

export function computeHierarchicalLayout(nodes: GraphNode[], edges: GraphEdge[]): GraphNode[] {
  if (nodes.length === 0) return nodes;
  if (nodes.length === 1) return [{ ...nodes[0], posX: 0, posY: 0 }];

  const charById = new Map<number, GraphNode>();
  const adj = new Map<number, Set<number>>();
  const degree = new Map<number, number>();
  for (const c of nodes) {
    charById.set(c.id, c);
    adj.set(c.id, new Set());
    degree.set(c.id, 0);
  }
  for (const r of edges) {
    if (!adj.has(r.fromId) || !adj.has(r.toId) || r.fromId === r.toId) continue;
    adj.get(r.fromId)!.add(r.toId);
    adj.get(r.toId)!.add(r.fromId);
    degree.set(r.fromId, (degree.get(r.fromId) || 0) + 1);
    degree.set(r.toId, (degree.get(r.toId) || 0) + 1);
  }

  const visited = new Set<number>();
  const connectedComponents: number[][] = [];
  const isolatedIds: number[] = [];

  for (const c of nodes) {
    if (visited.has(c.id)) continue;
    if ((adj.get(c.id)?.size || 0) === 0) {
      visited.add(c.id);
      isolatedIds.push(c.id);
      continue;
    }
    const comp: number[] = [];
    const queue = [c.id];
    visited.add(c.id);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      comp.push(curr);
      for (const nb of adj.get(curr)!) {
        if (!visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }
    connectedComponents.push(comp);
  }

  connectedComponents.sort((a, b) => b.length - a.length);
  const pos = new Map<number, { x: number; y: number }>();
  let nextComponentTopY = 0;

  for (const comp of connectedComponents) {
    const rootId = [...comp].sort((a, b) => {
      const pa = charById.get(a)!.role === "PROTAGONIST" ? 0 : 1;
      const pb = charById.get(b)!.role === "PROTAGONIST" ? 0 : 1;
      if (pa !== pb) return pa - pb;
      const degDiff = (degree.get(b) || 0) - (degree.get(a) || 0);
      if (degDiff !== 0) return degDiff;
      return roleInfo(charById.get(a)!.role).order - roleInfo(charById.get(b)!.role).order;
    })[0];

    const levelOf = new Map<number, number>([[rootId, 0]]);
    const bfs = [rootId];
    while (bfs.length > 0) {
      const curr = bfs.shift()!;
      const nextLv = levelOf.get(curr)! + 1;
      for (const nb of adj.get(curr)!) {
        if (!levelOf.has(nb)) {
          levelOf.set(nb, nextLv);
          bfs.push(nb);
        }
      }
    }

    const byLevel = new Map<number, number[]>();
    for (const id of comp) {
      const lv = levelOf.get(id) || 0;
      if (!byLevel.has(lv)) byLevel.set(lv, []);
      byLevel.get(lv)!.push(id);
    }

    const maxLevel = Math.max(...Array.from(byLevel.keys()));
    const xOf = new Map<number, number>();
    for (let lv = 0; lv <= maxLevel; lv++) {
      const row = byLevel.get(lv) || [];
      if (lv === 0) {
        row.sort((a, b) => (degree.get(b) || 0) - (degree.get(a) || 0));
      } else {
        row.sort((a, b) => {
          const avgParentX = (id: number) => {
            const parents = Array.from(adj.get(id)!).filter((nb) => (levelOf.get(nb) || 0) < lv);
            if (parents.length === 0) return 0;
            return parents.reduce((s, p) => s + (xOf.get(p) || 0), 0) / parents.length;
          };
          const diff = avgParentX(a) - avgParentX(b);
          if (Math.abs(diff) > 0.01) return diff;
          return roleInfo(charById.get(a)!.role).order - roleInfo(charById.get(b)!.role).order;
        });
      }
      const totalWidth = (row.length - 1) * MIN_SEP_X;
      const startX = -totalWidth / 2;
      const y = nextComponentTopY + lv * LAYER_STEP_Y;
      row.forEach((id, idx) => {
        const x = startX + idx * MIN_SEP_X;
        xOf.set(id, x);
        pos.set(id, { x, y });
      });
    }
    nextComponentTopY += (maxLevel + 1) * LAYER_STEP_Y + 70;
  }

  if (isolatedIds.length > 0) {
    isolatedIds.sort(
      (a, b) => roleInfo(charById.get(a)!.role).order - roleInfo(charById.get(b)!.role).order
    );
    const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(isolatedIds.length))));
    isolatedIds.forEach((id, idx) => {
      const r = Math.floor(idx / cols);
      const c = idx % cols;
      const rowItems = Math.min(cols, isolatedIds.length - r * cols);
      const x = (c - (rowItems - 1) / 2) * MIN_SEP_X;
      const y = nextComponentTopY + r * GRID_STEP_Y;
      pos.set(id, { x, y });
    });
  }

  resolveAllOverlaps(pos, null, 18);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of pos.values()) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const now = Date.now();
  return nodes.map((n) => {
    const p = pos.get(n.id)!;
    return {
      ...n,
      posX: Number((p.x - cx).toFixed(1)),
      posY: Number((p.y - cy).toFixed(1)),
      updatedAt: now,
    };
  });
}

export function computeSpawnPosition(nodes: GraphNode[]): { x: number; y: number } {
  if (nodes.length === 0) return { x: 0, y: 0 };
  const collides = (x: number, y: number) =>
    nodes.some((n) => Math.abs(n.posX - x) < MIN_SEP_X && Math.abs(n.posY - y) < MIN_SEP_Y);
  if (!collides(0, 0)) return { x: 0, y: 0 };
  for (let ring = 1; ring <= 14; ring++) {
    const steps = ring * 6;
    for (let s = 0; s < steps; s++) {
      const angle = (s / steps) * Math.PI * 2;
      const x = Math.round(Math.cos(angle) * ring * MIN_SEP_X);
      const y = Math.round(Math.sin(angle) * ring * (MIN_SEP_Y + 24));
      if (!collides(x, y)) return { x, y };
    }
  }
  return { x: nodes.length * 40, y: nodes.length * 30 };
}

export function computeFitViewport(
  nodes: GraphNode[],
  width: number,
  height: number
): Viewport {
  if (nodes.length === 0 || width <= 0 || height <= 0) {
    return { scale: 1, panX: 0, panY: 0 };
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.posX - NODE_W / 2);
    maxX = Math.max(maxX, n.posX + NODE_W / 2);
    minY = Math.min(minY, n.posY - NODE_H / 2);
    maxY = Math.max(maxY, n.posY + NODE_H / 2);
  }
  const pad = 48;
  const contentW = Math.max(200, maxX - minX + pad * 2);
  const contentH = Math.max(200, maxY - minY + pad * 2);
  const scale = Math.max(0.32, Math.min(1.25, Math.min(width / contentW, height / contentH)));
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  return { scale, panX: -cx * scale, panY: -cy * scale };
}

function pairKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

function computeControlPoint(
  p0: { x: number; y: number },
  p2: { x: number; y: number },
  parallelIndex: number,
  parallelCount: number,
  obstacles: Array<{ x: number; y: number }>
): { x: number; y: number } {
  const midX = (p0.x + p2.x) / 2;
  const midY = (p0.y + p2.y) / 2;
  const dx = p2.x - p0.x;
  const dy = p2.y - p0.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;

  if (parallelCount > 1) {
    const offset = (parallelIndex - (parallelCount - 1) / 2) * 56;
    return { x: midX + nx * offset, y: midY + ny * offset };
  }

  const hitsObstacle = (cx: number, cy: number) =>
    obstacles.some((o) => {
      for (const t of [0.25, 0.5, 0.75]) {
        const omt = 1 - t;
        const bx = omt * omt * p0.x + 2 * omt * t * cx + t * t * p2.x;
        const by = omt * omt * p0.y + 2 * omt * t * cy + t * t * p2.y;
        if (Math.abs(bx - o.x) < NODE_W * 0.58 && Math.abs(by - o.y) < NODE_H * 0.65) {
          return true;
        }
      }
      return false;
    });

  if (hitsObstacle(midX, midY)) {
    for (const mag of [72, -72, 130, -130]) {
      const cx = midX + nx * mag;
      const cy = midY + ny * mag;
      if (!hitsObstacle(cx, cy)) return { x: cx, y: cy };
    }
  }
  const gentle = Math.min(26, len * 0.08);
  return { x: midX + nx * gentle, y: midY + ny * gentle };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawGraphOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  nodes: GraphNode[],
  edges: GraphEdge[],
  vp: Viewport,
  theme: CanvasTheme,
  selectedNodeId: number | null,
  selectedEdgeId: number | null,
  connectFromId: number | null
) {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle dot grid
  const step = Math.max(16, 28 * vp.scale);
  const ox = ((width / 2 + vp.panX) % step + step) % step;
  const oy = ((height / 2 + vp.panY) % step + step) % step;
  ctx.fillStyle = theme.dot;
  for (let gx = ox; gx < width; gx += step) {
    for (let gy = oy; gy < height; gy += step) {
      ctx.beginPath();
      ctx.arc(gx, gy, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const worldToScreen = (wx: number, wy: number) => ({
    x: width / 2 + vp.panX + wx * vp.scale,
    y: height / 2 + vp.panY + wy * vp.scale,
  });

  const nodeMap = new Map<number, GraphNode>();
  for (const n of nodes) nodeMap.set(n.id, n);

  // Focus Mode sets
  const focusActive = selectedNodeId !== null || selectedEdgeId !== null;
  const focusedNodes = new Set<number>();
  const focusedEdges = new Set<number>();
  if (selectedNodeId !== null) {
    focusedNodes.add(selectedNodeId);
    for (const e of edges) {
      if (e.fromId === selectedNodeId || e.toId === selectedNodeId) {
        focusedEdges.add(e.id);
        focusedNodes.add(e.fromId);
        focusedNodes.add(e.toId);
      }
    }
  } else if (selectedEdgeId !== null) {
    const e = edges.find((x) => x.id === selectedEdgeId);
    if (e) {
      focusedEdges.add(e.id);
      focusedNodes.add(e.fromId);
      focusedNodes.add(e.toId);
    }
  }

  // Group parallel edges
  const pairGroups = new Map<string, GraphEdge[]>();
  for (const e of edges) {
    const k = pairKey(e.fromId, e.toId);
    if (!pairGroups.has(k)) pairGroups.set(k, []);
    pairGroups.get(k)!.push(e);
  }

  // 1. Draw curved Bézier edges
  for (const e of edges) {
    const from = nodeMap.get(e.fromId);
    const to = nodeMap.get(e.toId);
    if (!from || !to) continue;

    const group = pairGroups.get(pairKey(e.fromId, e.toId)) || [e];
    const pIdx = group.indexOf(e);
    const obstacles = nodes
      .filter((n) => n.id !== from.id && n.id !== to.id)
      .map((n) => ({ x: n.posX, y: n.posY }));
    const cpW = computeControlPoint(
      { x: from.posX, y: from.posY },
      { x: to.posX, y: to.posY },
      pIdx,
      group.length,
      obstacles
    );

    const p0 = worldToScreen(from.posX, from.posY);
    const p1 = worldToScreen(cpW.x, cpW.y);
    const p2 = worldToScreen(to.posX, to.posY);

    const color = relTypeInfo(e.relationType).color;
    const isSel = e.id === selectedEdgeId;
    const dimmed = focusActive && !focusedEdges.has(e.id);

    ctx.save();
    ctx.globalAlpha = dimmed ? 0.22 : 1;
    ctx.strokeStyle = color;
    ctx.lineWidth = (isSel ? 3.2 : 2.1) * Math.max(0.75, vp.scale);
    if (e.relationType === "CONFLICT") {
      ctx.setLineDash([7 * vp.scale, 5 * vp.scale]);
    }
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Directed arrowhead near target node edge
    if (e.isDirected) {
      const t = 0.78;
      const omt = 1 - t;
      const ax = omt * omt * p0.x + 2 * omt * t * p1.x + t * t * p2.x;
      const ay = omt * omt * p0.y + 2 * omt * t * p1.y + t * t * p2.y;
      const tx = 2 * omt * (p1.x - p0.x) + 2 * t * (p2.x - p1.x);
      const ty = 2 * omt * (p1.y - p0.y) + 2 * t * (p2.y - p1.y);
      const ang = Math.atan2(ty, tx);
      const sz = 8 * Math.max(0.75, vp.scale);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(ax - sz * Math.cos(ang - 0.45), ay - sz * Math.sin(ang - 0.45));
      ctx.lineTo(ax - sz * Math.cos(ang + 0.45), ay - sz * Math.sin(ang + 0.45));
      ctx.closePath();
      ctx.fill();
    }

    // Midpoint pill
    const mx = 0.25 * p0.x + 0.5 * p1.x + 0.25 * p2.x;
    const my = 0.25 * p0.y + 0.5 * p1.y + 0.25 * p2.y;
    const fontSize = Math.max(9.5, 11 * vp.scale);
    ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, Inter, sans-serif`;
    const label = e.label.length > 22 ? `${e.label.slice(0, 21)}…` : e.label;
    const tw = ctx.measureText(label).width;
    const pw = tw + 14 * Math.max(0.8, vp.scale);
    const ph = 20 * Math.max(0.8, vp.scale);
    drawRoundedRect(ctx, mx - pw / 2, my - ph / 2, pw, ph, ph / 2);
    ctx.fillStyle = isSel ? color : theme.card;
    ctx.fill();
    ctx.lineWidth = isSel ? 1.5 : 1;
    ctx.strokeStyle = isSel ? color : theme.border;
    ctx.stroke();
    ctx.fillStyle = isSel ? "#FFFFFF" : theme.text;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, mx, my + 0.5);
    ctx.restore();
  }

  // 2. Draw 2-line Stitch character nodes
  for (const n of nodes) {
    const p = worldToScreen(n.posX, n.posY);
    const w = NODE_W * vp.scale;
    const h = NODE_H * vp.scale;
    const x = p.x - w / 2;
    const y = p.y - h / 2;
    const accent = nodeColor(n);
    const isSel = n.id === selectedNodeId || n.id === connectFromId;
    const dimmed = focusActive && !focusedNodes.has(n.id);

    ctx.save();
    ctx.globalAlpha = dimmed ? 0.28 : 1;

    if (isSel) {
      ctx.shadowColor = accent;
      ctx.shadowBlur = 16;
    }

    drawRoundedRect(ctx, x, y, w, h, 13 * vp.scale);
    ctx.fillStyle = theme.card;
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.lineWidth = (isSel ? 2.4 : 1.25) * Math.max(0.8, vp.scale);
    ctx.strokeStyle = isSel ? accent : accent + "99";
    ctx.stroke();

    // Accent dot + Line 1 (Name)
    const padX = 11 * vp.scale;
    const dotR = 3.5 * vp.scale;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(x + padX + dotR, y + h * 0.36, dotR, 0, Math.PI * 2);
    ctx.fill();

    const nameFont = Math.max(10.5, 12.5 * vp.scale);
    ctx.font = `700 ${nameFont}px Georgia, "Noto Serif", serif`;
    ctx.fillStyle = theme.text;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const maxTextW = w - padX * 2 - dotR * 2 - 6 * vp.scale;
    let displayName = n.name;
    while (displayName.length > 3 && ctx.measureText(displayName).width > maxTextW) {
      displayName = displayName.slice(0, -2) + "…";
    }
    ctx.fillText(displayName, x + padX + dotR * 2 + 6 * vp.scale, y + h * 0.36);

    // Line 2 (Colored Role / Group)
    const subFont = Math.max(9, 10.5 * vp.scale);
    ctx.font = `600 ${subFont}px -apple-system, BlinkMacSystemFont, Inter, sans-serif`;
    ctx.fillStyle = accent;
    let subLabel = nodeRoleLabel(n);
    while (subLabel.length > 3 && ctx.measureText(subLabel).width > w - padX * 2) {
      subLabel = subLabel.slice(0, -2) + "…";
    }
    ctx.fillText(subLabel, x + padX, y + h * 0.72);
    ctx.restore();
  }
}

export function findNodeAtScreen(
  sx: number,
  sy: number,
  width: number,
  height: number,
  nodes: GraphNode[],
  vp: Viewport
): GraphNode | null {
  const wx = (sx - width / 2 - vp.panX) / vp.scale;
  const wy = (sy - height / 2 - vp.panY) / vp.scale;
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i];
    if (Math.abs(wx - n.posX) <= NODE_W / 2 + 6 && Math.abs(wy - n.posY) <= NODE_H / 2 + 6) {
      return n;
    }
  }
  return null;
}

export function findEdgeAtScreen(
  sx: number,
  sy: number,
  width: number,
  height: number,
  nodes: GraphNode[],
  edges: GraphEdge[],
  vp: Viewport
): GraphEdge | null {
  const nodeMap = new Map<number, GraphNode>();
  for (const n of nodes) nodeMap.set(n.id, n);
  const pairGroups = new Map<string, GraphEdge[]>();
  for (const e of edges) {
    const k = pairKey(e.fromId, e.toId);
    if (!pairGroups.has(k)) pairGroups.set(k, []);
    pairGroups.get(k)!.push(e);
  }
  const worldToScreen = (wx: number, wy: number) => ({
    x: width / 2 + vp.panX + wx * vp.scale,
    y: height / 2 + vp.panY + wy * vp.scale,
  });

  for (let i = edges.length - 1; i >= 0; i--) {
    const e = edges[i];
    const from = nodeMap.get(e.fromId);
    const to = nodeMap.get(e.toId);
    if (!from || !to) continue;
    const group = pairGroups.get(pairKey(e.fromId, e.toId)) || [e];
    const pIdx = group.indexOf(e);
    const obstacles = nodes
      .filter((n) => n.id !== from.id && n.id !== to.id)
      .map((n) => ({ x: n.posX, y: n.posY }));
    const cpW = computeControlPoint(
      { x: from.posX, y: from.posY },
      { x: to.posX, y: to.posY },
      pIdx,
      group.length,
      obstacles
    );
    const p0 = worldToScreen(from.posX, from.posY);
    const p1 = worldToScreen(cpW.x, cpW.y);
    const p2 = worldToScreen(to.posX, to.posY);
    const mx = 0.25 * p0.x + 0.5 * p1.x + 0.25 * p2.x;
    const my = 0.25 * p0.y + 0.5 * p1.y + 0.25 * p2.y;
    if (Math.abs(sx - mx) <= 68 && Math.abs(sy - my) <= 18) {
      return e;
    }
  }
  return null;
}

export function renderEditorialMapPng(
  bookTitle: string,
  nodes: GraphNode[],
  edges: GraphEdge[],
  theme: CanvasTheme
): string | null {
  if (nodes.length === 0) return null;
  const w = 1400;
  const h = 920;
  const off = document.createElement("canvas");
  off.width = w;
  off.height = h;
  const ctx = off.getContext("2d");
  if (!ctx) return null;

  const vp = computeFitViewport(nodes, w - 80, h - 180);
  vp.panY += 16;
  drawGraphOnCanvas(ctx, w, h, nodes, edges, vp, theme, null, null, null);

  // Editorial header
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, w, 74);
  ctx.fillStyle = theme.primary;
  ctx.font = `700 12px -apple-system, BlinkMacSystemFont, Inter, sans-serif`;
  ctx.textAlign = "left";
  ctx.fillText("ESTANTE · MAPA DE PERSONAGENS", 36, 26);
  ctx.fillStyle = theme.text;
  ctx.font = `700 26px Georgia, "Noto Serif", serif`;
  ctx.fillText(bookTitle || "Mapa de Personagens", 36, 56);

  // Editorial footer
  ctx.fillStyle = theme.muted;
  ctx.font = `600 13px -apple-system, BlinkMacSystemFont, Inter, sans-serif`;
  ctx.textAlign = "right";
  ctx.fillText(
    `${nodes.length} personagens · ${edges.length} relações · estante.`,
    w - 36,
    h - 22
  );

  return off.toDataURL("image/png");
}
