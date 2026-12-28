package com.carlos.estante.ui.library

import com.carlos.estante.data.local.entity.BookEntity
import com.carlos.estante.data.local.model.BookFormat
import com.carlos.estante.data.local.model.ReadingStatus
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

internal enum class ShelfFilter(val label: String) {
    ALL("Todos"),
    FAVORITES("Favoritos"),
    READING("Lendo"),
    READ("Lido"),
    WANT_TO_READ("Quero ler"),
    LENT("Emprestados"),
    PHYSICAL("Físico"),
    KINDLE("Kindle"),
    MOBILE("Celular"),
    AUDIOBOOK("Audiobook"),
    ABANDONED("Abandonado")
}

internal enum class LibrarySortOrder(val label: String) {
    RECENT("Recentes"),
    TITLE_ASC("Título (A–Z)"),
    AUTHOR_ASC("Autor (A–Z)"),
    HIGHEST_RATING("Melhor nota"),
    FINISHED_DESC("Data de conclusão"),
    MOST_PAGES("Mais páginas")
}

internal fun bookYears(book: BookEntity): Set<Int> {
    val years = mutableSetOf<Int>()
    book.finishedAt?.let { years.add(LocalDate.ofEpochDay(it).year) }
    book.startedAt?.let { years.add(LocalDate.ofEpochDay(it).year) }
    if (years.isEmpty()) {
        years.add(Instant.ofEpochMilli(book.createdAt).atZone(ZoneId.systemDefault()).year)
    }
    return years
}

internal fun filterAndSortLibraryBooks(
    books: List<BookEntity>,
    searchQuery: String,
    activeFilter: ShelfFilter,
    selectedYear: Int?,
    sortOrder: LibrarySortOrder
): List<BookEntity> {
    val filtered = books.filter { book ->
        val matchesQuery = searchQuery.isBlank() ||
            book.title.contains(searchQuery, ignoreCase = true) ||
            book.authors.contains(searchQuery, ignoreCase = true) ||
            book.tags.contains(searchQuery, ignoreCase = true) ||
            (book.lentTo?.contains(searchQuery, ignoreCase = true) == true) ||
            (book.seriesName?.contains(searchQuery, ignoreCase = true) == true) ||
            (book.isbn?.contains(searchQuery, ignoreCase = true) == true)

        val matchesFilter = when (activeFilter) {
            ShelfFilter.ALL -> true
            ShelfFilter.FAVORITES -> book.isFavorite
            ShelfFilter.READING -> book.status == ReadingStatus.READING
            ShelfFilter.LENT -> book.isLent
            ShelfFilter.PHYSICAL -> book.format == BookFormat.PHYSICAL
            ShelfFilter.KINDLE -> book.format == BookFormat.KINDLE
            ShelfFilter.MOBILE -> book.format == BookFormat.MOBILE
            ShelfFilter.AUDIOBOOK -> book.format == BookFormat.AUDIOBOOK
            ShelfFilter.READ -> book.status == ReadingStatus.READ
            ShelfFilter.WANT_TO_READ -> book.status == ReadingStatus.WANT_TO_READ
            ShelfFilter.ABANDONED -> book.status == ReadingStatus.ABANDONED
        }

        val matchesYear = selectedYear == null || selectedYear in bookYears(book)
        matchesQuery && matchesFilter && matchesYear
    }

    return when (sortOrder) {
        LibrarySortOrder.RECENT -> filtered
        LibrarySortOrder.TITLE_ASC -> filtered.sortedBy { it.title.lowercase() }
        LibrarySortOrder.AUTHOR_ASC -> filtered.sortedBy { it.authors.lowercase() }
        LibrarySortOrder.HIGHEST_RATING -> filtered.sortedWith(
            compareByDescending<BookEntity> { it.effectiveRating ?: -1f }
                .thenBy { it.title.lowercase() }
        )
        LibrarySortOrder.FINISHED_DESC -> filtered.sortedWith(
            compareByDescending<BookEntity> { it.finishedAt ?: Long.MIN_VALUE }
                .thenByDescending { it.updatedAt }
        )
        LibrarySortOrder.MOST_PAGES -> filtered.sortedWith(
            compareByDescending<BookEntity> { it.totalPages }
                .thenBy { it.title.lowercase() }
        )
    }
}
