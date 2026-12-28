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
    const minX = Math.min(...state.characters.map((c) => c.posX)) - 95;
    const maxX = Math.max(...state.characters.map((c) => c.posX)) + 95;
    const minY = Math.min(...state.characters.map((c) => c.posY)) - 55;
    const maxY = Math.max(...state.characters.map((c) => c.posY)) + 55;
    const spanW = Math.max(240, maxX - minX);
    const spanH = Math.max(160, maxY - minY);
    const availW = Math.max(240, rect.width - 64);
    const availH = Math.max(200, rect.height - 64);
    const fitScale = Math.max(0.35, Math.min(1.25, Math.min(availW / spanW, availH / spanH)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    state.scale = fitScale;
    state.panX = -cx * fitScale;
    state.panY = -cy * fitScale;
    updateZoomHud();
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
    for (let i = state.relations.length - 1; i >= 0; i--) {
      const rel = state.relations[i];
      const a = byId.get(rel.fromId);
      const b = byId.get(rel.toId);
      if (!a || !b) continue;
      const p1 = worldToScreen(a.posX, a.posY);
      const p2 = worldToScreen(b.posX, b.posY);
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;
      const pw = Math.max(54, rel.label.length * 6.5 + 18) * state.scale;
      const ph = 22 * state.scale;
      if (sx >= mx - pw / 2 && sx <= mx + pw / 2 && sy >= my - ph / 2 && sy <= my + ph / 2) {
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

    if (targetCtx === ctx) {
      const dpr = window.devicePixelRatio || 1;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      targetCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const bg = cssVar("--bg");
    const cardBg = cssVar("--card");
    const borderCol = cssVar("--border");
    const textCol = cssVar("--text");
    const mutedCol = cssVar("--muted");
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

    // Dot grid
    const step = Math.max(20, 36 * sc);
    const startX = ((pxOff % step) + step) % step;
    const startY = ((pyOff % step) + step) % step;
    targetCtx.fillStyle = dotCol;
    for (let gx = startX; gx < w; gx += step) {
      for (let gy = startY; gy < h; gy += step) {
        targetCtx.beginPath();
        targetCtx.arc(gx, gy, 1.4, 0, Math.PI * 2);
        targetCtx.fill();
      }
    }

    const byId = new Map(state.characters.map((c) => [c.id, c]));

    // 1. Relation edges
    for (const rel of state.relations) {
      const fromCh = byId.get(rel.fromId);
      const toCh = byId.get(rel.toId);
      if (!fromCh || !toCh) continue;
      const p1 = toScreen(fromCh.posX, fromCh.posY);
      const p2 = toScreen(toCh.posX, toCh.posY);

      const isRelSelected = state.selectedRelId === rel.id;
      const isHighlighted =
        isRelSelected ||
        (state.selectedCharId === null && state.selectedRelId === null) ||
        state.selectedCharId === rel.fromId ||
        state.selectedCharId === rel.toId;

      const lineColor = relTypeInfo(rel.relationType).color;
      targetCtx.save();
      targetCtx.globalAlpha = isHighlighted ? 0.9 : 0.22;
      targetCtx.strokeStyle = lineColor;
      targetCtx.lineWidth = isRelSelected ? 3.5 : (isHighlighted ? 2.4 : 1.5);
      targetCtx.lineCap = "round";
      targetCtx.beginPath();
      targetCtx.moveTo(p1.x, p1.y);
      targetCtx.lineTo(p2.x, p2.y);
      targetCtx.stroke();

      if (rel.isDirected) {
        const angle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        const arrowDist = 42 * sc;
        const tipX = p2.x - arrowDist * Math.cos(angle);
        const tipY = p2.y - arrowDist * Math.sin(angle);
        const sz = Math.max(7, Math.min(16, 10 * sc));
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

    // 2. Relation midpoint pills
    for (const rel of state.relations) {
      const fromCh = byId.get(rel.fromId);
      const toCh = byId.get(rel.toId);
      if (!fromCh || !toCh) continue;
      const p1 = toScreen(fromCh.posX, fromCh.posY);
      const p2 = toScreen(toCh.posX, toCh.posY);
      const mx = (p1.x + p2.x) / 2;
      const my = (p1.y + p2.y) / 2;

      const isRelSelected = state.selectedRelId === rel.id;
      const isHighlighted =
        isRelSelected ||
        (state.selectedCharId === null && state.selectedRelId === null) ||
        state.selectedCharId === rel.fromId ||
        state.selectedCharId === rel.toId;

      const lineColor = relTypeInfo(rel.relationType).color;
      targetCtx.save();
      targetCtx.globalAlpha = isHighlighted ? 0.96 : 0.45;
      const fontSize = Math.max(8, 10.5 * sc);
      targetCtx.font = `600 ${fontSize}px Inter, system-ui, sans-serif`;
      const label = rel.label.length > 22 ? rel.label.slice(0, 21) + "…" : rel.label;
      const tw = targetCtx.measureText(label).width;
      const padX = 8 * sc;
      const ph = 20 * sc;
      const pw = tw + padX * 2;

      drawRoundedRect(targetCtx, mx - pw / 2, my - ph / 2, pw, ph, ph / 2);
      targetCtx.fillStyle = cardBg;
      targetCtx.fill();
      targetCtx.lineWidth = isRelSelected ? 1.8 : 1;
      targetCtx.strokeStyle = isHighlighted ? lineColor : borderCol;
      targetCtx.stroke();

      targetCtx.fillStyle = isHighlighted ? textCol : mutedCol;
      targetCtx.textAlign = "center";
      targetCtx.textBaseline = "middle";
      targetCtx.fillText(label, mx, my + 0.5);
      targetCtx.restore();
    }

    // 3. Character nodes
    for (const ch of state.characters) {
      const p = toScreen(ch.posX, ch.posY);
      const nw = NODE_W * sc;
      const nh = NODE_H * sc;
      const x = p.x - nw / 2;
      const y = p.y - nh / 2;
      const accent = charColor(ch);
      const isSelected = state.selectedCharId === ch.id || state.connectFromId === ch.id;

      targetCtx.save();
      if (isSelected) {
        targetCtx.shadowColor = accent;
        targetCtx.shadowBlur = 14;
      }
      drawRoundedRect(targetCtx, x, y, nw, nh, 12 * sc);
      targetCtx.fillStyle = cardBg;
      targetCtx.fill();
      targetCtx.shadowBlur = 0;
      targetCtx.lineWidth = isSelected ? 2.2 : 1.25;
      targetCtx.strokeStyle = isSelected ? accent : accent + "99";
      targetCtx.stroke();

      // Clip text inside node
      targetCtx.beginPath();
      drawRoundedRect(targetCtx, x + 2, y + 2, nw - 4, nh - 4, 10 * sc);
      targetCtx.clip();

      // Colored dot
      const dotR = 3.8 * sc;
      const dotX = x + 12 * sc;
      const hasAlias = Boolean(ch.alias && ch.alias.trim());
      const nameY = hasAlias ? y + nh * 0.37 : y + nh * 0.5;

      targetCtx.fillStyle = accent;
      targetCtx.beginPath();
      targetCtx.arc(dotX, nameY, dotR, 0, Math.PI * 2);
      targetCtx.fill();

      // Name
      targetCtx.fillStyle = textCol;
      targetCtx.font = `700 ${Math.max(8, 12 * sc)}px Inter, system-ui, sans-serif`;
      targetCtx.textAlign = "left";
      targetCtx.textBaseline = "middle";
      targetCtx.fillText(ch.name, dotX + 8 * sc, nameY);

      // Alias
      if (hasAlias) {
        targetCtx.fillStyle = mutedCol;
        targetCtx.font = `500 ${Math.max(7, 10 * sc)}px Inter, system-ui, sans-serif`;
        targetCtx.fillText(ch.alias, x + 10 * sc, y + nh * 0.70);
      }

      targetCtx.restore();
    }
  }

  function exportPngDataUrl() {
    if (state.characters.length === 0) return null;
    const minX = Math.min(...state.characters.map((c) => c.posX)) - 110;
    const maxX = Math.max(...state.characters.map((c) => c.posX)) + 110;
    const minY = Math.min(...state.characters.map((c) => c.posY)) - 70;
    const maxY = Math.max(...state.characters.map((c) => c.posY)) + 70;
    const spanW = Math.max(400, maxX - minX);
    const spanH = Math.max(300, maxY - minY);
    const maxDim = 4096;
    const exportScale = Math.min(2, maxDim / spanW, maxDim / spanH);
    const off = document.createElement("canvas");
    off.width = Math.max(1, Math.round(spanW * exportScale));
    off.height = Math.max(1, Math.round(spanH * exportScale));
    const octx = off.getContext("2d");
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    renderCanvas(octx, off.width, off.height, {
      scale: exportScale,
      panX: -cx * exportScale,
      panY: -cy * exportScale,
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
