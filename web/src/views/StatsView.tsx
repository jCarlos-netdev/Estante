import { useMemo } from "preact/hooks";
import { LocalBook, formatMinutes } from "../models/types";
import { calculateReadingStats } from "../data/statsCalculator";
import { EditIcon, ShareIcon } from "../components/Icons";

interface StatsViewProps {
  books: LocalBook[];
  annualGoal: number;
  selectedYear: number;
  onChangeYear: (year: number) => void;
  onEditGoal: () => void;
  onOpenWrapped: () => void;
  onOpenBook: (book: LocalBook) => void;
}

const MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

export function StatsView({
  books,
  annualGoal,
  selectedYear,
  onChangeYear,
  onEditGoal,
  onOpenWrapped,
  onOpenBook,
}: StatsViewProps) {
  const today = new Date();
  const currentYear = today.getFullYear();
  const currentMonth = today.getMonth();

  const stats = useMemo(
    () => calculateReadingStats(books, selectedYear, today),
    [books, selectedYear]
  );

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear]);
    for (const b of books) {
      if (b.finishedAt && b.finishedAt > 0) {
        const d = new Date(
          (b.finishedAt > 100_000 ? Math.floor(b.finishedAt / 86_400_000) : b.finishedAt) *
            86_400_000
        );
        years.add(d.getUTCFullYear());
      }
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [books, currentYear]);

  const goalPct = Math.min(100, Math.round((stats.booksReadThisYear / Math.max(1, annualGoal)) * 100));
  const remaining = Math.max(0, annualGoal - stats.booksReadThisYear);
  const maxMonthly = Math.max(1, ...stats.monthlyBooksFinished);

  const recentActivity = useMemo(
    () =>
      [...books]
        .filter((b) => b.status === "READ" || b.status === "READING")
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
        .slice(0, 5),
    [books]
  );

  return (
    <div class="main-content">
      {/* Year Picker + Retrospectiva Button */}
      <div class="controls-row">
        <select
          class="compact-select"
          aria-label="Selecionar ano das estatísticas"
          value={String(selectedYear)}
          onChange={(e) => onChangeYear(Number((e.target as HTMLSelectElement).value))}
        >
          {availableYears.map((y) => (
            <option key={y} value={String(y)}>
              Ano {y}
            </option>
          ))}
        </select>

        <button type="button" class="btn btn-primary btn-sm" onClick={onOpenWrapped}>
          <ShareIcon size={15} />
          <span>Retrospectiva {selectedYear}</span>
        </button>
      </div>

      {/* Meta anual de leitura (matching historico.png) */}
      <section class="settings-card">
        <div class="section-header">
          <div>
            <h3>Meta anual de leitura</h3>
            <p class="detail-title" style={{ marginTop: "4px" }}>
              {stats.booksReadThisYear} de {annualGoal} livros
            </p>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" onClick={onEditGoal}>
            <EditIcon size={14} />
            <span>Editar</span>
          </button>
        </div>

        <div class="editorial-progress-bar">
          <div
            class="editorial-progress-fill"
            style={{ width: `${goalPct}%`, background: "var(--teal)" }}
          />
          <span class="editorial-progress-end-dot" style={{ background: "var(--teal)" }} />
        </div>

        <p class="settings-sub">
          {goalPct}% concluído ·{" "}
          {remaining === 0
            ? `Meta de ${selectedYear} atingida!`
            : `Faltam ${remaining} ${remaining === 1 ? "livro" : "livros"} para a meta de ${selectedYear}`}
        </p>
      </section>

      {/* 2x2 Metrics Grid */}
      <div class="stats-grid-2">
        <div class="settings-card">
          <span class="settings-sub">Livros no ano</span>
          <strong class="stat-big-num">{stats.booksReadThisYear}</strong>
        </div>
        <div class="settings-card">
          <span class="settings-sub">Páginas lidas</span>
          <strong class="stat-big-num">
            {stats.totalPagesReadThisYear.toLocaleString("pt-BR")}
          </strong>
        </div>
        <div class="settings-card">
          <span class="settings-sub">Horas de audiobook</span>
          <strong class="stat-big-num">{formatMinutes(stats.totalAudioMinutesThisYear)}</strong>
        </div>
        <div class="settings-card">
          <span class="settings-sub">Total no acervo</span>
          <strong class="stat-big-num">{stats.totalBooks}</strong>
        </div>
      </div>

      {/* Leituras por mês (J–D bar chart matching historico.png) */}
      <section class="settings-card">
        <div class="section-header">
          <h3>Leituras por mês</h3>
          <span class="section-meta">{selectedYear}</span>
        </div>

        <div class="monthly-chart" role="img" aria-label={`Gráfico mensal de leituras em ${selectedYear}`}>
          {MONTH_LETTERS.map((letter, idx) => {
            const count = stats.monthlyBooksFinished[idx] || 0;
            const heightPct = count > 0 ? Math.max(18, Math.round((count / maxMonthly) * 100)) : 8;
            const isCurrent = selectedYear === currentYear && idx === currentMonth;
            return (
              <div key={idx} class="monthly-col">
                <span class={`monthly-val${count > 0 ? " visible" : ""}`}>
                  {count > 0 ? count : ""}
                </span>
                <div class="monthly-bar-track">
                  <div
                    class={`monthly-bar${count > 0 ? " filled" : ""}${isCurrent ? " current" : ""}`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span class={`monthly-lbl${isCurrent ? " current" : ""}`}>{letter}</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Ritmo e destaques (matching historico.png) */}
      <section class="settings-card">
        <h3>Ritmo e destaques ({selectedYear})</h3>
        <div class="stats-grid-2">
          <div class="mini-stat-box">
            <span class="settings-sub">Páginas/dia</span>
            <strong>{stats.averagePagesPerDay.toFixed(1).replace(".", ",")}</strong>
          </div>
          <div class="mini-stat-box">
            <span class="settings-sub">Livros/mês</span>
            <strong>{stats.averageBooksPerMonth.toFixed(1).replace(".", ",")}</strong>
          </div>
          <div class="mini-stat-box">
            <span class="settings-sub">Sequência (streak)</span>
            <strong style={{ color: "var(--teal)" }}>
              {stats.currentStreakDays} {stats.currentStreakDays === 1 ? "dia" : "dias"}
            </strong>
          </div>
          <div class="mini-stat-box">
            <span class="settings-sub">Nota média</span>
            <strong style={{ color: "var(--primary)" }}>
              {stats.averageRatingThisYear
                ? `${stats.averageRatingThisYear.toFixed(1).replace(".", ",")} ★`
                : stats.averageRatingAllTime
                  ? `${stats.averageRatingAllTime.toFixed(1).replace(".", ",")} ★`
                  : "—"}
            </strong>
          </div>
        </div>

        {stats.topAuthors.length > 0 && (
          <p class="settings-sub">
            <strong style={{ color: "var(--text)" }}>Top Autores:</strong>{" "}
            {stats.topAuthors.map(([name]) => name).join(", ")}
          </p>
        )}
        {stats.topPublishers.length > 0 && (
          <p class="settings-sub">
            <strong style={{ color: "var(--text)" }}>Top Editoras:</strong>{" "}
            {stats.topPublishers.map(([name]) => name).join(", ")}
          </p>
        )}
      </section>

      {/* Atividade recente */}
      {recentActivity.length > 0 && (
        <section class="settings-card">
          <h3>Atividade recente</h3>
          <div class="records-list">
            {recentActivity.map((b) => (
              <button
                key={b.id}
                type="button"
                class="record-item"
                style={{ textAlign: "left", cursor: "pointer" }}
                onClick={() => onOpenBook(b)}
              >
                <div class="record-item-top">
                  <strong class="book-serif-title" style={{ fontSize: "14px" }}>
                    {b.title}
                  </strong>
                  <span class="mini-pill">
                    {b.status === "READ" ? "Concluído" : "Lendo"}
                  </span>
                </div>
                <span class="settings-sub">{b.authors}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
