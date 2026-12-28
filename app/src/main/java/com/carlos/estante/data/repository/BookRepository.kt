package com.carlos.estante.data.repository

import com.carlos.estante.data.backup.BackupManager
import com.carlos.estante.data.backup.CsvImportSummary
import com.carlos.estante.data.backup.SkoobCsvImporter
import com.carlos.estante.data.local.AppColorPalette
import com.carlos.estante.data.local.AppIconStyle
import com.carlos.estante.data.local.AppThemeMode
import com.carlos.estante.data.local.BookDao
import com.carlos.estante.data.local.CharacterDao
import com.carlos.estante.data.local.CharacterSyncStamp
import com.carlos.estante.data.local.RelationSyncStamp
import com.carlos.estante.data.local.ShelfViewMode
import com.carlos.estante.data.local.UserPreferencesRepository
import com.carlos.estante.data.local.entity.BookCharacterEntity
import com.carlos.estante.data.local.entity.BookEntity
import com.carlos.estante.data.local.entity.CharacterRelationEntity
import com.carlos.estante.data.local.entity.ReadingHistoryEntity
import com.carlos.estante.data.local.model.BookFormat
import com.carlos.estante.data.local.model.CharacterRole
import com.carlos.estante.data.local.model.HistoryEntryType
import com.carlos.estante.data.local.model.ReadingStatus
import com.carlos.estante.data.local.model.RelationType
import com.carlos.estante.data.remote.BookLookupService
import com.carlos.estante.domain.BookDuplicateMatcher
import com.carlos.estante.domain.StatusTransitionHelper
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.time.LocalDate
import java.time.ZoneId
import kotlin.math.round

sealed class AddBookResult {
    data class Added(val bookId: Long) : AddBookResult()
    data class Duplicate(val existingBook: BookEntity) : AddBookResult()
}

class BookRepository(
    private val bookDao: BookDao,
    private val characterDao: CharacterDao,
    private val preferencesRepository: UserPreferencesRepository,
    private val backupManager: BackupManager = BackupManager()
) {
    private val addBookMutex = Mutex()
    private val syncMutex = Mutex()

    private val characterDelegate = CharacterMapRepositoryDelegate(
        bookDao = bookDao,
        characterDao = characterDao,
        preferencesRepository = preferencesRepository,
        backupManager = backupManager,
        syncMutex = syncMutex
    )

    private val backupSyncDelegate = BookBackupSyncDelegate(
        bookDao = bookDao,
        characterDao = characterDao,
        preferencesRepository = preferencesRepository,
        backupManager = backupManager,
        characterDelegate = characterDelegate,
        syncMutex = syncMutex
    )

    private val enrichmentService = BookEnrichmentService(bookDao = bookDao)

    fun observeAllBooks(): Flow<List<BookEntity>> = bookDao.observeAllBooks()

    fun observeNoteCounts(): Flow<Map<Long, Int>> =
        bookDao.observeNoteCountsByBook().map { list ->
            list.associate { it.bookId to it.noteCount }
        }

    fun observeRecentHistory(): Flow<List<ReadingHistoryEntity>> =
        bookDao.observeRecentHistory()

    fun observeAllHistory(): Flow<List<ReadingHistoryEntity>> =
        bookDao.observeAllHistory()

    fun observeBook(bookId: Long): Flow<BookEntity?> = bookDao.observeBook(bookId)

    fun observeHistoryForBook(bookId: Long): Flow<List<ReadingHistoryEntity>> =
        bookDao.observeHistoryForBook(bookId)

    val annualReadingGoal: Flow<Int> = preferencesRepository.annualReadingGoal

    val initialThemeMode: AppThemeMode
        get() = preferencesRepository.initialThemeMode

    val initialColorPalette: AppColorPalette
        get() = preferencesRepository.initialColorPalette

    val initialAppIconStyle: AppIconStyle
        get() = preferencesRepository.initialAppIconStyle

    val initialShelfViewMode: ShelfViewMode
        get() = preferencesRepository.initialShelfViewMode

    val themeMode: Flow<AppThemeMode> = preferencesRepository.themeMode

    val colorPalette: Flow<AppColorPalette> = preferencesRepository.colorPalette

    val appIconStyle: Flow<AppIconStyle> = preferencesRepository.appIconStyle

    val shelfViewMode: Flow<ShelfViewMode> = preferencesRepository.shelfViewMode

    val lastDriveBackupAt: Flow<Long?> = preferencesRepository.lastDriveBackupAt

    val autoDriveBackupEnabled: Flow<Boolean> = preferencesRepository.autoDriveBackupEnabled

    val driveAccountEmail: Flow<String?> = preferencesRepository.driveAccountEmail

    suspend fun getDriveAccountEmail(): String? = preferencesRepository.getDriveAccountEmail()

    suspend fun setAnnualReadingGoal(goal: Int) {
        preferencesRepository.setAnnualReadingGoal(goal)
    }

    suspend fun setThemeMode(mode: AppThemeMode) {
        preferencesRepository.setThemeMode(mode)
    }

    suspend fun setColorPalette(palette: AppColorPalette) {
        preferencesRepository.setColorPalette(palette)
    }

    suspend fun setAppIconStyle(style: AppIconStyle) {
        preferencesRepository.setAppIconStyle(style)
    }

    suspend fun setShelfViewMode(mode: ShelfViewMode) {
        preferencesRepository.setShelfViewMode(mode)
    }

    suspend fun setLastDriveBackupAt(timestampMillis: Long) {
        preferencesRepository.setLastDriveBackupAt(timestampMillis)
    }

    suspend fun setAutoDriveBackupEnabled(enabled: Boolean) {
        preferencesRepository.setAutoDriveBackupEnabled(enabled)
    }

    suspend fun setDriveAccountEmail(email: String?) {
        preferencesRepository.setDriveAccountEmail(email)
    }

    suspend fun addBook(book: BookEntity, today: LocalDate = LocalDate.now()): AddBookResult =
        addBookMutex.withLock {
            val existingBooks = bookDao.getAllBooksWithHistory().map { it.book }
            val duplicate = BookDuplicateMatcher.findDuplicate(book, existingBooks)
            if (duplicate != null) {
                return@withLock AddBookResult.Duplicate(duplicate)
            }

            val now = System.currentTimeMillis()
            val todayEpochDay = today.toEpochDay()
            val prepared = when (book.status) {
                ReadingStatus.READING -> book.copy(
                    startedAt = book.startedAt ?: todayEpochDay,
                    createdAt = now,
                    updatedAt = now
                )
                ReadingStatus.READ -> book.copy(
                    startedAt = book.startedAt ?: todayEpochDay,
                    finishedAt = book.finishedAt ?: todayEpochDay,
                    currentPage = if (book.totalPages > 0) book.totalPages else book.currentPage,
                    currentDurationMinutes = if (book.totalDurationMinutes > 0) {
                        book.totalDurationMinutes
                    } else {
                        book.currentDurationMinutes
                    },
                    createdAt = now,
                    updatedAt = now
                )
                else -> book.copy(createdAt = now, updatedAt = now)
            }
            val bookId = bookDao.insertBook(prepared)
            preferencesRepository.clearDeletedBookTombstone(backupManager.bookKey(prepared))

            when (prepared.status) {
                ReadingStatus.READING -> {
                    bookDao.insertHistoryEntry(
                        ReadingHistoryEntity(
                            bookId = bookId,
                            recordedAt = now,
                            pageNumber = prepared.currentPage.takeIf { it > 0 },
                            note = "Leitura iniciada",
                            entryType = HistoryEntryType.STARTED
                        )
                    )
                }
                ReadingStatus.READ -> {
                    bookDao.insertHistoryEntry(
                        ReadingHistoryEntity(
                            bookId = bookId,
                            recordedAt = now,
                            pageNumber = prepared.totalPages.takeIf { it > 0 },
                            percentage = 100f,
                            note = "Leitura concluída",
                            entryType = HistoryEntryType.FINISHED
                        )
                    )
                }
                else -> Unit
            }
            AddBookResult.Added(bookId)
        }

    suspend fun updateBook(book: BookEntity) {
        val now = System.currentTimeMillis()
        val previous = bookDao.getBookById(book.id)
        val normalizedIsbn = book.isbn?.let { StatusTransitionHelper.normalizeIsbn(it) ?: it.trim().ifBlank { null } }
        val updated = book.copy(isbn = normalizedIsbn, updatedAt = now)
        if (previous != null) {
            val oldKey = backupManager.bookKey(previous)
            val newKey = backupManager.bookKey(updated)
            if (oldKey != newKey) {
                preferencesRepository.recordDeletedBookTombstone(oldKey, now)
                preferencesRepository.clearDeletedBookTombstone(newKey)
            }
        }
        bookDao.updateBook(updated)
    }

    suspend fun updateBookSeries(bookId: Long, seriesName: String?, seriesOrder: Float?) {
        val current = bookDao.getBookById(bookId) ?: return
        val cleanName = seriesName?.trim()?.takeIf { it.isNotEmpty() }
        val cleanOrder = if (cleanName != null) seriesOrder?.takeIf { it > 0f && it.isFinite() } else null
        bookDao.updateBook(
            current.copy(
                seriesName = cleanName,
                seriesOrder = cleanOrder,
                updatedAt = System.currentTimeMillis()
            )
        )
    }

    suspend fun exportBookNotesMarkdown(bookId: Long): String =
        enrichmentService.exportBookNotesMarkdown(bookId)

    suspend fun updateBookStatus(
        bookId: Long,
        newStatus: ReadingStatus,
        today: LocalDate = LocalDate.now()
    ) {
        val current = bookDao.getBookById(bookId) ?: return
        val now = System.currentTimeMillis()
        val transition = StatusTransitionHelper.transitionStatus(
            book = current,
            newStatus = newStatus,
            today = today,
            nowMillis = now
        )
        bookDao.updateBook(transition.updatedBook)
        if (newStatus == ReadingStatus.WANT_TO_READ) {
            val startOfTodayMillis = today
                .atStartOfDay(ZoneId.systemDefault())
                .toInstant()
                .toEpochMilli()
            bookDao.deleteAutoStatusEntriesSince(bookId, startOfTodayMillis)
        }
        if (transition.autoHistoryType != null && transition.autoHistoryNote != null) {
            bookDao.insertHistoryEntry(
                ReadingHistoryEntity(
                    bookId = bookId,
                    recordedAt = now,
                    pageNumber = transition.updatedBook.currentPage.takeIf { it > 0 },
                    percentage = if (transition.updatedBook.totalPages > 0) {
                        transition.updatedBook.progressFraction * 100f
                    } else if (newStatus == ReadingStatus.READ) {
                        100f
                    } else {
                        null
                    },
                    note = transition.autoHistoryNote,
                    entryType = transition.autoHistoryType
                )
            )
        }
    }

    suspend fun updateBookFormat(bookId: Long, format: BookFormat) {
        val current = bookDao.getBookById(bookId) ?: return
        bookDao.updateBook(current.copy(format = format, updatedAt = System.currentTimeMillis()))
    }

    suspend fun updateBookTotalTarget(
        bookId: Long,
        totalPages: Int? = null,
        totalDurationMinutes: Int? = null
    ) {
        val current = bookDao.getBookById(bookId) ?: return
        val newTotalPages = totalPages?.coerceAtLeast(0) ?: current.totalPages
        val newTotalDuration = totalDurationMinutes?.coerceAtLeast(0) ?: current.totalDurationMinutes

        val adjustedPage = when {
            current.status == ReadingStatus.READ && newTotalPages > 0 -> newTotalPages
            newTotalPages > 0 -> current.currentPage.coerceIn(0, newTotalPages)
            else -> current.currentPage
        }
        val adjustedDuration = when {
            current.status == ReadingStatus.READ && newTotalDuration > 0 -> newTotalDuration
            newTotalDuration > 0 -> current.currentDurationMinutes.coerceIn(0, newTotalDuration)
            else -> current.currentDurationMinutes
        }

        bookDao.updateBook(
            current.copy(
                totalPages = newTotalPages,
                currentPage = adjustedPage,
                totalDurationMinutes = newTotalDuration,
                currentDurationMinutes = adjustedDuration,
                updatedAt = System.currentTimeMillis()
            )
        )
    }

    suspend fun updateBookRatingAndReview(bookId: Long, rating: Float?, reviewComment: String?) {
        val current = bookDao.getBookById(bookId) ?: return
        val snapped = rating?.let { (round(it * 2f) / 2f).coerceIn(0.5f, 5f) }
        bookDao.updateBook(
            current.copy(
                rating = snapped?.let { round(it).toInt().coerceIn(1, 5) },
                halfStarRating = snapped,
                reviewComment = reviewComment?.trim()?.takeIf { it.isNotEmpty() },
                updatedAt = System.currentTimeMillis()
            )
        )
    }

    suspend fun toggleFavorite(bookId: Long) {
        val current = bookDao.getBookById(bookId) ?: return
        bookDao.updateBook(
            current.copy(
                isFavorite = !current.isFavorite,
                updatedAt = System.currentTimeMillis()
            )
        )
    }

    suspend fun toggleOwned(bookId: Long) {
        val current = bookDao.getBookById(bookId) ?: return
        bookDao.updateBook(
            current.copy(
                isOwned = !current.isOwned,
                updatedAt = System.currentTimeMillis()
            )
        )
    }

    suspend fun updateBookTags(bookId: Long, tags: List<String>) {
        val current = bookDao.getBookById(bookId) ?: return
        val cleaned = tags.map { it.trim() }
            .filter { it.isNotEmpty() }
            .distinctBy { it.lowercase() }
            .joinToString(", ")
        bookDao.updateBook(
            current.copy(
                tags = cleaned,
                updatedAt = System.currentTimeMillis()
            )
        )
    }

    suspend fun updateBookLoan(bookId: Long, lentTo: String?, lentAt: Long?) {
        val current = bookDao.getBookById(bookId) ?: return
        val cleanBorrower = lentTo?.trim()?.takeIf { it.isNotEmpty() }
        bookDao.updateBook(
            current.copy(
                lentTo = cleanBorrower,
                lentAt = if (cleanBorrower != null) (lentAt ?: LocalDate.now().toEpochDay()) else null,
                updatedAt = System.currentTimeMillis()
            )
        )
    }

    suspend fun startReread(bookId: Long, today: LocalDate = LocalDate.now()) {
        val current = bookDao.getBookById(bookId) ?: return
        val now = System.currentTimeMillis()
        val nextReread = current.rereadCount + 1
        bookDao.runInTransaction {
            bookDao.updateBook(
                current.copy(
                    status = ReadingStatus.READING,
                    currentPage = 0,
                    currentDurationMinutes = 0,
                    rereadCount = nextReread,
                    startedAt = today.toEpochDay(),
                    finishedAt = null,
                    updatedAt = now
                )
            )
            bookDao.insertHistoryEntry(
                ReadingHistoryEntity(
                    bookId = bookId,
                    recordedAt = now,
                    pageNumber = 0,
                    percentage = 0f,
                    note = "Releitura #$nextReread iniciada",
                    entryType = HistoryEntryType.STARTED
                )
            )
        }
    }

    suspend fun updateReadingDates(bookId: Long, startedAt: Long?, finishedAt: Long?) {
        val current = bookDao.getBookById(bookId) ?: return
        bookDao.updateBook(
            current.copy(
                startedAt = startedAt,
                finishedAt = finishedAt,
                updatedAt = System.currentTimeMillis()
            )
        )
    }

    /**
     * Adds a standalone note/quote (`HistoryEntryType.NOTE`) separate from reading progress.
     * An optional reference page can be recorded without altering the book's current progress.
     */
    suspend fun addBookNote(
        bookId: Long,
        note: String,
        referencePage: Int? = null,
        recordedAt: Long = System.currentTimeMillis()
    ) {
        val trimmed = note.trim()
        if (trimmed.isEmpty()) return
        val book = bookDao.getBookById(bookId) ?: return
        bookDao.insertHistoryEntry(
            ReadingHistoryEntity(
                bookId = bookId,
                recordedAt = recordedAt,
                pageNumber = referencePage?.takeIf { it > 0 },
                note = trimmed,
                entryType = HistoryEntryType.NOTE
            )
        )
        bookDao.updateBook(book.copy(updatedAt = System.currentTimeMillis()))
    }

    suspend fun addReadingHistoryEntry(
        bookId: Long,
        pageNumber: Int? = null,
        durationMinutes: Int? = null,
        percentage: Float? = null,
        note: String = "",
        recordedAt: Long = System.currentTimeMillis()
    ) {
        val book = bookDao.getBookById(bookId) ?: return
        val (resolvedPage, resolvedDuration, resolvedPct) = if (book.isAudiobook && (durationMinutes != null || pageNumber == null)) {
            val (dur, pct) = StatusTransitionHelper.resolveAudioProgress(
                durationInput = durationMinutes,
                percentageInput = percentage,
                totalDurationMinutes = book.totalDurationMinutes
            )
            Triple(null, dur, pct)
        } else {
            val (pg, pct) = StatusTransitionHelper.resolveProgress(
                pageInput = pageNumber,
                percentageInput = percentage,
                totalPages = book.totalPages
            )
            Triple(pg, durationMinutes, pct)
        }

        val entryType = if (resolvedPage != null || resolvedDuration != null || resolvedPct != null) {
            HistoryEntryType.PROGRESS
        } else {
            HistoryEntryType.NOTE
        }

        bookDao.insertHistoryEntry(
            ReadingHistoryEntity(
                bookId = bookId,
                recordedAt = recordedAt,
                pageNumber = resolvedPage,
                durationMinutes = resolvedDuration,
                percentage = resolvedPct,
                note = note.trim(),
                entryType = entryType
            )
        )

        bookDao.updateBook(
            book.copy(
                currentPage = resolvedPage ?: book.currentPage,
                currentDurationMinutes = resolvedDuration ?: book.currentDurationMinutes,
                updatedAt = System.currentTimeMillis()
            )
        )
    }

    suspend fun updateReadingHistoryEntry(entry: ReadingHistoryEntity) {
        if (entry.entryType == HistoryEntryType.NOTE) {
            bookDao.updateHistoryEntry(
                entry.copy(
                    pageNumber = entry.pageNumber?.takeIf { it > 0 },
                    durationMinutes = null,
                    percentage = null,
                    note = entry.note.trim()
                )
            )
            val book = bookDao.getBookById(entry.bookId)
            if (book != null) {
                bookDao.updateBook(book.copy(updatedAt = System.currentTimeMillis()))
            }
            return
        }

        val book = bookDao.getBookById(entry.bookId)
        val normalizedEntry = if (book != null) {
            if (book.isAudiobook && (entry.durationMinutes != null || entry.pageNumber == null)) {
                val (dur, pct) = StatusTransitionHelper.resolveAudioProgress(
                    durationInput = entry.durationMinutes,
                    percentageInput = entry.percentage,
                    totalDurationMinutes = book.totalDurationMinutes
                )
                entry.copy(pageNumber = null, durationMinutes = dur, percentage = pct)
            } else {
                val (pg, pct) = StatusTransitionHelper.resolveProgress(
                    pageInput = entry.pageNumber,
                    percentageInput = entry.percentage,
                    totalPages = book.totalPages
                )
                entry.copy(pageNumber = pg, percentage = pct)
            }
        } else {
            entry
        }
        bookDao.updateHistoryEntry(normalizedEntry)
        recalculateBookProgressFromHistory(entry.bookId)
    }

    suspend fun deleteReadingHistoryEntry(entryId: Long) {
        val existing = bookDao.getHistoryEntryById(entryId)
        bookDao.deleteHistoryEntryById(entryId)
        if (existing != null && existing.entryType != HistoryEntryType.NOTE) {
            recalculateBookProgressFromHistory(
                bookId = existing.bookId,
                deletedEntryType = existing.entryType
            )
        }
    }

    private suspend fun recalculateBookProgressFromHistory(
        bookId: Long,
        deletedEntryType: HistoryEntryType? = null
    ) {
        val book = bookDao.getBookById(bookId) ?: return
        val remaining = bookDao.getHistoryForBookOnce(bookId)
            .filter { it.entryType != HistoryEntryType.NOTE }

        var newStatus = book.status
        var newStartedAt = book.startedAt
        var newFinishedAt = book.finishedAt

        if (remaining.isEmpty()) {
            // Only revert to WANT_TO_READ if the book wasn't already READ (unless its FINISHED entry was deleted)
            // and wasn't ABANDONED.
            if (book.status != ReadingStatus.ABANDONED &&
                (book.status != ReadingStatus.READ || deletedEntryType == HistoryEntryType.FINISHED)
            ) {
                newStatus = ReadingStatus.WANT_TO_READ
                newStartedAt = null
                newFinishedAt = null
            }
        } else {
            if (deletedEntryType == HistoryEntryType.STARTED &&
                remaining.none { it.entryType == HistoryEntryType.STARTED }
            ) {
                newStartedAt = null
                if (newFinishedAt == null && newStatus == ReadingStatus.READING) {
                    newStatus = ReadingStatus.WANT_TO_READ
                }
            }
            if (deletedEntryType == HistoryEntryType.FINISHED &&
                remaining.none { it.entryType == HistoryEntryType.FINISHED }
            ) {
                newFinishedAt = null
                if (newStatus == ReadingStatus.READ) {
                    newStatus = if (newStartedAt != null) ReadingStatus.READING else ReadingStatus.WANT_TO_READ
                }
            }
            if (newStartedAt == null &&
                newFinishedAt == null &&
                newStatus != ReadingStatus.ABANDONED &&
                newStatus != ReadingStatus.READ
            ) {
                newStatus = ReadingStatus.WANT_TO_READ
            }
        }

        val clampedPage: Int
        val clampedDuration: Int
        if (newStatus == ReadingStatus.READ) {
            clampedPage = if (book.totalPages > 0) book.totalPages else book.currentPage
            clampedDuration = if (book.totalDurationMinutes > 0) book.totalDurationMinutes else book.currentDurationMinutes
        } else {
            val latestPage = remaining.firstNotNullOfOrNull { entry ->
                entry.pageNumber ?: entry.percentage?.let { pct ->
                    if (book.totalPages > 0) round((pct / 100f) * book.totalPages).toInt() else null
                }
            } ?: 0

            val latestDuration = remaining.firstNotNullOfOrNull { entry ->
                entry.durationMinutes ?: entry.percentage?.let { pct ->
                    if (book.totalDurationMinutes > 0) round((pct / 100f) * book.totalDurationMinutes).toInt() else null
                }
            } ?: 0

            clampedPage = if (book.totalPages > 0) latestPage.coerceIn(0, book.totalPages) else latestPage.coerceAtLeast(0)
            clampedDuration = if (book.totalDurationMinutes > 0) {
                latestDuration.coerceIn(0, book.totalDurationMinutes)
            } else {
                latestDuration.coerceAtLeast(0)
            }
        }

        if (book.status != newStatus ||
            book.startedAt != newStartedAt ||
            book.finishedAt != newFinishedAt ||
            book.currentPage != clampedPage ||
            book.currentDurationMinutes != clampedDuration
        ) {
            bookDao.updateBook(
                book.copy(
                    status = newStatus,
                    startedAt = newStartedAt,
                    finishedAt = newFinishedAt,
                    currentPage = clampedPage,
                    currentDurationMinutes = clampedDuration,
                    updatedAt = System.currentTimeMillis()
                )
            )
        }
    }

    suspend fun deleteBook(bookId: Long) {
        val existing = bookDao.getBookById(bookId)
        if (existing != null) {
            preferencesRepository.recordDeletedBookTombstone(
                bookKey = backupManager.bookKey(existing),
                deletedAt = System.currentTimeMillis()
            )
        }
        bookDao.deleteBookById(bookId)
    }

    suspend fun findByIsbn(isbn: String): BookEntity? {
        val normalized = StatusTransitionHelper.normalizeIsbn(isbn) ?: return null
        return bookDao.getBookByIsbn(normalized)
    }

    // --- Backup, Sync & CSV ---

    suspend fun exportCsv(csvImporter: SkoobCsvImporter = SkoobCsvImporter()): String =
        backupSyncDelegate.exportCsv(csvImporter)

    suspend fun exportBackupJson(): String =
        backupSyncDelegate.exportBackupJson()

    suspend fun mergeWithRemoteAndPrepareUpload(remoteRawJson: String?): Result<Pair<String, Int>> =
        backupSyncDelegate.mergeWithRemoteAndPrepareUpload(remoteRawJson)

    suspend fun prepareRemoteSync(remoteRawJson: String?): Result<RemoteSyncPreparation> =
        backupSyncDelegate.prepareRemoteSync(remoteRawJson)

    suspend fun importBackupJson(rawJson: String): Result<Int> =
        backupSyncDelegate.importBackupJson(rawJson)

    suspend fun importFromCsv(
        rawCsv: String,
        csvImporter: SkoobCsvImporter = SkoobCsvImporter()
    ): Result<CsvImportSummary> =
        backupSyncDelegate.importFromCsv(rawCsv, csvImporter)

    suspend fun enrichImportedBooks(
        bookIds: List<Long>,
        lookupService: BookLookupService,
        onProgress: (done: Int, total: Int) -> Unit = { _, _ -> }
    ) = enrichmentService.enrichImportedBooks(bookIds, lookupService, onProgress)

    // --- Character Map & Relations ---

    fun observeCharactersForBook(bookId: Long): Flow<List<BookCharacterEntity>> =
        characterDelegate.observeCharactersForBook(bookId)

    fun observeRelationsForBook(bookId: Long): Flow<List<CharacterRelationEntity>> =
        characterDelegate.observeRelationsForBook(bookId)

    fun observeCharacterCount(bookId: Long): Flow<Int> =
        characterDelegate.observeCharacterCount(bookId)

    fun observeRelationCount(bookId: Long): Flow<Int> =
        characterDelegate.observeRelationCount(bookId)

    fun observeCharacterCountsByBook(): Flow<Map<Long, Int>> =
        characterDelegate.observeCharacterCountsByBook()

    fun observeAllCharacterSyncStamps(): Flow<List<CharacterSyncStamp>> =
        characterDelegate.observeAllCharacterSyncStamps()

    fun observeAllRelationSyncStamps(): Flow<List<RelationSyncStamp>> =
        characterDelegate.observeAllRelationSyncStamps()

    suspend fun addCharacter(
        bookId: Long,
        name: String,
        alias: String?,
        description: String,
        role: CharacterRole,
        customGroup: String? = null,
        customColorHex: String? = null
    ): Long = characterDelegate.addCharacter(
        bookId = bookId,
        name = name,
        alias = alias,
        description = description,
        role = role,
        customGroup = customGroup,
        customColorHex = customColorHex
    )

    suspend fun updateCharacter(character: BookCharacterEntity) =
        characterDelegate.updateCharacter(character)

    suspend fun updateCharacterPosition(characterId: Long, posX: Float, posY: Float, bookId: Long? = null) =
        characterDelegate.updateCharacterPosition(characterId, posX, posY, bookId)

    suspend fun updateCharacterPositions(positions: Map<Long, Pair<Float, Float>>, bookId: Long? = null) =
        characterDelegate.updateCharacterPositions(positions, bookId)

    suspend fun deleteCharacter(bookId: Long, characterId: Long) =
        characterDelegate.deleteCharacter(bookId, characterId)

    suspend fun addRelation(
        bookId: Long,
        fromCharacterId: Long,
        toCharacterId: Long,
        label: String,
        relationType: RelationType,
        isDirected: Boolean
    ): Long = characterDelegate.addRelation(
        bookId = bookId,
        fromCharacterId = fromCharacterId,
        toCharacterId = toCharacterId,
        label = label,
        relationType = relationType,
        isDirected = isDirected
    )

    suspend fun updateRelation(relation: CharacterRelationEntity) =
        characterDelegate.updateRelation(relation)

    suspend fun deleteRelation(bookId: Long, relationId: Long) =
        characterDelegate.deleteRelation(bookId, relationId)

    suspend fun autoLayoutCharacters(bookId: Long) =
        characterDelegate.autoLayoutCharacters(bookId)

    suspend fun importCharactersFromBook(sourceBookId: Long, targetBookId: Long): Pair<Int, Int> =
        characterDelegate.importCharactersFromBook(sourceBookId, targetBookId)

    suspend fun exportCharacterMapJson(bookId: Long): String =
        characterDelegate.exportCharacterMapJson(bookId)

    suspend fun importCharacterMapJson(bookId: Long, rawJson: String): Result<Pair<Int, Int>> =
        characterDelegate.importCharacterMapJson(bookId, rawJson)
}
