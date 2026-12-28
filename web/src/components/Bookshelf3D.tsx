import { LocalBook, getBookProgressPercent } from "../models/types";
import { BookCover } from "./BookCover";

interface Bookshelf3DProps {
  books: LocalBook[];
  onOpenBook: (book: LocalBook) => void;
}

export function Bookshelf3D({ books, onOpenBook }: Bookshelf3DProps) {
  const rows: LocalBook[][] = [];
  for (let i = 0; i < books.length; i += 3) {
    rows.push(books.slice(i, i + 3));
  }

  return (
    <div class="bookshelf-3d-list">
      {rows.map((row, idx) => (
        <div key={idx} class="bookshelf-row">
          <div class="bookshelf-alcove">
            <div class="bookshelf-items">
              {row.map((book) => (
                <button
                  key={book.id}
                  type="button"
                  class="bookshelf-book-stand"
                  onClick={() => onOpenBook(book)}
                  title={book.title}
                >
                  <div class="book-3d-shell">
                    <div class="book-3d-spine" />
                    <BookCover coverUrl={book.coverUrl} title={book.title} size="grid" />
                    {book.status === "READ" && <span class="book-3d-read-dot" title="Lido" />}
                  </div>
                </button>
              ))}
              {Array.from({ length: Math.max(0, 3 - row.length) }).map((_, i) => (
                <div key={`empty-${i}`} class="bookshelf-spacer" />
              ))}
            </div>
            <div class="wooden-plank">
              <div class="wooden-plank-top" />
              <div class="wooden-plank-lip" />
              <div class="wooden-plank-shadow" />
            </div>
          </div>

          <div class="bookshelf-captions">
            {row.map((book) => {
              const pct = getBookProgressPercent(book);
              return (
                <button
                  key={`cap-${book.id}`}
                  type="button"
                  class="bookshelf-caption"
                  onClick={() => onOpenBook(book)}
                >
                  <span class="bookshelf-caption-title">{book.title}</span>
                  <span class="bookshelf-caption-pct">
                    {pct}% {book.format === "AUDIOBOOK" ? "ouvido" : "lido"}
                  </span>
                </button>
              );
            })}
            {Array.from({ length: Math.max(0, 3 - row.length) }).map((_, i) => (
              <div key={`cap-empty-${i}`} class="bookshelf-spacer" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
