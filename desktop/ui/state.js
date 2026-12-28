(() => {
  "use strict";

  const Studio = (window.EstanteStudio = window.EstanteStudio || {});

  // Exact match with Android CharacterRole enum & colors
  const DEFAULT_ROLES = [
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

  // Exact match with Android RelationType enum & colors
  const RELATION_TYPES = [
    { key: "FAMILY", label: "Família", color: "#F59E0B" },
    { key: "ROMANCE", label: "Romance", color: "#EC4899" },
    { key: "ALLY", label: "Aliado", color: "#14B8A6" },
    { key: "CONFLICT", label: "Conflito", color: "#EF4444" },
    { key: "NEUTRAL", label: "Outro", color: "#94A3B8" },
  ];

  const CUSTOM_PALETTE = [
    "#8B5CF6", "#06B6D4", "#10B981", "#F59E0B",
    "#EC4899", "#F97316", "#3B82F6", "#E11D48",
  ];

  // Exact physics constants matching Android v1.3.0 CharacterGraphPhysics.kt (world dp units)
  const MIN_SEP_X = 200;
  const MIN_SEP_Y = 86;
  const LAYER_STEP_Y = 176;
  const GRID_STEP_Y = 96;
  const NODE_W = 160;
  const NODE_H = 56;
  const STORAGE_KEY = "estante_desktop_map_v1";
  const APPEARANCE_STORAGE_KEY = "estante_desktop_appearance_v1";

  const state = {
    bookTitle: "Novo Mapa",
    characters: [],
    relations: [],
    nextId: 1,
    selectedCharId: null,
    selectedRelId: null,
    connectFromId: null,
    sidebarTab: "chars",
    searchQuery: "",
    scale: 1,
    panX: 0,
    panY: 0,
    newGroupColor: CUSTOM_PALETTE[0],
    // Google Drive sync state
    driveConnected: false,
    driveHasSecret: false,
    driveEmail: null,
    driveLastSyncAt: null,
    driveAutoSync: true,
    driveSyncing: false,
    driveBooks: [],
    activeDriveBookKey: null,
    localBackupBooks: [],
    activeLocalBookKey: null,
    localBackupFileName: null,
    suppressAutoSync: false,
    hasExplicitLocalFile: false,
  };

  let toastTimer = null;

  const canvas = document.getElementById("graphCanvas");
  const els = {
    canvas,
    ctx: canvas ? canvas.getContext("2d") : null,
    stage: document.getElementById("canvasStage"),
    bookTitleInput: document.getElementById("bookTitleInput"),
    sidebarList: document.getElementById("sidebarList"),
    searchInput: document.getElementById("searchInput"),
    charCountEl: document.getElementById("charCount"),
    relCountEl: document.getElementById("relCount"),
    zoomLabelEl: document.getElementById("zoomLabel"),
    connectBanner: document.getElementById("connectBanner"),
    connectFromName: document.getElementById("connectFromName"),
    inspectorEmpty: document.getElementById("inspectorEmpty"),
    charInspector: document.getElementById("charInspector"),
    relInspector: document.getElementById("relInspector"),
    edCharName: document.getElementById("edCharName"),
    edCharAlias: document.getElementById("edCharAlias"),
    edCharDesc: document.getElementById("edCharDesc"),
    defaultRoleChips: document.getElementById("defaultRoleChips"),
    customGroupChips: document.getElementById("customGroupChips"),
    newGroupBox: document.getElementById("newGroupBox"),
    newGroupNameInput: document.getElementById("newGroupNameInput"),
    newGroupPalette: document.getElementById("newGroupPalette"),
    charRelationsList: document.getElementById("charRelationsList"),
    edRelFrom: document.getElementById("edRelFrom"),
    edRelTo: document.getElementById("edRelTo"),
    edRelLabel: document.getElementById("edRelLabel"),
    edRelDirected: document.getElementById("edRelDirected"),
    relTypeChips: document.getElementById("relTypeChips"),
    btnSwapRelDir: document.getElementById("btnSwapRelDir"),
    toastEl: document.getElementById("toast"),
    browserFileInput: document.getElementById("browserFileInput"),
    browserSecretInput: document.getElementById("browserSecretInput"),
    btnUndo: document.getElementById("btnUndo"),
    btnRedo: document.getElementById("btnRedo"),
    btnDrive: document.getElementById("btnDrive"),
    driveBtnLabel: document.getElementById("driveBtnLabel"),
    driveBookSelect: document.getElementById("driveBookSelect"),
    bookPickerWrap: document.getElementById("bookPickerWrap"),
    bookPickerBtn: document.getElementById("bookPickerBtn"),
    bookPickerBadge: document.getElementById("bookPickerBadge"),
    bookPickerLabel: document.getElementById("bookPickerLabel"),
    bookPickerCount: document.getElementById("bookPickerCount"),
    bookPickerMenu: document.getElementById("bookPickerMenu"),
    bookPickerSearchWrap: document.getElementById("bookPickerSearchWrap"),
    bookPickerSearch: document.getElementById("bookPickerSearch"),
    bookPickerList: document.getElementById("bookPickerList"),
    driveModalBackdrop: document.getElementById("driveModalBackdrop"),
    driveDisconnectedView: document.getElementById("driveDisconnectedView"),
    driveConnectedView: document.getElementById("driveConnectedView"),
    secretStatusText: document.getElementById("secretStatusText"),
    driveEmailLabel: document.getElementById("driveEmailLabel"),
    driveLastSyncLabel: document.getElementById("driveLastSyncLabel"),
    chkDriveAutoSync: document.getElementById("chkDriveAutoSync"),
  };

  function roleInfo(roleKey) {
    return DEFAULT_ROLES.find((r) => r.key === roleKey) || DEFAULT_ROLES[DEFAULT_ROLES.length - 1];
  }

  function relTypeInfo(typeKey) {
    return RELATION_TYPES.find((r) => r.key === typeKey) || RELATION_TYPES[RELATION_TYPES.length - 1];
  }

  function charColor(ch) {
    if (ch.customColorHex && /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(ch.customColorHex.trim())) {
      return ch.customColorHex.trim();
    }
    return roleInfo(ch.role).color;
  }

  function charRoleLabel(ch) {
    return (ch.customGroup && ch.customGroup.trim()) ? ch.customGroup.trim() : roleInfo(ch.role).label;
  }

  function sanitizeHexColor(raw) {
    const s = typeof raw === "string" ? raw.trim() : "";
    return /^#[0-9a-fA-F]{6}$/.test(s) ? s : CUSTOM_PALETTE[0];
  }

  function safeCoord(v) {
    return typeof v === "number" && Number.isFinite(v) ? Number(v.toFixed(1)) : 0;
  }

  function getBookCustomGroups() {
    const seen = new Map();
    for (const ch of state.characters) {
      const g = (ch.customGroup || "").trim();
      if (!g) continue;
      const key = g.toLowerCase();
      if (!seen.has(key)) {
        seen.set(key, { name: g, color: sanitizeHexColor(ch.customColorHex) });
      }
    }
    return Array.from(seen.values());
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg, isError = false) {
    els.toastEl.textContent = msg;
    els.toastEl.classList.toggle("error", Boolean(isError));
    els.toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toastEl.classList.add("hidden"), 3400);
  }

  function hasGtkBridge() {
    return Boolean(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.estante);
  }

  function hasPyWebViewBridge() {
    return Boolean(window.pywebview && window.pywebview.api);
  }

  function isLocalHttpMode() {
    return window.location.protocol === "http:" || window.location.protocol === "https:";
  }

  function postGtk(payload) {
    window.webkit.messageHandlers.estante.postMessage(JSON.stringify(payload));
  }

  Object.assign(Studio, {
    DEFAULT_ROLES,
    RELATION_TYPES,
    CUSTOM_PALETTE,
    MIN_SEP_X,
    MIN_SEP_Y,
    LAYER_STEP_Y,
    GRID_STEP_Y,
    NODE_W,
    NODE_H,
    STORAGE_KEY,
    APPEARANCE_STORAGE_KEY,
    state,
    els,
    roleInfo,
    relTypeInfo,
    charColor,
    charRoleLabel,
    sanitizeHexColor,
    safeCoord,
    getBookCustomGroups,
    cssVar,
    escapeHtml,
    showToast,
    hasGtkBridge,
    hasPyWebViewBridge,
    isLocalHttpMode,
    postGtk,
  });
})();
