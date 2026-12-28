import { LocalBook } from "../models/types";
import { bookKey } from "./backupManager";

export interface BookSearchResult {
  title: string;
  authors: string;
  isbn: string | null;
  publisher: string | null;
  publishedYear: string | null;
  totalPages: number;
  coverUrl: string | null;
  description: string | null;
  source: "BrasilAPI" | "Google Books" | "Open Library";
}

const isbnCache = new Map<string, BookSearchResult[]>();
let googleBlockedUntil = 0;

export function normalizeIsbn(raw: string): string | null {
  const cleaned = raw.replace(/[^0-9Xx]/g, "").toUpperCase();
  if (cleaned.length === 13 && /^\d{13}$/.test(cleaned)) return cleaned;
  if (cleaned.length === 10 && /^\d{9}[\dX]$/.test(cleaned)) return cleaned;
  return null;
}

export function findDuplicateBook(
  candidate: Pick<LocalBook, "isbn" | "title" | "authors">,
  existingBooks: LocalBook[]
): LocalBook | null {
  const candKey = bookKey(candidate);
  const candIsbn = candidate.isbn ? normalizeIsbn(candidate.isbn) : null;
  const candTitle = candidate.title.trim().toLowerCase();
  const candAuthor = candidate.authors.trim().toLowerCase();

  for (const b of existingBooks) {
    if (bookKey(b) === candKey) return b;
    if (candIsbn && b.isbn && normalizeIsbn(b.isbn) === candIsbn) return b;
    if (
      candTitle &&
      b.title.trim().toLowerCase() === candTitle &&
      candAuthor &&
      b.authors.trim().toLowerCase() === candAuthor
    ) {
      return b;
    }
  }
  return null;
}

function upgradeHttps(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  return trimmed.replace(/^http:\/\//i, "https://");
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 10000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, { signal: controller.signal });
    if (resp.status === 429 && url.includes("googleapis.com")) {
      googleBlockedUntil = Date.now() + 5 * 60 * 1000;
      return null;
    }
    if (!resp.ok) return null;
    return (await resp.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface BrasilApiResponse {
  isbn?: string;
  title?: string;
  subtitle?: string;
  authors?: string[];
  publisher?: string;
  synopsis?: string;
  year?: number | string;
  page_count?: number;
  cover_url?: string;
}

async function fetchBrasilApi(isbn: string): Promise<BookSearchResult | null> {
  const data = await fetchJsonWithTimeout<BrasilApiResponse>(
    `https://brasilapi.com.br/api/isbn/v1/${encodeURIComponent(isbn)}`
  );
  if (!data || !data.title) return null;
  const title = data.subtitle ? `${data.title}: ${data.subtitle}` : data.title;
  return {
    title: title.trim(),
    authors: (data.authors || []).filter(Boolean).join(", ") || "Autor desconhecido",
    isbn: normalizeIsbn(data.isbn || isbn) || isbn,
    publisher: data.publisher?.trim() || null,
    publishedYear: data.year ? String(data.year).slice(0, 4) : null,
    totalPages: Math.max(0, Number(data.page_count) || 0),
    coverUrl: upgradeHttps(data.cover_url),
    description: data.synopsis?.trim() || null,
    source: "BrasilAPI",
  };
}

interface GoogleVolumesResponse {
  items?: Array<{
    volumeInfo?: {
      title?: string;
      subtitle?: string;
      authors?: string[];
      publisher?: string;
      publishedDate?: string;
      pageCount?: number;
      description?: string;
      industryIdentifiers?: Array<{ type?: string; identifier?: string }>;
      imageLinks?: { thumbnail?: string; smallThumbnail?: string };
    };
  }>;
}

async function searchGoogleBooks(query: string): Promise<BookSearchResult[]> {
  if (Date.now() < googleBlockedUntil) return [];
  const data = await fetchJsonWithTimeout<GoogleVolumesResponse>(
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}&maxResults=12`
  );
  if (!data?.items) return [];
  const results: BookSearchResult[] = [];
  for (const item of data.items) {
    const info = item.volumeInfo;
    if (!info?.title) continue;
    const ids = info.industryIdentifiers || [];
    const isbn13 = ids.find((i) => i.type === "ISBN_13")?.identifier;
    const isbn10 = ids.find((i) => i.type === "ISBN_10")?.identifier;
    const rawCover = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || null;
    const yearMatch = /\d{4}/.exec(info.publishedDate || "");
    results.push({
      title: info.subtitle ? `${info.title}: ${info.subtitle}` : info.title,
      authors: (info.authors || []).filter(Boolean).join(", ") || "Autor desconhecido",
      isbn: normalizeIsbn(isbn13 || isbn10 || "") || null,
      publisher: info.publisher?.trim() || null,
      publishedYear: yearMatch ? yearMatch[0] : null,
      totalPages: Math.max(0, Number(info.pageCount) || 0),
      coverUrl: upgradeHttps(rawCover),
      description: info.description?.trim() || null,
      source: "Google Books",
    });
  }
  return results;
}

interface OpenLibraryBookData {
  title?: string;
  subtitle?: string;
  authors?: Array<{ name?: string }>;
  publishers?: Array<{ name?: string }>;
  publish_date?: string;
  number_of_pages?: number;
  cover?: { large?: string; medium?: string; small?: string };
}

async function fetchOpenLibraryByIsbn(isbn: string): Promise<BookSearchResult | null> {
  const data = await fetchJsonWithTimeout<Record<string, OpenLibraryBookData>>(
    `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&format=json&jscmd=data`
  );
  const entry = data?.[`ISBN:${isbn}`];
  if (!entry?.title) return null;
  const yearMatch = /\d{4}/.exec(entry.publish_date || "");
  return {
    title: entry.subtitle ? `${entry.title}: ${entry.subtitle}` : entry.title,
    authors:
      (entry.authors || [])
        .map((a) => a.name)
        .filter(Boolean)
        .join(", ") || "Autor desconhecido",
    isbn,
    publisher: entry.publishers?.[0]?.name || null,
    publishedYear: yearMatch ? yearMatch[0] : null,
    totalPages: Math.max(0, Number(entry.number_of_pages) || 0),
    coverUrl: upgradeHttps(entry.cover?.large || entry.cover?.medium || entry.cover?.small),
    description: null,
    source: "Open Library",
  };
}

interface OpenLibrarySearchResponse {
  docs?: Array<{
    title?: string;
    author_name?: string[];
    publisher?: string[];
    first_publish_year?: number;
    number_of_pages_median?: number;
    isbn?: string[];
    cover_i?: number;
  }>;
}

async function searchOpenLibrary(query: string): Promise<BookSearchResult[]> {
  const data = await fetchJsonWithTimeout<OpenLibrarySearchResponse>(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=12&fields=title,author_name,publisher,first_publish_year,number_of_pages_median,isbn,cover_i`
  );
  if (!data?.docs) return [];
  const results: BookSearchResult[] = [];
  for (const doc of data.docs) {
    if (!doc.title) continue;
    const pickedIsbn =
      (doc.isbn || []).map((i) => normalizeIsbn(i)).find((i): i is string => i !== null) || null;
    const coverUrl = doc.cover_i
      ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-M.jpg`
      : null;
    results.push({
      title: doc.title.trim(),
      authors: (doc.author_name || []).filter(Boolean).slice(0, 3).join(", ") || "Autor desconhecido",
      isbn: pickedIsbn,
      publisher: doc.publisher?.[0] || null,
      publishedYear: doc.first_publish_year ? String(doc.first_publish_year) : null,
      totalPages: Math.max(0, Number(doc.number_of_pages_median) || 0),
      coverUrl,
      description: null,
      source: "Open Library",
    });
  }
  return results;
}

export async function lookupByIsbn(rawIsbn: string): Promise<BookSearchResult[]> {
  const isbn = normalizeIsbn(rawIsbn) || rawIsbn.trim();
  if (!isbn) return [];
  const cached = isbnCache.get(isbn);
  if (cached) return cached;

  const [brasil, google, openLib] = await Promise.all([
    fetchBrasilApi(isbn),
    searchGoogleBooks(`isbn:${isbn}`),
    fetchOpenLibraryByIsbn(isbn),
  ]);

  const googleFirst = google[0] || null;
  const bestCover =
    brasil?.coverUrl ||
    openLib?.coverUrl ||
    google.find((g) => g.coverUrl)?.coverUrl ||
    `https://covers.openlibrary.org/b/isbn/${isbn}-M.jpg`;
  const bestPages =
    (brasil?.totalPages || 0) > 0
      ? brasil!.totalPages
      : (openLib?.totalPages || 0) > 0
        ? openLib!.totalPages
        : google.find((g) => g.totalPages > 0)?.totalPages || 0;

  const results: BookSearchResult[] = [];
  if (brasil) {
    results.push({
      ...brasil,
      coverUrl: bestCover,
      totalPages: bestPages,
      description: brasil.description || googleFirst?.description || null,
    });
  } else if (googleFirst) {
    results.push({
      ...googleFirst,
      isbn: googleFirst.isbn || isbn,
      coverUrl: bestCover,
      totalPages: bestPages,
    });
  } else if (openLib) {
    results.push({
      ...openLib,
      coverUrl: bestCover,
      totalPages: bestPages,
    });
  }

  if (results.length > 0) {
    isbnCache.set(isbn, results);
  }
  return results;
}

export async function searchBooksOnline(query: string): Promise<BookSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const isbn = normalizeIsbn(trimmed);
  if (isbn) {
    return lookupByIsbn(isbn);
  }

  const [google, openLib] = await Promise.all([
    searchGoogleBooks(trimmed),
    searchOpenLibrary(trimmed),
  ]);

  const merged: BookSearchResult[] = [...google];
  for (const item of openLib) {
    const exists = merged.some(
      (e) =>
        (e.isbn && item.isbn && e.isbn === item.isbn) ||
        (e.title.toLowerCase() === item.title.toLowerCase() &&
          e.authors.toLowerCase() === item.authors.toLowerCase())
    );
    if (!exists) merged.push(item);
  }
  return merged.slice(0, 20);
}
