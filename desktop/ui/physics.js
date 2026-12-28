(() => {
  "use strict";

  const Studio = window.EstanteStudio;
  const {
    MIN_SEP_X,
    MIN_SEP_Y,
    LAYER_STEP_Y,
    GRID_STEP_Y,
    state,
    roleInfo,
    safeCoord,
    showToast,
  } = Studio;

  // Physics (exact port of Android v1.3.0 CharacterGraphPhysics.kt)
  function resolveCollisionsInPlace(px, py, pinnedIndex, passes) {
    const n = px.length;
    if (n < 2) return;
    for (let pass = 0; pass < passes; pass++) {
      let anyMoved = false;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          let dx = px[j] - px[i];
          let dy = py[j] - py[i];
          if (Math.abs(dx) < 0.001 && Math.abs(dy) < 0.001) {
            dx = 1;
            dy = 0.5;
          }
          const overlapX = MIN_SEP_X - Math.abs(dx);
          const overlapY = MIN_SEP_Y - Math.abs(dy);
          if (overlapX > 0 && overlapY > 0) {
            anyMoved = true;
            let pushX = 0;
            let pushY = 0;
            if (overlapX < overlapY) {
              pushX = (dx >= 0 ? 1 : -1) * (overlapX + 1.5);
            } else {
              pushY = (dy >= 0 ? 1 : -1) * (overlapY + 1.5);
            }
            if (i === pinnedIndex) {
              px[j] += pushX;
              py[j] += pushY;
            } else if (j === pinnedIndex) {
              px[i] -= pushX;
              py[i] -= pushY;
            } else {
              px[i] -= pushX * 0.5;
              py[i] -= pushY * 0.5;
              px[j] += pushX * 0.5;
              py[j] += pushY * 0.5;
            }
          }
        }
      }
      if (!anyMoved) return;
    }
  }

  function applyDragRepulsion(draggedId, targetX, targetY) {
    const n = state.characters.length;
    const px = new Float64Array(n);
    const py = new Float64Array(n);
    let pinnedIdx = -1;
    for (let i = 0; i < n; i++) {
      const ch = state.characters[i];
      if (ch.id === draggedId) {
        pinnedIdx = i;
        px[i] = targetX;
        py[i] = targetY;
      } else {
        px[i] = ch.posX;
        py[i] = ch.posY;
      }
    }
    resolveCollisionsInPlace(px, py, pinnedIdx, 6);
    const now = Date.now();
    for (let i = 0; i < n; i++) {
      const moved = Math.abs(state.characters[i].posX - px[i]) > 0.05 ||
        Math.abs(state.characters[i].posY - py[i]) > 0.05;
      state.characters[i].posX = safeCoord(px[i]);
      state.characters[i].posY = safeCoord(py[i]);
      if (moved) state.characters[i].updatedAt = now;
    }
  }

  function chunkArray(arr, size) {
    const out = [];
    for (let i = 0; i < arr.length; i += size) {
      out.push(arr.slice(i, i + size));
    }
    return out;
  }

  /**
   * Hierarchical BFS layout matching Android v1.3.0 CharacterGraphPhysics.computeForceDirectedLayout:
   * 1. Connected components layered top-to-bottom via BFS starting from protagonist/hub.
   * 2. Wide rows (>=4 nodes) gently fan-staggered so relation pills never overlap.
   * 3. Isolated characters arranged in a clean 2- or 3-column grid below.
   */
  function autoLayoutForceDirected() {
    const n = state.characters.length;
    if (n === 0) return;
    if (n === 1) {
      state.characters[0].posX = 0;
      state.characters[0].posY = 0;
      Studio.fitViewport();
      Studio.persistLocal();
      Studio.renderAll();
      return;
    }

    const ordered = [...state.characters].sort((a, b) => {
      const oa = roleInfo(a.role).order;
      const ob = roleInfo(b.role).order;
      if (oa !== ob) return oa - ob;
      const ga = (a.customGroup || "").toLowerCase();
      const gb = (b.customGroup || "").toLowerCase();
      if (ga !== gb) return ga.localeCompare(gb);
      return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });

    const idxById = new Map(ordered.map((c, i) => [c.id, i]));
    const adj = Array.from({ length: n }, () => []);
    for (const r of state.relations) {
      const u = idxById.get(r.fromId);
      const v = idxById.get(r.toId);
      if (u !== undefined && v !== undefined && u !== v) {
        if (!adj[u].includes(v)) adj[u].push(v);
        if (!adj[v].includes(u)) adj[v].push(u);
      }
    }

    const visited = new Array(n).fill(false);
    const connectedComponents = [];
    const isolatedNodes = [];

    for (let i = 0; i < n; i++) {
      if (visited[i]) continue;
      if (adj[i].length === 0) {
        visited[i] = true;
        isolatedNodes.push(i);
        continue;
      }
      const comp = [];
      const queue = [i];
      visited[i] = true;
      while (queue.length > 0) {
        const curr = queue.shift();
        comp.push(curr);
        for (const nxt of adj[curr]) {
          if (!visited[nxt]) {
            visited[nxt] = true;
            queue.push(nxt);
          }
        }
      }
      connectedComponents.push(comp);
    }

    connectedComponents.sort((a, b) => b.length - a.length);

    const px = new Float64Array(n);
    const py = new Float64Array(n);
    let cursorY = 0;

    // 1. Place each connected component as a clean top-to-bottom BFS tree
    for (const comp of connectedComponents) {
      let root = comp[0];
      for (const candidate of comp) {
        const candProt = ordered[candidate].role === "PROTAGONIST" ? 0 : 1;
        const rootProt = ordered[root].role === "PROTAGONIST" ? 0 : 1;
        if (candProt !== rootProt) {
          if (candProt < rootProt) root = candidate;
        } else if (adj[candidate].length !== adj[root].length) {
          if (adj[candidate].length > adj[root].length) root = candidate;
        } else if (roleInfo(ordered[candidate].role).order < roleInfo(ordered[root].role).order) {
          root = candidate;
        }
      }

      const layerOf = new Map();
      const parentOf = new Map();
      const layers = [];
      const q = [root];
      layerOf.set(root, 0);

      while (q.length > 0) {
        const curr = q.shift();
        const lvl = layerOf.get(curr);
        while (layers.length <= lvl) layers.push([]);
        layers[lvl].push(curr);

        const neighbors = [...adj[curr]].sort((a, b) => {
          if (adj[b].length !== adj[a].length) return adj[b].length - adj[a].length;
          return roleInfo(ordered[a].role).order - roleInfo(ordered[b].role).order;
        });
        for (const nxt of neighbors) {
          if (!layerOf.has(nxt)) {
            layerOf.set(nxt, lvl + 1);
            parentOf.set(nxt, curr);
            q.push(nxt);
          }
        }
      }

      const maxPerRow = 5;
      for (let lvlIdx = 0; lvlIdx < layers.length; lvlIdx++) {
        const nodesInLayer = layers[lvlIdx];
        const sortedLayer = lvlIdx === 0
          ? nodesInLayer
          : [...nodesInLayer].sort((a, b) => {
              const pa = parentOf.has(a) ? px[parentOf.get(a)] : 0;
              const pb = parentOf.has(b) ? px[parentOf.get(b)] : 0;
              return pa - pb;
            });

        const rows = chunkArray(sortedLayer, maxPerRow);
        for (const row of rows) {
          const rowW = (row.length - 1) * MIN_SEP_X;
          const startX = -rowW / 2;
          const midIdx = (row.length - 1) / 2;
          row.forEach((nodeIdx, colIdx) => {
            px[nodeIdx] = startX + colIdx * MIN_SEP_X;
            const staggerY = row.length >= 4 ? Math.abs(colIdx - midIdx) * 22 : 0;
            py[nodeIdx] = cursorY + staggerY;
          });
          cursorY += LAYER_STEP_Y + (row.length >= 4 ? 32 : 0);
        }
      }
      cursorY += 24;
    }

    // 2. Place standalone (unconnected) characters in a clean grid below
    if (isolatedNodes.length > 0) {
      if (connectedComponents.length > 0) {
        cursorY += 12;
      }
      const cols = isolatedNodes.length <= 9 ? 2 : 3;
      const rows = chunkArray(isolatedNodes, cols);
      for (const row of rows) {
        const rowW = (row.length - 1) * MIN_SEP_X;
        const startX = -rowW / 2;
        row.forEach((nodeIdx, colIdx) => {
          px[nodeIdx] = startX + colIdx * MIN_SEP_X;
          py[nodeIdx] = cursorY;
        });
        cursorY += GRID_STEP_Y;
      }
    }

    // 3. Re-center graph bounding box around (0, 0)
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      if (px[i] < minX) minX = px[i];
      if (px[i] > maxX) maxX = px[i];
      if (py[i] < minY) minY = py[i];
      if (py[i] > maxY) maxY = py[i];
    }
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    const now = Date.now();
    for (let i = 0; i < n; i++) {
      ordered[i].posX = safeCoord(px[i] - cx);
      ordered[i].posY = safeCoord(py[i] - cy);
      ordered[i].updatedAt = now;
    }

    Studio.fitViewport();
    Studio.persistLocal();
    Studio.renderAll();
    showToast("Mapa reorganizado em layout hierárquico.");
  }

  function computeSpawnPosition() {
    if (state.characters.length === 0) return { x: 0, y: 0 };
    const count = state.characters.length;
    const ring = Math.floor((count - 1) / 6) + 1;
    const posInRing = (count - 1) % 6;
    const angle = (2 * Math.PI * posInRing) / 6 - Math.PI / 2 + ring * 0.35;
    const radius = ring * 185;
    let x = radius * Math.cos(angle);
    let y = radius * Math.sin(angle);

    for (let step = 0; step < 16; step++) {
      let collided = false;
      for (const ch of state.characters) {
        const dx = x - ch.posX;
        const dy = y - ch.posY;
        const ox = MIN_SEP_X - Math.abs(dx);
        const oy = MIN_SEP_Y - Math.abs(dy);
        if (ox > 0 && oy > 0) {
          collided = true;
          if (ox < oy) x += (dx >= 0 ? 1 : -1) * (ox + 8);
          else y += (dy >= 0 ? 1 : -1) * (oy + 8);
        }
      }
      if (!collided) break;
    }
    return { x, y };
  }

  Object.assign(Studio, {
    resolveCollisionsInPlace,
    applyDragRepulsion,
    autoLayoutForceDirected,
    computeSpawnPosition,
  });
})();
