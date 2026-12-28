(() => {
  "use strict";

  const Studio = window.EstanteStudio;
  const {
    DEFAULT_ROLES,
    RELATION_TYPES,
    STORAGE_KEY,
    state,
    els,
    relTypeInfo,
    safeCoord,
    showToast,
    hasGtkBridge,
    hasPyWebViewBridge,
    isLocalHttpMode,
    postGtk,
    applyDragRepulsion,
    autoLayoutForceDirected,
    computeSpawnPosition,
    screenToWorld,
    fitViewport,
    updateZoomHud,
    findNodeAt,
    findRelationAt,
    renderCanvas,
    exportPngDataUrl,
    renderSidebar,
    renderInspector,
    renderConnectBanner,
    clearDriveSyncTimer,
    renderDriveUi,
    handleDriveResponse,
    driveFetchStatus,
    scheduleDriveAutoSync,
    bindDriveEvents,
  } = Studio;

  const {
    canvas,
    stage,
    bookTitleInput,
    searchInput,
    edCharName,
    edCharAlias,
    edCharDesc,
    newGroupBox,
    newGroupNameInput,
    edRelFrom,
    edRelTo,
    edRelLabel,
    edRelDirected,
    browserFileInput,
    btnUndo,
    btnRedo,
    chkDriveAutoSync,
  } = els;

  // Interaction state
  let draggingNodeId = null;
  let isPanning = false;
  let dragStartScreen = { x: 0, y: 0 };
  let panStart = { x: 0, y: 0 };
  let didDragMove = false;

  // Undo / Redo snapshot stack (up to 40 states)
  const undoStack = [];
  const redoStack = [];
  let isApplyingHistory = false;

  function renderAll() {
    renderSidebar();
    renderInspector();
    renderConnectBanner();
    renderCanvas();
  }

  function captureSnapshot() {
    return JSON.stringify({
      characters: state.characters,
      relations: state.relations,
      nextId: state.nextId,
    });
  }

  function updateUndoRedoButtons() {
    if (btnUndo) btnUndo.disabled = undoStack.length <= 1;
    if (btnRedo) btnRedo.disabled = redoStack.length === 0;
  }

  function pushUndoSnapshot() {
    if (isApplyingHistory) return;
    const snap = captureSnapshot();
    if (undoStack.length > 0 && undoStack[undoStack.length - 1] === snap) return;
    undoStack.push(snap);
    if (undoStack.length > 40) undoStack.shift();
    redoStack.length = 0;
    updateUndoRedoButtons();
  }

  function applySnapshot(snap) {
    try {
      const parsed = JSON.parse(snap);
      isApplyingHistory = true;
      state.characters = Array.isArray(parsed.characters) ? parsed.characters : [];
      state.relations = Array.isArray(parsed.relations) ? parsed.relations : [];
      state.nextId = parsed.nextId || (state.characters.length + state.relations.length + 10);
      if (state.selectedCharId && !state.characters.some((c) => c.id === state.selectedCharId)) {
        state.selectedCharId = null;
      }
      if (state.selectedRelId && !state.relations.some((r) => r.id === state.selectedRelId)) {
        state.selectedRelId = null;
      }
      persistLocal(true);
      renderAll();
    } finally {
      isApplyingHistory = false;
      updateUndoRedoButtons();
    }
  }

  function undoAction() {
    if (undoStack.length <= 1) return;
    const current = undoStack.pop();
    redoStack.push(current);
    applySnapshot(undoStack[undoStack.length - 1]);
    showToast("Alteração desfeita.");
  }

  function redoAction() {
    if (redoStack.length === 0) return;
    const next = redoStack.pop();
    undoStack.push(next);
    applySnapshot(next);
    showToast("Alteração refeita.");
  }

  // Persistence + debounced Google Drive auto-sync
  function persistLocal(triggerCloudSync = true) {
    pushUndoSnapshot();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        bookTitle: state.bookTitle,
        characters: state.characters,
        relations: state.relations,
        nextId: state.nextId,
        activeDriveBookKey: state.activeDriveBookKey,
        driveAutoSync: state.driveAutoSync,
      }));
    } catch (_) {}
    if (triggerCloudSync && !state.suppressAutoSync) {
      scheduleDriveAutoSync();
    }
  }

  function restoreLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.characters)) return false;
      state.bookTitle = parsed.bookTitle || "Novo Mapa";
      state.characters = parsed.characters;
      state.relations = Array.isArray(parsed.relations) ? parsed.relations : [];
      state.nextId = parsed.nextId || (state.characters.length + state.relations.length + 10);
      state.activeDriveBookKey = parsed.activeDriveBookKey || null;
      if (typeof parsed.driveAutoSync === "boolean") {
        state.driveAutoSync = parsed.driveAutoSync;
        chkDriveAutoSync.checked = state.driveAutoSync;
      }
      bookTitleInput.value = state.bookTitle;
      return true;
    } catch (_) {
      return false;
    }
  }

  // Android-compatible CharacterMapExchange payload object
  function buildAndroidExchangePayload() {
    const now = Date.now();
    const seenNames = new Set();
    const dedupedChars = [];
    const nameById = new Map();
    for (const c of state.characters) {
      const trimmedName = String(c.name || "").trim();
      if (!trimmedName) continue;
      const norm = trimmedName.toLowerCase();
      if (seenNames.has(norm)) continue;
      seenNames.add(norm);
      nameById.set(c.id, trimmedName);
      dedupedChars.push({
        name: trimmedName,
        alias: c.alias && c.alias.trim() ? c.alias.trim() : null,
        description: (c.description || "").trim(),
        role: c.role || "SUPPORTING",
        customGroup: c.customGroup && c.customGroup.trim() ? c.customGroup.trim() : null,
        customColorHex: c.customColorHex && /^#[0-9a-fA-F]{6}$/.test(c.customColorHex.trim())
          ? c.customColorHex.trim()
          : null,
        posX: safeCoord(c.posX),
        posY: safeCoord(c.posY),
        createdAt: c.createdAt || now,
        updatedAt: c.updatedAt || now,
      });
    }
    return {
      bookTitle: state.bookTitle.trim(),
      characters: dedupedChars,
      relations: state.relations
        .map((r) => {
          const fromName = nameById.get(r.fromId);
          const toName = nameById.get(r.toId);
          if (!fromName || !toName || fromName === toName) return null;
          return {
            fromName,
            toName,
            label: (r.label || relTypeInfo(r.relationType).label).trim(),
            relationType: r.relationType || "NEUTRAL",
            isDirected: Boolean(r.isDirected),
            createdAt: r.createdAt || now,
          };
        })
        .filter(Boolean),
    };
  }

  function exportAndroidJson() {
    return JSON.stringify(buildAndroidExchangePayload(), null, 2);
  }

  function importAndroidJson(rawText, sourceName, isInitialCliFile = false) {
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      showToast("Arquivo JSON inválido.", true);
      return;
    }
    if (!parsed || !Array.isArray(parsed.characters)) {
      showToast("Formato não reconhecido (esperado mapa JSON do Estante).", true);
      return;
    }
    // Disconnect from any active Drive book so importing a local file never overwrites a Drive book
    clearDriveSyncTimer();
    if (!state.suppressAutoSync) {
      state.activeDriveBookKey = null;
    }
    if (isInitialCliFile) state.hasExplicitLocalFile = true;

    const now = Date.now();
    state.bookTitle = parsed.bookTitle || (sourceName ? sourceName.replace(/\.json$/i, "") : "Mapa Importado");
    bookTitleInput.value = state.bookTitle;
    state.characters = [];
    state.relations = [];
    state.nextId = 1;
    state.selectedCharId = null;
    state.selectedRelId = null;
    state.connectFromId = null;

    const idByNormName = new Map();
    for (const c of parsed.characters) {
      if (!c || !c.name) continue;
      const cleanName = String(c.name).trim();
      if (!cleanName) continue;
      const norm = cleanName.toLowerCase();
      if (idByNormName.has(norm)) continue;
      const id = state.nextId++;
      const rawColor = c.customColorHex ? String(c.customColorHex).trim() : null;
      const ch = {
        id,
        name: cleanName,
        alias: c.alias ? String(c.alias).trim() : "",
        description: c.description ? String(c.description) : "",
        role: DEFAULT_ROLES.some((r) => r.key === c.role) ? c.role : "SUPPORTING",
        customGroup: c.customGroup ? String(c.customGroup).trim() : null,
        customColorHex: rawColor && /^#[0-9a-fA-F]{6}$/.test(rawColor) ? rawColor : null,
        posX: safeCoord(c.posX),
        posY: safeCoord(c.posY),
        createdAt: c.createdAt || now,
        updatedAt: c.updatedAt || now,
      };
      state.characters.push(ch);
      idByNormName.set(norm, id);
    }

    const rels = Array.isArray(parsed.relations) ? parsed.relations : [];
    for (const r of rels) {
      const fromId = idByNormName.get(String(r.fromName || "").trim().toLowerCase());
      const toId = idByNormName.get(String(r.toName || "").trim().toLowerCase());
      if (!fromId || !toId || fromId === toId) continue;
      state.relations.push({
        id: state.nextId++,
        fromId,
        toId,
        label: String(r.label || relTypeInfo(r.relationType).label).trim(),
        relationType: RELATION_TYPES.some((t) => t.key === r.relationType) ? r.relationType : "NEUTRAL",
        isDirected: Boolean(r.isDirected),
        createdAt: r.createdAt || now,
      });
    }

    persistLocal(false);
    renderDriveUi();
    fitViewport();
    renderAll();
    showToast(`Importado: ${state.characters.length} personagens e ${state.relations.length} relações.`);
  }

  // Expose cross-module hooks on Studio
  Object.assign(Studio, {
    renderAll,
    persistLocal,
    buildAndroidExchangePayload,
    exportAndroidJson,
    importAndroidJson,
  });

  // Native callbacks from Python GTK4 host
  window.onNativeJsonLoaded = (rawJson, fileName) => importAndroidJson(rawJson, fileName, true);
  window.onNativeToast = (msg, isErr) => showToast(msg, isErr);
  window.onNativeDriveResponse = (kind, data) => handleDriveResponse(kind, data);

  // Actions
  function addCharacterAt(wx = null, wy = null) {
    const pos = wx !== null && wy !== null ? { x: wx, y: wy } : computeSpawnPosition();
    const now = Date.now();
    const ch = {
      id: state.nextId++,
      name: `Personagem ${state.characters.length + 1}`,
      alias: "",
      description: "",
      role: state.characters.length === 0 ? "PROTAGONIST" : "SUPPORTING",
      customGroup: null,
      customColorHex: null,
      posX: pos.x,
      posY: pos.y,
      createdAt: now,
      updatedAt: now,
    };
    state.characters.push(ch);
    state.selectedCharId = ch.id;
    state.selectedRelId = null;
    newGroupBox.classList.add("hidden");
    persistLocal();
    renderAll();
    edCharName.focus();
    edCharName.select();
  }

  function createRelation(fromId, toId) {
    if (!fromId || !toId || fromId === toId) return;
    const rel = {
      id: state.nextId++,
      fromId,
      toId,
      label: "conectado a",
      relationType: "NEUTRAL",
      isDirected: false,
      createdAt: Date.now(),
    };
    state.relations.push(rel);
    state.selectedRelId = rel.id;
    state.selectedCharId = null;
    state.connectFromId = null;
    persistLocal();
    renderAll();
    edRelLabel.focus();
    edRelLabel.select();
  }

  function deleteSelectedCharacter() {
    if (!state.selectedCharId) return;
    const id = state.selectedCharId;
    state.characters = state.characters.filter((c) => c.id !== id);
    state.relations = state.relations.filter((r) => r.fromId !== id && r.toId !== id);
    state.selectedCharId = null;
    if (state.connectFromId === id) state.connectFromId = null;
    persistLocal();
    renderAll();
    showToast("Personagem excluído.");
  }

  function deleteSelectedRelation() {
    if (!state.selectedRelId) return;
    state.relations = state.relations.filter((r) => r.id !== state.selectedRelId);
    state.selectedRelId = null;
    persistLocal();
    renderAll();
    showToast("Relação removida.");
  }

  // Toolbar & sidebar bindings
  if (btnUndo) btnUndo.addEventListener("click", undoAction);
  if (btnRedo) btnRedo.addEventListener("click", redoAction);

  bookTitleInput.addEventListener("input", () => {
    state.bookTitle = bookTitleInput.value;
    persistLocal();
  });

  document.getElementById("btnAddChar").addEventListener("click", () => addCharacterAt());
  document.getElementById("btnAddRel").addEventListener("click", () => {
    if (state.characters.length < 2) {
      showToast("Adicione pelo menos 2 personagens para criar uma conexão.", true);
      return;
    }
    const fromId = state.selectedCharId || state.characters[0].id;
    state.connectFromId = fromId;
    renderConnectBanner();
    renderCanvas();
  });

  document.getElementById("btnCancelConnect").addEventListener("click", () => {
    state.connectFromId = null;
    renderConnectBanner();
    renderCanvas();
  });

  document.getElementById("btnAutoLayout").addEventListener("click", autoLayoutForceDirected);
  document.getElementById("btnFit").addEventListener("click", () => {
    fitViewport();
    renderCanvas();
  });

  document.getElementById("btnZoomIn").addEventListener("click", () => {
    state.scale = Math.min(2.5, state.scale * 1.18);
    updateZoomHud();
    renderCanvas();
  });
  document.getElementById("btnZoomOut").addEventListener("click", () => {
    state.scale = Math.max(0.25, state.scale / 1.18);
    updateZoomHud();
    renderCanvas();
  });

  document.getElementById("btnTheme").addEventListener("click", () => {
    const html = document.documentElement;
    html.dataset.theme = html.dataset.theme === "dark" ? "light" : "dark";
    renderCanvas();
  });

  document.getElementById("tabChars").addEventListener("click", () => {
    state.sidebarTab = "chars";
    renderSidebar();
  });
  document.getElementById("tabRels").addEventListener("click", () => {
    state.sidebarTab = "rels";
    renderSidebar();
  });
  searchInput.addEventListener("input", () => {
    state.searchQuery = searchInput.value;
    renderSidebar();
  });

  document.getElementById("btnNewMap").addEventListener("click", () => {
    if (state.characters.length > 0 && !confirm("Limpar o mapa atual para começar um novo?")) return;
    clearDriveSyncTimer();
    state.activeDriveBookKey = null;
    state.bookTitle = "Novo Mapa";
    bookTitleInput.value = state.bookTitle;
    state.characters = [];
    state.relations = [];
    state.selectedCharId = null;
    state.selectedRelId = null;
    state.connectFromId = null;
    state.scale = 1;
    state.panX = 0;
    state.panY = 0;
    persistLocal(false);
    renderDriveUi();
    renderAll();
  });

  // Import / Export / ADB Push (Linux GTK4 + Windows pywebview + Local HTTP/Browser fallback)
  document.getElementById("btnImportJson").addEventListener("click", async () => {
    if (hasGtkBridge()) {
      postGtk({ action: "open_json" });
    } else if (hasPyWebViewBridge()) {
      const res = await window.pywebview.api.open_json();
      if (res && res.content) importAndroidJson(res.content, res.name);
    } else {
      browserFileInput.value = "";
      browserFileInput.click();
    }
  });

  browserFileInput.addEventListener("change", async () => {
    const file = browserFileInput.files && browserFileInput.files[0];
    if (!file) return;
    const text = await file.text();
    importAndroidJson(text, file.name);
  });

  document.getElementById("btnExportJson").addEventListener("click", async () => {
    if (state.characters.length === 0) {
      showToast("Adicione pelo menos 1 personagem antes de exportar.", true);
      return;
    }
    const content = exportAndroidJson();
    if (hasGtkBridge()) {
      postGtk({ action: "save_json", content, bookTitle: state.bookTitle });
    } else if (hasPyWebViewBridge()) {
      const res = await window.pywebview.api.save_json(content, state.bookTitle);
      if (res && !res.cancelled) showToast(res.message || "Exportado!", !res.ok);
    } else {
      const blob = new Blob([content], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `mapa-${(state.bookTitle || "estante").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
      a.click();
      showToast("JSON exportado!");
    }
  });

  document.getElementById("btnExportPng").addEventListener("click", async () => {
    const dataUrl = exportPngDataUrl();
    if (!dataUrl) {
      showToast("Adicione pelo menos 1 personagem antes de exportar PNG.", true);
      return;
    }
    if (hasGtkBridge()) {
      postGtk({ action: "save_png", dataUrl, bookTitle: state.bookTitle });
    } else if (hasPyWebViewBridge()) {
      const res = await window.pywebview.api.save_png(dataUrl, state.bookTitle);
      if (res && !res.cancelled) showToast(res.message || "PNG salvo!", !res.ok);
    } else {
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `mapa-${(state.bookTitle || "estante").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
      a.click();
      showToast("PNG exportado!");
    }
  });

  document.getElementById("btnPushAdb").addEventListener("click", async () => {
    if (state.characters.length === 0) {
      showToast("Adicione pelo menos 1 personagem antes de enviar.", true);
      return;
    }
    const content = exportAndroidJson();
    if (hasGtkBridge()) {
      postGtk({ action: "push_adb", content, bookTitle: state.bookTitle });
    } else if (hasPyWebViewBridge()) {
      const res = await window.pywebview.api.push_adb(content, state.bookTitle);
      if (res) showToast(res.message, !res.ok);
    } else if (isLocalHttpMode()) {
      try {
        const resp = await fetch("/api/push-adb", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content, bookTitle: state.bookTitle }),
        });
        const res = await resp.json();
        showToast(res.message, !res.ok);
      } catch (err) {
        showToast("Erro ao comunicar com o servidor local ADB.", true);
      }
    } else {
      showToast("Envio direto via ADB disponível ao executar pelo app desktop.", true);
    }
  });

  // Inspector bindings
  document.getElementById("btnCloseInspector").addEventListener("click", () => {
    state.selectedCharId = null;
    renderAll();
  });
  document.getElementById("btnCloseRelInspector").addEventListener("click", () => {
    state.selectedRelId = null;
    renderAll();
  });

  edCharName.addEventListener("input", () => {
    const ch = state.characters.find((c) => c.id === state.selectedCharId);
    if (!ch) return;
    ch.name = edCharName.value;
    ch.updatedAt = Date.now();
    persistLocal();
    renderSidebar();
    renderCanvas();
  });

  edCharAlias.addEventListener("input", () => {
    const ch = state.characters.find((c) => c.id === state.selectedCharId);
    if (!ch) return;
    ch.alias = edCharAlias.value;
    ch.updatedAt = Date.now();
    persistLocal();
    renderSidebar();
    renderCanvas();
  });

  edCharDesc.addEventListener("input", () => {
    const ch = state.characters.find((c) => c.id === state.selectedCharId);
    if (!ch) return;
    ch.description = edCharDesc.value;
    ch.updatedAt = Date.now();
    persistLocal();
  });

  document.getElementById("btnCancelNewGroup").addEventListener("click", () => {
    newGroupBox.classList.add("hidden");
    newGroupNameInput.value = "";
  });

  document.getElementById("btnApplyNewGroup").addEventListener("click", () => {
    const ch = state.characters.find((c) => c.id === state.selectedCharId);
    const name = newGroupNameInput.value.trim();
    if (!ch || !name) return;
    ch.customGroup = name;
    ch.customColorHex = state.newGroupColor;
    ch.updatedAt = Date.now();
    newGroupNameInput.value = "";
    newGroupBox.classList.add("hidden");
    persistLocal();
    renderAll();
  });

  document.getElementById("btnQuickConnect").addEventListener("click", () => {
    if (!state.selectedCharId || state.characters.length < 2) {
      showToast("Adicione pelo menos 2 personagens para conectar.", true);
      return;
    }
    state.connectFromId = state.selectedCharId;
    renderConnectBanner();
    renderCanvas();
  });

  document.getElementById("btnDeleteChar").addEventListener("click", deleteSelectedCharacter);

  edRelFrom.addEventListener("change", () => {
    const rel = state.relations.find((r) => r.id === state.selectedRelId);
    const nextFrom = Number(edRelFrom.value);
    if (!rel || nextFrom === rel.toId) return;
    rel.fromId = nextFrom;
    persistLocal();
    renderAll();
  });

  edRelTo.addEventListener("change", () => {
    const rel = state.relations.find((r) => r.id === state.selectedRelId);
    const nextTo = Number(edRelTo.value);
    if (!rel || nextTo === rel.fromId) return;
    rel.toId = nextTo;
    persistLocal();
    renderAll();
  });

  edRelLabel.addEventListener("input", () => {
    const rel = state.relations.find((r) => r.id === state.selectedRelId);
    if (!rel) return;
    rel.label = edRelLabel.value;
    persistLocal();
    renderSidebar();
    renderCanvas();
  });

  edRelDirected.addEventListener("change", () => {
    const rel = state.relations.find((r) => r.id === state.selectedRelId);
    if (!rel) return;
    rel.isDirected = edRelDirected.checked;
    persistLocal();
    renderAll();
  });

  document.getElementById("btnDeleteRel").addEventListener("click", deleteSelectedRelation);

  // Canvas Mouse Interactions
  canvas.addEventListener("mousedown", (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    didDragMove = false;
    dragStartScreen = { x: sx, y: sy };

    const hitNode = findNodeAt(sx, sy);
    if (hitNode) {
      if (state.connectFromId && state.connectFromId !== hitNode.id) {
        createRelation(state.connectFromId, hitNode.id);
        return;
      }
      if (e.shiftKey && state.selectedCharId && state.selectedCharId !== hitNode.id) {
        createRelation(state.selectedCharId, hitNode.id);
        return;
      }
      state.selectedCharId = hitNode.id;
      state.selectedRelId = null;
      draggingNodeId = hitNode.id;
      stage.classList.add("dragging");
      renderAll();
      return;
    }

    const hitRel = findRelationAt(sx, sy);
    if (hitRel) {
      state.selectedRelId = hitRel.id;
      state.selectedCharId = null;
      state.connectFromId = null;
      renderAll();
      return;
    }

    isPanning = true;
    panStart = { x: state.panX, y: state.panY };
    stage.classList.add("dragging");
  });

  window.addEventListener("mousemove", (e) => {
    if (!draggingNodeId && !isPanning) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (Math.hypot(sx - dragStartScreen.x, sy - dragStartScreen.y) > 3) {
      didDragMove = true;
    }

    if (draggingNodeId) {
      const world = screenToWorld(sx, sy);
      applyDragRepulsion(draggingNodeId, world.x, world.y);
      renderCanvas();
    } else if (isPanning) {
      state.panX = panStart.x + (sx - dragStartScreen.x);
      state.panY = panStart.y + (sy - dragStartScreen.y);
      renderCanvas();
    }
  });

  window.addEventListener("mouseup", () => {
    if (draggingNodeId) {
      draggingNodeId = null;
      stage.classList.remove("dragging");
      if (didDragMove) {
        persistLocal();
      }
    } else if (isPanning) {
      isPanning = false;
      stage.classList.remove("dragging");
      if (!didDragMove) {
        state.selectedCharId = null;
        state.selectedRelId = null;
        state.connectFromId = null;
        renderAll();
      }
    }
  });

  canvas.addEventListener("dblclick", (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    if (findNodeAt(sx, sy) || findRelationAt(sx, sy)) return;
    const world = screenToWorld(sx, sy);
    addCharacterAt(world.x, world.y);
  });

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const before = screenToWorld(sx, sy);
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    state.scale = Math.max(0.25, Math.min(2.5, state.scale * factor));
    // Zoom toward cursor
    state.panX = sx - rect.width / 2 - before.x * state.scale;
    state.panY = sy - rect.height / 2 - before.y * state.scale;
    updateZoomHud();
    renderCanvas();
  }, { passive: false });

  // Keyboard shortcuts
  window.addEventListener("keydown", (e) => {
    const tag = (e.target && e.target.tagName) || "";
    const inInput = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    if (e.key === "Escape") {
      state.connectFromId = null;
      renderConnectBanner();
      renderCanvas();
      return;
    }
    if (inInput) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) redoAction();
      else undoAction();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
      e.preventDefault();
      redoAction();
      return;
    }

    if (e.key.toLowerCase() === "n") {
      e.preventDefault();
      addCharacterAt();
    } else if (e.key.toLowerCase() === "c") {
      e.preventDefault();
      document.getElementById("btnAddRel").click();
    } else if (e.key.toLowerCase() === "f") {
      e.preventDefault();
      fitViewport();
      renderCanvas();
    } else if (e.key === "Delete" || e.key === "Backspace") {
      if (state.selectedCharId) deleteSelectedCharacter();
      else if (state.selectedRelId) deleteSelectedRelation();
    }
  });

  window.addEventListener("resize", () => renderCanvas());

  // Bind Drive modal & controls
  bindDriveEvents();

  // Boot
  restoreLocal();
  pushUndoSnapshot();
  window.addEventListener("pywebviewready", () => {
    driveFetchStatus();
  });
  driveFetchStatus();
  if (isLocalHttpMode()) {
    fetch("/api/initial")
      .then((r) => r.json())
      .then((data) => {
        if (data && data.content) importAndroidJson(data.content, data.name, true);
      })
      .catch(() => {});
  }
  requestAnimationFrame(() => {
    fitViewport();
    renderAll();
  });
})();
