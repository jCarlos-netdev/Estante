import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { AppSettings, DEFAULT_SETTINGS, LocalBook } from "../models/types";
import { bookKey } from "./backupManager";

const DB_NAME = "estante_pwa_db";
const DB_VERSION = 1;
const SETTINGS_KEY = "app_settings";

interface EstanteDB extends DBSchema {
  books: {
    key: string;
    value: LocalBook;
    indexes: { "by-updated": number };
  };
  meta: {
    key: string;
    value: AppSettings;
  };
}

let dbPromise: Promise<IDBPDatabase<EstanteDB>> | null = null;

function getDb(): Promise<IDBPDatabase<EstanteDB>> {
  if (!dbPromise) {
    dbPromise = openDB<EstanteDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("books")) {
          const store = db.createObjectStore("books", { keyPath: "id" });
          store.createIndex("by-updated", "updatedAt");
        }
        if (!db.objectStoreNames.contains("meta")) {
          db.createObjectStore("meta");
        }
      },
    });
  }
  return dbPromise;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === "function") {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported environments
  }
  return false;
}

export async function loadAllBooks(): Promise<LocalBook[]> {
  const db = await getDb();
  const books = await db.getAll("books");
  return books.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function saveBook(book: LocalBook): Promise<LocalBook> {
  const db = await getDb();
  const updated: LocalBook = { ...book, updatedAt: book.updatedAt || Date.now() };
  await db.put("books", updated);
  return updated;
}

export async function replaceAllBooks(books: LocalBook[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction("books", "readwrite");
  await tx.store.clear();
  for (const book of books) {
    await tx.store.put(book);
  }
  await tx.done;
}

export async function deleteBookWithTombstone(
  book: LocalBook,
  settings: AppSettings
): Promise<AppSettings> {
  const db = await getDb();
  const key = bookKey(book);
  const nextSettings: AppSettings = {
    ...settings,
    deletedBooks: {
      ...settings.deletedBooks,
      [key]: Date.now(),
    },
  };
  const tx = db.transaction(["books", "meta"], "readwrite");
  await tx.objectStore("books").delete(book.id);
  await tx.objectStore("meta").put(nextSettings, SETTINGS_KEY);
  await tx.done;
  return nextSettings;
}

export async function loadSettings(): Promise<AppSettings> {
  const db = await getDb();
  const saved = await db.get("meta", SETTINGS_KEY);
  if (!saved) return { ...DEFAULT_SETTINGS };
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    deletedBooks: { ...(saved.deletedBooks || {}) },
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDb();
  await db.put("meta", settings, SETTINGS_KEY);
}
