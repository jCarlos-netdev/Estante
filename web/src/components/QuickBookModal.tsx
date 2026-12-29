import { useRef, useState } from "preact/hooks";
import {
  BOOK_FORMAT_LABELS,
  BookFormat,
  LocalBook,
  READING_STATUS_LABELS,
  ReadingStatus,
  createEmptyBook,
  todayEpochDay,
} from "../models/types";
import { resizeCoverFileToDataUrl } from "../data/imageResizer";
import { BookCover } from "./BookCover";

interface QuickBookModalProps {
  initialBook?: LocalBook | null;
  onClose: () => void;
  onSave: (book: LocalBook) => void;
  onDelete?: (book: LocalBook) => void;
  onRequestConfirm?: (title: string, message: string, confirmLabel: string, danger: boolean, onConfirm: () => void) => void;
}

const FORMATS: BookFormat[] = ["PHYSICAL", "KINDLE", "MOBILE", "AUDIOBOOK"];
const STATUSES: ReadingStatus[] = ["READING", "WANT_TO_READ", "READ", "ABANDONED"];

export function QuickBookModal({
  initialBook,
  onClose,
  onSave,
  onDelete,
  onRequestConfirm,
}: QuickBookModalProps) {
  const isEditing = Boolean(initialBook);
  const [title, setTitle] = useState(initialBook?.title || "");
  const [authors, setAuthors] = useState(initialBook?.authors || "");
  const [format, setFormat] = useState<BookFormat>(initialBook?.format || "PHYSICAL");
  const [status, setStatus] = useState<ReadingStatus>(initialBook?.status || "READING");
  const [totalPages, setTotalPages] = useState(String(initialBook?.totalPages || ""));
  const [currentPage, setCurrentPage] = useState(String(initialBook?.currentPage || ""));
  const [totalDuration, setTotalDuration] = useState(
    String(initialBook?.totalDurationMinutes || "")
  );
  const [publisher, setPublisher] = useState(initialBook?.publisher || "");
  const [publishedYear, setPublishedYear] = useState(initialBook?.publishedYear || "");
  const [isbn, setIsbn] = useState(initialBook?.isbn || "");
  const [seriesName, setSeriesName] = useState(initialBook?.seriesName || "");
  const [seriesOrder, setSeriesOrder] = useState(
    initialBook?.seriesOrder ? String(initialBook.seriesOrder) : ""
  );
  const [coverUrl, setCoverUrl] = useState(initialBook?.coverUrl || "");
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const [ratingStr, setRatingStr] = useState(
    initialBook?.halfStarRating
      ? String(initialBook.halfStarRating)
      : initialBook?.rating
        ? String(initialBook.rating)
        : ""
  );
  const [tags, setTags] = useState(initialBook?.tags || "");
  const [lentTo, setLentTo] = useState(initialBook?.lentTo || "");
  const [isFavorite, setIsFavorite] = useState(Boolean(initialBook?.isFavorite));
  const [isOwned, setIsOwned] = useState(Boolean(initialBook?.isOwned));
  const [reviewComment, setReviewComment] = useState(initialBook?.reviewComment || "");

  const handleSubmit = (e: Event) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const now = Date.now();
    const parsedPages = Math.max(0, parseInt(totalPages || "0", 10) || 0);
    const parsedCurrent =
      status === "READ" && parsedPages > 0
        ? parsedPages
        : Math.max(0, parseInt(currentPage || "0", 10) || 0);
    const parsedDur = Math.max(0, parseInt(totalDuration || "0", 10) || 0);
    const parsedOrder = seriesOrder.trim() ? parseFloat(seriesOrder.replace(",", ".")) : null;
    const parsedRating = ratingStr.trim() ? parseFloat(ratingStr.replace(",", ".")) : null;
    const validHalfStar =
      parsedRating && Number.isFinite(parsedRating) && parsedRating > 0
        ? Math.max(0.5, Math.min(5, Math.round(parsedRating * 2) / 2))
        : null;

    const base = initialBook ? { ...initialBook } : createEmptyBook();
    const book: LocalBook = {
      ...base,
      title: cleanTitle,
      authors: authors.trim() || "Autor desconhecido",
      format,
      status,
      totalPages: parsedPages,
      currentPage: parsedCurrent,
      totalDurationMinutes: parsedDur,
      currentDurationMinutes:
        status === "READ" && parsedDur > 0 ? parsedDur : base.currentDurationMinutes,
      publisher: publisher.trim() || null,
      publishedYear: publishedYear.trim() || null,
      isbn: isbn.trim() || null,
      seriesName: seriesName.trim() || null,
      seriesOrder: parsedOrder && Number.isFinite(parsedOrder) ? parsedOrder : null,
      coverUrl: coverUrl.trim() || null,
      halfStarRating: validHalfStar,
      rating: validHalfStar ? Math.round(validHalfStar) : null,
      tags: tags.trim(),
      lentTo: lentTo.trim() || null,
      lentAt: lentTo.trim() ? base.lentAt || todayEpochDay() : null,
      isFavorite,
      isOwned,
      reviewComment: reviewComment.trim() || null,
      startedAt:
        status === "READING" || status === "READ"
          ? base.startedAt || todayEpochDay()
          : base.startedAt,
      finishedAt: status === "READ" ? base.finishedAt || todayEpochDay() : null,
      updatedAt: now,
    };

    onSave(book);
  };

  return (
    <div
      class="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form class="sheet-card" onSubmit={handleSubmit}>
        <div class="sheet-header">
          <h3>{isEditing ? "Editar obra" : "Adicionar obra"}</h3>
          <button type="button" class="icon-circle-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <div class="form-grid">
          <div class="field full">
            <label for="bkTitle">Título *</label>
            <input
              id="bkTitle"
              required
              placeholder="Ex.: O Mundo de Sofia"
              value={title}
              onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="field full">
            <label for="bkAuthor">Autor(es)</label>
            <input
              id="bkAuthor"
              placeholder="Ex.: Jostein Gaarder"
              value={authors}
              onInput={(e) => setAuthors((e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="field">
            <label for="bkFormat">Formato</label>
            <select
              id="bkFormat"
              value={format}
              onChange={(e) => setFormat((e.target as HTMLSelectElement).value as BookFormat)}
            >
              {FORMATS.map((f) => (
                <option key={f} value={f}>
                  {BOOK_FORMAT_LABELS[f]}
                </option>
              ))}
            </select>
          </div>

          <div class="field">
            <label for="bkStatus">Status</label>
            <select
              id="bkStatus"
              value={status}
              onChange={(e) => setStatus((e.target as HTMLSelectElement).value as ReadingStatus)}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {READING_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>

          {format !== "AUDIOBOOK" ? (
            <>
              <div class="field">
                <label for="bkPages">Total de páginas</label>
                <input
                  id="bkPages"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="320"
                  value={totalPages}
                  onInput={(e) => setTotalPages((e.target as HTMLInputElement).value)}
                />
              </div>
              <div class="field">
                <label for="bkCurrPage">Página atual</label>
                <input
                  id="bkCurrPage"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="0"
                  value={currentPage}
                  onInput={(e) => setCurrentPage((e.target as HTMLInputElement).value)}
                />
              </div>
            </>
          ) : (
            <div class="field full">
              <label for="bkDur">Duração total (minutos)</label>
              <input
                id="bkDur"
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="Ex.: 620"
                value={totalDuration}
                onInput={(e) => setTotalDuration((e.target as HTMLInputElement).value)}
              />
            </div>
          )}

          <div class="field">
            <label for="bkPublisher">Editora</label>
            <input
              id="bkPublisher"
              placeholder="Companhia das Letras"
              value={publisher}
              onInput={(e) => setPublisher((e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="field">
            <label for="bkYear">Ano</label>
            <input
              id="bkYear"
              placeholder="2024"
              value={publishedYear}
              onInput={(e) => setPublishedYear((e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="field">
            <label for="bkSeries">Série / Saga</label>
            <input
              id="bkSeries"
              placeholder="Ex.: Duna"
              value={seriesName}
              onInput={(e) => setSeriesName((e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="field">
            <label for="bkOrder">Volume #</label>
            <input
              id="bkOrder"
              type="number"
              step="0.5"
              placeholder="1"
              value={seriesOrder}
              onInput={(e) => setSeriesOrder((e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="field">
            <label for="bkIsbn">ISBN</label>
            <input
              id="bkIsbn"
              placeholder="978..."
              value={isbn}
              onInput={(e) => setIsbn((e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="field">
            <label for="bkRating">Nota (0,5 a 5)</label>
            <select
              id="bkRating"
              value={ratingStr}
              onChange={(e) => setRatingStr((e.target as HTMLSelectElement).value)}
            >
              <option value="">Sem nota</option>
              {["5", "4.5", "4", "3.5", "3", "2.5", "2", "1.5", "1", "0.5"].map((r) => (
                <option key={r} value={r}>
                  ★ {r.replace(".", ",")}
                </option>
              ))}
            </select>
          </div>

          <div class="field full">
            <label>Capa do livro (galeria ou URL)</label>
            <div class="cover-picker-row">
              <BookCover coverUrl={coverUrl || null} title={title || "Capa"} size="list" />
              <div class="cover-picker-controls">
                <div class="action-stack">
                  <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    disabled={coverBusy}
                    onClick={() => {
                      if (galleryInputRef.current) {
                        galleryInputRef.current.value = "";
                        galleryInputRef.current.click();
                      }
                    }}
                  >
                    {coverBusy ? "Processando..." : "Foto da galeria"}
                  </button>
                  {coverUrl && (
                    <button
                      type="button"
                      class="btn btn-outline btn-sm"
                      onClick={() => {
                        setCoverUrl("");
                        setCoverError(null);
                      }}
                    >
                      Remover
                    </button>
                  )}
                </div>
                <input
                  id="bkCover"
                  type="url"
                  placeholder="Ou cole a URL da capa (https://...)"
                  value={coverUrl.startsWith("data:") ? "" : coverUrl}
                  onInput={(e) => {
                    setCoverUrl((e.target as HTMLInputElement).value);
                    setCoverError(null);
                  }}
                />
                {coverUrl.startsWith("data:") && (
                  <span class="settings-sub">Foto local otimizada salva offline ✓</span>
                )}
                {coverError && (
                  <span class="settings-sub" style={{ color: "var(--danger)" }}>
                    {coverError}
                  </span>
                )}
              </div>
            </div>
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              style={{ display: "none" }}
              onChange={async (e) => {
                const file = (e.target as HTMLInputElement).files?.[0];
                if (!file) return;
                setCoverBusy(true);
                setCoverError(null);
                try {
                  const resized = await resizeCoverFileToDataUrl(file);
                  setCoverUrl(resized);
                } catch (err) {
                  setCoverError(
                    err instanceof Error ? err.message : "Erro ao processar imagem da capa."
                  );
                } finally {
                  setCoverBusy(false);
                }
              }}
            />
          </div>

          <div class="field">
            <label for="bkTags">Tags (separadas por vírgula)</label>
            <input
              id="bkTags"
              placeholder="filosofia, clássico"
              value={tags}
              onInput={(e) => setTags((e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="field">
            <label for="bkLent">Emprestado para</label>
            <input
              id="bkLent"
              placeholder="Nome (opcional)"
              value={lentTo}
              onInput={(e) => setLentTo((e.target as HTMLInputElement).value)}
            />
          </div>

          <div class="field full">
            <div class="toggle-row">
              <label class="check-pill">
                <input
                  type="checkbox"
                  checked={isFavorite}
                  onChange={(e) => setIsFavorite((e.target as HTMLInputElement).checked)}
                />
                <span>Favorito</span>
              </label>
              <label class="check-pill">
                <input
                  type="checkbox"
                  checked={isOwned}
                  onChange={(e) => setIsOwned((e.target as HTMLInputElement).checked)}
                />
                <span>Tenho na estante</span>
              </label>
            </div>
          </div>

          <div class="field full">
            <label for="bkReview">Resenha / Anotações</label>
            <textarea
              id="bkReview"
              rows={3}
              placeholder="Suas impressões sobre o livro..."
              value={reviewComment}
              onInput={(e) => setReviewComment((e.target as HTMLTextAreaElement).value)}
            />
          </div>
        </div>

        <div class="sheet-footer">
          {isEditing && onDelete && initialBook ? (
            <button
              type="button"
              class="btn btn-danger btn-sm"
              onClick={() => {
                if (onRequestConfirm) {
                  onRequestConfirm(
                    "Excluir obra",
                    `Tem certeza que deseja excluir "${initialBook.title}" da sua estante?`,
                    "Excluir",
                    true,
                    () => onDelete(initialBook)
                  );
                } else {
                  onDelete(initialBook);
                }
              }}
            >
              Excluir
            </button>
          ) : (
            <span />
          )}
          <button type="submit" class="btn btn-primary">
            {isEditing ? "Salvar alterações" : "Adicionar à estante"}
          </button>
        </div>
      </form>
    </div>
  );
}
