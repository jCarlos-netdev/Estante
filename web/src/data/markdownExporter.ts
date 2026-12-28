import {
  BOOK_FORMAT_LABELS,
  LocalBook,
  READING_STATUS_LABELS,
  formatEpochDayPtBr,
  formatMinutes,
  getEffectiveRating,
} from "../models/types";

function formatDatePtBr(ts?: number | null): string {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR");
}

export function exportBookNotesMarkdown(book: LocalBook): string {
  const lines: string[] = [];
  lines.push(`# ${book.title}`);
  lines.push(`*${book.authors}*`);
  lines.push("");

  const meta: string[] = [
    `- **Status:** ${READING_STATUS_LABELS[book.status]}`,
    `- **Formato:** ${BOOK_FORMAT_LABELS[book.format]}`,
  ];
  if (book.publisher) meta.push(`- **Editora:** ${book.publisher}`);
  if (book.publishedYear) meta.push(`- **Ano:** ${book.publishedYear}`);
  if (book.isbn) meta.push(`- **ISBN:** ${book.isbn}`);
  if (book.seriesName) {
    meta.push(
      `- **Série:** ${book.seriesName}${book.seriesOrder ? ` (#${book.seriesOrder})` : ""}`
    );
  }
  const rating = getEffectiveRating(book);
  if (rating) meta.push(`- **Avaliação:** ${String(rating).replace(".", ",")} / 5,0`);
  if (book.startedAt) meta.push(`- **Início:** ${formatEpochDayPtBr(book.startedAt)}`);
  if (book.finishedAt) meta.push(`- **Conclusão:** ${formatEpochDayPtBr(book.finishedAt)}`);
  if (book.tags.trim()) meta.push(`- **Tags:** ${book.tags.trim()}`);
  lines.push(...meta);
  lines.push("");

  if (book.reviewComment?.trim()) {
    lines.push("## Comentário e Resenha");
    lines.push("");
    lines.push(book.reviewComment.trim());
    lines.push("");
  }

  const notes = (book.history || [])
    .filter((h) => h.entryType === "NOTE" && h.note.trim().length > 0)
    .sort((a, b) => a.recordedAt - b.recordedAt);

  if (notes.length > 0) {
    lines.push("## Notas e Citações");
    lines.push("");
    for (const n of notes) {
      const location =
        book.format === "AUDIOBOOK" && n.durationMinutes
          ? formatMinutes(n.durationMinutes)
          : n.pageNumber
            ? `Pág. ${n.pageNumber}`
            : "";
      const pct = typeof n.percentage === "number" ? `${Math.round(n.percentage)}%` : "";
      const headerParts = [formatDatePtBr(n.recordedAt), location, pct].filter(Boolean);
      lines.push(`### ${headerParts.join(" · ") || "Nota"}`);
      lines.push("");
      lines.push(`> ${n.note.trim().replace(/\n/g, "\n> ")}`);
      lines.push("");
    }
  } else {
    lines.push("*Nenhuma nota registrada ainda.*");
    lines.push("");
  }

  return lines.join("\n");
}
