import {
  BackupBook,
  LocalBook,
  ReadingStatus,
  createEmptyBook,
  epochDayToInputDate,
  inputDateToEpochDay,
} from "../models/types";
import { bookKey } from "./backupManager";

export interface CsvParseResult {
  books: LocalBook[];
  skippedRows: number;
}

function decodeUnicodeEscapes(input: string): string {
  return input.replace(/\\u([0-9a-fA-F]{4})/g, (_m, hex) =>
    String.fromCharCode(parseInt(hex, 16))
  );
}

function parseCsvRows(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === "\"") {
        if (text[i + 1] === "\"") {
          field += "\"";
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === "\"") {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function cleanIsbnField(raw: string): string {
  return raw.replace(/^="?/, "").replace(/"?$/, "").replace(/[^0-9Xx]/g, "").toUpperCase();
}

function parseDateEpochDay(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (br) {
    return Math.floor(Date.UTC(Number(br[3]), Number(br[2]) - 1, Number(br[1])) / 86_400_000);
  }
  const iso = /^(\d{4})[-/](\d{2})[-/](\d{2})/.exec(s);
  if (iso) {
    return inputDateToEpochDay(`${iso[1]}-${iso[2]}-${iso[3]}`);
  }
  return null;
}

function parseDateMs(raw: string): number | null {
  const day = parseDateEpochDay(raw);
  return day !== null ? day * 86_400_000 : null;
}

function resolveStatus(primary: string, secondary: string, hasDateRead: boolean): ReadingStatus {
  const combined = `${primary} ${secondary}`.toLowerCase();
  if (/(abandon|did-not-finish|dnf)/.test(combined)) return "ABANDONED";
  if (/(currently-reading|lendo|reading)/.test(combined)) return "READING";
  if (/(to-read|quero-ler|quero ler|vou-ler|want)/.test(combined)) return "WANT_TO_READ";
  if (/(^|[\s,;])(read|lido|lidos)([\s,;]|$)/.test(combined) || hasDateRead) return "READ";
  return "WANT_TO_READ";
}

function parseRating(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  const val = parseFloat(cleaned);
  if (!Number.isFinite(val) || val <= 0) return null;
  const clamped = Math.max(0.5, Math.min(5, Math.round(val * 2) / 2));
  return clamped;
}

/**
 * Parses Skoob, Goodreads, or Estante CSV exports (RFC-4180, auto-detects `,` vs `;`).
 */
export function parseSkoobOrGoodreadsCsv(rawCsv: string, now = Date.now()): CsvParseResult {
  const cleaned = rawCsv.replace(/^\uFEFF/, "");
  if (!cleaned.trim()) {
    throw new Error("O arquivo CSV está vazio.");
  }

  const firstLine = cleaned.split(/\r?\n/).find((l) => l.trim().length > 0) || "";
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = semiCount > commaCount ? ";" : ",";

  const rows = parseCsvRows(cleaned, delimiter);
  if (rows.length < 2) {
    throw new Error("O arquivo CSV precisa ter cabeçalho e ao menos um livro.");
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const colIndex = new Map<string, number>();
  headers.forEach((h, idx) => colIndex.set(h, idx));

  const hasTitle = ["title", "titulo", "título"].some((k) => colIndex.has(k));
  if (!hasTitle) {
    throw new Error("Cabeçalho CSV não reconhecido (coluna 'Title' ou 'Título' não encontrada).");
  }

  const col = (row: string[], ...names: string[]): string => {
    for (const name of names) {
      const idx = colIndex.get(name);
      if (idx !== undefined && idx < row.length) {
        const val = decodeUnicodeEscapes(row[idx].trim());
        if (val) return val;
      }
    }
    return "";
  };

  const books: LocalBook[] = [];
  const seenKeys = new Set<string>();
  let skippedRows = 0;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.every((c) => !c.trim())) continue;

    const title = col(row, "title", "titulo", "título");
    if (!title) {
      skippedRows++;
      continue;
    }

    const authors = col(row, "author", "authors", "autor", "autores") || "Autor desconhecido";
    const isbn13 = cleanIsbnField(col(row, "isbn13"));
    const isbn10 = cleanIsbnField(col(row, "isbn", "isbn10"));
    const isbn = (isbn13 || isbn10) || null;

    const publisher = col(row, "publisher", "editora") || null;
    const yearRaw = col(row, "year published", "original publication year", "ano", "year");
    const yearMatch = /\d{4}/.exec(yearRaw);
    const publishedYear = yearMatch ? yearMatch[0] : null;

    const pagesDigits = col(row, "number of pages", "pages", "paginas", "páginas").replace(/\D/g, "");
    const totalPages = pagesDigits ? Math.max(0, parseInt(pagesDigits, 10)) : 0;

    const halfStarRating = parseRating(col(row, "my rating", "rating", "nota", "avaliacao", "avaliação"));
    const rating = halfStarRating ? Math.max(1, Math.min(5, Math.round(halfStarRating))) : null;
    const reviewComment = col(row, "my review", "review", "resenha", "comentario", "comentário") || null;

    const finishedAt = parseDateEpochDay(col(row, "date read", "data de leitura", "data leitura", "finished"));
    const createdAt = parseDateMs(col(row, "date added", "data adicionada", "added")) || now;

    const primaryShelf = col(row, "exclusive shelf", "shelves", "shelf", "status", "estante");
    const secondaryShelves = col(row, "bookshelves", "prateleiras", "tags");
    const status = resolveStatus(primaryShelf, secondaryShelves, finishedAt !== null);

    const tokens = `${primaryShelf} ${secondaryShelves}`
      .toLowerCase()
      .split(/[,;\s]+/)
      .filter(Boolean);
    const isFavorite = tokens.some((t) => ["skoob-favoritos", "favoritos", "favorites", "favorite"].includes(t));
    const isOwned = tokens.some((t) => ["skoob-tenho", "tenho", "owned"].includes(t));

    const systemTokens = new Set([
      "read",
      "currently-reading",
      "to-read",
      "lido",
      "lendo",
      "quero-ler",
      "abandonei",
      "skoob-favoritos",
      "favoritos",
      "favorites",
      "favorite",
      "skoob-tenho",
      "tenho",
      "owned",
    ]);
    const tags = secondaryShelves
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !systemTokens.has(s.toLowerCase()))
      .join(", ");

    const book = createEmptyBook({
      title,
      authors,
      isbn,
      publisher,
      publishedYear,
      totalPages,
      currentPage: status === "READ" ? totalPages : 0,
      status,
      rating,
      halfStarRating,
      reviewComment,
      isFavorite,
      isOwned,
      tags,
      finishedAt: status === "READ" ? finishedAt : null,
      createdAt,
      updatedAt: now,
    });

    const key = bookKey(book);
    if (seenKeys.has(key)) {
      skippedRows++;
      continue;
    }
    seenKeys.add(key);
    books.push(book);
  }

  return { books, skippedRows };
}

function csvEscape(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, "\"\"")}"`;
  }
  return s;
}

function formatDateIso(ts: number | null | undefined): string {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function exportBooksToCsv(books: BackupBook[]): string {
  const header = [
    "Title",
    "Author",
    "ISBN13",
    "Publisher",
    "Year Published",
    "Number of Pages",
    "My Rating",
    "Exclusive Shelf",
    "Bookshelves",
    "Date Read",
    "Date Added",
    "My Review",
  ];
  const shelfMap: Record<ReadingStatus, string> = {
    READ: "read",
    READING: "currently-reading",
    WANT_TO_READ: "to-read",
    ABANDONED: "abandoned",
  };
  const lines = [header.join(",")];
  for (const b of books) {
    const extraShelves: string[] = [];
    if (b.isFavorite) extraShelves.push("favoritos");
    if (b.isOwned) extraShelves.push("tenho");
    if (b.tags) {
      b.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .forEach((t) => extraShelves.push(t));
    }
    const row = [
      b.title,
      b.authors,
      b.isbn || "",
      b.publisher || "",
      b.publishedYear || "",
      b.totalPages || "",
      b.halfStarRating ?? b.rating ?? "",
      shelfMap[b.status],
      extraShelves.join(", "),
      epochDayToInputDate(b.finishedAt),
      formatDateIso(b.createdAt),
      b.reviewComment || "",
    ].map(csvEscape);
    lines.push(row.join(","));
  }
  return lines.join("\n");
}
