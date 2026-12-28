import { useMemo, useState } from "preact/hooks";
import {
  BOOK_FORMAT_LABELS,
  LibrarySort,
  LocalBook,
  READING_STATUS_LABELS,
  ShelfViewMode,
  formatEpochDayPtBr,
  getBookProgressPercent,
  getBookProgressSummary,
  getBookYear,
  getEffectiveRating,
  getNoteCount,
} from "../models/types";
import { BookCover } from "../components/BookCover";
import { Bookshelf3D } from "../components/Bookshelf3D";
import {
  BookmarkIcon,
  BookshelfIcon,
  GridIcon,
  HeartIcon,
  ListIcon,
  SearchIcon,
} from "../components/Icons";

type FilterChipKey =
  | "ALL"
  | "FAVORITES"
  | "READING"
  | "READ"
  | "WANT_TO_READ"
  | "LENT"
  | "ABANDONED";

interface LibraryViewProps {
  books: LocalBook[];
  viewMode: ShelfViewMode;
  searchOpen: boolean;
  onChangeViewMode: (mode: ShelfViewMode) => void;
  onOpenBook: (book: LocalBook) => void;
  onQuickProgress: (book: LocalBook) => void;
  onQuickFinish: (book: LocalBook) => void;
  onToggleFavorite: (book: LocalBook) => void;
  onAddNew: () => void;
  onGoImport: () => void;
}

const FILTER_CHIPS: { key: FilterChipKey; label: string }[] = [
  { key: "ALL", label: "Todos" },
  { key: "FAVORITES", label: "Favoritos" },
  { key: "READING", label: "Lendo" },
  { key: "READ", label: "Lido" },
  { key: "WANT_TO_READ", label: "Quero ler" },
  { key: "LENT", label: "Emprestados" },
  { key: "ABANDONED", label: "Abandonado" },
];

function statusClass(status: LocalBook["status"]): string {
  if (status === "READING") return "status-reading";
  if (status === "READ") return "status-read";
  if (status === "ABANDONED") return "status-abandoned";
  return "";
}

function formatShortDate(ts?: number | null): string {
  return formatEpochDayPtBr(ts);
}

export function LibraryView({
  books,
  viewMode,
  searchOpen,
  onChangeViewMode,
  onOpenBook,
  onQuickProgress,
  onQuickFinish,
  onToggleFavorite,
  onAddNew,
  onGoImport,
}: LibraryViewProps) {
  const [query, setQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterChipKey>("ALL");
  const [sortBy, setSortBy] = useState<LibrarySort>("recent");
  const [selectedYear, setSelectedYear] = useState<string>("ALL");

  const availableYears = useMemo(() => {
    const years = new Set<number>();
    for (const b of books) {
      const y = getBookYear(b);
      if (y) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [books]);

  const readingNow = useMemo(
    () =>
      books
        .filter((b) => b.status === "READING")
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
    [books]
  );

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = books.filter((b) => {
      if (activeFilter === "FAVORITES" && !b.isFavorite) return false;
      if (activeFilter === "LENT" && !b.lentTo) return false;
      if (
        (activeFilter === "READING" ||
          activeFilter === "READ" ||
          activeFilter === "WANT_TO_READ" ||
          activeFilter === "ABANDONED") &&
        b.status !== activeFilter
      ) {
        return false;
      }
      if (selectedYear !== "ALL") {
        const y = getBookYear(b);
        if (String(y) !== selectedYear) return false;
      }
      if (q) {
        const hay = [
          b.title,
          b.authors,
          b.isbn || "",
          b.publisher || "",
          b.seriesName || "",
          b.tags || "",
          b.lentTo || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === "title") return a.title.localeCompare(b.title, "pt-BR");
      if (sortBy === "author") return a.authors.localeCompare(b.authors, "pt-BR");
      if (sortBy === "rating") return (getEffectiveRating(b) || 0) - (getEffectiveRating(a) || 0);
      if (sortBy === "finished") return (b.finishedAt || 0) - (a.finishedAt || 0);
      if (sortBy === "pages") return (b.totalPages || 0) - (a.totalPages || 0);
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });
    return sorted;
  }, [books, activeFilter, selectedYear, query, sortBy]);

  const showReadingCarousel =
    readingNow.length > 0 && activeFilter === "ALL" && !query.trim() && selectedYear === "ALL";

  return (
    <div class="main-content">
      {searchOpen && (
        <div class="search-bar-wrap">
          <span class="search-icon">
            <SearchIcon size={16} />
          </span>
          <input
            type="search"
            placeholder="Buscar título, autor, série, ISBN ou tag..."
            value={query}
            onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
            autoFocus
          />
          {query && (
            <button
              type="button"
              class="search-clear"
              onClick={() => setQuery("")}
              aria-label="Limpar busca"
            >
              ✕
            </button>
          )}
        </div>
      )}

      {/* Sort, Year & 3-mode View Toggle (Lista / Grade / Estante 3D) */}
      <div class="controls-row">
        <div class="controls-left">
          <select
            class="compact-select"
            aria-label="Ordenar acervo"
            value={sortBy}
            onChange={(e) => setSortBy((e.target as HTMLSelectElement).value as LibrarySort)}
          >
            <option value="recent">↕ Recentes</option>
            <option value="title">A–Z Título</option>
            <option value="author">A–Z Autor</option>
            <option value="rating">★ Melhor nota</option>
            <option value="finished">Concluídos</option>
            <option value="pages">Mais páginas</option>
          </select>

          <select
            class="compact-select"
            aria-label="Filtrar por ano"
            value={selectedYear}
            onChange={(e) => setSelectedYear((e.target as HTMLSelectElement).value)}
          >
            <option value="ALL">Ano</option>
            {availableYears.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </div>

        <div class="view-toggle" role="group" aria-label="Modo de exibição">
          <button
            type="button"
            class={viewMode === "list" ? "active" : ""}
            onClick={() => onChangeViewMode("list")}
            title="Lista"
            aria-label="Lista"
          >
            <ListIcon />
          </button>
          <button
            type="button"
            class={viewMode === "grid" ? "active" : ""}
            onClick={() => onChangeViewMode("grid")}
            title="Grade"
            aria-label="Grade"
          >
            <GridIcon />
          </button>
          <button
            type="button"
            class={viewMode === "bookshelf3d" ? "active" : ""}
            onClick={() => onChangeViewMode("bookshelf3d")}
            title="Estante 3D"
            aria-label="Estante 3D"
          >
            <BookshelfIcon />
          </button>
        </div>
      </div>

      {/* Filter Chips */}
      <div class="chip-strip" role="tablist" aria-label="Filtros da estante">
        {FILTER_CHIPS.map((chip) => (
          <button
            key={chip.key}
            type="button"
            class={`filter-chip${activeFilter === chip.key ? " active" : ""}`}
            onClick={() => setActiveFilter(chip.key)}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* "Lendo agora" Carousel */}
      {showReadingCarousel && (
        <section>
          <div class="section-header" style={{ marginBottom: "10px" }}>
            <h2 class="section-title">Lendo agora</h2>
            <span class="section-meta">
              {readingNow.length === 1
                ? "1 em andamento"
                : `${readingNow.length} em andamento`}
            </span>
          </div>

          <div class="reading-carousel">
            {readingNow.map((book) => {
              const pct = getBookProgressPercent(book);
              return (
                <article key={book.id} class="reading-hero-card">
                  <div class="reading-hero-top" onClick={() => onOpenBook(book)}>
                    <BookCover coverUrl={book.coverUrl} title={book.title} size="hero" />
                    <div class="reading-hero-info">
                      <div class="hero-badge-row">
                        <span class="mini-pill">{BOOK_FORMAT_LABELS[book.format]}</span>
                        <button
                          type="button"
                          class={`hero-bookmark-btn${book.isFavorite ? " active" : ""}`}
                          aria-label={book.isFavorite ? "Remover favorito" : "Favoritar"}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleFavorite(book);
                          }}
                        >
                          <BookmarkIcon size={14} filled={book.isFavorite} />
                        </button>
                      </div>
                      <h3 class="book-serif-title">{book.title}</h3>
                      <p class="book-author">{book.authors}</p>
                      <div class="progress-meta-row">
                        <span class="book-meta-line">{getBookProgressSummary(book)}</span>
                        <span class="progress-pct">
                          {pct}% {book.format === "AUDIOBOOK" ? "ouvido" : "lido"}
                        </span>
                      </div>
                      <div class="editorial-progress-bar">
                        <div class="editorial-progress-fill" style={{ width: `${pct}%` }} />
                        <span
                          class="editorial-progress-dot"
                          style={{ left: `calc(${pct}% - 5px)` }}
                        />
                        <span class="editorial-progress-end-dot" />
                      </div>
                    </div>
                  </div>
                  <div class="hero-actions">
                    <button
                      type="button"
                      class="btn btn-primary btn-sm"
                      onClick={() => onQuickProgress(book)}
                    >
                      + Progresso
                    </button>
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      onClick={() => onQuickFinish(book)}
                    >
                      Concluir
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Main Shelf Section */}
      <section>
        <div class="section-header" style={{ marginBottom: "10px" }}>
          <h2 class="section-title">Seu acervo</h2>
          <span class="section-meta">
            {filteredBooks.length === 1 ? "1 livro" : `${filteredBooks.length} livros`}
          </span>
        </div>

        {books.length === 0 ? (
          <div class="empty-card">
            <h3>Sua estante ainda está vazia</h3>
            <p>
              Busque um livro por título/ISBN, escaneie o código de barras ou importe o backup{" "}
              <code>estante-backup.json</code> do Android/Desktop.
            </p>
            <div class="empty-actions">
              <button type="button" class="btn btn-primary" onClick={onAddNew}>
                + Adicionar livro
              </button>
              <button type="button" class="btn btn-secondary" onClick={onGoImport}>
                Importar backup JSON
              </button>
            </div>
          </div>
        ) : filteredBooks.length === 0 ? (
          <div class="empty-card">
            <h3>Nenhum livro encontrado</h3>
            <p>Tente ajustar os filtros selecionados ou o termo de busca.</p>
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              onClick={() => {
                setActiveFilter("ALL");
                setSelectedYear("ALL");
                setQuery("");
              }}
            >
              Limpar filtros
            </button>
          </div>
        ) : viewMode === "bookshelf3d" ? (
          <Bookshelf3D books={filteredBooks} onOpenBook={onOpenBook} />
        ) : viewMode === "list" ? (
          <div class="book-list">
            {filteredBooks.map((book) => {
              const pct = getBookProgressPercent(book);
              const rating = getEffectiveRating(book);
              const notes = getNoteCount(book);
              const metaParts = [
                BOOK_FORMAT_LABELS[book.format],
                book.publisher,
                book.totalPages > 0 ? `${book.totalPages} págs.` : null,
              ].filter(Boolean);
              const dateLabel =
                book.status === "READ" && book.finishedAt
                  ? formatShortDate(book.finishedAt)
                  : book.startedAt
                    ? `Início ${formatShortDate(book.startedAt)}`
                    : "";

              return (
                <button
                  key={book.id}
                  type="button"
                  class="book-list-card"
                  onClick={() => onOpenBook(book)}
                >
                  <BookCover coverUrl={book.coverUrl} title={book.title} size="list" />
                  <div class="book-list-body">
                    <div class="book-list-top">
                      <span class="book-meta-line">{metaParts.join(" · ")}</span>
                      <span class={`mini-pill ${statusClass(book.status)}`}>
                        {READING_STATUS_LABELS[book.status]}
                      </span>
                    </div>
                    <h3 class="book-serif-title">{book.title}</h3>
                    <p class="book-author">
                      {book.authors}
                      {book.seriesName
                        ? ` · ${book.seriesName}${book.seriesOrder ? ` #${book.seriesOrder}` : ""}`
                        : ""}
                    </p>
                    <div class="book-list-footer">
                      <span>
                        {dateLabel}
                        {book.lentTo ? ` · Emprestado: ${book.lentTo}` : ""}
                      </span>
                      <span class="accent-stat">
                        {rating ? `★ ${String(rating).replace(".", ",")} · ` : ""}
                        {pct}% {book.format === "AUDIOBOOK" ? "ouvido" : "lido"}
                        {notes > 0 ? ` · ${notes} ${notes === 1 ? "nota" : "notas"}` : ""}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div class="book-grid">
            {filteredBooks.map((book) => {
              const pct = getBookProgressPercent(book);
              const rating = getEffectiveRating(book);
              return (
                <button
                  key={book.id}
                  type="button"
                  class="book-grid-card"
                  onClick={() => onOpenBook(book)}
                >
                  <BookCover coverUrl={book.coverUrl} title={book.title} size="grid" />
                  <span class={`mini-pill ${statusClass(book.status)}`}>
                    {READING_STATUS_LABELS[book.status]}
                  </span>
                  <h3 class="book-serif-title">{book.title}</h3>
                  <p class="book-author">{book.authors}</p>
                  <div class="book-list-footer" style={{ paddingTop: 0 }}>
                    <span class="accent-stat">
                      {rating ? `★ ${String(rating).replace(".", ",")}` : `${pct}%`}
                    </span>
                    {book.isFavorite && (
                      <span style={{ color: "var(--primary)" }} aria-label="Favorito">
                        <HeartIcon size={14} filled />
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
