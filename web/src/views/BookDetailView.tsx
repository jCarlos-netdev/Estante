import { useState } from "preact/hooks";
import {
  BOOK_FORMAT_LABELS,
  BackupHistoryEntry,
  BookFormat,
  HISTORY_ENTRY_LABELS,
  LocalBook,
  READING_STATUS_LABELS,
  ReadingStatus,
  epochDayToInputDate,
  formatEpochDayPtBr,
  formatMinutes,
  getBookProgressPercent,
  getBookProgressSummary,
  getEffectiveRating,
  inputDateToEpochDay,
  todayEpochDay,
} from "../models/types";
import { BookCover } from "../components/BookCover";
import {
  BackIcon,
  BanIcon,
  BookOpenIcon,
  DownloadIcon,
  EditIcon,
  HeadphonesIcon,
  HeartIcon,
  PhoneIcon,
  RepeatIcon,
  ShareIcon,
  StarIcon,
  TabletIcon,
  TrashIcon,
  UsersIcon,
} from "../components/Icons";

interface BookDetailViewProps {
  book: LocalBook;
  allBooks: LocalBook[];
  onBack: () => void;
  onUpdateBook: (updated: LocalBook, toastMsg?: string) => void;
  onEditFull: (book: LocalBook) => void;
  onOpenProgress: (book: LocalBook) => void;
  onExportMarkdown: (book: LocalBook) => void;
  onOpenCharacterMap: (book: LocalBook) => void;
  onOpenSharePost: (book: LocalBook) => void;
  onDelete: (book: LocalBook) => void;
  onRequestConfirm: (
    title: string,
    message: string,
    confirmLabel: string,
    danger: boolean,
    onConfirm: () => void
  ) => void;
}

function formatDatePtBr(ts?: number | null): string {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR");
}

function FormatIcon({ format }: { format: BookFormat }) {
  if (format === "KINDLE") return <TabletIcon size={14} />;
  if (format === "MOBILE") return <PhoneIcon size={14} />;
  if (format === "AUDIOBOOK") return <HeadphonesIcon size={14} />;
  return <BookOpenIcon size={14} />;
}

export function BookDetailView({
  book,
  allBooks,
  onBack,
  onUpdateBook,
  onEditFull,
  onOpenProgress,
  onExportMarkdown,
  onOpenCharacterMap,
  onOpenSharePost,
  onDelete,
  onRequestConfirm,
}: BookDetailViewProps) {
  const [recordsTab, setRecordsTab] = useState<"history" | "notes">("history");
  const [showNewNoteBox, setShowNewNoteBox] = useState(false);
  const [newNoteText, setNewNoteText] = useState("");
  const [editingReview, setEditingReview] = useState(false);
  const [reviewDraft, setReviewDraft] = useState(book.reviewComment || "");
  const [ratingDraft, setRatingDraft] = useState<number>(getEffectiveRating(book) || 0);
  const [editingTotal, setEditingTotal] = useState(false);
  const [totalDraft, setTotalDraft] = useState(
    String(book.format === "AUDIOBOOK" ? book.totalDurationMinutes : book.totalPages)
  );
  const [newTagText, setNewTagText] = useState("");

  const pct = getBookProgressPercent(book);
  const effectiveRating = getEffectiveRating(book);
  const isAudio = book.format === "AUDIOBOOK";

  const sortedHistory = [...(book.history || [])].sort((a, b) => b.recordedAt - a.recordedAt);
  const progressEntries = sortedHistory.filter((h) => h.entryType !== "NOTE");
  const noteEntries = sortedHistory.filter(
    (h) => h.entryType === "NOTE" && h.note.trim().length > 0
  );

  const seriesBooks = book.seriesName
    ? allBooks.filter(
        (b) =>
          b.seriesName &&
          b.seriesName.trim().toLowerCase() === book.seriesName!.trim().toLowerCase()
      )
    : [];
  const seriesReadCount = seriesBooks.filter((b) => b.status === "READ").length;

  const tagList = (book.tags || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  const handleStatusChange = (nextStatus: ReadingStatus) => {
    if (nextStatus === book.status) return;
    const now = Date.now();
    const updated: LocalBook = {
      ...book,
      status: nextStatus,
      startedAt:
        nextStatus === "READING" || nextStatus === "READ"
          ? book.startedAt || todayEpochDay()
          : book.startedAt,
      finishedAt: nextStatus === "READ" ? book.finishedAt || todayEpochDay() : null,
      currentPage: nextStatus === "READ" && book.totalPages > 0 ? book.totalPages : book.currentPage,
      currentDurationMinutes:
        nextStatus === "READ" && book.totalDurationMinutes > 0
          ? book.totalDurationMinutes
          : book.currentDurationMinutes,
      updatedAt: now,
      history: [
        {
          recordedAt: now,
          pageNumber: isAudio ? null : book.currentPage,
          durationMinutes: isAudio ? book.currentDurationMinutes : null,
          percentage: nextStatus === "READ" ? 100 : pct,
          note: `Status alterado para ${READING_STATUS_LABELS[nextStatus]}`,
          entryType: nextStatus === "READ" ? "FINISHED" : "STATUS_CHANGE",
        },
        ...(book.history || []),
      ],
    };
    onUpdateBook(updated, `Status: ${READING_STATUS_LABELS[nextStatus]}`);
  };

  const handleSaveNewNote = (e: Event) => {
    e.preventDefault();
    const clean = newNoteText.trim();
    if (!clean) return;
    const now = Date.now();
    const entry: BackupHistoryEntry = {
      recordedAt: now,
      pageNumber: isAudio ? null : book.currentPage,
      durationMinutes: isAudio ? book.currentDurationMinutes : null,
      percentage: pct,
      note: clean,
      entryType: "NOTE",
    };
    onUpdateBook(
      {
        ...book,
        updatedAt: now,
        history: [entry, ...(book.history || [])],
      },
      "Nota salva!"
    );
    setNewNoteText("");
    setShowNewNoteBox(false);
    setRecordsTab("notes");
  };

  const handleDeleteHistoryItem = (entry: BackupHistoryEntry) => {
    const nextHistory = (book.history || []).filter(
      (h) => !(h.recordedAt === entry.recordedAt && h.note === entry.note && h.entryType === entry.entryType)
    );
    onUpdateBook({ ...book, updatedAt: Date.now(), history: nextHistory }, "Registro removido.");
  };

  const handleSaveReview = () => {
    const validRating = ratingDraft > 0 ? Math.round(ratingDraft * 2) / 2 : null;
    onUpdateBook(
      {
        ...book,
        halfStarRating: validRating,
        rating: validRating ? Math.round(validRating) : null,
        reviewComment: reviewDraft.trim() || null,
        updatedAt: Date.now(),
      },
      "Avaliação atualizada!"
    );
    setEditingReview(false);
  };

  const handleSaveTotal = () => {
    const val = Math.max(0, parseInt(totalDraft || "0", 10) || 0);
    onUpdateBook(
      {
        ...book,
        totalPages: isAudio ? book.totalPages : val,
        totalDurationMinutes: isAudio ? val : book.totalDurationMinutes,
        updatedAt: Date.now(),
      },
      isAudio ? "Duração total atualizada!" : "Total de páginas atualizado!"
    );
    setEditingTotal(false);
  };

  const handleAddTag = (e: Event) => {
    e.preventDefault();
    const clean = newTagText.trim();
    if (!clean) return;
    if (tagList.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setNewTagText("");
      return;
    }
    const next = [...tagList, clean].join(", ");
    onUpdateBook({ ...book, tags: next, updatedAt: Date.now() }, `Tag "${clean}" adicionada.`);
    setNewTagText("");
  };

  const handleRemoveTag = (tag: string) => {
    const next = tagList.filter((t) => t !== tag).join(", ");
    onUpdateBook({ ...book, tags: next, updatedAt: Date.now() });
  };

  const handleStartReread = () => {
    onRequestConfirm(
      "Iniciar releitura",
      "Seu histórico anterior e suas notas serão preservados e o progresso voltará para o início.",
      "Iniciar releitura",
      false,
      () => {
        const now = Date.now();
        onUpdateBook(
          {
            ...book,
            status: "READING",
            currentPage: 0,
            currentDurationMinutes: 0,
            rereadCount: (book.rereadCount || 0) + 1,
            startedAt: todayEpochDay(),
            finishedAt: null,
            updatedAt: now,
            history: [
              {
                recordedAt: now,
                pageNumber: isAudio ? null : 0,
                durationMinutes: isAudio ? 0 : null,
                percentage: 0,
                note: `Releitura #${(book.rereadCount || 0) + 1} iniciada`,
                entryType: "STARTED",
              },
              ...(book.history || []),
            ],
          },
          `Releitura #${(book.rereadCount || 0) + 1} iniciada!`
        );
      }
    );
  };

  const metaParts = [
    book.publisher,
    book.publishedYear,
    !isAudio && book.totalPages > 0 ? `${book.totalPages} páginas` : null,
    isAudio && book.totalDurationMinutes > 0 ? formatMinutes(book.totalDurationMinutes) : null,
  ].filter(Boolean);

  return (
    <div class="subscreen-wrap">
      <header class="subscreen-topbar">
        <button type="button" class="icon-circle-btn" onClick={onBack} aria-label="Voltar">
          <BackIcon />
        </button>
        <h1 class="subscreen-title">Detalhes da edição</h1>
        <div class="subscreen-actions">
          <button
            type="button"
            class={`icon-ghost-btn${book.isFavorite ? " active" : ""}`}
            aria-label={book.isFavorite ? "Remover favorito" : "Favoritar"}
            onClick={() =>
              onUpdateBook(
                { ...book, isFavorite: !book.isFavorite, updatedAt: Date.now() },
                book.isFavorite ? "Removido dos favoritos" : "Adicionado aos favoritos"
              )
            }
          >
            <HeartIcon size={20} filled={book.isFavorite} />
          </button>
          <button
            type="button"
            class="icon-ghost-btn"
            aria-label="Compartilhar post"
            title="Compartilhar Post PNG"
            onClick={() => onOpenSharePost(book)}
          >
            <ShareIcon size={19} />
          </button>
          <button
            type="button"
            class="icon-ghost-btn"
            aria-label="Editar obra"
            onClick={() => onEditFull(book)}
          >
            <EditIcon size={19} />
          </button>
          <button
            type="button"
            class="icon-ghost-btn"
            aria-label="Excluir obra"
            onClick={() =>
              onRequestConfirm(
                "Excluir obra",
                `Tem certeza que deseja excluir "${book.title}" da sua estante?`,
                "Excluir",
                true,
                () => onDelete(book)
              )
            }
          >
            <TrashIcon size={19} />
          </button>
        </div>
      </header>

      <div class="main-content">
        {/* Book Hero matching detalhes.png */}
        <section class="detail-hero">
          <BookCover coverUrl={book.coverUrl} title={book.title} size="hero" />
          <div class="detail-hero-info">
            <h2 class="detail-title">{book.title}</h2>
            <p class="detail-author">{book.authors}</p>
            {metaParts.length > 0 && <p class="detail-meta">{metaParts.join(" · ")}</p>}
            {book.isbn && <p class="detail-meta">ISBN {book.isbn}</p>}
            {book.seriesName && (
              <p class="detail-series-pill">
                {book.seriesName}
                {book.seriesOrder ? ` · #${book.seriesOrder}` : ""}
                {seriesBooks.length > 1
                  ? ` (${seriesReadCount} de ${seriesBooks.length} lidos)`
                  : ""}
              </p>
            )}

            <div class="format-chip-grid">
              {(["PHYSICAL", "KINDLE", "MOBILE", "AUDIOBOOK"] as BookFormat[]).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  class={`format-chip${book.format === fmt ? " active" : ""}`}
                  onClick={() => {
                    if (book.format !== fmt) {
                      onUpdateBook(
                        { ...book, format: fmt, updatedAt: Date.now() },
                        `Formato: ${BOOK_FORMAT_LABELS[fmt]}`
                      );
                    }
                  }}
                >
                  <FormatIcon format={fmt} />
                  <span>{BOOK_FORMAT_LABELS[fmt]}</span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Status e datas exatas */}
        <section class="settings-card">
          <div class="section-header">
            <h3>Status e datas exatas</h3>
            <span class="mini-pill status-reading">{READING_STATUS_LABELS[book.status]}</span>
          </div>

          <div class="segmented-row">
            {(
              [
                ["WANT_TO_READ", "Quero ler"],
                ["READING", "Lendo"],
                ["READ", "Lido"],
              ] as [ReadingStatus, string][]
            ).map(([st, label]) => (
              <button
                key={st}
                type="button"
                class={book.status === st ? "active" : ""}
                onClick={() => handleStatusChange(st)}
              >
                {label}
              </button>
            ))}
          </div>

          <div class="detail-inline-end">
            {book.status === "READ" && (
              <button type="button" class="text-action-btn" onClick={handleStartReread}>
                <RepeatIcon size={14} />
                <span>
                  Iniciar releitura{book.rereadCount > 0 ? ` (${book.rereadCount}x)` : ""}
                </span>
              </button>
            )}
            <button
              type="button"
              class={`text-action-btn${book.status === "ABANDONED" ? " active" : ""}`}
              onClick={() => handleStatusChange("ABANDONED")}
            >
              <BanIcon size={14} />
              <span>Abandonar</span>
            </button>
          </div>

          <div class="date-card-grid">
            <label class="date-field-box">
              <span>Início</span>
              <input
                type="date"
                value={epochDayToInputDate(book.startedAt)}
                onChange={(e) =>
                  onUpdateBook({
                    ...book,
                    startedAt: inputDateToEpochDay((e.target as HTMLInputElement).value),
                    updatedAt: Date.now(),
                  })
                }
              />
              <small>{formatEpochDayPtBr(book.startedAt, "Definir data")}</small>
            </label>
            <label class="date-field-box">
              <span>Conclusão</span>
              <input
                type="date"
                value={epochDayToInputDate(book.finishedAt)}
                onChange={(e) =>
                  onUpdateBook({
                    ...book,
                    finishedAt: inputDateToEpochDay((e.target as HTMLInputElement).value),
                    updatedAt: Date.now(),
                  })
                }
              />
              <small>{formatEpochDayPtBr(book.finishedAt, "Definir data")}</small>
            </label>
          </div>
        </section>

        {/* Progresso da leitura */}
        <section class="settings-card">
          <div class="section-header">
            <h3>Progresso da leitura</h3>
            <button
              type="button"
              class="accent-link-btn"
              onClick={() => {
                setTotalDraft(String(isAudio ? book.totalDurationMinutes : book.totalPages));
                setEditingTotal((v) => !v);
              }}
            >
              {isAudio ? "Editar duração" : "Editar páginas"}
            </button>
          </div>

          {editingTotal && (
            <div class="inline-edit-row">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                value={totalDraft}
                placeholder={isAudio ? "Minutos totais" : "Total de páginas"}
                onInput={(e) => setTotalDraft((e.target as HTMLInputElement).value)}
              />
              <button type="button" class="btn btn-primary btn-sm" onClick={handleSaveTotal}>
                Salvar
              </button>
            </div>
          )}

          <div class="editorial-progress-bar">
            <div class="editorial-progress-fill" style={{ width: `${pct}%` }} />
            <span class="editorial-progress-dot" style={{ left: `calc(${pct}% - 5px)` }} />
            <span class="editorial-progress-end-dot" />
          </div>

          <div class="progress-meta-row" style={{ paddingTop: 0 }}>
            <span class="settings-sub">{getBookProgressSummary(book)}</span>
            <span class="progress-pct">{pct}%</span>
          </div>

          <div class="hero-actions">
            <button type="button" class="btn btn-primary" onClick={() => onOpenProgress(book)}>
              + Progresso
            </button>
            <button
              type="button"
              class="btn btn-secondary"
              onClick={() => setShowNewNoteBox((v) => !v)}
            >
              + Nova nota
            </button>
          </div>

          {showNewNoteBox && (
            <form class="inline-note-form" onSubmit={handleSaveNewNote}>
              <textarea
                rows={3}
                placeholder="Escreva uma citação ou reflexão sobre este trecho..."
                value={newNoteText}
                onInput={(e) => setNewNoteText((e.target as HTMLTextAreaElement).value)}
                autoFocus
              />
              <div class="detail-inline-end">
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  onClick={() => setShowNewNoteBox(false)}
                >
                  Cancelar
                </button>
                <button type="submit" class="btn btn-primary btn-sm">
                  Salvar nota
                </button>
              </div>
            </form>
          )}
        </section>

        {/* Comentário sobre o livro */}
        <section class="settings-card">
          <div class="section-header">
            <h3>Comentário sobre o livro</h3>
            <button
              type="button"
              class="accent-link-btn"
              onClick={() => {
                setReviewDraft(book.reviewComment || "");
                setRatingDraft(effectiveRating || 0);
                setEditingReview((v) => !v);
              }}
            >
              {editingReview ? "Cancelar" : "Editar"}
            </button>
          </div>

          {!editingReview ? (
            <div class="review-display-box">
              <div class="stars-row">
                {[1, 2, 3, 4, 5].map((star) => (
                  <span
                    key={star}
                    class={`star-glyph${(effectiveRating || 0) >= star - 0.25 ? " filled" : ""}`}
                  >
                    <StarIcon size={17} filled={(effectiveRating || 0) >= star - 0.25} />
                  </span>
                ))}
                {effectiveRating && (
                  <strong class="rating-num">
                    {effectiveRating.toFixed(1).replace(".", ",")}
                  </strong>
                )}
              </div>
              <p class="settings-sub" style={{ whiteSpace: "pre-wrap" }}>
                {book.reviewComment?.trim() ||
                  "Toque em Editar para registrar sua avaliação e comentário geral sobre este livro."}
              </p>
            </div>
          ) : (
            <div class="inline-note-form">
              <div class="field">
                <label for="detailRatingSel">Avaliação (meias estrelas)</label>
                <select
                  id="detailRatingSel"
                  value={String(ratingDraft || "")}
                  onChange={(e) =>
                    setRatingDraft(parseFloat((e.target as HTMLSelectElement).value) || 0)
                  }
                >
                  <option value="">Sem nota</option>
                  {[5, 4.5, 4, 3.5, 3, 2.5, 2, 1.5, 1, 0.5].map((r) => (
                    <option key={r} value={String(r)}>
                      ★ {r.toFixed(1).replace(".", ",")}
                    </option>
                  ))}
                </select>
              </div>
              <textarea
                rows={4}
                placeholder="Escreva sua resenha ou opinião geral..."
                value={reviewDraft}
                onInput={(e) => setReviewDraft((e.target as HTMLTextAreaElement).value)}
              />
              <div class="detail-inline-end">
                <button type="button" class="btn btn-primary btn-sm" onClick={handleSaveReview}>
                  Salvar comentário
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Mapa de personagens — abre editor interativo touch */}
        <section
          class="settings-card clickable-card"
          onClick={() => onOpenCharacterMap(book)}
        >
          <div class="section-header">
            <div class="card-title-row">
              <span class="card-title-icon">
                <UsersIcon />
              </span>
              <div>
                <h3>Mapa de personagens</h3>
                <p class="settings-sub">
                  {(book.characters || []).length > 0
                    ? `${book.characters.length} personagens · ${(book.characterRelations || []).length} relações`
                    : "Toque para montar a árvore de personagens"}
                </p>
              </div>
            </div>
            <span class="accent-link-btn">Abrir →</span>
          </div>
          {(book.characters || []).length > 0 && (
            <div class="tag-wrap">
              {book.characters.slice(0, 8).map((c) => (
                <span key={c.name} class="mini-pill">
                  {c.name}
                </span>
              ))}
              {book.characters.length > 8 && (
                <span class="mini-pill">+{book.characters.length - 8}</span>
              )}
            </div>
          )}
        </section>

        {/* Tags, Posse e Empréstimo */}
        <section class="settings-card">
          <h3>Tags, posse e empréstimo</h3>
          <div class="toggle-row">
            <label class="check-pill">
              <input
                type="checkbox"
                checked={book.isOwned}
                onChange={(e) =>
                  onUpdateBook({
                    ...book,
                    isOwned: (e.target as HTMLInputElement).checked,
                    updatedAt: Date.now(),
                  })
                }
              />
              <span>Tenho na estante</span>
            </label>
            {book.lentTo && (
              <button
                type="button"
                class="btn btn-outline btn-sm"
                onClick={() =>
                  onUpdateBook(
                    { ...book, lentTo: null, lentAt: null, updatedAt: Date.now() },
                    "Devolução registrada!"
                  )
                }
              >
                Devolver ({book.lentTo})
              </button>
            )}
          </div>

          {tagList.length > 0 && (
            <div class="tag-wrap">
              {tagList.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  class="tag-removable"
                  onClick={() => handleRemoveTag(tag)}
                  title="Toque para remover tag"
                >
                  #{tag} ✕
                </button>
              ))}
            </div>
          )}

          <form class="inline-edit-row" onSubmit={handleAddTag}>
            <input
              placeholder="Adicionar tag (ex.: filosofia)"
              value={newTagText}
              onInput={(e) => setNewTagText((e.target as HTMLInputElement).value)}
            />
            <button type="submit" class="btn btn-secondary btn-sm">
              + Tag
            </button>
          </form>
        </section>

        {/* Histórico e Notas + Exportar .md */}
        <section class="settings-card">
          <div class="section-header">
            <h3>Registros</h3>
            <button
              type="button"
              class="accent-link-btn"
              onClick={() => onExportMarkdown(book)}
            >
              <DownloadIcon size={14} />
              <span>Exportar .md</span>
            </button>
          </div>

          <div class="segmented-row" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <button
              type="button"
              class={recordsTab === "history" ? "active" : ""}
              onClick={() => setRecordsTab("history")}
            >
              Histórico ({progressEntries.length})
            </button>
            <button
              type="button"
              class={recordsTab === "notes" ? "active" : ""}
              onClick={() => setRecordsTab("notes")}
            >
              Notas ({noteEntries.length})
            </button>
          </div>

          {recordsTab === "history" ? (
            progressEntries.length === 0 ? (
              <p class="settings-sub">Nenhum registro de progresso ainda.</p>
            ) : (
              <div class="records-list">
                {progressEntries.map((entry, idx) => {
                  const prev = progressEntries[idx + 1];
                  const deltaPages =
                    !isAudio &&
                    typeof entry.pageNumber === "number" &&
                    typeof prev?.pageNumber === "number" &&
                    entry.pageNumber > prev.pageNumber
                      ? entry.pageNumber - prev.pageNumber
                      : null;
                  return (
                    <div key={`${entry.recordedAt}-${idx}`} class="record-item">
                      <div class="record-item-top">
                        <strong>
                          {HISTORY_ENTRY_LABELS[entry.entryType]}
                          {!isAudio && typeof entry.pageNumber === "number"
                            ? ` · Pág. ${entry.pageNumber}`
                            : ""}
                          {isAudio && typeof entry.durationMinutes === "number"
                            ? ` · ${formatMinutes(entry.durationMinutes)}`
                            : ""}
                          {deltaPages ? ` (+${deltaPages})` : ""}
                        </strong>
                        <span class="settings-sub">{formatDatePtBr(entry.recordedAt)}</span>
                      </div>
                      {entry.note && <p class="settings-sub">{entry.note}</p>}
                    </div>
                  );
                })}
              </div>
            )
          ) : noteEntries.length === 0 ? (
            <p class="settings-sub">Nenhuma nota registrada ainda. Toque em "+ Nova nota".</p>
          ) : (
            <div class="records-list">
              {noteEntries.map((entry, idx) => (
                <div key={`${entry.recordedAt}-${idx}`} class="record-item note-card">
                  <div class="record-item-top">
                    <span class="settings-sub">
                      {formatDatePtBr(entry.recordedAt)}
                      {!isAudio && entry.pageNumber ? ` · Pág. ${entry.pageNumber}` : ""}
                      {typeof entry.percentage === "number"
                        ? ` · ${Math.round(entry.percentage)}%`
                        : ""}
                    </span>
                    <button
                      type="button"
                      class="icon-ghost-btn"
                      aria-label="Excluir nota"
                      onClick={() => handleDeleteHistoryItem(entry)}
                    >
                      <TrashIcon size={14} />
                    </button>
                  </div>
                  <p style={{ whiteSpace: "pre-wrap" }}>{entry.note}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
