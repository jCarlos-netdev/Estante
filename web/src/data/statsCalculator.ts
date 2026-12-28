import {
  LocalBook,
  epochDayToDate,
  getEffectiveRating,
} from "../models/types";

export interface ReadingStats {
  year: number;
  totalBooks: number;
  booksReadThisYear: number;
  booksCurrentlyReading: number;
  totalPagesReadThisYear: number;
  totalPagesReadAllTime: number;
  totalAudioMinutesThisYear: number;
  totalAudioMinutesAllTime: number;
  monthlyBooksFinished: number[];
  averageRatingThisYear: number | null;
  averageRatingAllTime: number | null;
  averagePagesPerDay: number;
  averageBooksPerMonth: number;
  currentStreakDays: number;
  longestStreakDays: number;
  topAuthors: Array<[string, number]>;
  topPublishers: Array<[string, number]>;
  favoriteBooksInYear: LocalBook[];
  totalFavorites: number;
  totalLent: number;
}

function dayNumberLocal(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000);
}

function dayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 1);
  return Math.max(1, dayNumberLocal(date) - dayNumberLocal(start) + 1);
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function calculateStreaks(books: LocalBook[], today: Date): [number, number] {
  const activeDays = new Set<number>();
  for (const b of books) {
    for (const h of b.history || []) {
      if (h.recordedAt > 0) {
        activeDays.add(dayNumberLocal(new Date(h.recordedAt)));
      }
    }
  }
  if (activeDays.size === 0) return [0, 0];

  const sorted = Array.from(activeDays).sort((a, b) => a - b);
  let longest = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i++) {
    if (sorted[i] === sorted[i - 1] + 1) {
      run++;
      if (run > longest) longest = run;
    } else {
      run = 1;
    }
  }

  const todayNum = dayNumberLocal(today);
  let cursor = activeDays.has(todayNum)
    ? todayNum
    : activeDays.has(todayNum - 1)
      ? todayNum - 1
      : null;

  let current = 0;
  while (cursor !== null && activeDays.has(cursor)) {
    current++;
    cursor--;
  }
  return [current, longest];
}

export function calculateReadingStats(
  books: LocalBook[],
  year: number = new Date().getFullYear(),
  today: Date = new Date()
): ReadingStats {
  const finishedInYear = books.filter((book) => {
    if (book.status !== "READ") return false;
    const d = epochDayToDate(book.finishedAt);
    return d !== null && d.getFullYear() === year;
  });

  const monthlyBooksFinished = new Array<number>(12).fill(0);
  for (const b of finishedInYear) {
    const d = epochDayToDate(b.finishedAt);
    if (d) {
      monthlyBooksFinished[d.getMonth()] += 1;
    }
  }

  const totalPagesReadThisYear = finishedInYear
    .filter((b) => b.format !== "AUDIOBOOK")
    .reduce((acc, b) => acc + Math.max(0, b.totalPages || 0, b.currentPage || 0), 0);

  const totalPagesReadAllTime = books
    .filter((b) => b.format !== "AUDIOBOOK")
    .reduce((acc, b) => {
      if (b.status === "READ") return acc + Math.max(0, b.totalPages || 0, b.currentPage || 0);
      return acc + Math.max(0, b.currentPage || 0);
    }, 0);

  const totalAudioMinutesThisYear = books
    .filter((b) => b.format === "AUDIOBOOK")
    .reduce((acc, b) => {
      const finDate = epochDayToDate(b.finishedAt);
      const startDate = epochDayToDate(b.startedAt);
      const finYear = finDate?.getFullYear() ?? null;
      if (b.status === "READ" && finYear === year) {
        return acc + Math.max(0, b.totalDurationMinutes || 0, b.currentDurationMinutes || 0);
      }
      if (startDate?.getFullYear() === year && (b.status !== "READ" || finYear === null)) {
        return acc + Math.max(0, b.currentDurationMinutes || 0);
      }
      return acc;
    }, 0);

  const totalAudioMinutesAllTime = books
    .filter((b) => b.format === "AUDIOBOOK")
    .reduce((acc, b) => {
      if (b.status === "READ") {
        return acc + Math.max(0, b.totalDurationMinutes || 0, b.currentDurationMinutes || 0);
      }
      return acc + Math.max(0, b.currentDurationMinutes || 0);
    }, 0);

  const ratingsYear = finishedInYear
    .map(getEffectiveRating)
    .filter((r): r is number => r !== null);
  const ratingsAll = books.map(getEffectiveRating).filter((r): r is number => r !== null);

  const averageRatingThisYear =
    ratingsYear.length > 0
      ? ratingsYear.reduce((a, b) => a + b, 0) / ratingsYear.length
      : null;
  const averageRatingAllTime =
    ratingsAll.length > 0 ? ratingsAll.reduce((a, b) => a + b, 0) / ratingsAll.length : null;

  const daysElapsed =
    year === today.getFullYear() ? dayOfYear(today) : isLeapYear(year) ? 366 : 365;
  const monthsElapsed = year === today.getFullYear() ? today.getMonth() + 1 : 12;

  const averagePagesPerDay = totalPagesReadThisYear / Math.max(1, daysElapsed);
  const averageBooksPerMonth = finishedInYear.length / Math.max(1, monthsElapsed);

  const [currentStreakDays, longestStreakDays] = calculateStreaks(books, today);

  const readBooks = books.filter((b) => b.status === "READ");
  const authorCounts = new Map<string, number>();
  const publisherCounts = new Map<string, number>();

  for (const b of readBooks) {
    for (const rawAuthor of (b.authors || "").split(",")) {
      const a = rawAuthor.trim();
      if (a && a.toLowerCase() !== "autor desconhecido") {
        authorCounts.set(a, (authorCounts.get(a) || 0) + 1);
      }
    }
    const pub = (b.publisher || "").trim();
    if (pub) {
      publisherCounts.set(pub, (publisherCounts.get(pub) || 0) + 1);
    }
  }

  const topAuthors = Array.from(authorCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"))
    .slice(0, 5);

  const topPublishers = Array.from(publisherCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "pt-BR"))
    .slice(0, 5);

  const favoriteBooksInYear = [...finishedInYear]
    .sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      const rDiff = (getEffectiveRating(b) || 0) - (getEffectiveRating(a) || 0);
      if (rDiff !== 0) return rDiff;
      return (b.finishedAt || 0) - (a.finishedAt || 0);
    })
    .slice(0, 4);

  return {
    year,
    totalBooks: books.length,
    booksReadThisYear: finishedInYear.length,
    booksCurrentlyReading: books.filter((b) => b.status === "READING").length,
    totalPagesReadThisYear,
    totalPagesReadAllTime,
    totalAudioMinutesThisYear,
    totalAudioMinutesAllTime,
    monthlyBooksFinished,
    averageRatingThisYear,
    averageRatingAllTime,
    averagePagesPerDay,
    averageBooksPerMonth,
    currentStreakDays,
    longestStreakDays,
    topAuthors,
    topPublishers,
    favoriteBooksInYear,
    totalFavorites: books.filter((b) => b.isFavorite).length,
    totalLent: books.filter((b) => Boolean(b.lentTo?.trim())).length,
  };
}
