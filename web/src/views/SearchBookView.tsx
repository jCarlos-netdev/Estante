import { useEffect, useState } from "preact/hooks";
import { LocalBook, createEmptyBook } from "../models/types";
import {
  BookSearchResult,
  findDuplicateBook,
  searchBooksOnline,
} from "../data/bookLookup";
import { BookCover } from "../components/BookCover";
import { BackIcon, BarcodeIcon, PlusIcon, SearchIcon } from "../components/Icons";

interface SearchBookViewProps {
  existingBooks: LocalBook[];
  initialQuery?: string;
  onBack: () => void;
  onOpenScanner: () => void;
  onOpenManual: (prefill?: LocalBook | null) => void;
  onQuickAdd: (book: LocalBook) => void;
  onOpenExisting: (book: LocalBook) => void;
}

export function SearchBookView({
  existingBooks,
  initialQuery = "",
  onBack,
  onOpenScanner,
  onOpenManual,
  onQuickAdd,
  onOpenExisting,
}: SearchBookViewProps) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const runSearch = async (q: string) => {
    const clean = q.trim();
    if (!clean) return;
    setLoading(true);
    setSearched(true);
    try {
      const items = await searchBooksOnline(clean);
      setResults(items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuery.trim()) {
      setQuery(initialQuery);
      runSearch(initialQuery);
    }
  }, [initialQuery]);

  const toLocalDraft = (item: BookSearchResult): LocalBook =>
    createEmptyBook({
      title: item.title,
      authors: item.authors,
      isbn: item.isbn,
      publisher: item.publisher,
      publishedYear: item.publishedYear,
      totalPages: item.totalPages,
      coverUrl: item.coverUrl,
      description: item.description,
      status: "WANT_TO_READ",
      format: "PHYSICAL",
    });

  return (
    <div class="subscreen-wrap">
      <header class="subscreen-topbar">
        <button type="button" class="icon-circle-btn" onClick={onBack} aria-label="Voltar">
          <BackIcon />
        </button>
        <h1 class="subscreen-title">Adicionar livro</h1>
        <div class="subscreen-actions">
          <button
            type="button"
            class="icon-circle-btn"
            onClick={onOpenScanner}
            aria-label="Escanear código de barras ISBN"
            title="Escanear ISBN"
          >
            <BarcodeIcon size={18} />
          </button>
        </div>
      </header>

      <div class="main-content">
        <form
          class="search-submit-row"
          onSubmit={(e) => {
            e.preventDefault();
            runSearch(query);
          }}
        >
          <div class="search-bar-wrap" style={{ flex: 1 }}>
            <span class="search-icon">
              <SearchIcon size={16} />
            </span>
            <input
              type="search"
              placeholder="Título, autor ou ISBN (ex.: 9788535902778)..."
              value={query}
              onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
              autoFocus
            />
          </div>
          <button type="submit" class="btn btn-primary btn-sm" disabled={loading}>
            {loading ? "..." : "Buscar"}
          </button>
        </form>

        <div class="action-stack">
          <button type="button" class="btn btn-secondary btn-sm" onClick={onOpenScanner}>
            <BarcodeIcon size={16} />
            <span>Escanear ISBN</span>
          </button>
          <button type="button" class="btn btn-outline btn-sm" onClick={() => onOpenManual(null)}>
            <PlusIcon size={16} />
            <span>Cadastro manual</span>
          </button>
        </div>

        {loading && (
          <div class="empty-card">
            <p>Consultando BrasilAPI, Google Books e Open Library...</p>
          </div>
        )}

        {!loading && searched && results.length === 0 && (
          <div class="empty-card">
            <h3>Nenhuma edição encontrada</h3>
            <p>
              Tente outro termo ou ISBN — ou cadastre o livro manualmente com todas as informações.
            </p>
            <button
              type="button"
              class="btn btn-primary btn-sm"
              onClick={() => onOpenManual(createEmptyBook({ title: query.trim() }))}
            >
              Cadastrar manualmente
            </button>
          </div>
        )}

        {!loading && !searched && (
          <div class="empty-card">
            <h3>Busque sua próxima leitura</h3>
            <p>
              Digite o título, autor ou o ISBN-13 da contracapa para puxar capa, editora, ano e
              páginas automaticamente.
            </p>
          </div>
        )}

        {!loading && results.length > 0 && (
          <div class="book-list">
            {results.map((item, idx) => {
              const dup = findDuplicateBook(item, existingBooks);
              const meta = [
                item.publisher,
                item.publishedYear,
                item.totalPages > 0 ? `${item.totalPages} págs.` : null,
              ]
                .filter(Boolean)
                .join(" · ");
              return (
                <article key={`${item.isbn || item.title}-${idx}`} class="search-result-card">
                  <BookCover coverUrl={item.coverUrl} title={item.title} size="list" />
                  <div class="book-list-body">
                    <div class="book-list-top">
                      <span class="book-meta-line">{meta || item.source}</span>
                      <span class="mini-pill">{item.source}</span>
                    </div>
                    <h3 class="book-serif-title">{item.title}</h3>
                    <p class="book-author">{item.authors}</p>
                    {item.isbn && <span class="book-meta-line">ISBN {item.isbn}</span>}
                    <div class="search-result-actions">
                      {dup ? (
                        <button
                          type="button"
                          class="btn btn-outline btn-sm"
                          onClick={() => onOpenExisting(dup)}
                        >
                          Já na estante · Abrir
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            class="btn btn-primary btn-sm"
                            onClick={() => onQuickAdd(toLocalDraft(item))}
                          >
                            + Adicionar
                          </button>
                          <button
                            type="button"
                            class="btn btn-secondary btn-sm"
                            onClick={() => onOpenManual(toLocalDraft(item))}
                          >
                            Editar antes
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
