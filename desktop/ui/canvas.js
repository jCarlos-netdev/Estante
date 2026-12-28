(() => {
  "use strict";

  const Studio = window.EstanteStudio;
  const {
    NODE_W,
    NODE_H,
    state,
    els,
    relTypeInfo,
    charColor,
    charRoleLabel,
    cssVar,
  } = Studio;

  const { canvas, ctx, stage, zoomLabelEl } = els;

  // Coordinate transforms
  function worldToScreen(wx, wy) {
    const rect = stage.getBoundingClientRect();
    return {
      x: rect.width / 2 + wx * state.scale + state.panX,
      y: rect.height / 2 + wy * state.scale + state.panY,
    };
  }

  function screenToWorld(sx, sy) {
    const rect = stage.getBoundingClientRect();
    return {
      x: (sx - rect.width / 2 - state.panX) / state.scale,
      y: (sy - rect.height / 2 - state.panY) / state.scale,
    };
  }

  function updateZoomHud() {
    zoomLabelEl.textContent = `${Math.round(state.scale * 100)}%`;
  }

  function fitViewport() {
    if (state.characters.length === 0) {
      state.scale = 1;
      state.panX = 0;
      state.panY = 0;
      updateZoomHud();
      return;
    }
    const rect = stage.getBoundingClientRect();
    const minX = Math.min(...state.characters.map((c) => c.posX)) - 105;
    const maxX = Math.max(...state.characters.map((c) => c.posX)) + 105;
    const minY = Math.min(...state.characters.map((c) => c.posY)) - 64;
    const maxY = Math.max(...state.characters.map((c) => c.posY)) + 64;
    const spanW = Math.max(240, maxX - minX);
    const spanH = Math.max(160, maxY - minY);
    const availW = Math.max(240, rect.width - 64);
    const availH = Math.max(200, rect.height - 64);
    const fitScale = Math.max(0.28, Math.min(1.2, Math.min(availW / spanW, availH / spanH)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    state.scale = fitScale;
    state.panX = -cx * fitScale;
    state.panY = -cy * fitScale;
    updateZoomHud();
  }

  // Parallel relation perpendicular offsets (matches Android CharacterMapScreen.kt)
  function computeRelationOffsets() {
    const grouped = new Map();
    for (const rel of state.relations) {
      const a = Math.min(rel.fromId, rel.toId);
      const b = Math.max(rel.fromId, rel.toId);
      const key = `${a}:${b}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(rel);
    }
    const offsets = new Map();
    for (const group of grouped.values()) {
      const count = group.length;
      group.forEach((rel, idx) => {
        const centered = idx - (count - 1) / 2;
        offsets.set(rel.id, centered * 32);
      });
    }
    return offsets;
  }

  // Smooth quadratic Bézier control point avoiding blocking nodes (matches Android v1.3.0)
  function computeEdgeControlPoint(rel, p1, p2, sc, toScreen, relationOffsets) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const nx = -dy / dist;
    const ny = dx / dist;
    const parallelOffset = (relationOffsets.get(rel.id) || 0) * sc;
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;

    const clearW = 105 * sc;
    const clearH = 54 * sc;
    let avoidBend = 0;
    for (const other of state.characters) {
      if (other.id === rel.fromId || other.id === rel.toId) continue;
      const op = toScreen(other.posX, other.posY);
      if (Math.abs(op.x - midX) < clearW && Math.abs(op.y - midY) < clearH) {
        const dot = (op.x - midX) * nx + (op.y - midY) * ny;
        const pushDir = dot >= 0 ? -1 : 1;
        avoidBend = pushDir * (145 * sc);
        break;
      }
    }

    let autoBend = 0;
    if (parallelOffset === 0 && avoidBend === 0 && dist > 175 * sc) {
      const sign = rel.fromId < rel.toId ? 1 : -1;
      autoBend = sign * Math.max(14, Math.min(44, dist * 0.10));
    }

    const bend = parallelOffset * 1.6 + avoidBend + autoBend;
    return { x: midX + nx * bend, y: midY + ny * bend };
  }

  function bezierMidpoint(p1, ctrl, p2) {
    return {
      x: 0.25 * p1.x + 0.5 * ctrl.x + 0.25 * p2.x,
      y: 0.25 * p1.y + 0.5 * ctrl.y + 0.25 * p2.y,
    };
  }

  // Hit-testing
  function findNodeAt(sx, sy) {
    for (let i = state.characters.length - 1; i >= 0; i--) {
      const ch = state.characters[i];
      const p = worldToScreen(ch.posX, ch.posY);
      const hw = (NODE_W * state.scale) / 2;
      const hh = (NODE_H * state.scale) / 2;
      if (sx >= p.x - hw && sx <= p.x + hw && sy >= p.y - hh && sy <= p.y + hh) {
        return ch;
      }
    }
    return null;
  }

  function findRelationAt(sx, sy) {
    const byId = new Map(state.characters.map((c) => [c.id, c]));
    const relationOffsets = computeRelationOffsets();
    for (let i = state.relations.length - 1; i >= 0; i--) {
      const rel = state.relations[i];
      const a = byId.get(rel.fromId);
      const b = byId.get(rel.toId);
      if (!a || !b) continue;
      const p1 = worldToScreen(a.posX, a.posY);
      const p2 = worldToScreen(b.posX, b.posY);
      const ctrl = computeEdgeControlPoint(rel, p1, p2, state.scale, worldToScreen, relationOffsets);
      const mid = bezierMidpoint(p1, ctrl, p2);
      const label = rel.label.length > 22 ? rel.label.slice(0, 21) + "…" : rel.label;
      const pw = Math.max(58, label.length * 6.5 + 18) * state.scale;
      const ph = 24 * state.scale;
      if (sx >= mid.x - pw / 2 && sx <= mid.x + pw / 2 && sy >= mid.y - ph / 2 && sy <= mid.y + ph / 2) {
        return rel;
      }
    }
    return null;
  }

  function drawRoundedRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function renderCanvas(targetCtx = ctx, width = null, height = null, customTransform = null) {
    const rect = stage.getBoundingClientRect();
    const w = width ?? rect.width;
    const h = height ?? rect.height;
    const isExport = Boolean(customTransform);

    if (targetCtx === ctx) {
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      targetCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const bg = cssVar("--canvas-bg") || cssVar("--bg");
    const cardBg = cssVar("--card");
    const softBg = cssVar("--soft");
    const borderCol = cssVar("--border");
    const textCol = cssVar("--text");
    const mutedCol = cssVar("--muted");
    const primaryCol = cssVar("--primary");
    const dotCol = cssVar("--dot");

    targetCtx.fillStyle = bg;
    targetCtx.fillRect(0, 0, w, h);

    const sc = customTransform ? customTransform.scale : state.scale;
    const pxOff = customTransform ? customTransform.panX : state.panX;
    const pyOff = customTransform ? customTransform.panY : state.panY;

    const toScreen = (wx, wy) => ({
      x: w / 2 + wx * sc + pxOff,
      y: h / 2 + wy * sc + pyOff,
    });

    // Subtle editorial dot grid
    const step = Math.max(22, 40 * sc);
    const startX = ((pxOff % step) + step) % step;
    const startY = ((pyOff % step) + step) % step;
    targetCtx.fillStyle = dotCol;
    for (let gx = startX; gx < w; gx += step) {
      for (let gy = startY; gy < h; gy += step) {
        targetCtx.beginPath();
        targetCtx.arc(gx, gy, 1.5, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }

    const byId = new Map(state.characters.map((c) => [c.id, c]));
    const relationOffsets = computeRelationOffsets();

    // Focus Mode: directly connected characters when a node is selected (disabled during PNG export)
    const activeSelCharId = isExport ? null : state.selectedCharId;
    const activeSelRelId = isExport ? null : state.selectedRelId;
    const connectedIds = new Set();
    if (activeSelCharId !== null) {
      connectedIds.add(activeSelCharId);
      for (const rel of state.relations) {
        if (rel.fromId === activeSelCharId) connectedIds.add(rel.toId);
        if (rel.toId === activeSelCharId) connectedIds.add(rel.fromId);
      }
    } else if (activeSelRelId !== null) {
      const selRel = state.relations.find((r) => r.id === activeSelRelId);
      if (selRel) {
        connectedIds.add(selRel.fromId);
        connectedIds.add(selRel.toId);
      }
    }

    // Precompute edge geometry once so edges, arrowheads, and pills align pixel-for-pixel
    const edgeCache = [];
    for (const rel of state.relations) {
      const fromCh = byId.get(rel.fromId);
      const toCh = byId.get(rel.toId);
      if (!fromCh || !toCh) continue;
      const p1 = toScreen(fromCh.posX, fromCh.posY);
      const p2 = toScreen(toCh.posX, toCh.posY);
      const ctrl = computeEdgeControlPoint(rel, p1, p2, sc, toScreen, relationOffsets);
      edgeCache.push({ rel, p1, p2, ctrl });
    }

    // 1. Curved Bézier relation edges (dashed for CONFLICT, matching Android v1.3.0)
    for (const { rel, p1, p2, ctrl } of edgeCache) {
      const isRelSelected = activeSelRelId === rel.id;
      const isHighlighted =
        isRelSelected ||
        (activeSelCharId === null && activeSelRelId === null) ||
        activeSelCharId === rel.fromId ||
        activeSelCharId === rel.toId;

      const lineColor = relTypeInfo(rel.relationType).color;
      targetCtx.save();
      targetCtx.globalAlpha = isHighlighted ? 0.88 : 0.18;
      targetCtx.strokeStyle = lineColor;
      targetCtx.lineWidth = isRelSelected ? 3.5 : (isHighlighted ? 2.6 : 1.6);
      targetCtx.lineCap = "round";
      if (rel.relationType === "CONFLICT") {
        targetCtx.setLineDash([Math.max(7, 10 * sc), Math.max(4, 6 * sc)]);
      }
      targetCtx.beginPath();
      targetCtx.moveTo(p1.x, p1.y);
      targetCtx.quadraticCurveTo(ctrl.x, ctrl.y, p2.x, p2.y);
      targetCtx.stroke();
      targetCtx.setLineDash([]);

      if (rel.isDirected) {
        // Tangent angle at p2 points from ctrl -> p2
        const angle = Math.atan2(p2.y - ctrl.y, p2.x - ctrl.x);
        const dist = Math.max(1, Math.hypot(p2.x - p1.x, p2.y - p1.y));
        const halfW = (NODE_W * sc) / 2 + 4 * sc;
        const halfH = (NODE_H * sc) / 2 + 4 * sc;
        const absCos = Math.max(0.01, Math.abs(Math.cos(angle)));
        const absSin = Math.max(0.01, Math.abs(Math.sin(angle)));
        const arrowDist = Math.min(halfW / absCos, halfH / absSin, dist * 0.45);
        const tipX = p2.x - arrowDist * Math.cos(angle);
        const tipY = p2.y - arrowDist * Math.sin(angle);
        const sz = Math.max(8, Math.min(18, 10.5 * sc));
        targetCtx.fillStyle = lineColor;
        targetCtx.beginPath();
        targetCtx.moveTo(tipX, tipY);
        targetCtx.lineTo(tipX - sz * Math.cos(angle - 0.5), tipY - sz * Math.sin(angle - 0.5));
        targetCtx.lineTo(tipX - sz * Math.cos(angle + 0.5), tipY - sz * Math.sin(angle + 0.5));
        targetCtx.closePath();
        targetCtx.fill();
      }
      targetCtx.restore();
    }

    // 2. Character nodes (v1.3.0 2-line Stitch card: Name + colored Role/Group + Focus Mode dimming)
    for (const ch of state.characters) {
      const p = toScreen(ch.posX, ch.posY);
      const nw = NODE_W * sc;
      const nh = NODE_H * sc;
      const x = p.x - nw / 2;
      const y = p.y - nh / 2;
      const accent = charColor(ch);
      const isSelected = !isExport && (activeSelCharId === ch.id || state.connectFromId === ch.id);
      const isInFocus = (activeSelCharId === null && activeSelRelId === null) || connectedIds.has(ch.id);

      targetCtx.save();
      targetCtx.globalAlpha = isInFocus ? 1 : 0.28;
      if (isSelected) {
        targetCtx.shadowColor = accent;
        targetCtx.shadowBlur = 16;
      }
      drawRoundedRect(targetCtx, x, y, nw, nh, 14 * sc);
      targetCtx.fillStyle = cardBg;
      targetCtx.fill();
      targetCtx.shadowBlur = 0;
      targetCtx.lineWidth = isSelected ? 2.2 : 1.3;
      targetCtx.strokeStyle = isSelected ? accent : accent + "8C";
      targetCtx.stroke();

      // Clip text inside node
      targetCtx.beginPath();
      drawRoundedRect(targetCtx, x + 3, y + 2, nw - 6, nh - 4, 12 * sc);
      targetCtx.clip();

      // Line 1: colored dot + character Name
      const dotR = 4.2 * sc;
      const dotX = x + 13 * sc;
      const nameY = y + nh * 0.36;
      const roleY = y + nh * 0.70;

      targetCtx.fillStyle = accent;
      targetCtx.beginPath();
      targetCtx.arc(dotX, nameY, dotR, 0, Math.PI * 2);
      targetCtx.fill();

      targetCtx.fillStyle = textCol;
      targetCtx.font = `700 ${Math.max(8.5, 12.5 * sc)}px Inter, system-ui, sans-serif`;
      targetCtx.textAlign = "left";
      targetCtx.textBaseline = "middle";
      targetCtx.fillText(ch.name, dotX + 8.5 * sc, nameY);

      // Line 2: colored Role / Custom Group label (matching Android v1.3.0 Stitch nodes)
      targetCtx.fillStyle = accent;
      targetCtx.font = `600 ${Math.max(7.5, 10.5 * sc)}px Inter, system-ui, sans-serif`;
      targetCtx.fillText(charRoleLabel(ch), x + 10 * sc, roleY);

      targetCtx.restore();
    }

    // 3. Relation midpoint pills drawn ABOVE nodes so nodes never obscure labels
    for (const { rel, p1, p2, ctrl } of edgeCache) {
      const mid = bezierMidpoint(p1, ctrl, p2);
      const isRelSelected = activeSelRelId === rel.id;
      const isHighlighted =
        isRelSelected ||
        (activeSelCharId === null && activeSelRelId === null) ||
        activeSelCharId === rel.fromId ||
        activeSelCharId === rel.toId;

      const lineColor = relTypeInfo(rel.relationType).color;
      targetCtx.save();
      targetCtx.globalAlpha = isHighlighted ? 0.98 : 0.32;
      const fontSize = Math.max(8, 10.5 * sc);
      targetCtx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
      const label = rel.label.length > 22 ? rel.label.slice(0, 21) + "…" : rel.label;
      const tw = targetCtx.measureText(label).width;
      const padX = 8.5 * sc;
      const ph = 20 * sc;
      const pw = tw + padX * 2;

      drawRoundedRect(targetCtx, mid.x - pw / 2, mid.y - ph / 2, pw, ph, ph / 2);
      targetCtx.fillStyle = softBg;
      targetCtx.fill();
      targetCtx.lineWidth = isRelSelected ? 1.8 : 1;
      targetCtx.strokeStyle = isRelSelected ? lineColor : borderCol;
      targetCtx.stroke();

      targetCtx.fillStyle = isHighlighted ? textCol : mutedCol;
      targetCtx.textAlign = "center";
      targetCtx.textBaseline = "middle";
      targetCtx.fillText(label, mid.x, mid.y + 0.5);
      targetCtx.restore();
    }

    // Optional editorial header & footer during PNG export
    if (isExport && customTransform.includeBranding) {
      targetCtx.save();
      targetCtx.fillStyle = textCol;
      targetCtx.font = `700 30px Georgia, "Noto Serif", serif`;
      targetCtx.textAlign = "left";
      targetCtx.textBaseline = "middle";
      targetCtx.fillText(state.bookTitle || "Mapa de Personagens", 36, 46);

      targetCtx.fillStyle = mutedCol;
      targetCtx.font = `600 14px Inter, system-ui, sans-serif`;
      const meta = `${state.characters.length} personagens · ${state.relations.length} relações`;
      targetCtx.fillText(meta, 36, 74);

      targetCtx.fillStyle = primaryCol;
      targetCtx.font = `700 18px Georgia, "Noto Serif", serif`;
      targetCtx.textAlign = "right";
      targetCtx.fillText("estante.", w - 36, h - 26);
      targetCtx.restore();
    }
  }

  function exportPngDataUrl() {
    if (state.characters.length === 0) return null;
    const minX = Math.min(...state.characters.map((c) => c.posX)) - 130;
    const maxX = Math.max(...state.characters.map((c) => c.posX)) + 130;
    const minY = Math.min(...state.characters.map((c) => c.posY)) - 90;
    const maxY = Math.max(...state.characters.map((c) => c.posY)) + 90;
    const spanW = Math.max(460, maxX - minX);
    const spanH = Math.max(340, maxY - minY);
    const headerH = 104;
    const footerH = 54;
    const maxDim = 3600;
    const exportScale = Math.min(2, maxDim / spanW, (maxDim - headerH - footerH) / spanH);
    const off = document.createElement("canvas");
    off.width = Math.max(720, Math.round(spanW * exportScale));
    off.height = Math.max(600, Math.round(spanH * exportScale + headerH + footerH));
    const octx = off.getContext("2d");
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    renderCanvas(octx, off.width, off.height, {
      scale: exportScale,
      panX: -cx * exportScale,
      panY: (headerH - footerH) / 2 - cy * exportScale,
      includeBranding: true,
    });
    return off.toDataURL("image/png");
  }

  Object.assign(Studio, {
    worldToScreen,
    screenToWorld,
    updateZoomHud,
    fitViewport,
    findNodeAt,
    findRelationAt,
    drawRoundedRect,
    renderCanvas,
    exportPngDataUrl,
  });
})();
