import { describe, expect, it } from "vitest";
import { findDuplicateBook, normalizeIsbn } from "./bookLookup";
import { exportBookNotesMarkdown } from "./markdownExporter";
import { createEmptyBook } from "../models/types";

describe("bookLookup & deduplication", () => {
  it("normalizes ISBN-10 and ISBN-13 and rejects invalid codes", () => {
    expect(normalizeIsbn("978-85-7657-313-5")).toBe("9788576573135");
    expect(normalizeIsbn("85-7164-475-6")).toBe("8571644756");
    expect(normalizeIsbn("12345")).toBeNull();
  });

  it("detects duplicates by ISBN or normalized title + author", () => {
    const existing = [
      createEmptyBook({
        title: "O Mundo de Sofia",
        authors: "Jostein Gaarder",
        isbn: "8571644756",
      }),
    ];
    expect(
      findDuplicateBook(
        { isbn: "85-7164-475-6", title: "Outra Edição", authors: "Gaarder" },
        existing
      )
    ).not.toBeNull();
    expect(
      findDuplicateBook(
        { isbn: null, title: " o mundo de sofia ", authors: "JOSTEIN GAARDER" },
        existing
      )
    ).not.toBeNull();
    expect(
      findDuplicateBook({ isbn: null, title: "Duna", authors: "Frank Herbert" }, existing)
    ).toBeNull();
  });
});

describe("markdownExporter", () => {
  it("exports clean Markdown with metadata, review, and dated notes", () => {
    const book = createEmptyBook({
      title: "O Mundo de Sofia",
      authors: "Jostein Gaarder",
      publisher: "Companhia das Letras",
      publishedYear: "1995",
      status: "READING",
      halfStarRating: 4.5,
      reviewComment: "Introdução brilhante à filosofia.",
      history: [
        {
          recordedAt: new Date(2026, 11, 10, 12, 0, 0).getTime(),
          pageNumber: 42,
          percentage: 8,
          note: "Quem é você?",
          entryType: "NOTE",
        },
      ],
    });
    const md = exportBookNotesMarkdown(book);
    expect(md).toContain("# O Mundo de Sofia");
    expect(md).toContain("## Comentário e Resenha");
    expect(md).toContain("Introdução brilhante à filosofia.");
    expect(md).toContain("## Notas e Citações");
    expect(md).toContain("Pág. 42");
    expect(md).toContain("> Quem é você?");
  });
});
