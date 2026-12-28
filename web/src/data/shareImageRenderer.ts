import {
  BOOK_FORMAT_LABELS,
  LocalBook,
  READING_STATUS_LABELS,
  formatMinutes,
  getBookProgressPercent,
  getEffectiveRating,
} from "../models/types";
import { ReadingStats } from "./statsCalculator";

export interface SharePalette {
  bg: string;
  card: string;
  soft: string;
  border: string;
  text: string;
  muted: string;
  primary: string;
  teal: string;
}

export function readSharePalette(): SharePalette {
  const cs = getComputedStyle(document.documentElement);
  const g = (v: string, fb: string) => cs.getPropertyValue(v).trim() || fb;
  return {
    bg: g("--bg", "#14100E"),
    card: g("--card", "#1F1916"),
    soft: g("--soft", "#2A221E"),
    border: g("--border", "#382E29"),
    text: g("--text", "#F3EDE2"),
    muted: g("--muted", "#BFB5A6"),
    primary: g("--primary", "#DF9243"),
    teal: g("--teal", "#6BB3A0"),
  };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let curr = "";
  for (const w of words) {
    const test = curr ? `${curr} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && curr) {
      lines.push(curr);
      curr = w;
      if (lines.length === maxLines) break;
    } else {
      curr = test;
    }
  }
  if (curr && lines.length < maxLines) lines.push(curr);
  if (lines.length === maxLines && words.join(" ").length > lines.join(" ").length + 4) {
    lines[maxLines - 1] = `${lines[maxLines - 1].slice(0, -1)}…`;
  }
  return lines;
}

function loadCoverImage(url?: string | null): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    const timer = setTimeout(() => resolve(null), 4000);
    img.onload = () => {
      clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(null);
    };
    img.src = url;
  });
}

export async function renderBookPostPng(
  book: LocalBook,
  format: "story" | "banner",
  palette: SharePalette = readSharePalette()
): Promise<string> {
  const isStory = format === "story";
  const w = 1080;
  const h = isStory ? 1920 : 540;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle decorative glow
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.28, 40, w * 0.5, h * 0.28, w * 0.72);
  grad.addColorStop(0, `${palette.primary}28`);
  grad.addColorStop(1, "transparent");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const cover = await loadCoverImage(book.coverUrl);
  const pct = getBookProgressPercent(book);
  const rating = getEffectiveRating(book);
  const latestNote = (book.history || []).find((e) => e.entryType === "NOTE" && e.note.trim());
  const quoteText = latestNote?.note.trim() || book.reviewComment?.trim() || "";

  if (isStory) {
    // Editorial card frame
    roundRect(ctx, 76, 130, w - 152, h - 260, 44);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    // Kicker
    ctx.fillStyle = palette.primary;
    ctx.font = "700 26px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(
      `${READING_STATUS_LABELS[book.status].toUpperCase()} · ${BOOK_FORMAT_LABELS[book.format].toUpperCase()}`,
      w / 2,
      228
    );

    // Cover
    const cw = 340;
    const ch = 510;
    const cx = (w - cw) / 2;
    const cy = 285;
    roundRect(ctx, cx, cy, cw, ch, 24);
    ctx.save();
    ctx.clip();
    if (cover) {
      ctx.drawImage(cover, cx, cy, cw, ch);
    } else {
      ctx.fillStyle = palette.soft;
      ctx.fillRect(cx, cy, cw, ch);
      ctx.fillStyle = palette.primary;
      ctx.font = '700 120px Georgia, "Noto Serif", serif';
      ctx.fillText("e.", w / 2, cy + ch / 2 + 30);
    }
    ctx.restore();
    roundRect(ctx, cx, cy, cw, ch, 24);
    ctx.lineWidth = 3;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    // Title & Author
    ctx.fillStyle = palette.text;
    ctx.font = '700 54px Georgia, "Noto Serif", serif';
    const titleLines = wrapText(ctx, book.title, w - 240, 2);
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, w / 2, 882 + idx * 66);
    });

    const authorY = 882 + titleLines.length * 66 + 18;
    ctx.fillStyle = palette.muted;
    ctx.font = 'italic 34px Georgia, "Noto Serif", serif';
    ctx.fillText(book.authors, w / 2, authorY);

    // Stars or Progress
    const statY = authorY + 86;
    if (rating) {
      ctx.fillStyle = palette.primary;
      ctx.font = "700 44px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      const fullStars = Math.round(rating);
      ctx.fillText(
        `${"★".repeat(fullStars)}${"☆".repeat(5 - fullStars)}  ${rating.toFixed(1).replace(".", ",")}`,
        w / 2,
        statY
      );
    } else {
      roundRect(ctx, 220, statY - 20, w - 440, 18, 9);
      ctx.fillStyle = palette.soft;
      ctx.fill();
      roundRect(ctx, 220, statY - 20, ((w - 440) * pct) / 100, 18, 9);
      ctx.fillStyle = palette.primary;
      ctx.fill();
      ctx.fillStyle = palette.primary;
      ctx.font = "700 32px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText(`${pct}% lido`, w / 2, statY + 46);
    }

    // Quote / Review Card
    if (quoteText) {
      const qy = statY + 95;
      roundRect(ctx, 130, qy, w - 260, 280, 28);
      ctx.fillStyle = palette.soft;
      ctx.fill();
      ctx.fillStyle = palette.text;
      ctx.font = 'italic 32px Georgia, "Noto Serif", serif';
      const qLines = wrapText(ctx, `“${quoteText}”`, w - 340, 4);
      qLines.forEach((line, i) => {
        ctx.fillText(line, w / 2, qy + 76 + i * 48);
      });
    }

    // Footer brand
    ctx.fillStyle = palette.text;
    ctx.font = '700 44px Georgia, "Noto Serif", serif';
    ctx.fillText("estante.", w / 2, h - 180);
  } else {
    // Banner 1080x540
    roundRect(ctx, 36, 36, w - 72, h - 72, 32);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    const cw = 220;
    const ch = 330;
    const cx = 86;
    const cy = (h - ch) / 2;
    roundRect(ctx, cx, cy, cw, ch, 18);
    ctx.save();
    ctx.clip();
    if (cover) {
      ctx.drawImage(cover, cx, cy, cw, ch);
    } else {
      ctx.fillStyle = palette.soft;
      ctx.fillRect(cx, cy, cw, ch);
      ctx.fillStyle = palette.primary;
      ctx.font = '700 84px Georgia, "Noto Serif", serif';
      ctx.textAlign = "center";
      ctx.fillText("e.", cx + cw / 2, cy + ch / 2 + 24);
    }
    ctx.restore();

    ctx.textAlign = "left";
    const tx = 350;
    ctx.fillStyle = palette.primary;
    ctx.font = "700 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
    ctx.fillText(READING_STATUS_LABELS[book.status].toUpperCase(), tx, 146);

    ctx.fillStyle = palette.text;
    ctx.font = '700 44px Georgia, "Noto Serif", serif';
    const tLines = wrapText(ctx, book.title, w - tx - 80, 2);
    tLines.forEach((l, i) => ctx.fillText(l, tx, 208 + i * 54));

    ctx.fillStyle = palette.muted;
    ctx.font = 'italic 28px Georgia, "Noto Serif", serif';
    ctx.fillText(book.authors, tx, 208 + tLines.length * 54 + 14);

    ctx.fillStyle = palette.primary;
    ctx.font = "700 30px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
    ctx.fillText(
      rating ? `★ ${rating.toFixed(1).replace(".", ",")} / 5,0` : `${pct}% lido`,
      tx,
      415
    );

    ctx.textAlign = "right";
    ctx.fillStyle = palette.muted;
    ctx.font = '700 32px Georgia, "Noto Serif", serif';
    ctx.fillText("estante.", w - 76, 448);
  }

  return canvas.toDataURL("image/png");
}

export async function renderWrappedPng(
  stats: ReadingStats,
  annualGoal: number,
  palette: SharePalette = readSharePalette()
): Promise<string> {
  const w = 1080;
  const h = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = palette.bg;
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createRadialGradient(w * 0.5, 360, 40, w * 0.5, 360, 760);
  grad.addColorStop(0, `${palette.primary}30`);
  grad.addColorStop(1, "transparent");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.textAlign = "center";
  ctx.fillStyle = palette.primary;
  ctx.font = "700 28px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
  ctx.fillText("RETROSPECTIVA LITERÁRIA", w / 2, 170);

  ctx.fillStyle = palette.text;
  ctx.font = '700 92px Georgia, "Noto Serif", serif';
  ctx.fillText(`Meu ${stats.year}`, w / 2, 275);

  ctx.fillStyle = palette.muted;
  ctx.font = "600 30px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
  ctx.fillText(
    `${stats.booksReadThisYear} de ${annualGoal} livros da meta anual`,
    w / 2,
    338
  );

  // 2x2 Metrics cards
  const metrics = [
    { label: "Livros lidos", val: String(stats.booksReadThisYear) },
    { label: "Páginas lidas", val: stats.totalPagesReadThisYear.toLocaleString("pt-BR") },
    { label: "Audiobooks", val: formatMinutes(stats.totalAudioMinutesThisYear) },
    {
      label: "Nota média",
      val: stats.averageRatingThisYear
        ? `★ ${stats.averageRatingThisYear.toFixed(1).replace(".", ",")}`
        : "—",
    },
  ];
  const cardW = 440;
  const cardH = 210;
  metrics.forEach((m, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 86 + col * (cardW + 28);
    const y = 410 + row * (cardH + 28);
    roundRect(ctx, x, y, cardW, cardH, 30);
    ctx.fillStyle = palette.card;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = palette.border;
    ctx.stroke();

    ctx.textAlign = "left";
    ctx.fillStyle = palette.muted;
    ctx.font = "600 26px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
    ctx.fillText(m.label, x + 36, y + 66);

    ctx.fillStyle = palette.text;
    ctx.font = '700 64px Georgia, "Noto Serif", serif';
    ctx.fillText(m.val, x + 36, y + 152);
  });

  // Monthly Bar Chart
  const chartY = 910;
  roundRect(ctx, 86, chartY, w - 172, 340, 30);
  ctx.fillStyle = palette.card;
  ctx.fill();
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = palette.text;
  ctx.font = '700 32px Georgia, "Noto Serif", serif';
  ctx.fillText("Leituras por mês", 126, chartY + 62);

  const months = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
  const maxVal = Math.max(1, ...stats.monthlyBooksFinished);
  months.forEach((lbl, idx) => {
    const val = stats.monthlyBooksFinished[idx] || 0;
    const bx = 136 + idx * 69;
    const barH = val > 0 ? Math.max(22, (val / maxVal) * 155) : 12;
    const by = chartY + 265 - barH;
    roundRect(ctx, bx, by, 34, barH, 12);
    ctx.fillStyle = val > 0 ? palette.primary : palette.soft;
    ctx.fill();
    ctx.textAlign = "center";
    if (val > 0) {
      ctx.fillStyle = palette.primary;
      ctx.font = "700 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
      ctx.fillText(String(val), bx + 17, by - 12);
    }
    ctx.fillStyle = palette.muted;
    ctx.font = "600 22px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
    ctx.fillText(lbl, bx + 17, chartY + 305);
  });

  // Top Authors & Pace
  const infoY = 1290;
  roundRect(ctx, 86, infoY, w - 172, 340, 30);
  ctx.fillStyle = palette.card;
  ctx.fill();
  ctx.strokeStyle = palette.border;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = palette.primary;
  ctx.font = "700 26px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
  ctx.fillText(
    `Ritmo: ${stats.averagePagesPerDay.toFixed(1).replace(".", ",")} págs/dia · Melhor sequência: ${stats.longestStreakDays} dias`,
    126,
    infoY + 66
  );

  ctx.fillStyle = palette.text;
  ctx.font = '700 32px Georgia, "Noto Serif", serif';
  ctx.fillText("Autores mais lidos", 126, infoY + 130);

  const authorsStr =
    stats.topAuthors.length > 0
      ? stats.topAuthors.map(([a, c]) => `${a} (${c})`).join(" · ")
      : "Continue lendo para preencher seu ranking!";
  ctx.fillStyle = palette.muted;
  ctx.font = "600 26px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
  const aLines = wrapText(ctx, authorsStr, w - 252, 3);
  aLines.forEach((l, i) => ctx.fillText(l, 126, infoY + 186 + i * 42));

  // Brand footer
  ctx.textAlign = "center";
  ctx.fillStyle = palette.text;
  ctx.font = '700 48px Georgia, "Noto Serif", serif';
  ctx.fillText("estante.", w / 2, h - 140);
  ctx.fillStyle = palette.muted;
  ctx.font = "600 24px -apple-system, BlinkMacSystemFont, Inter, sans-serif";
  ctx.fillText("Gerenciador Pessoal de Leituras", w / 2, h - 94);

  return canvas.toDataURL("image/png");
}

export async function shareOrDownloadPng(
  dataUrl: string,
  filename: string,
  title: string
): Promise<"shared" | "downloaded"> {
  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const file = new File([blob], filename, { type: "image/png" });
    if (
      typeof navigator !== "undefined" &&
      typeof navigator.share === "function" &&
      typeof navigator.canShare === "function" &&
      navigator.canShare({ files: [file] })
    ) {
      await navigator.share({ files: [file], title });
      return "shared";
    }
  } catch {
    // Fallback to download
  }
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
  return "downloaded";
}
