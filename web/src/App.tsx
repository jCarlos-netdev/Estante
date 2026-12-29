import { useEffect, useRef, useState } from "preact/hooks";
import {
  AppColorPalette,
  AppSettings,
  AppThemeMode,
  DEFAULT_SETTINGS,
  LocalBook,
  todayEpochDay,
} from "./models/types";
import {
  deleteBookWithTombstone,
  loadAllBooks,
  loadSettings,
  replaceAllBooks,
  requestPersistentStorage,
  saveBook,
  saveSettings,
} from "./data/db";
import {
  bookKey,
  buildBackup,
  hydrateLocalBooksFromBackup,
  mergeBackups,
  parseBackupJson,
  serializeBackup,
} from "./data/backupManager";
import { exportBooksToCsv, parseSkoobOrGoodreadsCsv } from "./data/csvImporter";
import { findDuplicateBook } from "./data/bookLookup";
import { exportBookNotesMarkdown } from "./data/markdownExporter";
import { ReadingStats, calculateReadingStats } from "./data/statsCalculator";
import {
  clearDriveSession,
  downloadDriveBackup,
  getActiveDriveSession,
  resolveGoogleClientId,
  signInGoogleDrive,
  uploadDriveBackup,
} from "./data/googleDriveSync";
import { LibraryView } from "./views/LibraryView";
import { SettingsView } from "./views/SettingsView";
import { BookDetailView } from "./views/BookDetailView";
import { SearchBookView } from "./views/SearchBookView";
import { CharacterMapView } from "./views/CharacterMapView";
import { StatsView } from "./views/StatsView";
import { ProgressSheet } from "./components/ProgressSheet";
import { QuickBookModal } from "./components/QuickBookModal";
import { IsbnScannerModal } from "./components/IsbnScannerModal";
import { SharePostModal } from "./components/SharePostModal";
import { ConfirmDialog, ConfirmDialogState } from "./components/ConfirmDialog";
import {
  BarcodeIcon,
  BookshelfIcon,
  HistoryIcon,
  MoonIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SunIcon,
} from "./components/Icons";

type Screen =
  | { name: "library" }
  | { name: "history" }
  | { name: "settings" }
  | { name: "search"; initialQuery?: string }
  | { name: "detail"; bookId: string }
  | { name: "charmap"; bookId: string };

const THEME_COLOR_MAP: Record<AppColorPalette, { dark: string; light: string }> = {
  terracotta: { dark: "#14100E", light: "#F6F1E7" },
  emerald: { dark: "#121716", light: "#F6FAF8" },
  amethyst: { dark: "#14151C", light: "#F8F7FC" },
  eink: { dark: "#0D0D0D", light: "#F4F4F1" },
};

function resolveTheme(mode: AppThemeMode): "dark" | "light" {
  if (mode === "light" || mode === "dark") return mode;
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  return "dark";
}

function applyAppearanceToDom(themeMode: AppThemeMode, palette: AppColorPalette) {
  const resolved = resolveTheme(themeMode);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.palette = palette;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", THEME_COLOR_MAP[palette][resolved]);
  }
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "livro"
  );
}

export function App() {
  const [books, setBooks] = useState<LocalBook[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [hydrated, setHydrated] = useState(false);
  const [screen, setScreen] = useState<Screen>({ name: "library" });
  const [searchOpen, setSearchOpen] = useState(false);
  const [isStoragePersisted, setIsStoragePersisted] = useState(false);

  const [progressBook, setProgressBook] = useState<LocalBook | null>(null);
  const [modalBook, setModalBook] = useState<LocalBook | null | undefined>(undefined);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [driveConnected, setDriveConnected] = useState(false);
  const [driveSyncing, setDriveSyncing] = useState(false);
  const [statsYear, setStatsYear] = useState<number>(new Date().getFullYear());
  const [shareTarget, setShareTarget] = useState<
    | { kind: "book"; book: LocalBook }
    | { kind: "wrapped"; stats: ReadingStats; annualGoal: number }
    | null
  >(null);
  const [toast, setToast] = useState<{ msg: string; error: boolean } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const toastTimer = useRef<number | null>(null);
  const autoSyncTimer = useRef<number | null>(null);
  const booksRef = useRef<LocalBook[]>(books);
  const settingsRef = useRef<AppSettings>(settings);
  const screenRef = useRef<Screen>(screen);
  booksRef.current = books;
  settingsRef.current = settings;
  screenRef.current = screen;

  const navigateTo = (next: Screen, replace = false) => {
    setScreen(next);
    try {
      if (replace) {
        window.history.replaceState({ estanteScreen: next }, "");
      } else {
        window.history.pushState({ estanteScreen: next }, "");
      }
    } catch {
      // Ignore history API errors in restricted contexts
    }
  };

  const navigateBack = (fallback: Screen = { name: "library" }) => {
    if (window.history.state && (window.history.state as { estanteScreen?: Screen }).estanteScreen) {
      window.history.back();
      return;
    }
    navigateTo(fallback, true);
  };

  const requestConfirm = (
    title: string,
    message: string,
    confirmLabel: string,
    danger: boolean,
    onConfirm: () => void
  ) => {
    setConfirmDialog({ title, message, confirmLabel, danger, onConfirm });
  };

  useEffect(() => {
    try {
      if (!window.history.state?.estanteScreen) {
        window.history.replaceState({ estanteScreen: screenRef.current }, "");
      }
    } catch {
      // Ignore
    }
    const onPopState = (e: PopStateEvent) => {
      const next = (e.state as { estanteScreen?: Screen } | null)?.estanteScreen;
      setScreen(next || { name: "library" });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const showToast = (msg: string, error = false) => {
    setToast({ msg, error });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3400);
  };

  useEffect(() => {
    let alive = true;
    requestPersistentStorage().then((persisted) => {
      if (alive) setIsStoragePersisted(persisted);
    });
    (async () => {
      try {
        const [loadedSettings, loadedBooks] = await Promise.all([
          loadSettings(),
          loadAllBooks(),
        ]);
        if (!alive) return;
        setSettings(loadedSettings);
        setBooks(loadedBooks);
        applyAppearanceToDom(loadedSettings.themeMode, loadedSettings.palette);
      } catch {
        // Fallback cleanly to empty state
      } finally {
        if (alive) setHydrated(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    applyAppearanceToDom(settings.themeMode, settings.palette);
    if (settings.themeMode !== "system" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const listener = () => applyAppearanceToDom("system", settings.palette);
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, [settings.themeMode, settings.palette]);

  const updateSettings = async (patch: Partial<AppSettings>) => {
    const next: AppSettings = { ...settings, ...patch };
    setSettings(next);
    await saveSettings(next);
  };

  const runDriveSync = async (
    mode: "push" | "pull",
    switchAccount = false,
    silent = false
  ) => {
    const currSettings = settingsRef.current;
    const currBooks = booksRef.current;
    const clientId = resolveGoogleClientId(currSettings.googleClientId);
    if (!clientId) {
      if (!silent) {
        showToast("Configure o Client ID Web do Google Cloud em Configurações.", true);
      }
      return;
    }

    setDriveSyncing(true);
    try {
      let session = switchAccount ? null : getActiveDriveSession();
      if (!session) {
        if (silent) {
          setDriveConnected(false);
          return;
        }
        session = await signInGoogleDrive(clientId, switchAccount ? "select_account" : "");
      }
      setDriveConnected(true);

      const localBackup = buildBackup(
        currBooks,
        currSettings.annualReadingGoal,
        currSettings.deletedBooks
      );
      const { fileId, backup: remoteBackup } = await downloadDriveBackup(session.accessToken);

      if (!remoteBackup) {
        if (mode === "pull" && currBooks.length === 0) {
          if (!silent) showToast("Nenhum backup encontrado no Google Drive ainda.", true);
          return;
        }
        await uploadDriveBackup(session.accessToken, localBackup, null);
        const now = Date.now();
        const nextSettings: AppSettings = {
          ...currSettings,
          driveAccountEmail: session.email || currSettings.driveAccountEmail,
          driveLastSyncAt: now,
        };
        setSettings(nextSettings);
        await saveSettings(nextSettings);
        if (!silent) showToast(`Backup criado no Drive (${currBooks.length} livros).`);
        return;
      }

      const merged = mergeBackups(localBackup, remoteBackup);
      const nextBooks = hydrateLocalBooksFromBackup(merged.mergedBackup.books, currBooks);
      const shouldUpload = mode === "push" ? merged.hasLocalChangesForRemote || !fileId : false;

      if (shouldUpload) {
        await uploadDriveBackup(session.accessToken, merged.mergedBackup, fileId);
      }

      await replaceAllBooks(nextBooks);
      const now = Date.now();
      const nextSettings: AppSettings = {
        ...currSettings,
        annualReadingGoal: merged.mergedBackup.annualReadingGoal,
        deletedBooks: merged.mergedBackup.deletedBooks,
        driveAccountEmail: session.email || currSettings.driveAccountEmail,
        driveLastSyncAt: now,
      };
      await saveSettings(nextSettings);
      setBooks(nextBooks);
      setSettings(nextSettings);

      if (!silent) {
        if (mode === "pull") {
          showToast(
            `Restaurado do Drive: ${merged.totalBooks} livros (${merged.addedFromRemoteCount} novos, ${merged.updatedFromRemoteCount} atualizados).`
          );
        } else if (shouldUpload) {
          showToast(`Sincronizado com o Google Drive (${merged.totalBooks} livros).`);
        } else {
          showToast("Google Drive já está atualizado!");
        }
      }
    } catch (err) {
      if (!getActiveDriveSession()) setDriveConnected(false);
      if (!silent) {
        showToast(err instanceof Error ? err.message : "Erro ao sincronizar com Google Drive.", true);
      }
    } finally {
      setDriveSyncing(false);
    }
  };

  const scheduleAutoDriveSync = () => {
    if (!settingsRef.current.driveAutoSync || !getActiveDriveSession()) return;
    if (autoSyncTimer.current) window.clearTimeout(autoSyncTimer.current);
    autoSyncTimer.current = window.setTimeout(() => {
      runDriveSync("push", false, true);
    }, 4000);
  };

  const handleDriveSignOut = () => {
    if (autoSyncTimer.current) window.clearTimeout(autoSyncTimer.current);
    clearDriveSession();
    setDriveConnected(false);
    updateSettings({ driveAccountEmail: null, driveAutoSync: false });
    showToast("Desconectado do Google Drive.");
  };

  const handleSaveBook = async (book: LocalBook, customToast?: string) => {
    const isNew = !books.some((b) => b.id === book.id);
    if (isNew) {
      const dup = findDuplicateBook(book, books);
      if (dup) {
        showToast(`"${dup.title}" já está na sua estante.`, true);
        return;
      }
    }
    const saved = await saveBook(book);
    const key = bookKey(saved);
    if (settings.deletedBooks[key]) {
      const nextDeleted = { ...settings.deletedBooks };
      delete nextDeleted[key];
      await updateSettings({ deletedBooks: nextDeleted });
    }
    setBooks((prev) => {
      const exists = prev.some((b) => b.id === saved.id);
      const next = exists ? prev.map((b) => (b.id === saved.id ? saved : b)) : [saved, ...prev];
      return next.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    });
    setModalBook(undefined);
    setProgressBook(null);
    scheduleAutoDriveSync();
    if (customToast !== "") {
      showToast(customToast || `"${saved.title}" salvo!`);
    }
  };

  const handleQuickFinish = async (book: LocalBook) => {
    const now = Date.now();
    const updated: LocalBook = {
      ...book,
      status: "READ",
      currentPage: book.totalPages > 0 ? book.totalPages : book.currentPage,
      currentDurationMinutes:
        book.totalDurationMinutes > 0 ? book.totalDurationMinutes : book.currentDurationMinutes,
      startedAt: book.startedAt || todayEpochDay(),
      finishedAt: book.finishedAt || todayEpochDay(),
      updatedAt: now,
      history: [
        {
          recordedAt: now,
          pageNumber: book.format === "AUDIOBOOK" ? null : book.totalPages || book.currentPage,
          durationMinutes:
            book.format === "AUDIOBOOK"
              ? book.totalDurationMinutes || book.currentDurationMinutes
              : null,
          percentage: 100,
          note: "Leitura concluída",
          entryType: "FINISHED",
        },
        ...(book.history || []),
      ],
    };
    await handleSaveBook(updated, `"${book.title}" concluído!`);
  };

  const handleDeleteBook = async (book: LocalBook) => {
    const nextSettings = await deleteBookWithTombstone(book, settings);
    setSettings(nextSettings);
    setBooks((prev) => prev.filter((b) => b.id !== book.id));
    setModalBook(undefined);
    if (screen.name === "detail" && screen.bookId === book.id) {
      navigateTo({ name: "library" }, true);
    }
    scheduleAutoDriveSync();
    showToast(`"${book.title}" removido.`);
  };

  const handleExportMarkdown = (book: LocalBook) => {
    const md = exportBookNotesMarkdown(book);
    downloadTextFile(`notas-${slugify(book.title)}.md`, md, "text/markdown;charset=utf-8");
    showToast("Notas exportadas em Markdown (.md)!");
  };

  const handleExportJson = () => {
    const backup = buildBackup(books, settings.annualReadingGoal, settings.deletedBooks);
    const today = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `estante-backup-${today}.json`,
      serializeBackup(backup),
      "application/json;charset=utf-8"
    );
    showToast(`Backup exportado (${books.length} livros).`);
  };

  const handleImportJson = async (raw: string, mode: "merge" | "replace") => {
    try {
      const incoming = parseBackupJson(raw);
      if (mode === "replace") {
        const nextBooks = hydrateLocalBooksFromBackup(incoming.books, books);
        await replaceAllBooks(nextBooks);
        const nextSettings: AppSettings = {
          ...settings,
          annualReadingGoal: incoming.annualReadingGoal,
          deletedBooks: incoming.deletedBooks,
        };
        await saveSettings(nextSettings);
        setBooks(nextBooks);
        setSettings(nextSettings);
        navigateTo({ name: "library" }, true);
        showToast(`Backup restaurado: ${nextBooks.length} livros.`);
      } else {
        const localBackup = buildBackup(books, settings.annualReadingGoal, settings.deletedBooks);
        const merged = mergeBackups(localBackup, incoming);
        const nextBooks = hydrateLocalBooksFromBackup(merged.mergedBackup.books, books);
        await replaceAllBooks(nextBooks);
        const nextSettings: AppSettings = {
          ...settings,
          annualReadingGoal: merged.mergedBackup.annualReadingGoal,
          deletedBooks: merged.mergedBackup.deletedBooks,
        };
        await saveSettings(nextSettings);
        setBooks(nextBooks);
        setSettings(nextSettings);
        navigateTo({ name: "library" }, true);
        showToast(
          `Mesclado: ${merged.totalBooks} livros (${merged.addedFromRemoteCount} novos, ${merged.updatedFromRemoteCount} atualizados).`
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erro ao ler arquivo JSON.", true);
    }
  };

  const handleExportCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    downloadTextFile(`estante-${today}.csv`, exportBooksToCsv(books), "text/csv;charset=utf-8");
    showToast(`CSV exportado (${books.length} livros).`);
  };

  const handleImportCsv = async (raw: string) => {
    try {
      const parsed = parseSkoobOrGoodreadsCsv(raw);
      const existingKeys = new Set(books.map(bookKey));
      const newOnes = parsed.books.filter((b) => !existingKeys.has(bookKey(b)));
      if (newOnes.length === 0) {
        showToast("Todos os livros deste CSV já estão na sua estante.");
        return;
      }
      const combined = [...newOnes, ...books].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      await replaceAllBooks(combined);
      setBooks(combined);
      navigateTo({ name: "library" }, true);
      showToast(`CSV importado: ${newOnes.length} novos livros adicionados.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Erro ao importar CSV.", true);
    }
  };

  const resolvedTheme = resolveTheme(settings.themeMode);
  const toggleQuickTheme = () => {
    updateSettings({ themeMode: resolvedTheme === "dark" ? "light" : "dark" });
  };

  const isTopLevelTab = screen.name === "library" || screen.name === "history";
  const detailBook =
    screen.name === "detail" || screen.name === "charmap"
      ? books.find((b) => b.id === screen.bookId) || null
      : null;

  return (
    <div class={`pwa-shell${isTopLevelTab ? "" : " no-bottom-nav"}`}>
      {isTopLevelTab && (
        <header class="app-topbar">
          {screen.name === "library" ? (
            <div class="brand-lockup">
              <span class="brand-wordmark">
                estante<span class="dot">.</span>
              </span>
              <span class="count-pill">
                {books.length === 1 ? "1 livro" : `${books.length} livros`}
              </span>
            </div>
          ) : (
            <div>
              <span class="brand-wordmark">Histórico</span>
              <p class="settings-sub">Sua jornada literária em {statsYear}</p>
            </div>
          )}

          <div class="topbar-actions">
            {screen.name === "library" && (
              <>
                <button
                  type="button"
                  class={`icon-circle-btn${searchOpen ? " active" : ""}`}
                  onClick={() => setSearchOpen((v) => !v)}
                  aria-label="Buscar na estante"
                  title="Buscar"
                >
                  <SearchIcon />
                </button>
                <button
                  type="button"
                  class="icon-circle-btn"
                  onClick={() => setScannerOpen(true)}
                  aria-label="Escanear código de barras ISBN"
                  title="Scanner ISBN"
                >
                  <BarcodeIcon />
                </button>
              </>
            )}
            <button
              type="button"
              class="icon-circle-btn"
              onClick={toggleQuickTheme}
              aria-label="Alternar tema"
              title="Alternar tema"
            >
              {resolvedTheme === "dark" ? <MoonIcon /> : <SunIcon />}
            </button>
            <button
              type="button"
              class="icon-circle-btn"
              onClick={() => navigateTo({ name: "settings" })}
              aria-label="Configurações"
              title="Configurações"
            >
              <SettingsIcon />
            </button>
          </div>
        </header>
      )}

      {!hydrated ? (
        <div class="main-content">
          <div class="empty-card">
            <p>Carregando sua estante...</p>
          </div>
        </div>
      ) : screen.name === "library" ? (
        <LibraryView
          books={books}
          viewMode={settings.shelfViewMode}
          searchOpen={searchOpen}
          onChangeViewMode={(shelfViewMode) => updateSettings({ shelfViewMode })}
          onOpenBook={(book) => navigateTo({ name: "detail", bookId: book.id })}
          onQuickProgress={(book) => setProgressBook(book)}
          onQuickFinish={handleQuickFinish}
          onToggleFavorite={(book) =>
            handleSaveBook(
              { ...book, isFavorite: !book.isFavorite, updatedAt: Date.now() },
              book.isFavorite ? "Removido dos favoritos" : "Adicionado aos favoritos"
            )
          }
          onAddNew={() => navigateTo({ name: "search" })}
          onGoImport={() => navigateTo({ name: "settings" })}
        />
      ) : screen.name === "history" ? (
        <StatsView
          books={books}
          annualGoal={settings.annualReadingGoal}
          selectedYear={statsYear}
          onChangeYear={setStatsYear}
          onEditGoal={() => navigateTo({ name: "settings" })}
          onOpenWrapped={() =>
            setShareTarget({
              kind: "wrapped",
              stats: calculateReadingStats(books, statsYear),
              annualGoal: settings.annualReadingGoal,
            })
          }
          onOpenBook={(book) => navigateTo({ name: "detail", bookId: book.id })}
        />
      ) : screen.name === "settings" ? (
        <SettingsView
          settings={settings}
          books={books}
          isStoragePersisted={isStoragePersisted}
          driveConnected={driveConnected}
          driveSyncing={driveSyncing}
          onBack={() => navigateBack({ name: "library" })}
          onUpdateSettings={updateSettings}
          onDriveSync={(mode, switchAccount) => runDriveSync(mode, switchAccount, false)}
          onDriveSignOut={handleDriveSignOut}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onExportCsv={handleExportCsv}
          onImportCsv={handleImportCsv}
        />
      ) : screen.name === "search" ? (
        <SearchBookView
          existingBooks={books}
          initialQuery={screen.initialQuery}
          onBack={() => navigateBack({ name: "library" })}
          onOpenScanner={() => setScannerOpen(true)}
          onOpenManual={(prefill) => setModalBook(prefill ?? null)}
          onQuickAdd={async (draft) => {
            await handleSaveBook(draft, `"${draft.title}" adicionado à estante!`);
            navigateTo({ name: "detail", bookId: draft.id }, true);
          }}
          onOpenExisting={(existing) => navigateTo({ name: "detail", bookId: existing.id })}
        />
      ) : screen.name === "charmap" && detailBook ? (
        <CharacterMapView
          book={detailBook}
          allBooks={books}
          onBack={() => navigateBack({ name: "detail", bookId: detailBook.id })}
          onSaveMap={(characters, characterRelations, toastMsg) => {
            const now = Date.now();
            handleSaveBook(
              {
                ...detailBook,
                characters,
                characterRelations,
                characterMapUpdatedAt: now,
                updatedAt: now,
              },
              toastMsg ?? ""
            );
          }}
          onToast={showToast}
        />
      ) : detailBook ? (
        <BookDetailView
          book={detailBook}
          allBooks={books}
          onBack={() => navigateBack({ name: "library" })}
          onUpdateBook={(updated, msg) => handleSaveBook(updated, msg ?? "")}
          onEditFull={(book) => setModalBook(book)}
          onOpenProgress={(book) => setProgressBook(book)}
          onExportMarkdown={handleExportMarkdown}
          onOpenCharacterMap={(book) => navigateTo({ name: "charmap", bookId: book.id })}
          onOpenSharePost={(book) => setShareTarget({ kind: "book", book })}
          onDelete={handleDeleteBook}
          onRequestConfirm={requestConfirm}
        />
      ) : (
        <div class="main-content">
          <div class="empty-card">
            <p>Livro não encontrado.</p>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              onClick={() => navigateTo({ name: "library" }, true)}
            >
              Voltar para a Estante
            </button>
          </div>
        </div>
      )}

      {/* Bottom Navigation (exact 1:1 with Android: Estante | + Adicionar | Histórico) */}
      {(isTopLevelTab || screen.name === "detail") && (
        <nav class="bottom-nav" aria-label="Navegação principal">
          <div class="bottom-nav-inner">
            <button
              type="button"
              class={`nav-tab${screen.name === "library" || screen.name === "detail" ? " active" : ""}`}
              onClick={() => navigateTo({ name: "library" }, true)}
            >
              <span class="nav-icon">
                <BookshelfIcon size={21} />
              </span>
              <span>Estante</span>
            </button>

            <button
              type="button"
              class="nav-add-pill"
              onClick={() => navigateTo({ name: "search" })}
            >
              <PlusIcon size={17} />
              <span>Adicionar</span>
            </button>

            <button
              type="button"
              class={`nav-tab${screen.name === "history" ? " active" : ""}`}
              onClick={() => navigateTo({ name: "history" }, true)}
            >
              <span class="nav-icon">
                <HistoryIcon size={21} />
              </span>
              <span>Histórico</span>
            </button>
          </div>
        </nav>
      )}

      {progressBook && (
        <ProgressSheet
          book={progressBook}
          onClose={() => setProgressBook(null)}
          onSave={(u) => handleSaveBook(u, "Progresso salvo!")}
        />
      )}

      {modalBook !== undefined && (
        <QuickBookModal
          initialBook={modalBook}
          onClose={() => setModalBook(undefined)}
          onSave={async (saved) => {
            await handleSaveBook(saved);
            if (screen.name === "search") {
              navigateTo({ name: "detail", bookId: saved.id }, true);
            }
          }}
          onDelete={handleDeleteBook}
          onRequestConfirm={requestConfirm}
        />
      )}

      {scannerOpen && (
        <IsbnScannerModal
          onClose={() => setScannerOpen(false)}
          onDetected={(isbn) => {
            setScannerOpen(false);
            navigateTo({ name: "search", initialQuery: isbn });
          }}
        />
      )}

      {shareTarget && (
        <SharePostModal
          target={shareTarget}
          onClose={() => setShareTarget(null)}
          onToast={(msg) => showToast(msg)}
        />
      )}

      {confirmDialog && (
        <ConfirmDialog
          dialog={confirmDialog}
          onClose={() => setConfirmDialog(null)}
        />
      )}

      {toast && (
        <div class={`toast-pill${toast.error ? " error" : ""}`} role="status">
          {toast.msg}
        </div>
      )}
    </div>
  );
}
