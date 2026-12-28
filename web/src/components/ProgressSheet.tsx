import { useState } from "preact/hooks";
import { LocalBook, formatMinutes, todayEpochDay } from "../models/types";

interface ProgressSheetProps {
  book: LocalBook;
  onClose: () => void;
  onSave: (updated: LocalBook) => void;
}

export function ProgressSheet({ book, onClose, onSave }: ProgressSheetProps) {
  const isAudio = book.format === "AUDIOBOOK";
  const [pageVal, setPageVal] = useState(String(book.currentPage || 0));
  const [totalPagesVal, setTotalPagesVal] = useState(String(book.totalPages || 0));
  const [audioHours, setAudioHours] = useState(
    String(Math.floor((book.currentDurationMinutes || 0) / 60))
  );
  const [audioMins, setAudioMins] = useState(String((book.currentDurationMinutes || 0) % 60));
  const [note, setNote] = useState("");

  const parsedPage = Math.max(0, parseInt(pageVal || "0", 10) || 0);
  const parsedTotalPages = Math.max(0, parseInt(totalPagesVal || "0", 10) || 0);
  const parsedDuration =
    Math.max(0, parseInt(audioHours || "0", 10) || 0) * 60 +
    Math.max(0, Math.min(59, parseInt(audioMins || "0", 10) || 0));

  const pct = isAudio
    ? book.totalDurationMinutes > 0
      ? Math.min(100, Math.round((parsedDuration / book.totalDurationMinutes) * 100))
      : 0
    : parsedTotalPages > 0
      ? Math.min(100, Math.round((parsedPage / parsedTotalPages) * 100))
      : 0;

  const handleSubmit = (e: Event, markFinished = false) => {
    e.preventDefault();
    const now = Date.now();
    const cleanNote = note.trim();
    const finalTotalPages = isAudio ? book.totalPages : parsedTotalPages;
    const finalPage = isAudio
      ? book.currentPage
      : markFinished && finalTotalPages > 0
        ? finalTotalPages
        : parsedPage;
    const finalDuration = !isAudio
      ? book.currentDurationMinutes
      : markFinished && book.totalDurationMinutes > 0
        ? book.totalDurationMinutes
        : parsedDuration;

    const reachedEnd =
      markFinished ||
      (!isAudio && finalTotalPages > 0 && finalPage >= finalTotalPages) ||
      (isAudio && book.totalDurationMinutes > 0 && finalDuration >= book.totalDurationMinutes);

    const nextStatus = reachedEnd ? "READ" : "READING";
    const finalPct = reachedEnd ? 100 : pct;

    const newEntries = [...(book.history || [])];
    if (cleanNote) {
      newEntries.unshift({
        recordedAt: now,
        pageNumber: isAudio ? null : finalPage,
        durationMinutes: isAudio ? finalDuration : null,
        percentage: finalPct,
        note: cleanNote,
        entryType: "NOTE",
      });
    }
    newEntries.unshift({
      recordedAt: now + (cleanNote ? 1 : 0),
      pageNumber: isAudio ? null : finalPage,
      durationMinutes: isAudio ? finalDuration : null,
      percentage: finalPct,
      note: reachedEnd ? "Leitura concluída" : "",
      entryType: reachedEnd ? "FINISHED" : "PROGRESS",
    });

    onSave({
      ...book,
      totalPages: finalTotalPages,
      currentPage: finalPage,
      currentDurationMinutes: finalDuration,
      status: nextStatus,
      startedAt: book.startedAt || todayEpochDay(),
      finishedAt: reachedEnd ? book.finishedAt || todayEpochDay() : book.finishedAt,
      updatedAt: now,
      history: newEntries,
    });
  };

  return (
    <div
      class="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form class="sheet-card" onSubmit={(e) => handleSubmit(e, false)}>
        <div class="sheet-header">
          <div>
            <h3>Atualizar progresso</h3>
            <p class="settings-sub">{book.title}</p>
          </div>
          <button type="button" class="icon-circle-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        {!isAudio ? (
          <div class="form-grid">
            <div class="field">
              <label for="progPage">Página atual</label>
              <input
                id="progPage"
                type="number"
                inputMode="numeric"
                min={0}
                value={pageVal}
                onInput={(e) => setPageVal((e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="progTotal">Total de páginas</label>
              <input
                id="progTotal"
                type="number"
                inputMode="numeric"
                min={0}
                value={totalPagesVal}
                onInput={(e) => setTotalPagesVal((e.target as HTMLInputElement).value)}
              />
            </div>
          </div>
        ) : (
          <div class="form-grid">
            <div class="field">
              <label for="progAudioH">Horas ouvidas</label>
              <input
                id="progAudioH"
                type="number"
                inputMode="numeric"
                min={0}
                value={audioHours}
                onInput={(e) => setAudioHours((e.target as HTMLInputElement).value)}
              />
            </div>
            <div class="field">
              <label for="progAudioM">Minutos</label>
              <input
                id="progAudioM"
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                value={audioMins}
                onInput={(e) => setAudioMins((e.target as HTMLInputElement).value)}
              />
            </div>
            {book.totalDurationMinutes > 0 && (
              <div class="field full">
                <span class="settings-sub">
                  Duração total: {formatMinutes(book.totalDurationMinutes)}
                </span>
              </div>
            )}
          </div>
        )}

        <div>
          <div class="progress-meta-row" style={{ paddingTop: 0, marginBottom: "6px" }}>
            <span class="settings-sub">Progresso calculado</span>
            <span class="progress-pct">{pct}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div class="field">
          <label for="progNote">Nota ou citação (opcional)</label>
          <textarea
            id="progNote"
            rows={3}
            placeholder="Registre uma passagem marcante ou reflexão..."
            value={note}
            onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
          />
        </div>

        <div class="sheet-footer">
          <button
            type="button"
            class="btn btn-outline btn-sm"
            onClick={(e) => handleSubmit(e, true)}
          >
            Marcar concluído
          </button>
          <button type="submit" class="btn btn-primary">
            Salvar progresso
          </button>
        </div>
      </form>
    </div>
  );
}
