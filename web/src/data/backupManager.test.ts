import { describe, expect, it } from "vitest";
import {
  bookKey,
  buildBackup,
  mergeBackups,
  parseBackupJson,
  serializeBackup,
} from "./backupManager";
import { exportBooksToCsv, parseSkoobOrGoodreadsCsv } from "./csvImporter";
import { createEmptyBook } from "../models/types";

describe("backupManager — Android parity", () => {
  it("computes ISBN and title/author keys matching Android BackupManager", () => {
    expect(
      bookKey({ isbn: "978-85-359-0277-8", title: "Duna", authors: "Frank Herbert" })
    ).toBe("isbn:9788535902778");
    expect(bookKey({ isbn: null, title: " O Hobbit ", authors: " J.R.R. Tolkien " })).toBe(
      "title:o hobbit|author:j.r.r. tolkien"
    );
  });

  it("respects deletion tombstones and allows re-adding after deletion", () => {
    const deletedBook = createEmptyBook({
      title: "Livro Antigo",
      authors: "Autor X",
      updatedAt: 1000,
    });
    const readdedBook = createEmptyBook({
      title: "Livro Re-adicionado",
      authors: "Autor Y",
      updatedAt: 5000,
    });

    const local = buildBackup([readdedBook], 20, {
      [bookKey(deletedBook)]: 2000,
      [bookKey(readdedBook)]: 3000,
    });
    const remote = buildBackup([deletedBook], 12, {});

    const res = mergeBackups(local, remote, 6000);
    expect(res.mergedBackup.books.map((b) => b.title)).toEqual(["Livro Re-adicionado"]);
    expect(res.mergedBackup.deletedBooks[bookKey(deletedBook)]).toBe(2000);
    expect(res.mergedBackup.deletedBooks[bookKey(readdedBook)]).toBeUndefined();
  });

  it("uses characterMapUpdatedAt last-write-wins so deleted characters never resurrect", () => {
    const remoteBook = createEmptyBook({
      title: "Fundação",
      authors: "Isaac Asimov",
      updatedAt: 2000,
      characterMapUpdatedAt: 2000,
      characters: [
        {
          name: "Hari Seldon",
          description: "",
          role: "MENTOR",
          posX: 0,
          posY: 0,
          createdAt: 1000,
          updatedAt: 2000,
        },
      ],
    });
    const localBook = createEmptyBook({
      title: "Fundação",
      authors: "Isaac Asimov",
      updatedAt: 3000,
      characterMapUpdatedAt: 3000,
      characters: [],
      characterRelations: [],
    });

    const res = mergeBackups(buildBackup([localBook], 12), buildBackup([remoteBook], 12), 4000);
    expect(res.mergedBackup.books[0].characters).toHaveLength(0);
    expect(res.mergedBackup.books[0].characterMapUpdatedAt).toBe(3000);
  });

  it("round-trips serialized EstanteBackup JSON with UTF-8 BOM", () => {
    const book = createEmptyBook({
      title: "O Mundo de Sofia",
      authors: "Jostein Gaarder",
      totalPages: 555,
      currentPage: 120,
      status: "READING",
      isFavorite: true,
    });
    const raw = "\uFEFF" + serializeBackup(buildBackup([book], 18));
    const parsed = parseBackupJson(raw);
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.annualReadingGoal).toBe(18);
    expect(parsed.books).toHaveLength(1);
    expect(parsed.books[0].title).toBe("O Mundo de Sofia");
  });
});

describe("csvImporter — Skoob / Goodreads parity", () => {
  it("parses semicolon CSV and exports RFC-4180 CSV cleanly", () => {
    const sample = [
      "Título;Autor;ISBN13;Editora;Ano;Páginas;Nota;Estante;Prateleiras;Data de Leitura",
      "Duna;Frank Herbert;9788576573135;Aleph;2017;680;4,5;lido;favoritos, tenho, ficcao;15/06/2026",
      "O Cortiço;Aluísio Azevedo;;Ática;1890;224;;lendo;classicos;",
    ].join("\n");

    const parsed = parseSkoobOrGoodreadsCsv(sample, 1700000000000);
    expect(parsed.books).toHaveLength(2);
    expect(parsed.books[0].status).toBe("READ");
    expect(parsed.books[0].halfStarRating).toBe(4.5);
    expect(parsed.books[0].isFavorite).toBe(true);
    expect(parsed.books[0].isOwned).toBe(true);
    expect(parsed.books[0].tags).toBe("ficcao");
    expect(parsed.books[1].status).toBe("READING");

    const exported = exportBooksToCsv(parsed.books);
    const reParsed = parseSkoobOrGoodreadsCsv(exported);
    expect(reParsed.books).toHaveLength(2);
    expect(reParsed.books[0].title).toBe("Duna");
  });
});
