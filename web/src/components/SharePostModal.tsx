import { useEffect, useState } from "preact/hooks";
import { LocalBook } from "../models/types";
import { ReadingStats } from "../data/statsCalculator";
import {
  renderBookPostPng,
  renderWrappedPng,
  shareOrDownloadPng,
} from "../data/shareImageRenderer";
import { ShareIcon } from "./Icons";

type ShareTarget =
  | { kind: "book"; book: LocalBook }
  | { kind: "wrapped"; stats: ReadingStats; annualGoal: number };

interface SharePostModalProps {
  target: ShareTarget;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export function SharePostModal({ target, onClose, onToast }: SharePostModalProps) {
  const [format, setFormat] = useState<"story" | "banner">("story");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setPreviewUrl(null);
    (async () => {
      const url =
        target.kind === "book"
          ? await renderBookPostPng(target.book, format)
          : await renderWrappedPng(target.stats, target.annualGoal);
      if (alive) setPreviewUrl(url);
    })();
    return () => {
      alive = false;
    };
  }, [target, format]);

  const handleShare = async () => {
    if (!previewUrl) return;
    const filename =
      target.kind === "book"
        ? `estante-post-${format}.png`
        : `estante-retrospectiva-${target.stats.year}.png`;
    const title =
      target.kind === "book"
        ? target.book.title
        : `Minha Retrospectiva ${target.stats.year} — Estante`;
    const outcome = await shareOrDownloadPng(previewUrl, filename, title);
    onToast(outcome === "shared" ? "Compartilhado!" : "Imagem PNG salva!");
  };

  return (
    <div
      class="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="sheet-card">
        <div class="sheet-header">
          <h3>
            {target.kind === "book"
              ? "Gerador de Post"
              : `Retrospectiva ${target.stats.year}`}
          </h3>
          <button type="button" class="icon-circle-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        {target.kind === "book" && (
          <div class="segmented-row" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <button
              type="button"
              class={format === "story" ? "active" : ""}
              onClick={() => setFormat("story")}
            >
              Story (1080×1920)
            </button>
            <button
              type="button"
              class={format === "banner" ? "active" : ""}
              onClick={() => setFormat("banner")}
            >
              Miniatura (1080×540)
            </button>
          </div>
        )}

        <div class="share-preview-box">
          {previewUrl ? (
            <img src={previewUrl} alt="Prévia da imagem" class="share-preview-img" />
          ) : (
            <p class="settings-sub">Gerando prévia...</p>
          )}
        </div>

        <div class="sheet-footer">
          <button type="button" class="btn btn-outline btn-sm" onClick={onClose}>
            Fechar
          </button>
          <button
            type="button"
            class="btn btn-primary"
            disabled={!previewUrl}
            onClick={handleShare}
          >
            <ShareIcon size={16} />
            <span>Compartilhar / Salvar PNG</span>
          </button>
        </div>
      </div>
    </div>
  );
}
