import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { LocalBook } from "../models/types";
import {
  CUSTOM_PALETTE,
  CanvasTheme,
  GraphEdge,
  GraphNode,
  Viewport,
  applyDragRepulsion,
  backupToGraph,
  computeFitViewport,
  computeHierarchicalLayout,
  computeSpawnPosition,
  drawGraphOnCanvas,
  findEdgeAtScreen,
  findNodeAtScreen,
  graphToBackup,
  nodeColor,
  nodeRoleLabel,
  relTypeInfo,
  renderEditorialMapPng,
} from "../data/characterGraphEngine";
import { shareOrDownloadPng } from "../data/shareImageRenderer";
import {
  CharacterEdgeModal,
  CharacterNodeModal,
  ImportFromBookModal,
} from "../components/CharacterMapModals";
import {
  BackIcon,
  DownloadIcon,
  PlusIcon,
  UploadIcon,
} from "../components/Icons";

interface CharacterMapViewProps {
  book: LocalBook;
  allBooks: LocalBook[];
  onBack: () => void;
  onSaveMap: (
    characters: LocalBook["characters"],
    relations: LocalBook["characterRelations"],
    toastMsg?: string
  ) => void;
  onToast: (msg: string, error?: boolean) => void;
}

function readCanvasTheme(): CanvasTheme {
  const cs = getComputedStyle(document.documentElement);
  const g = (v: string, fb: string) => cs.getPropertyValue(v).trim() || fb;
  const isLight = document.documentElement.dataset.theme === "light";
  return {
    bg: g("--surface", isLight ? "#EFE8DA" : "#14100E"),
    card: g("--card", isLight ? "#FCF9F2" : "#1F1916"),
    soft: g("--soft", isLight ? "#ECE4D5" : "#2A221E"),
    border: g("--border", isLight ? "#DDD3C2" : "#382E29"),
    text: g("--text", isLight ? "#211D18" : "#F3EDE2"),
    muted: g("--muted", isLight ? "#5E554B" : "#BFB5A6"),
    primary: g("--primary", isLight ? "#9E3B20" : "#DF9243"),
    dot: isLight ? "rgba(94, 85, 75, 0.22)" : "rgba(191, 181, 166, 0.18)",
  };
}

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "mapa"
  );
}

export function CharacterMapView({
  book,
  allBooks,
  onBack,
  onSaveMap,
  onToast,
}: CharacterMapViewProps) {
  const initial = useMemo(
    () => backupToGraph(book.characters || [], book.characterRelations || []),
    [book.id]
  );

  const [nodes, setNodes] = useState<GraphNode[]>(initial.nodes);
  const [edges, setEdges] = useState<GraphEdge[]>(initial.edges);
  const nextIdRef = useRef<number>(initial.nextId);

  const [activeTab, setActiveTab] = useState<"map" | "list">("map");
  const [selectedNodeId, setSelectedNodeId] = useState<number | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<number | null>(null);
  const [connectFromId, setConnectFromId] = useState<number | null>(null);
  const [listQuery, setListQuery] = useState("");
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showImportMenu, setShowImportMenu] = useState(false);
  const [showBookImportModal, setShowBookImportModal] = useState(false);

  // Undo / Redo snapshot stack (up to 30 states)
  const undoStackRef = useRef<string[]>([
    JSON.stringify({ nodes: initial.nodes, edges: initial.edges }),
  ]);
  const redoStackRef = useRef<string[]>([]);
  const [historyMeta, setHistoryMeta] = useState({ canUndo: false, canRedo: false });

  // Modals for adding/editing character or relation
  const [editingNode, setEditingNode] = useState<GraphNode | null>(null);
  const [editingEdge, setEditingEdge] = useState<GraphEdge | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  const vpRef = useRef<Viewport>({ scale: 1, panX: 0, panY: 0 });
  const nodesRef = useRef<GraphNode[]>(nodes);
  const edgesRef = useRef<GraphEdge[]>(edges);
  nodesRef.current = nodes;
  edgesRef.current = edges;

  const syncHistoryMeta = () => {
    setHistoryMeta({
      canUndo: undoStackRef.current.length > 1,
      canRedo: redoStackRef.current.length > 0,
    });
  };

  const persistGraph = (
    nextNodes: GraphNode[],
    nextEdges: GraphEdge[],
    toastMsg?: string,
    recordUndo = true
  ) => {
    if (recordUndo) {
      const snap = JSON.stringify({ nodes: nextNodes, edges: nextEdges });
      const stack = undoStackRef.current;
      if (stack[stack.length - 1] !== snap) {
        stack.push(snap);
        if (stack.length > 30) stack.shift();
        redoStackRef.current = [];
        syncHistoryMeta();
      }
    }
    setNodes(nextNodes);
    setEdges(nextEdges);
    const { characters, characterRelations } = graphToBackup(nextNodes, nextEdges);
    onSaveMap(characters, characterRelations, toastMsg);
  };

  const handleUndo = () => {
    const stack = undoStackRef.current;
    if (stack.length <= 1) return;
    const current = stack.pop()!;
    redoStackRef.current.push(current);
    const prev = JSON.parse(stack[stack.length - 1]) as {
      nodes: GraphNode[];
      edges: GraphEdge[];
    };
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    persistGraph(prev.nodes, prev.edges, "Alteração desfeita.", false);
    syncHistoryMeta();
  };

  const handleRedo = () => {
    if (redoStackRef.current.length === 0) return;
    const nextSnap = redoStackRef.current.pop()!;
    undoStackRef.current.push(nextSnap);
    const next = JSON.parse(nextSnap) as { nodes: GraphNode[]; edges: GraphEdge[] };
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    persistGraph(next.nodes, next.edges, "Alteração refeita.", false);
    syncHistoryMeta();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const importableBooks = useMemo(
    () =>
      allBooks
        .filter((b) => b.id !== book.id && (b.characters || []).length > 0)
        .sort((a, b) => {
          const sameSeriesA =
            book.seriesName &&
            a.seriesName &&
            book.seriesName.trim().toLowerCase() === a.seriesName.trim().toLowerCase()
              ? 0
              : 1;
          const sameSeriesB =
            book.seriesName &&
            b.seriesName &&
            book.seriesName.trim().toLowerCase() === b.seriesName.trim().toLowerCase()
              ? 0
              : 1;
          if (sameSeriesA !== sameSeriesB) return sameSeriesA - sameSeriesB;
          return (b.characters || []).length - (a.characters || []).length;
        }),
    [allBooks, book.id, book.seriesName]
  );

  const handleImportFromBook = (sourceBook: LocalBook) => {
    const idByNorm = new Map<string, number>();
    const mergedNodes = [...nodes];
    for (const n of mergedNodes) {
      idByNorm.set(n.name.trim().toLowerCase(), n.id);
    }

    const now = Date.now();
    let addedChars = 0;
    for (const ch of sourceBook.characters || []) {
      const clean = ch.name.trim();
      if (!clean) continue;
      const norm = clean.toLowerCase();
      if (idByNorm.has(norm)) continue;
      const pos = computeSpawnPosition(mergedNodes);
      const id = nextIdRef.current++;
      idByNorm.set(norm, id);
      mergedNodes.push({
        id,
        name: clean,
        alias: ch.alias || "",
        description: ch.description || "",
        role: ch.role || "SUPPORTING",
        customGroup: ch.customGroup || null,
        customColorHex: ch.customColorHex || null,
        posX: pos.x,
        posY: pos.y,
        createdAt: now,
        updatedAt: now,
      });
      addedChars++;
    }

    const existingEdgeKeys = new Set(
      edges.map((e) => `${e.fromId}|${e.toId}|${e.label.trim().toLowerCase()}`)
    );
    const mergedEdges = [...edges];
    let addedRels = 0;
    for (const rel of sourceBook.characterRelations || []) {
      const fromId = idByNorm.get(rel.fromName.trim().toLowerCase());
      const toId = idByNorm.get(rel.toName.trim().toLowerCase());
      if (!fromId || !toId || fromId === toId) continue;
      const lbl = rel.label.trim() || relTypeInfo(rel.relationType).label;
      const key = `${fromId}|${toId}|${lbl.toLowerCase()}`;
      if (existingEdgeKeys.has(key)) continue;
      existingEdgeKeys.add(key);
      mergedEdges.push({
        id: nextIdRef.current++,
        fromId,
        toId,
        label: lbl,
        relationType: rel.relationType || "NEUTRAL",
        isDirected: Boolean(rel.isDirected),
        createdAt: now,
      });
      addedRels++;
    }

    setShowBookImportModal(false);
    if (addedChars === 0 && addedRels === 0) {
      onToast(`Todos os personagens de "${sourceBook.title}" já existem neste mapa.`);
      return;
    }

    const finalNodes =
      nodes.length === 0 && mergedNodes.length > 1
        ? computeHierarchicalLayout(mergedNodes, mergedEdges)
        : mergedNodes;
    persistGraph(
      finalNodes,
      mergedEdges,
      `Importado de "${sourceBook.title}": +${addedChars} personagens e +${addedRels} relações.`
    );
    requestAnimationFrame(() => fitView(finalNodes));
  };

  const redraw = () => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGraphOnCanvas(
      ctx,
      rect.width,
      rect.height,
      nodesRef.current,
      edgesRef.current,
      vpRef.current,
      readCanvasTheme(),
      selectedNodeId,
      selectedEdgeId,
      connectFromId
    );
  };

  const fitView = (targetNodes = nodesRef.current) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    vpRef.current = computeFitViewport(targetNodes, rect.width, rect.height);
    redraw();
  };

  useEffect(() => {
    if (activeTab !== "map") return;
    const id = requestAnimationFrame(() => {
      if (nodesRef.current.length > 0 && vpRef.current.scale === 1 && vpRef.current.panX === 0) {
        fitView(nodesRef.current);
      } else {
        redraw();
      }
    });
    const onResize = () => redraw();
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(id);
      window.removeEventListener("resize", onResize);
    };
  }, [activeTab, nodes, edges, selectedNodeId, selectedEdgeId, connectFromId]);

  // Multi-touch & pointer gesture engine (drag node, pan canvas, 2-finger pinch-to-zoom)
  useEffect(() => {
    if (activeTab !== "map") return;
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const pointers = new Map<number, { x: number; y: number }>();
    let dragNodeId: number | null = null;
    let isPanning = false;
    let startPt = { x: 0, y: 0 };
    let startPan = { x: 0, y: 0 };
    let moved = false;
    let pinchStartDist = 0;
    let pinchStartScale = 1;

    const getLocal = (e: PointerEvent) => {
      const rect = stage.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top, w: rect.width, h: rect.height };
    };

    const onDown = (e: PointerEvent) => {
      canvas.setPointerCapture(e.pointerId);
      const pt = getLocal(e);
      pointers.set(e.pointerId, { x: pt.x, y: pt.y });

      if (pointers.size === 2) {
        dragNodeId = null;
        isPanning = false;
        const [a, b] = Array.from(pointers.values());
        pinchStartDist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        pinchStartScale = vpRef.current.scale;
        return;
      }

      moved = false;
      startPt = { x: pt.x, y: pt.y };
      const hitNode = findNodeAtScreen(pt.x, pt.y, pt.w, pt.h, nodesRef.current, vpRef.current);
      if (hitNode) {
        if (connectFromId !== null && connectFromId !== hitNode.id) {
          const newEdge: GraphEdge = {
            id: nextIdRef.current++,
            fromId: connectFromId,
            toId: hitNode.id,
            label: "conectado a",
            relationType: "NEUTRAL",
            isDirected: false,
            createdAt: Date.now(),
          };
          setConnectFromId(null);
          setSelectedNodeId(null);
          setSelectedEdgeId(newEdge.id);
          setEditingEdge(newEdge);
          persistGraph(nodesRef.current, [...edgesRef.current, newEdge], "Relação criada!");
          return;
        }
        dragNodeId = hitNode.id;
        setSelectedNodeId(hitNode.id);
        setSelectedEdgeId(null);
        return;
      }

      const hitEdge = findEdgeAtScreen(
        pt.x,
        pt.y,
        pt.w,
        pt.h,
        nodesRef.current,
        edgesRef.current,
        vpRef.current
      );
      if (hitEdge) {
        setSelectedEdgeId(hitEdge.id);
        setSelectedNodeId(null);
        setConnectFromId(null);
        setEditingEdge(hitEdge);
        return;
      }

      isPanning = true;
      startPan = { x: vpRef.current.panX, y: vpRef.current.panY };
    };

    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      const pt = getLocal(e);
      pointers.set(e.pointerId, { x: pt.x, y: pt.y });

      if (pointers.size === 2) {
        const [a, b] = Array.from(pointers.values());
        const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const nextScale = Math.max(0.28, Math.min(2.4, pinchStartScale * (dist / pinchStartDist)));
        vpRef.current = { ...vpRef.current, scale: nextScale };
        redraw();
        return;
      }

      if (Math.hypot(pt.x - startPt.x, pt.y - startPt.y) > 4) {
        moved = true;
      }

      if (dragNodeId !== null && moved) {
        const wx = (pt.x - pt.w / 2 - vpRef.current.panX) / vpRef.current.scale;
        const wy = (pt.y - pt.h / 2 - vpRef.current.panY) / vpRef.current.scale;
        const nextNodes = applyDragRepulsion(nodesRef.current, dragNodeId, wx, wy);
        nodesRef.current = nextNodes;
        setNodes(nextNodes);
        redraw();
      } else if (isPanning) {
        vpRef.current = {
          ...vpRef.current,
          panX: startPan.x + (pt.x - startPt.x),
          panY: startPan.y + (pt.y - startPt.y),
        };
        redraw();
      }
    };

    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (dragNodeId !== null) {
        if (moved) {
          persistGraph(nodesRef.current, edgesRef.current);
        }
        dragNodeId = null;
      } else if (isPanning) {
        if (!moved) {
          setSelectedNodeId(null);
          setSelectedEdgeId(null);
          setConnectFromId(null);
        }
        isPanning = false;
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = stage.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      const oldScale = vpRef.current.scale;
      const nextScale = Math.max(0.28, Math.min(2.4, oldScale * factor));
      const wx = (sx - rect.width / 2 - vpRef.current.panX) / oldScale;
      const wy = (sy - rect.height / 2 - vpRef.current.panY) / oldScale;
      vpRef.current = {
        scale: nextScale,
        panX: sx - rect.width / 2 - wx * nextScale,
        panY: sy - rect.height / 2 - wy * nextScale,
      };
      redraw();
    };

    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    canvas.addEventListener("wheel", onWheel, { passive: false });

    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [activeTab, connectFromId]);

  const handleAutoLayout = () => {
    if (nodes.length === 0) return;
    const laidOut = computeHierarchicalLayout(nodes, edges);
    persistGraph(laidOut, edges, "Mapa auto-organizado!");
    requestAnimationFrame(() => fitView(laidOut));
  };

  const handleAddCharacter = () => {
    const pos = computeSpawnPosition(nodes);
    const now = Date.now();
    const draft: GraphNode = {
      id: nextIdRef.current++,
      name: "",
      alias: "",
      description: "",
      role: nodes.length === 0 ? "PROTAGONIST" : "SUPPORTING",
      customGroup: null,
      customColorHex: null,
      posX: pos.x,
      posY: pos.y,
      createdAt: now,
      updatedAt: now,
    };
    setEditingNode(draft);
  };

  const handleSaveNode = (draft: GraphNode) => {
    const clean = draft.name.trim();
    if (!clean) return;
    const exists = nodes.some((n) => n.id === draft.id);
    const finalNode = { ...draft, name: clean, updatedAt: Date.now() };
    const nextNodes = exists
      ? nodes.map((n) => (n.id === draft.id ? finalNode : n))
      : [...nodes, finalNode];
    persistGraph(nextNodes, edges, exists ? "Personagem atualizado!" : "Personagem adicionado!");
    setSelectedNodeId(finalNode.id);
    setEditingNode(null);
  };

  const handleDeleteNode = (id: number) => {
    const nextNodes = nodes.filter((n) => n.id !== id);
    const nextEdges = edges.filter((e) => e.fromId !== id && e.toId !== id);
    persistGraph(nextNodes, nextEdges, "Personagem removido.");
    setSelectedNodeId(null);
    setEditingNode(null);
  };

  const handleSaveEdge = (draft: GraphEdge) => {
    if (draft.fromId === draft.toId) return;
    const exists = edges.some((e) => e.id === draft.id);
    const nextEdges = exists
      ? edges.map((e) => (e.id === draft.id ? draft : e))
      : [...edges, draft];
    persistGraph(nodes, nextEdges, "Relação salva!");
    setSelectedEdgeId(draft.id);
    setEditingEdge(null);
  };

  const handleDeleteEdge = (id: number) => {
    const nextEdges = edges.filter((e) => e.id !== id);
    persistGraph(nodes, nextEdges, "Relação removida.");
    setSelectedEdgeId(null);
    setEditingEdge(null);
  };

  const handleExportJson = () => {
    setShowExportMenu(false);
    const { characters, characterRelations } = graphToBackup(nodes, edges);
    const payload = {
      bookTitle: book.title,
      characters,
      relations: characterRelations,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mapa-${slugify(book.title)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast("Mapa JSON exportado!");
  };

  const handleExportPng = async () => {
    setShowExportMenu(false);
    const dataUrl = renderEditorialMapPng(book.title, nodes, edges, readCanvasTheme());
    if (!dataUrl) {
      onToast("Adicione pelo menos 1 personagem antes de exportar PNG.", true);
      return;
    }
    await shareOrDownloadPng(dataUrl, `mapa-${slugify(book.title)}.png`, `Mapa — ${book.title}`);
    onToast("Imagem PNG gerada!");
  };

  const handleImportMapJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const raw = (await file.text()).replace(/^\uFEFF/, "").trim();
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const rawChars = Array.isArray(parsed.characters) ? parsed.characters : null;
      if (!rawChars) {
        onToast("Arquivo não contém lista 'characters'.", true);
        return;
      }
      const rawRels = Array.isArray(parsed.relations)
        ? parsed.relations
        : Array.isArray(parsed.characterRelations)
          ? parsed.characterRelations
          : [];
      const imported = backupToGraph(
        rawChars as LocalBook["characters"],
        rawRels as LocalBook["characterRelations"]
      );
      nextIdRef.current = imported.nextId;
      const allZero = imported.nodes.every((n) => n.posX === 0 && n.posY === 0);
      const finalNodes =
        allZero && imported.nodes.length > 1
          ? computeHierarchicalLayout(imported.nodes, imported.edges)
          : imported.nodes;
      persistGraph(
        finalNodes,
        imported.edges,
        `Importado: ${finalNodes.length} personagens e ${imported.edges.length} relações.`
      );
      requestAnimationFrame(() => fitView(finalNodes));
    } catch {
      onToast("Arquivo JSON inválido.", true);
    }
  };

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || null;
  const customGroups = useMemo(() => {
    const map = new Map<string, { name: string; color: string }>();
    for (const n of nodes) {
      if (n.customGroup?.trim()) {
        map.set(n.customGroup.trim().toLowerCase(), {
          name: n.customGroup.trim(),
          color: n.customColorHex || CUSTOM_PALETTE[0],
        });
      }
    }
    return Array.from(map.values());
  }, [nodes]);

  const filteredListNodes = useMemo(() => {
    const q = listQuery.trim().toLowerCase();
    return [...nodes]
      .filter((n) => {
        if (!q) return true;
        return `${n.name} ${n.alias} ${n.description} ${nodeRoleLabel(n)}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  }, [nodes, listQuery]);

  return (
    <div class="subscreen-wrap charmap-screen">
      {/* Topbar matching mapa-personagens.png */}
      <header class="subscreen-topbar">
        <button type="button" class="icon-circle-btn" onClick={onBack} aria-label="Voltar">
          <BackIcon />
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 class="subscreen-title" style={{ fontSize: "18px" }}>
            Mapa de personagens
          </h1>
          <p class="book-meta-line">
            {book.title} · {book.authors}
          </p>
        </div>
        <div class="subscreen-actions" style={{ position: "relative" }}>
          <button
            type="button"
            class="icon-circle-btn"
            aria-label="Importar personagens"
            title="Importar JSON ou de outro livro"
            onClick={() => {
              setShowExportMenu(false);
              setShowImportMenu((v) => !v);
            }}
          >
            <UploadIcon size={17} />
          </button>
          <button
            type="button"
            class="icon-circle-btn"
            aria-label="Exportar mapa"
            title="Exportar JSON / PNG"
            onClick={() => {
              setShowImportMenu(false);
              setShowExportMenu((v) => !v);
            }}
          >
            <DownloadIcon size={17} />
          </button>
          <button
            type="button"
            class="icon-circle-btn active"
            aria-label="Auto-organizar mapa"
            title="Auto-organizar (BFS)"
            onClick={handleAutoLayout}
          >
            ✦
          </button>

          {showImportMenu && (
            <div class="floating-popover">
              <button
                type="button"
                onClick={() => {
                  setShowImportMenu(false);
                  if (importInputRef.current) {
                    importInputRef.current.value = "";
                    importInputRef.current.click();
                  }
                }}
              >
                Importar arquivo JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowImportMenu(false);
                  setShowBookImportModal(true);
                }}
              >
                Importar de outro livro ({importableBooks.length})
              </button>
            </div>
          )}

          {showExportMenu && (
            <div class="floating-popover">
              <button type="button" onClick={handleExportJson}>
                Exportar JSON (Android / Desktop)
              </button>
              <button type="button" onClick={handleExportPng}>
                Salvar / Compartilhar PNG
              </button>
            </div>
          )}
        </div>
      </header>

      <input
        ref={importInputRef}
        type="file"
        accept=".json,application/json"
        style={{ display: "none" }}
        onChange={(e) => handleImportMapJson((e.target as HTMLInputElement).files?.[0])}
      />

      {/* Segmented Tabs: Mapa (N) | Lista (M relações) */}
      <div style={{ padding: "0 16px 10px" }}>
        <div class="segmented-row" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <button
            type="button"
            class={activeTab === "map" ? "active" : ""}
            onClick={() => setActiveTab("map")}
          >
            Mapa ({nodes.length})
          </button>
          <button
            type="button"
            class={activeTab === "list" ? "active" : ""}
            onClick={() => setActiveTab("list")}
          >
            Lista ({edges.length} {edges.length === 1 ? "relação" : "relações"})
          </button>
        </div>
      </div>

      {activeTab === "map" ? (
        <div class="charmap-frame-wrap">
          <div ref={stageRef} class="charmap-stage">
            <canvas ref={canvasRef} class="charmap-canvas" />

            {connectFromId !== null && (
              <div class="connect-banner-pill">
                <span>
                  Conectando <strong>{nodes.find((n) => n.id === connectFromId)?.name}</strong> →
                  toque no destino
                </span>
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  onClick={() => setConnectFromId(null)}
                >
                  Cancelar
                </button>
              </div>
            )}

            {nodes.length === 0 && (
              <div class="charmap-empty-overlay">
                <p>Toque no botão + para adicionar o primeiro personagem.</p>
              </div>
            )}

            {/* Selected Character quick inspector bar inside frame */}
            {selectedNode && !editingNode && (
              <div class="charmap-focus-bar">
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div class="card-title-row">
                    <span
                      class="palette-swatch"
                      style={{ width: "10px", height: "10px", background: nodeColor(selectedNode) }}
                    />
                    <strong class="book-serif-title" style={{ fontSize: "15px" }}>
                      {selectedNode.name}
                    </strong>
                    <span class="mini-pill">{nodeRoleLabel(selectedNode)}</span>
                  </div>
                  {selectedNode.alias && <p class="book-author">{selectedNode.alias}</p>}
                  {selectedNode.description && (
                    <p class="settings-sub" style={{ marginTop: "4px" }}>
                      {selectedNode.description}
                    </p>
                  )}
                </div>
                <div class="action-stack" style={{ marginTop: "8px" }}>
                  <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    onClick={() => setEditingNode(selectedNode)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    onClick={() => {
                      if (nodes.length < 2) {
                        onToast("Adicione pelo menos 2 personagens para conectar.", true);
                        return;
                      }
                      setConnectFromId(selectedNode.id);
                    }}
                  >
                    Conectar
                  </button>
                  <button
                    type="button"
                    class="btn btn-outline btn-sm"
                    onClick={() => setSelectedNodeId(null)}
                  >
                    Fechar
                  </button>
                </div>
              </div>
            )}

            {/* Floating circular controls inside framed canvas (matching mapa-personagens.png) */}
            {!selectedNode && (
              <>
                <div class="canvas-fab-group-left">
                  <button
                    type="button"
                    class="canvas-fab"
                    onClick={() => fitView()}
                    aria-label="Centralizar mapa"
                    title="Centralizar"
                  >
                    ⛶
                  </button>
                  <button
                    type="button"
                    class="canvas-fab canvas-fab-sm"
                    disabled={!historyMeta.canUndo}
                    onClick={handleUndo}
                    aria-label="Desfazer"
                    title="Desfazer (Ctrl+Z)"
                  >
                    ↶
                  </button>
                  <button
                    type="button"
                    class="canvas-fab canvas-fab-sm"
                    disabled={!historyMeta.canRedo}
                    onClick={handleRedo}
                    aria-label="Refazer"
                    title="Refazer (Ctrl+Y)"
                  >
                    ↷
                  </button>
                </div>
                <div class="canvas-fab-group-right">
                  {nodes.length >= 2 && (
                    <button
                      type="button"
                      class="canvas-fab"
                      aria-label="Conectar personagens"
                      title="Conectar"
                      onClick={() => {
                        setConnectFromId(selectedNodeId || nodes[0].id);
                      }}
                    >
                      ⛓
                    </button>
                  )}
                  <button
                    type="button"
                    class="canvas-fab fab-primary"
                    aria-label="Novo personagem"
                    title="Novo personagem"
                    onClick={handleAddCharacter}
                  >
                    <PlusIcon size={22} />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div class="main-content">
          <div class="inline-edit-row">
            <input
              type="search"
              placeholder="Buscar personagem, apelido ou grupo..."
              value={listQuery}
              onInput={(e) => setListQuery((e.target as HTMLInputElement).value)}
            />
            <button type="button" class="btn btn-primary btn-sm" onClick={handleAddCharacter}>
              + Novo
            </button>
          </div>

          {filteredListNodes.length === 0 ? (
            <div class="empty-card">
              <p>Nenhum personagem encontrado.</p>
            </div>
          ) : (
            <div class="records-list">
              {filteredListNodes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  class="book-list-card"
                  onClick={() => setEditingNode(n)}
                >
                  <div class="book-list-body">
                    <div class="book-list-top">
                      <span class="card-title-row">
                        <span
                          class="palette-swatch"
                          style={{ width: "10px", height: "10px", background: nodeColor(n) }}
                        />
                        <strong class="book-serif-title" style={{ fontSize: "15px" }}>
                          {n.name}
                        </strong>
                      </span>
                      <span class="mini-pill">{nodeRoleLabel(n)}</span>
                    </div>
                    {n.alias && <p class="book-author">{n.alias}</p>}
                    {n.description && <p class="settings-sub">{n.description}</p>}
                  </div>
                </button>
              ))}
            </div>
          )}

          {edges.length > 0 && (
            <>
              <h3 class="section-title" style={{ fontSize: "17px", marginTop: "6px" }}>
                Relações ({edges.length})
              </h3>
              <div class="records-list">
                {edges.map((e) => {
                  const from = nodes.find((n) => n.id === e.fromId)?.name || "?";
                  const to = nodes.find((n) => n.id === e.toId)?.name || "?";
                  return (
                    <button
                      key={e.id}
                      type="button"
                      class="book-list-card"
                      onClick={() => setEditingEdge(e)}
                    >
                      <div class="book-list-body">
                        <div class="book-list-top">
                          <strong>{e.label}</strong>
                          <span
                            class="mini-pill"
                            style={{ color: relTypeInfo(e.relationType).color }}
                          >
                            {relTypeInfo(e.relationType).label}
                          </span>
                        </div>
                        <span class="settings-sub">
                          {from} {e.isDirected ? "→" : "—"} {to}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {showBookImportModal && (
        <ImportFromBookModal
          books={importableBooks}
          onClose={() => setShowBookImportModal(false)}
          onImport={handleImportFromBook}
        />
      )}

      {editingNode && (
        <CharacterNodeModal
          node={editingNode}
          isExisting={nodes.some((n) => n.id === editingNode.id)}
          customGroups={customGroups}
          onChange={setEditingNode}
          onClose={() => setEditingNode(null)}
          onSave={handleSaveNode}
          onDelete={handleDeleteNode}
        />
      )}

      {editingEdge && (
        <CharacterEdgeModal
          edge={editingEdge}
          nodes={nodes}
          onChange={setEditingEdge}
          onClose={() => setEditingEdge(null)}
          onSave={handleSaveEdge}
          onDelete={handleDeleteEdge}
        />
      )}
    </div>
  );
}
