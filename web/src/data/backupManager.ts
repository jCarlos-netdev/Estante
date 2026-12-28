import {
  BackupBook,
  BackupCharacter,
  BackupCharacterRelation,
  BackupHistoryEntry,
  BookFormat,
  CharacterRole,
  EstanteBackup,
  HistoryEntryType,
  LocalBook,
  ReadingStatus,
  RelationType,
  createEmptyBook,
  normalizeEpochDay,
} from "../models/types";

export interface MergeResult {
  mergedBackup: EstanteBackup;
  addedFromRemoteCount: number;
  updatedFromRemoteCount: number;
  deletedFromRemoteCount: number;
  totalBooks: number;
  hasLocalChangesForRemote: boolean;
}

const VALID_FORMATS = new Set<BookFormat>(["PHYSICAL", "KINDLE", "MOBILE", "AUDIOBOOK"]);
const VALID_STATUSES = new Set<ReadingStatus>(["WANT_TO_READ", "READING", "READ", "ABANDONED"]);
const VALID_ENTRY_TYPES = new Set<HistoryEntryType>([
  "PROGRESS",
  "NOTE",
  "STARTED",
  "FINISHED",
  "STATUS_CHANGE",
]);
const VALID_ROLES = new Set<CharacterRole>([
  "PROTAGONIST",
  "ANTAGONIST",
  "ALLY",
  "FAMILY",
  "MENTOR",
  "ROMANCE",
  "RIVAL",
  "HISTORICAL",
  "FACTION",
  "SUPPORTING",
]);
const VALID_REL_TYPES = new Set<RelationType>(["FAMILY", "ROMANCE", "ALLY", "CONFLICT", "NEUTRAL"]);

/**
 * Exact 1:1 port of Android BackupManager.bookKey() so tombstones and Drive merges
 * match across Android, Desktop, and PWA.
 */
export function bookKey(book: Pick<BackupBook, "isbn" | "title" | "authors">): string {
  const rawIsbn = (book.isbn || "").replace(/-/g, "").replace(/\s+/g, "").trim().toUpperCase();
  if (rawIsbn.length === 10 || rawIsbn.length === 13) {
    return `isbn:${rawIsbn}`;
  }
  const cleanTitle = (book.title || "").trim().toLowerCase();
  const cleanAuthor = (book.authors || "").trim().toLowerCase();
  return `title:${cleanTitle}|author:${cleanAuthor}`;
}

export function toBackupBook(book: LocalBook | BackupBook): BackupBook {
  const maxCharTs = (book.characters || []).reduce((acc, c) => Math.max(acc, c.updatedAt || 0), 0);
  const effectiveCharMapTs = Math.max(book.characterMapUpdatedAt || 0, maxCharTs);
  return {
    title: book.title,
    authors: book.authors,
    isbn: book.isbn ?? null,
    publisher: book.publisher ?? null,
    publishedYear: book.publishedYear ?? null,
    totalPages: Math.max(0, Math.round(book.totalPages || 0)),
    currentPage: Math.max(0, Math.round(book.currentPage || 0)),
    narrator: book.narrator ?? null,
    totalDurationMinutes: Math.max(0, Math.round(book.totalDurationMinutes || 0)),
    currentDurationMinutes: Math.max(0, Math.round(book.currentDurationMinutes || 0)),
    coverUrl: book.coverUrl ?? null,
    description: book.description ?? null,
    format: VALID_FORMATS.has(book.format) ? book.format : "PHYSICAL",
    status: VALID_STATUSES.has(book.status) ? book.status : "WANT_TO_READ",
    rating: book.rating ?? null,
    halfStarRating: book.halfStarRating ?? null,
    reviewComment: book.reviewComment ?? null,
    isFavorite: Boolean(book.isFavorite),
    isOwned: Boolean(book.isOwned),
    tags: book.tags || "",
    seriesName: book.seriesName ?? null,
    seriesOrder: book.seriesOrder ?? null,
    rereadCount: Math.max(0, Math.round(book.rereadCount || 0)),
    lentTo: book.lentTo ?? null,
    lentAt: normalizeEpochDay(book.lentAt),
    startedAt: normalizeEpochDay(book.startedAt),
    finishedAt: normalizeEpochDay(book.finishedAt),
    createdAt: book.createdAt || Date.now(),
    updatedAt: book.updatedAt || Date.now(),
    history: (book.history || []).map((h) => ({
      recordedAt: h.recordedAt || Date.now(),
      pageNumber: h.pageNumber ?? null,
      durationMinutes: h.durationMinutes ?? null,
      percentage: h.percentage ?? null,
      note: h.note || "",
      entryType: VALID_ENTRY_TYPES.has(h.entryType) ? h.entryType : "PROGRESS",
    })),
    characters: (book.characters || []).map((c) => ({
      name: c.name,
      alias: c.alias ?? null,
      description: c.description || "",
      role: VALID_ROLES.has(c.role) ? c.role : "SUPPORTING",
      customGroup: c.customGroup ?? null,
      customColorHex: c.customColorHex ?? null,
      posX: Number.isFinite(c.posX) ? c.posX : 0,
      posY: Number.isFinite(c.posY) ? c.posY : 0,
      createdAt: c.createdAt || Date.now(),
      updatedAt: c.updatedAt || Date.now(),
    })),
    characterRelations: (book.characterRelations || []).map((r) => ({
      fromName: r.fromName,
      toName: r.toName,
      label: r.label,
      relationType: VALID_REL_TYPES.has(r.relationType) ? r.relationType : "NEUTRAL",
      isDirected: Boolean(r.isDirected),
      createdAt: r.createdAt || Date.now(),
    })),
    characterMapUpdatedAt: effectiveCharMapTs,
  };
}

export function buildBackup(
  books: LocalBook[],
  annualReadingGoal: number,
  deletedBooks: Record<string, number> = {},
  exportedAt: number = Date.now()
): EstanteBackup {
  return {
    schemaVersion: 2,
    exportedAt,
    annualReadingGoal: Math.max(1, Math.round(annualReadingGoal || 12)),
    books: books.map(toBackupBook),
    deletedBooks: { ...deletedBooks },
  };
}

export function serializeBackup(backup: EstanteBackup): string {
  return JSON.stringify(backup, null, 2);
}

function normalizeParsedBook(raw: Record<string, unknown>): BackupBook | null {
  const title = String(raw.title || "").trim();
  if (!title) return null;
  const now = Date.now();
  const formatCandidate = String(raw.format || "PHYSICAL").toUpperCase() as BookFormat;
  const statusCandidate = String(raw.status || "WANT_TO_READ").toUpperCase() as ReadingStatus;

  const rawHistory = Array.isArray(raw.history) ? raw.history : [];
  const history: BackupHistoryEntry[] = rawHistory
    .filter((h): h is Record<string, unknown> => Boolean(h && typeof h === "object"))
    .map((h) => {
      const et = String(h.entryType || "PROGRESS").toUpperCase() as HistoryEntryType;
      return {
        recordedAt: Number(h.recordedAt) || now,
        pageNumber: typeof h.pageNumber === "number" ? h.pageNumber : null,
        durationMinutes: typeof h.durationMinutes === "number" ? h.durationMinutes : null,
        percentage: typeof h.percentage === "number" ? h.percentage : null,
        note: String(h.note || ""),
        entryType: VALID_ENTRY_TYPES.has(et) ? et : "PROGRESS",
      };
    });

  const rawChars = Array.isArray(raw.characters) ? raw.characters : [];
  const characters: BackupCharacter[] = rawChars
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === "object" && c.name))
    .map((c) => {
      const role = String(c.role || "SUPPORTING").toUpperCase() as CharacterRole;
      return {
        name: String(c.name).trim(),
        alias: c.alias ? String(c.alias) : null,
        description: String(c.description || ""),
        role: VALID_ROLES.has(role) ? role : "SUPPORTING",
        customGroup: c.customGroup ? String(c.customGroup) : null,
        customColorHex: c.customColorHex ? String(c.customColorHex) : null,
        posX: Number.isFinite(Number(c.posX)) ? Number(c.posX) : 0,
        posY: Number.isFinite(Number(c.posY)) ? Number(c.posY) : 0,
        createdAt: Number(c.createdAt) || now,
        updatedAt: Number(c.updatedAt) || now,
      };
    });

  const rawRels = Array.isArray(raw.characterRelations)
    ? raw.characterRelations
    : Array.isArray(raw.relations)
      ? raw.relations
      : [];
  const characterRelations: BackupCharacterRelation[] = rawRels
    .filter(
      (r): r is Record<string, unknown> =>
        Boolean(r && typeof r === "object" && r.fromName && r.toName)
    )
    .map((r) => {
      const relType = String(r.relationType || "NEUTRAL").toUpperCase() as RelationType;
      return {
        fromName: String(r.fromName).trim(),
        toName: String(r.toName).trim(),
        label: String(r.label || ""),
        relationType: VALID_REL_TYPES.has(relType) ? relType : "NEUTRAL",
        isDirected: Boolean(r.isDirected),
        createdAt: Number(r.createdAt) || now,
      };
    });

  return {
    title,
    authors: String(raw.authors || "Autor desconhecido").trim() || "Autor desconhecido",
    isbn: raw.isbn ? String(raw.isbn).trim() : null,
    publisher: raw.publisher ? String(raw.publisher).trim() : null,
    publishedYear: raw.publishedYear ? String(raw.publishedYear).trim() : null,
    totalPages: Math.max(0, Math.round(Number(raw.totalPages) || 0)),
    currentPage: Math.max(0, Math.round(Number(raw.currentPage) || 0)),
    narrator: raw.narrator ? String(raw.narrator).trim() : null,
    totalDurationMinutes: Math.max(0, Math.round(Number(raw.totalDurationMinutes) || 0)),
    currentDurationMinutes: Math.max(0, Math.round(Number(raw.currentDurationMinutes) || 0)),
    coverUrl: raw.coverUrl ? String(raw.coverUrl).trim() : null,
    description: raw.description ? String(raw.description) : null,
    format: VALID_FORMATS.has(formatCandidate) ? formatCandidate : "PHYSICAL",
    status: VALID_STATUSES.has(statusCandidate) ? statusCandidate : "WANT_TO_READ",
    rating: typeof raw.rating === "number" ? raw.rating : null,
    halfStarRating: typeof raw.halfStarRating === "number" ? raw.halfStarRating : null,
    reviewComment: raw.reviewComment ? String(raw.reviewComment) : null,
    isFavorite: Boolean(raw.isFavorite),
    isOwned: Boolean(raw.isOwned),
    tags: String(raw.tags || ""),
    seriesName: raw.seriesName ? String(raw.seriesName).trim() : null,
    seriesOrder: typeof raw.seriesOrder === "number" ? raw.seriesOrder : null,
    rereadCount: Math.max(0, Math.round(Number(raw.rereadCount) || 0)),
    lentTo: raw.lentTo ? String(raw.lentTo).trim() : null,
    lentAt: typeof raw.lentAt === "number" ? normalizeEpochDay(raw.lentAt) : null,
    startedAt: typeof raw.startedAt === "number" ? normalizeEpochDay(raw.startedAt) : null,
    finishedAt: typeof raw.finishedAt === "number" ? normalizeEpochDay(raw.finishedAt) : null,
    createdAt: Number(raw.createdAt) || now,
    updatedAt: Number(raw.updatedAt) || now,
    history,
    characters,
    characterRelations,
    characterMapUpdatedAt: Number(raw.characterMapUpdatedAt) || 0,
  };
}

export function parseBackupJson(rawJson: string): EstanteBackup {
  const cleaned = rawJson.replace(/^\uFEFF/, "").trim();
  if (!cleaned) {
    throw new Error("O arquivo JSON está vazio.");
  }
  const parsed = JSON.parse(cleaned) as Record<string, unknown>;
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.books)) {
    throw new Error("Formato não reconhecido (esperado backup JSON do Estante com lista 'books').");
  }

  const books: BackupBook[] = [];
  for (const item of parsed.books) {
    if (item && typeof item === "object") {
      const normalized = normalizeParsedBook(item as Record<string, unknown>);
      if (normalized) books.push(normalized);
    }
  }

  const deletedBooks: Record<string, number> = {};
  if (parsed.deletedBooks && typeof parsed.deletedBooks === "object" && !Array.isArray(parsed.deletedBooks)) {
    for (const [k, v] of Object.entries(parsed.deletedBooks as Record<string, unknown>)) {
      const ts = Number(v);
      if (Number.isFinite(ts) && ts > 0) deletedBooks[k] = ts;
    }
  }

  return {
    schemaVersion: Number(parsed.schemaVersion) || 1,
    exportedAt: Number(parsed.exportedAt) || Date.now(),
    annualReadingGoal: Math.max(1, Math.round(Number(parsed.annualReadingGoal) || 12)),
    books,
    deletedBooks,
  };
}

function normalizeHistorySorted(history: BackupHistoryEntry[]): BackupHistoryEntry[] {
  return [...history].sort((a, b) => b.recordedAt - a.recordedAt);
}

function mergeSingleBook(local: BackupBook, remote: BackupBook): BackupBook {
  const primary = local.updatedAt >= remote.updatedAt ? local : remote;
  const secondary = local.updatedAt >= remote.updatedAt ? remote : local;

  // Deduplicate history with 1-second bucket tolerance
  const historySeen = new Set<string>();
  const mergedHistory: BackupHistoryEntry[] = [];
  for (const entry of [...local.history, ...remote.history]) {
    const sig = `${Math.floor(entry.recordedAt / 1000)}|${entry.entryType}|${entry.pageNumber ?? ""}|${entry.durationMinutes ?? ""}|${entry.note.trim()}`;
    if (!historySeen.has(sig)) {
      historySeen.add(sig);
      mergedHistory.push(entry);
    }
  }
  mergedHistory.sort((a, b) => b.recordedAt - a.recordedAt);

  // Authoritative last-write-wins for character map using characterMapUpdatedAt
  const localCharTs = Math.max(
    local.characterMapUpdatedAt || 0,
    local.characters.reduce((m, c) => Math.max(m, c.updatedAt || 0), 0)
  );
  const remoteCharTs = Math.max(
    remote.characterMapUpdatedAt || 0,
    remote.characters.reduce((m, c) => Math.max(m, c.updatedAt || 0), 0)
  );

  let charWinner: BackupBook;
  if (localCharTs > remoteCharTs) {
    charWinner = local;
  } else if (remoteCharTs > localCharTs) {
    charWinner = remote;
  } else if (local.characters.length > 0 && remote.characters.length === 0) {
    charWinner = local;
  } else if (remote.characters.length > 0 && local.characters.length === 0) {
    charWinner = remote;
  } else {
    charWinner = primary;
  }

  const seenCharNames = new Set<string>();
  const mergedCharacters: BackupCharacter[] = [];
  for (const c of charWinner.characters) {
    const norm = c.name.trim().toLowerCase();
    if (!norm || seenCharNames.has(norm)) continue;
    seenCharNames.add(norm);
    mergedCharacters.push(c);
  }

  const seenRelKeys = new Set<string>();
  const mergedRelations: BackupCharacterRelation[] = [];
  for (const r of charWinner.characterRelations) {
    const f = r.fromName.trim().toLowerCase();
    const t = r.toName.trim().toLowerCase();
    if (!f || !t || f === t || !seenCharNames.has(f) || !seenCharNames.has(t)) continue;
    const relKey = `${f}|${t}|${r.label.trim().toLowerCase()}`;
    if (seenRelKeys.has(relKey)) continue;
    seenRelKeys.add(relKey);
    mergedRelations.push(r);
  }

  return {
    ...primary,
    isbn: primary.isbn ?? secondary.isbn ?? null,
    publisher: primary.publisher ?? secondary.publisher ?? null,
    publishedYear: primary.publishedYear ?? secondary.publishedYear ?? null,
    totalPages: primary.totalPages > 0 ? primary.totalPages : secondary.totalPages,
    narrator: primary.narrator ?? secondary.narrator ?? null,
    totalDurationMinutes:
      primary.totalDurationMinutes > 0
        ? primary.totalDurationMinutes
        : secondary.totalDurationMinutes,
    coverUrl: primary.coverUrl ?? secondary.coverUrl ?? null,
    description: primary.description ?? secondary.description ?? null,
    rereadCount: Math.max(primary.rereadCount || 0, secondary.rereadCount || 0),
    history: mergedHistory,
    characters: mergedCharacters,
    characterRelations: mergedRelations,
    characterMapUpdatedAt: Math.max(localCharTs, remoteCharTs),
  };
}

function stableBookFingerprint(book: BackupBook): string {
  return JSON.stringify({
    ...book,
    history: normalizeHistorySorted(book.history),
  });
}

/**
 * Non-destructive merge between local and remote backups respecting deletion tombstones.
 * Exact parity with Android BackupManager.mergeBackups().
 */
export function mergeBackups(
  local: EstanteBackup,
  remote: EstanteBackup,
  mergedAt: number = Date.now()
): MergeResult {
  const mergedDeleted: Record<string, number> = { ...remote.deletedBooks };
  for (const [key, ts] of Object.entries(local.deletedBooks)) {
    const prev = mergedDeleted[key] ?? 0;
    if (ts > prev) mergedDeleted[key] = ts;
  }

  const mergedByKey = new Map<string, BackupBook>();
  let updatedFromRemote = 0;
  let deletedFromRemote = 0;

  for (const remoteBook of remote.books) {
    const key = bookKey(remoteBook);
    const deletedAt = mergedDeleted[key];
    if (deletedAt === undefined || remoteBook.updatedAt > deletedAt) {
      mergedByKey.set(key, remoteBook);
      if (deletedAt !== undefined) delete mergedDeleted[key];
    }
  }

  for (const localBook of local.books) {
    const key = bookKey(localBook);
    const deletedAt = mergedDeleted[key];
    if (deletedAt !== undefined && localBook.updatedAt <= deletedAt) {
      deletedFromRemote++;
      continue;
    }
    if (deletedAt !== undefined) {
      delete mergedDeleted[key];
    }
    const existingRemote = mergedByKey.get(key);
    if (!existingRemote) {
      mergedByKey.set(key, localBook);
    } else {
      const mergedBook = mergeSingleBook(localBook, existingRemote);
      if (stableBookFingerprint(mergedBook) !== stableBookFingerprint(localBook)) {
        updatedFromRemote++;
      }
      mergedByKey.set(key, mergedBook);
    }
  }

  const localKeys = new Set(local.books.map(bookKey));
  let addedFromRemote = 0;
  for (const key of mergedByKey.keys()) {
    if (!localKeys.has(key)) addedFromRemote++;
  }

  const mergedGoal =
    local.books.length === 0 && mergedByKey.size > 0
      ? remote.annualReadingGoal
      : local.annualReadingGoal;

  const mergedBooks = Array.from(mergedByKey.values()).sort((a, b) => b.updatedAt - a.updatedAt);

  const mergedBackup: EstanteBackup = {
    schemaVersion: Math.max(local.schemaVersion || 1, remote.schemaVersion || 1),
    exportedAt: mergedAt,
    annualReadingGoal: mergedGoal,
    books: mergedBooks,
    deletedBooks: mergedDeleted,
  };

  // Semantic diff against remote
  const remoteMap = new Map<string, string>();
  for (const b of remote.books) remoteMap.set(bookKey(b), stableBookFingerprint(b));
  const mergedMap = new Map<string, string>();
  for (const b of mergedBackup.books) mergedMap.set(bookKey(b), stableBookFingerprint(b));

  const deletedKeysRemote = Object.keys(remote.deletedBooks).sort();
  const deletedKeysMerged = Object.keys(mergedBackup.deletedBooks).sort();
  const sameDeleted =
    deletedKeysRemote.length === deletedKeysMerged.length &&
    deletedKeysRemote.every((k, i) => k === deletedKeysMerged[i] && remote.deletedBooks[k] === mergedBackup.deletedBooks[k]);

  let sameBooks = remoteMap.size === mergedMap.size;
  if (sameBooks) {
    for (const [k, fp] of mergedMap.entries()) {
      if (remoteMap.get(k) !== fp) {
        sameBooks = false;
        break;
      }
    }
  }

  const hasLocalChangesForRemote =
    mergedBackup.annualReadingGoal !== remote.annualReadingGoal || !sameDeleted || !sameBooks;

  return {
    mergedBackup,
    addedFromRemoteCount: addedFromRemote,
    updatedFromRemoteCount: updatedFromRemote,
    deletedFromRemoteCount: deletedFromRemote,
    totalBooks: mergedBooks.length,
    hasLocalChangesForRemote,
  };
}

export function hydrateLocalBooksFromBackup(
  backupBooks: BackupBook[],
  existingLocalBooks: LocalBook[] = []
): LocalBook[] {
  const idByKey = new Map<string, string>();
  for (const b of existingLocalBooks) {
    idByKey.set(bookKey(b), b.id);
  }
  return backupBooks.map((b) =>
    createEmptyBook({
      ...b,
      id: idByKey.get(bookKey(b)),
    })
  );
}
