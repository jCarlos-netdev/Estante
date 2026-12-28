(() => {
  "use strict";

  const Studio = window.EstanteStudio;
  const {
    MIN_SEP_X,
    MIN_SEP_Y,
    IDEAL_EDGE_LENGTH,
    state,
    roleInfo,
    safeCoord,
    showToast,
  } = Studio;

  // Physics (exact port of CharacterGraphPhysics.kt)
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
      return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });

    const idxById = new Map(ordered.map((c, i) => [c.id, i]));
    const px = new Float64Array(n);
    const py = new Float64Array(n);

    for (let i = 0; i < n; i++) {
      if (i === 0 && n >= 4 && ordered[0].role === "PROTAGONIST") {
        px[i] = 0;
        py[i] = 0;
      } else {
        const ring = Math.floor(i / 6) + 1;
        const angle = (2 * Math.PI * i) / Math.max(1, Math.min(n, 7)) - Math.PI / 2 + ring * 0.45;
        const radius = ring * 165;
        px[i] = radius * Math.cos(angle);
        py[i] = radius * Math.sin(angle);
      }
    }

    const edges = [];
    for (const r of state.relations) {
      const u = idxById.get(r.fromId);
      const v = idxById.get(r.toId);
      if (u !== undefined && v !== undefined && u !== v) edges.push([u, v]);
    }

    const fx = new Float64Array(n);
    const fy = new Float64Array(n);
    const iterations = 140;
    const kRepel = 68 * 68;

    for (let iter = 0; iter < iterations; iter++) {
      fx.fill(0);
      fy.fill(0);

      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          let dx = px[j] - px[i];
          let dy = py[j] - py[i];
          if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
            dx = ((i - j) % 3 + 1) * 1.5;
            dy = ((j % 2) * 2 - 1) * 1.5;
          }
          const dist = Math.max(1, Math.hypot(dx, dy));
          const ux = dx / dist;
          const uy = dy / dist;
          const repelMag = Math.min(280, kRepel / dist);
          let rfx = ux * repelMag;
          let rfy = uy * repelMag;

          const overlapX = MIN_SEP_X - Math.abs(dx);
          const overlapY = MIN_SEP_Y - Math.abs(dy);
          if (overlapX > 0 && overlapY > 0) {
            if (overlapX < overlapY) {
              rfx += (dx >= 0 ? 1 : -1) * overlapX * 1.8;
            } else {
              rfy += (dy >= 0 ? 1 : -1) * overlapY * 1.8;
            }
          }
          fx[i] -= rfx;
          fy[i] -= rfy;
          fx[j] += rfx;
          fy[j] += rfy;
        }
      }

      for (const [u, v] of edges) {
        const dx = px[v] - px[u];
        const dy = py[v] - py[u];
        const dist = Math.max(1, Math.hypot(dx, dy));
        const springForce = (dist - IDEAL_EDGE_LENGTH) * 0.65;
        const sfx = (dx / dist) * springForce;
        const sfy = (dy / dist) * springForce;
        fx[u] += sfx;
        fy[u] += sfy;
        fx[v] -= sfx;
        fy[v] -= sfy;
      }

      for (let i = 0; i < n; i++) {
        fx[i] -= px[i] * 0.18;
        fy[i] -= py[i] * 0.14;
      }

      const progress = iter / iterations;
      const maxStep = (1 - progress * 0.85) * 32;
      for (let i = 0; i < n; i++) {
        const mag = Math.hypot(fx[i], fy[i]);
        if (mag > 0.001) {
          const step = Math.min(mag * 0.14, maxStep);
          px[i] += (fx[i] / mag) * step;
          py[i] += (fy[i] / mag) * step;
        }
      }
    }

    resolveCollisionsInPlace(px, py, -1, 24);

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
    showToast("Mapa reorganizado com física de repulsão.");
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
