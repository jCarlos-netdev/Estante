import { useState } from "preact/hooks";

interface BookCoverProps {
  coverUrl?: string | null;
  title: string;
  size: "hero" | "list" | "grid";
}

export function BookCover({ coverUrl, title, size }: BookCoverProps) {
  const [failed, setFailed] = useState(false);
  const showImg = Boolean(coverUrl && !failed);
  const sizeClass =
    size === "hero" ? "cover-hero" : size === "grid" ? "cover-grid" : "cover-list";

  return (
    <div class={`book-cover ${sizeClass}`}>
      {showImg ? (
        <img
          src={coverUrl!}
          alt={`Capa de ${title}`}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <div class="book-cover-fallback">
          <span class="mono">e.</span>
          <span class="mini-title">{title}</span>
        </div>
      )}
    </div>
  );
}
