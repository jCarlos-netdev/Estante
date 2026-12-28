package com.carlos.estante.data.repository

import com.carlos.estante.data.backup.BackupManager
import com.carlos.estante.data.backup.CsvImportSummary
import com.carlos.estante.data.backup.SkoobCsvImporter
import com.carlos.estante.data.backup.toBackupBook
import com.carlos.estante.data.backup.toEntityPair
import com.carlos.estante.data.local.BookDao
import com.carlos.estante.data.local.CharacterDao
import com.carlos.estante.data.local.UserPreferencesRepository
import com.carlos.estante.data.local.entity.BookWithHistory
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

data class RemoteSyncPreparation(
    val backupJson: String,
    val totalBooks: Int,
    val needsRemoteUpload: Boolean
)

internal class BookBackupSyncDelegate(
    private val bookDao: BookDao,
    private val characterDao: CharacterDao,
    private val preferencesRepository: UserPreferencesRepository,
    private val backupManager: BackupManager,
    private val characterDelegate: CharacterMapRepositoryDelegate,
    private val syncMutex: Mutex
) {
    suspend fun exportCsv(csvImporter: SkoobCsvImporter = SkoobCsvImporter()): String {
        val all = bookDao.getAllBooksWithHistory().map { it.book }
        return csvImporter.exportToCsv(all)
    }

    suspend fun exportBackupJson(): String {
        val all = bookDao.getAllBooksWithHistory()
        val goal = preferencesRepository.getAnnualReadingGoal()
        val charsByBook = characterDao.getAllCharactersOnce().groupBy { it.bookId }
        val relsByBook = characterDao.getAllRelationsOnce().groupBy { it.bookId }
        val tombstones = preferencesRepository.getDeletedBookTombstones()
        val charMapTs = preferencesRepository.getCharacterMapUpdatedAtMap()
        return backupManager.exportToJson(
            booksWithHistory = all,
            annualGoal = goal,
            charactersByBook = charsByBook,
            relationsByBook = relsByBook,
            deletedBooks = tombstones,
            characterMapUpdatedAtByKey = charMapTs
        )
    }

    suspend fun mergeWithRemoteAndPrepareUpload(remoteRawJson: String?): Result<Pair<String, Int>> =
        prepareRemoteSync(remoteRawJson).map { it.backupJson to it.totalBooks }

    /**
     * Merges local books/history/characters with an existing remote JSON backup (if any),
     * respecting deletion tombstones so deleted books never resurrect.
     * Updates local Room DB in-place if remote contained additions, updates, or deletions,
     * and returns the merged JSON plus whether remote actually needs an upload.
     */
    suspend fun prepareRemoteSync(remoteRawJson: String?): Result<RemoteSyncPreparation> =
        syncMutex.withLock {
            runCatching {
                val localBooks = bookDao.getAllBooksWithHistory()
                val localGoal = preferencesRepository.getAnnualReadingGoal()
                val localCharsByBook = characterDao.getAllCharactersOnce().groupBy { it.bookId }
                val localRelsByBook = characterDao.getAllRelationsOnce().groupBy { it.bookId }
                val localTombstones = preferencesRepository.getDeletedBookTombstones()
                val localCharMapTs = preferencesRepository.getCharacterMapUpdatedAtMap()
                val localBackup = backupManager.buildBackup(
                    booksWithHistory = localBooks,
                    annualGoal = localGoal,
                    charactersByBook = localCharsByBook,
                    relationsByBook = localRelsByBook,
                    deletedBooks = localTombstones,
                    characterMapUpdatedAtByKey = localCharMapTs
                )

                if (remoteRawJson.isNullOrBlank()) {
                    return@runCatching RemoteSyncPreparation(
                        backupJson = backupManager.serialize(localBackup),
                        totalBooks = localBackup.books.size,
                        needsRemoteUpload = localBackup.books.isNotEmpty() || localBackup.deletedBooks.isNotEmpty()
                    )
                }

                // Never silently overwrite remote backup if remote JSON fails to parse
                val remoteBackup = backupManager.parseFromJson(remoteRawJson).getOrThrow()

                val merged = backupManager.mergeBackups(local = localBackup, remote = remoteBackup)

                if (merged.mergedBackup.deletedBooks != localTombstones) {
                    preferencesRepository.setDeletedBookTombstones(merged.mergedBackup.deletedBooks)
                }

                // Only touch local Room DB if remote actually brought new books, newer fields/history, or deletions.
                // Crucially, update existing books IN-PLACE inside a single transaction so Room IDs never change
                // and the UI updates atomically.
                if (merged.hasRemoteChangesForLocal) {
                    val localByKey = localBooks.associateBy {
                        backupManager.bookKey(it.book)
                    }
                    val mergedKeys = merged.mergedBackup.books.map { backupManager.bookKey(it) }.toSet()

                    bookDao.runInTransaction {
                        // Remove any local book that was deleted remotely (tombstoned)
                        localByKey.forEach { (key, localItem) ->
                            if (key !in mergedKeys) {
                                bookDao.deleteBookById(localItem.book.id)
                            }
                        }

                        merged.mergedBackup.books.forEach { mergedBook ->
                            val key = backupManager.bookKey(mergedBook)
                            val existingLocal = localByKey[key]
                            val (mergedEntity, mergedHistory) = mergedBook.toEntityPair()
                            if (existingLocal == null) {
                                val newId = bookDao.insertBook(mergedEntity.copy(id = 0))
                                mergedHistory.forEach { entry ->
                                    bookDao.insertHistoryEntry(entry.copy(id = 0, bookId = newId))
                                }
                                characterDelegate.insertBackupCharactersAndRelations(
                                    bookId = newId,
                                    backupCharacters = mergedBook.characters,
                                    backupRelations = mergedBook.characterRelations
                                )
                            } else {
                                val preservedBookId = existingLocal.book.id
                                val existingBackup = existingLocal.toBackupBook(
                                    characters = localCharsByBook[preservedBookId].orEmpty(),
                                    relations = localRelsByBook[preservedBookId].orEmpty(),
                                    characterMapUpdatedAt = localCharMapTs[key] ?: 0L
                                )
                                if (existingBackup != mergedBook) {
                                    bookDao.updateBook(mergedEntity.copy(id = preservedBookId))
                                    val existingHistorySignatures = existingLocal.history.map { e ->
                                        listOf(e.recordedAt / 1000L, e.entryType.name, e.pageNumber, e.durationMinutes, e.note.trim())
                                    }.toSet()
                                    mergedHistory.forEach { entry ->
                                        val sig = listOf(
                                            entry.recordedAt / 1000L,
                                            entry.entryType.name,
                                            entry.pageNumber,
                                            entry.durationMinutes,
                                            entry.note.trim()
                                        )
                                        if (sig !in existingHistorySignatures) {
                                            bookDao.insertHistoryEntry(entry.copy(id = 0, bookId = preservedBookId))
                                        }
                                    }
                                    characterDelegate.syncBackupCharactersIntoBook(
                                        bookId = preservedBookId,
                                        backupCharacters = mergedBook.characters,
                                        backupRelations = mergedBook.characterRelations
                                    )
                                }
                            }
                        }
                    }
                    merged.mergedBackup.books.forEach { mergedBook ->
                        if (mergedBook.characterMapUpdatedAt > 0L) {
                            preferencesRepository.recordCharacterMapUpdatedAt(
                                backupManager.bookKey(mergedBook),
                                mergedBook.characterMapUpdatedAt
                            )
                        }
                    }
                    if (merged.mergedBackup.annualReadingGoal != localGoal) {
                        preferencesRepository.setAnnualReadingGoal(merged.mergedBackup.annualReadingGoal)
                    }
                }

                RemoteSyncPreparation(
                    backupJson = backupManager.serialize(merged.mergedBackup),
                    totalBooks = merged.totalBooks,
                    needsRemoteUpload = merged.hasLocalChangesForRemote
                )
            }
        }

    suspend fun importBackupJson(rawJson: String): Result<Int> = syncMutex.withLock {
        backupManager.parseFromJson(rawJson).map { backup ->
            val now = System.currentTimeMillis()
            val previousLocalBooks = bookDao.getAllBooksWithHistory().map { it.book }
            val importedKeys = backup.books.map { backupManager.bookKey(it) }.toSet()
            val updatedTombstones = preferencesRepository.getDeletedBookTombstones().toMutableMap()
            backup.deletedBooks.forEach { (key, ts) ->
                val prev = updatedTombstones[key] ?: 0L
                if (ts > prev) updatedTombstones[key] = ts
            }
            // Mark any previously present local book that was intentionally removed by this restore as deleted
            previousLocalBooks.forEach { oldBook ->
                val key = backupManager.bookKey(oldBook)
                if (key !in importedKeys) {
                    updatedTombstones[key] = now
                }
            }
            // Clear tombstones for books that are present in the imported backup
            importedKeys.forEach { updatedTombstones.remove(it) }

            // Persist tombstones & character map timestamps BEFORE replacing Room rows so auto-sync stays consistent
            val restoredCharMapTs = buildMap<String, Long> {
                backup.books.forEach { backupBook ->
                    val ts = maxOf(
                        backupBook.characterMapUpdatedAt,
                        backupBook.characters.maxOfOrNull { it.updatedAt } ?: 0L
                    )
                    if (ts > 0L) {
                        put(backupManager.bookKey(backupBook), ts)
                    }
                }
            }
            preferencesRepository.setDeletedBookTombstones(updatedTombstones)
            preferencesRepository.setCharacterMapUpdatedAtMap(restoredCharMapTs)
            bookDao.runInTransaction {
                bookDao.deleteAllBooks()
                backup.books.forEach { backupBook ->
                    val (bookEntity, historyEntities) = backupBook.toEntityPair()
                    val insertedBookId = bookDao.insertBook(bookEntity.copy(id = 0))
                    historyEntities.forEach { entry ->
                        bookDao.insertHistoryEntry(entry.copy(id = 0, bookId = insertedBookId))
                    }
                    characterDelegate.insertBackupCharactersAndRelations(
                        bookId = insertedBookId,
                        backupCharacters = backupBook.characters,
                        backupRelations = backupBook.characterRelations
                    )
                }
            }
            preferencesRepository.setAnnualReadingGoal(backup.annualReadingGoal)
            backup.books.size
        }
    }

    /**
     * Imports books from a Skoob or Goodreads CSV export without deleting or duplicating
     * existing local books. Existing books only have missing metadata filled in-place.
     */
    suspend fun importFromCsv(
        rawCsv: String,
        csvImporter: SkoobCsvImporter = SkoobCsvImporter()
    ): Result<CsvImportSummary> = syncMutex.withLock {
        csvImporter.parse(rawCsv).map { parsed ->
            val existingAll = bookDao.getAllBooksWithHistory()
            val existingByKey = existingAll
                .associateBy { backupManager.bookKey(it.toBackupBook()) }
                .toMutableMap()

            var added = 0
            var updated = 0
            var skipped = parsed.skippedRows
            val importedBookIds = mutableListOf<Long>()
            val importedKeys = mutableListOf<String>()

            bookDao.runInTransaction {
                parsed.books.forEach { item ->
                    val incoming = item.book
                    val incomingKey = backupManager.bookKey(
                        BookWithHistory(incoming, emptyList()).toBackupBook()
                    )
                    val existing = existingByKey[incomingKey]

                    if (existing == null) {
                        val newId = bookDao.insertBook(incoming.copy(id = 0))
                        item.initialHistory?.let { entry ->
                            bookDao.insertHistoryEntry(entry.copy(id = 0, bookId = newId))
                        }
                        val savedEntity = incoming.copy(id = newId)
                        existingByKey[incomingKey] = BookWithHistory(
                            book = savedEntity,
                            history = emptyList()
                        )
                        importedBookIds.add(newId)
                        importedKeys.add(incomingKey)
                        added++
                    } else {
                        val local = existing.book
                        val merged = local.copy(
                            isbn = local.isbn ?: incoming.isbn,
                            publisher = local.publisher ?: incoming.publisher,
                            publishedYear = local.publishedYear ?: incoming.publishedYear,
                            totalPages = if (local.totalPages > 0) local.totalPages else incoming.totalPages,
                            rating = local.rating ?: incoming.rating,
                            halfStarRating = local.halfStarRating ?: incoming.halfStarRating,
                            reviewComment = local.reviewComment ?: incoming.reviewComment,
                            isFavorite = local.isFavorite || incoming.isFavorite,
                            isOwned = local.isOwned || incoming.isOwned,
                            tags = local.tags.ifBlank { incoming.tags },
                            finishedAt = local.finishedAt ?: incoming.finishedAt,
                            updatedAt = System.currentTimeMillis()
                        )
                        val changed = merged.isbn != local.isbn ||
                            merged.publisher != local.publisher ||
                            merged.publishedYear != local.publishedYear ||
                            merged.totalPages != local.totalPages ||
                            merged.rating != local.rating ||
                            merged.halfStarRating != local.halfStarRating ||
                            merged.reviewComment != local.reviewComment ||
                            merged.isFavorite != local.isFavorite ||
                            merged.isOwned != local.isOwned ||
                            merged.tags != local.tags ||
                            merged.finishedAt != local.finishedAt

                        if (changed) {
                            bookDao.updateBook(merged)
                            existingByKey[incomingKey] = existing.copy(book = merged)
                            updated++
                        } else {
                            skipped++
                        }
                    }
                }
            }

            importedKeys.forEach { key ->
                preferencesRepository.clearDeletedBookTombstone(key)
            }

            CsvImportSummary(
                addedCount = added,
                updatedCount = updated,
                skippedCount = skipped,
                importedBookIds = importedBookIds
            )
        }
    }
}
