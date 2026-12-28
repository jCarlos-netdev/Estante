export type BookFormat = "PHYSICAL" | "KINDLE" | "MOBILE" | "AUDIOBOOK";

export type ReadingStatus = "WANT_TO_READ" | "READING" | "READ" | "ABANDONED";

export type HistoryEntryType =
  | "PROGRESS"
  | "NOTE"
  | "STARTED"
  | "FINISHED"
  | "STATUS_CHANGE";

export type CharacterRole =
  | "PROTAGONIST"
  | "ANTAGONIST"
  | "ALLY"
  | "FAMILY"
  | "MENTOR"
  | "ROMANCE"
  | "RIVAL"
  | "HISTORICAL"
  | "FACTION"
  | "SUPPORTING";

export type RelationType = "FAMILY" | "ROMANCE" | "ALLY" | "CONFLICT" | "NEUTRAL";

export type AppThemeMode = "light" | "dark" | "system";
export type AppColorPalette = "terracotta" | "emerald" | "amethyst" | "eink";
export type ShelfViewMode = "list" | "grid" | "bookshelf3d";
export type LibrarySort = "recent" | "title" | "author" | "rating" | "finished" | "pages";

export const BOOK_FORMAT_LABELS: Record<BookFormat, string> = {
  PHYSICAL: "Físico",
  KINDLE: "Kindle",
  MOBILE: "Celular",
  AUDIOBOOK: "Audiobook",
};

export const READING_STATUS_LABELS: Record<ReadingStatus, string> = {
  WANT_TO_READ: "Quero ler",
  READING: "Lendo",
  READ: "Lido",
  ABANDONED: "Abandonado",
};

export const HISTORY_ENTRY_LABELS: Record<HistoryEntryType, string> = {
  PROGRESS: "Progresso",
  NOTE: "Nota",
  STARTED: "Início da leitura",
  FINISHED: "Leitura concluída",
  STATUS_CHANGE: "Mudança de status",
};

export interface BackupHistoryEntry {
  recordedAt: number;
  pageNumber?: number | null;
  durationMinutes?: number | null;
  percentage?: number | null;
  note: string;
  entryType: HistoryEntryType;
}

export interface BackupCharacter {
  name: string;
  alias?: string | null;
  description: string;
  role: CharacterRole;
  customGroup?: string | null;
  customColorHex?: string | null;
  posX: number;
  posY: number;
  createdAt: number;
  updatedAt: number;
}

export interface BackupCharacterRelation {
  fromName: string;
  toName: string;
  label: string;
  relationType: RelationType;
  isDirected: boolean;
  createdAt: number;
}

export interface BackupBook {
  title: string;
  authors: string;
  isbn?: string | null;
  publisher?: string | null;
  publishedYear?: string | null;
  totalPages: number;
  currentPage: number;
  narrator?: string | null;
  totalDurationMinutes: number;
  currentDurationMinutes: number;
  coverUrl?: string | null;
  description?: string | null;
  format: BookFormat;
  status: ReadingStatus;
  rating?: number | null;
  halfStarRating?: number | null;
  reviewComment?: string | null;
  isFavorite: boolean;
  isOwned: boolean;
  tags: string;
  seriesName?: string | null;
  seriesOrder?: number | null;
  rereadCount: number;
  lentTo?: string | null;
  lentAt?: number | null;
  startedAt?: number | null;
  finishedAt?: number | null;
  createdAt: number;
  updatedAt: number;
  history: BackupHistoryEntry[];
  characters: BackupCharacter[];
  characterRelations: BackupCharacterRelation[];
  characterMapUpdatedAt: number;
}

export interface EstanteBackup {
  schemaVersion: number;
  exportedAt: number;
  annualReadingGoal: number;
  books: BackupBook[];
  deletedBooks: Record<string, number>;
}

/** Local record persisted in IndexedDB (identical to BackupBook + stable local UUID). */
export interface LocalBook extends BackupBook {
  id: string;
}

export interface AppSettings {
  themeMode: AppThemeMode;
  palette: AppColorPalette;
  shelfViewMode: ShelfViewMode;
  annualReadingGoal: number;
  deletedBooks: Record<string, number>;
  googleClientId?: string;
  driveAutoSync?: boolean;
  driveLastSyncAt?: number | null;
  driveAccountEmail?: string | null;
}

export const DEFAULT_SETTINGS: AppSettings = {
  themeMode: "dark",
  palette: "terracotta",
  shelfViewMode: "list",
  annualReadingGoal: 12,
  deletedBooks: {},
  googleClientId: "",
  driveAutoSync: false,
  driveLastSyncAt: null,
  driveAccountEmail: null,
};

export function createEmptyBook(partial: Partial<LocalBook> = {}): LocalBook {
  const now = Date.now();
  return {
    id: partial.id || generateId(),
    title: "",
    authors: "",
    isbn: null,
    publisher: null,
    publishedYear: null,
    totalPages: 0,
    currentPage: 0,
    narrator: null,
    totalDurationMinutes: 0,
    currentDurationMinutes: 0,
    coverUrl: null,
    description: null,
    format: "PHYSICAL",
    status: "WANT_TO_READ",
    rating: null,
    halfStarRating: null,
    reviewComment: null,
    isFavorite: false,
    isOwned: false,
    tags: "",
    seriesName: null,
    seriesOrder: null,
    rereadCount: 0,
    lentTo: null,
    lentAt: null,
    startedAt: null,
    finishedAt: null,
    createdAt: now,
    updatedAt: now,
    history: [],
    characters: [],
    characterRelations: [],
    characterMapUpdatedAt: 0,
    ...partial,
  };
}

export function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `bk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getBookProgressPercent(book: BackupBook): number {
  if (book.status === "READ") return 100;
  if (book.format === "AUDIOBOOK") {
    if (book.totalDurationMinutes <= 0) return 0;
    return Math.max(
      0,
      Math.min(100, Math.round((book.currentDurationMinutes / book.totalDurationMinutes) * 100))
    );
  }
  if (book.totalPages <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((book.currentPage / book.totalPages) * 100)));
}

export function formatMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  if (h === 0) return `${m}min`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}min`;
}

export function getBookProgressSummary(book: BackupBook): string {
  if (book.format === "AUDIOBOOK") {
    if (book.totalDurationMinutes > 0) {
      return `${formatMinutes(book.currentDurationMinutes)} de ${formatMinutes(book.totalDurationMinutes)}`;
    }
    return book.currentDurationMinutes > 0 ? formatMinutes(book.currentDurationMinutes) : "Audiobook";
  }
  if (book.totalPages > 0) {
    return `Pág. ${book.currentPage} de ${book.totalPages}`;
  }
  return book.currentPage > 0 ? `Pág. ${book.currentPage}` : "Sem total de páginas";
}

export function getEffectiveRating(book: BackupBook): number | null {
  if (typeof book.halfStarRating === "number" && book.halfStarRating > 0) {
    return Math.round(book.halfStarRating * 2) / 2;
  }
  if (typeof book.rating === "number" && book.rating > 0) {
    return book.rating;
  }
  return null;
}

export function todayEpochDay(now: Date = new Date()): number {
  return Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
}

/** Normalizes Android epochDay (days since 1970-01-01) or legacy epoch ms into epochDay. */
export function normalizeEpochDay(value?: number | null): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  if (value > 100_000) {
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
  }
  return Math.round(value);
}

export function epochDayToDate(value?: number | null): Date | null {
  const day = normalizeEpochDay(value);
  if (day === null) return null;
  const utc = new Date(day * 86_400_000);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(), 12, 0, 0);
}

export function formatEpochDayPtBr(value?: number | null, emptyLabel = ""): string {
  const d = epochDayToDate(value);
  if (!d) return emptyLabel;
  return d.toLocaleDateString("pt-BR");
}

export function epochDayToInputDate(value?: number | null): string {
  const day = normalizeEpochDay(value);
  if (day === null) return "";
  const utc = new Date(day * 86_400_000);
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const d = String(utc.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function inputDateToEpochDay(val: string): number | null {
  if (!val) return null;
  const parts = val.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86_400_000);
}

export function getBookYear(book: BackupBook): number | null {
  const finDate = epochDayToDate(book.finishedAt);
  if (finDate) return finDate.getFullYear();
  const startDate = epochDayToDate(book.startedAt);
  if (startDate) return startDate.getFullYear();
  if (book.createdAt) {
    const year = new Date(book.createdAt).getFullYear();
    return Number.isFinite(year) ? year : null;
  }
  return null;
}

export function getNoteCount(book: BackupBook): number {
  return (book.history || []).filter((h) => h.entryType === "NOTE" && h.note.trim().length > 0).length;
}
