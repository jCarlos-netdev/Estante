package com.carlos.estante.data.repository

import com.carlos.estante.data.local.BookDao
import com.carlos.estante.data.local.model.HistoryEntryType
import com.carlos.estante.data.local.model.ReadingStatus
import com.carlos.estante.data.remote.BookLookupService
import com.carlos.estante.domain.StatusTransitionHelper
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.round

internal class BookEnrichmentService(
    private val bookDao: BookDao
) {
    suspend fun exportBookNotesMarkdown(bookId: Long): String {
        val book = bookDao.getBookById(bookId) ?: error("Livro não encontrado")
        val history = bookDao.getHistoryForBookOnce(bookId)
        val notes = history.filter {
            it.entryType == HistoryEntryType.NOTE ||
                (it.entryType == HistoryEntryType.PROGRESS && it.note.isNotBlank())
        }
        val dateFmt = DateTimeFormatter.ofPattern("dd/MM/yyyy")
        val sb = StringBuilder()
        sb.append("# ${book.title}\n\n")
        sb.append("- **Autor(es):** ${book.authors}\n")
        book.formattedSeriesLabel?.let { sb.append("- **Série:** $it\n") }
        book.publisher?.takeIf { it.isNotBlank() }?.let { sb.append("- **Editora:** $it\n") }
        book.effectiveRating?.let { r ->
            val rStr = if (r % 1f == 0f) "${r.toInt()}" else String.format(Locale.US, "%.1f", r)
            sb.append("- **Avaliação:** $rStr / 5\n")
        }
        sb.append("- **Status:** ${book.status.label}\n")
        if (book.tagList.isNotEmpty()) {
            sb.append("- **Tags:** ${book.tagList.joinToString(", ") { "#${it.replace(" ", "_")}" }}\n")
        }
        sb.append("\n")
        book.reviewComment?.takeIf { it.isNotBlank() }?.let { review ->
            sb.append("## Resenha / Impressões\n\n")
            sb.append("$review\n\n")
        }
        sb.append("## Notas e Citações (${notes.size})\n\n")
        if (notes.isEmpty()) {
            sb.append("_Nenhuma nota registrada ainda._\n")
        } else {
            notes.reversed().forEach { entry ->
                val dateStr = Instant.ofEpochMilli(entry.recordedAt)
                    .atZone(ZoneId.systemDefault())
                    .toLocalDate()
                    .format(dateFmt)
                val loc = when {
                    entry.pageNumber != null -> "Pág. ${entry.pageNumber}"
                    entry.percentage != null -> "${round(entry.percentage).toInt()}%"
                    else -> null
                }
                val header = listOfNotNull(loc, dateStr).joinToString(" · ")
                sb.append("### $header\n\n")
                entry.note.trim().lines().forEach { line ->
                    sb.append("> $line\n")
                }
                sb.append("\n")
            }
        }
        return sb.toString()
    }

    /**
     * Fetches missing covers, page counts and descriptions for newly imported books
     * using bounded concurrency (up to 4 parallel requests) for fast imports without API throttling.
     */
    suspend fun enrichImportedBooks(
        bookIds: List<Long>,
        lookupService: BookLookupService,
        onProgress: (done: Int, total: Int) -> Unit = { _, _ -> }
    ) {
        val total = bookIds.size
        if (total == 0) return

        val semaphore = Semaphore(permits = 4)
        val completed = AtomicInteger(0)

        coroutineScope {
            bookIds.map { id ->
                async {
                    semaphore.withPermit {
                        val current = bookDao.getBookById(id)
                        if (current != null && (current.coverUrl.isNullOrBlank() || (!current.isAudiobook && current.totalPages == 0))) {
                            val normalizedIsbn = current.isbn?.let { StatusTransitionHelper.normalizeIsbn(it) }
                            val lookupMatch = if (normalizedIsbn != null) {
                                lookupService.lookupByIsbn(normalizedIsbn).getOrNull()?.firstOrNull()
                            } else {
                                null
                            }

                            val resolvedCover = current.coverUrl?.takeIf { it.isNotBlank() }
                                ?: lookupMatch?.coverUrl?.takeIf { it.isNotBlank() }
                                ?: lookupService.resolveCoverUrl(
                                    isbn = normalizedIsbn,
                                    title = current.title,
                                    publisher = current.publisher
                                )

                            val resolvedPages = when {
                                current.isAudiobook -> current.totalPages
                                current.totalPages > 0 -> current.totalPages
                                (lookupMatch?.totalPages ?: 0) > 0 -> lookupMatch!!.totalPages
                                else -> lookupService.resolvePageCount(
                                    isbn = normalizedIsbn,
                                    title = current.title,
                                    authors = current.authors
                                )
                            }
                            val resolvedDescription = current.description?.takeIf { it.isNotBlank() }
                                ?: lookupMatch?.description?.takeIf { it.isNotBlank() }
                            val resolvedPublisher = current.publisher?.takeIf { it.isNotBlank() }
                                ?: lookupMatch?.publisher?.takeIf { it.isNotBlank() }
                            val resolvedYear = current.publishedYear ?: lookupMatch?.publishedYear

                            // Re-read to avoid overwriting any concurrent edits by the user
                            val latest = bookDao.getBookById(id)
                            if (latest != null) {
                                val newPages = if (latest.totalPages > 0) latest.totalPages else resolvedPages
                                val newCurrentPage = if (latest.status == ReadingStatus.READ && newPages > 0 && latest.currentPage == 0) {
                                    newPages
                                } else {
                                    latest.currentPage
                                }
                                val updatedBook = latest.copy(
                                    coverUrl = latest.coverUrl ?: resolvedCover,
                                    totalPages = newPages,
                                    currentPage = newCurrentPage,
                                    description = latest.description ?: resolvedDescription,
                                    publisher = latest.publisher ?: resolvedPublisher,
                                    publishedYear = latest.publishedYear ?: resolvedYear,
                                    updatedAt = System.currentTimeMillis()
                                )
                                if (updatedBook.coverUrl != latest.coverUrl ||
                                    updatedBook.totalPages != latest.totalPages ||
                                    updatedBook.currentPage != latest.currentPage ||
                                    updatedBook.description != latest.description ||
                                    updatedBook.publisher != latest.publisher ||
                                    updatedBook.publishedYear != latest.publishedYear
                                ) {
                                    bookDao.updateBook(updatedBook)
                                }
                            }
                        }
                        onProgress(completed.incrementAndGet(), total)
                    }
                }
            }.awaitAll()
        }
    }
}
