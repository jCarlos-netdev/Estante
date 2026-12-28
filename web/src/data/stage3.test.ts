import { describe, expect, it } from "vitest";
import { calculateReadingStats } from "./statsCalculator";
import {
  MIN_SEP_X,
  MIN_SEP_Y,
  backupToGraph,
  computeHierarchicalLayout,
  graphToBackup,
} from "./characterGraphEngine";
import { createEmptyBook, inputDateToEpochDay } from "../models/types";

describe("statsCalculator — Android StatsCalculator parity", () => {
  it("computes monthly counts, pages, rating, streak, and top authors using epochDay", () => {
    const marDay = inputDateToEpochDay("2026-03-14")!;
    const octDay1 = inputDateToEpochDay("2026-10-05")!;
    const octDay2 = inputDateToEpochDay("2026-10-22")!;

    const today = new Date(2026, 11, 28, 12, 0, 0);
    const yesterday = new Date(2026, 11, 27, 12, 0, 0);

    const books = [
      createEmptyBook({
        title: "O Cortiço",
        authors: "Aluísio Azevedo",
        publisher: "Ática",
        totalPages: 224,
        status: "READ",
        halfStarRating: 4.0,
        finishedAt: marDay,
      }),
      createEmptyBook({
        title: "Eu, Robô",
        authors: "Isaac Asimov",
        publisher: "Aleph",
        totalPages: 320,
        status: "READ",
        halfStarRating: 4.5,
        finishedAt: octDay1,
      }),
      createEmptyBook({
        title: "Fundação",
        authors: "Isaac Asimov",
        publisher: "Aleph",
        totalPages: 418,
        status: "READ",
        halfStarRating: 4.5,
        finishedAt: octDay2,
      }),
      createEmptyBook({
        title: "O Mundo de Sofia",
        authors: "Jostein Gaarder",
        totalPages: 555,
        currentPage: 50,
        status: "READING",
        history: [
          { recordedAt: yesterday.getTime(), pageNumber: 20, note: "", entryType: "PROGRESS" },
          { recordedAt: today.getTime(), pageNumber: 50, note: "", entryType: "PROGRESS" },
        ],
      }),
    ];

    const stats = calculateReadingStats(books, 2026, today);
    expect(stats.booksReadThisYear).toBe(3);
    expect(stats.totalPagesReadThisYear).toBe(224 + 320 + 418);
    expect(stats.monthlyBooksFinished[2]).toBe(1); // March
    expect(stats.monthlyBooksFinished[9]).toBe(2); // October
    expect(stats.currentStreakDays).toBe(2);
    expect(stats.longestStreakDays).toBe(2);
    expect(stats.topAuthors[0]).toEqual(["Isaac Asimov", 2]);
    expect(stats.topPublishers[0]).toEqual(["Aleph", 2]);
    expect(stats.averageRatingThisYear).toBeCloseTo((4 + 4.5 + 4.5) / 3, 2);
  });
});

describe("characterGraphEngine — BFS hierarchical layout & round-trip", () => {
  it("lays out connected components hierarchically without node overlap", () => {
    const raw = backupToGraph(
      [
        {
          name: "Sofia",
          description: "",
          role: "PROTAGONIST",
          posX: 0,
          posY: 0,
          createdAt: 1,
          updatedAt: 1,
        },
        {
          name: "Alberto",
          description: "",
          role: "MENTOR",
          posX: 0,
          posY: 0,
          createdAt: 1,
          updatedAt: 1,
        },
        {
          name: "Jorunn",
          description: "",
          role: "ALLY",
          posX: 0,
          posY: 0,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
      [
        {
          fromName: "Alberto",
          toName: "Sofia",
          label: "mentor",
          relationType: "ALLY",
          isDirected: true,
          createdAt: 1,
        },
        {
          fromName: "Sofia",
          toName: "Jorunn",
          label: "amiga",
          relationType: "ALLY",
          isDirected: false,
          createdAt: 1,
        },
      ]
    );

    const laid = computeHierarchicalLayout(raw.nodes, raw.edges);
    // Protagonist should be at top layer (smallest Y)
    const sofia = laid.find((n) => n.name === "Sofia")!;
    const alberto = laid.find((n) => n.name === "Alberto")!;
    const jorunn = laid.find((n) => n.name === "Jorunn")!;
    expect(sofia.posY).toBeLessThan(alberto.posY);
    expect(Math.abs(alberto.posX - jorunn.posX)).toBeGreaterThanOrEqual(MIN_SEP_X - 1);
    expect(Math.abs(alberto.posY - sofia.posY)).toBeGreaterThanOrEqual(MIN_SEP_Y);

    const back = graphToBackup(laid, raw.edges);
    expect(back.characters).toHaveLength(3);
    expect(back.characterRelations).toHaveLength(2);
  });
});
