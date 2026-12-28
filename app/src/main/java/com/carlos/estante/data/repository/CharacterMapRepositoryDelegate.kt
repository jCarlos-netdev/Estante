package com.carlos.estante.data.repository

import com.carlos.estante.data.backup.BackupCharacter
import com.carlos.estante.data.backup.BackupCharacterRelation
import com.carlos.estante.data.backup.BackupManager
import com.carlos.estante.data.backup.CharacterMapExchange
import com.carlos.estante.data.local.BookDao
import com.carlos.estante.data.local.CharacterDao
import com.carlos.estante.data.local.CharacterSyncStamp
import com.carlos.estante.data.local.RelationSyncStamp
import com.carlos.estante.data.local.UserPreferencesRepository
import com.carlos.estante.data.local.entity.BookCharacterEntity
import com.carlos.estante.data.local.entity.CharacterRelationEntity
import com.carlos.estante.data.local.model.CharacterRole
import com.carlos.estante.data.local.model.RelationType
import com.carlos.estante.ui.characters.CharacterGraphPhysics
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json

internal class CharacterMapRepositoryDelegate(
    private val bookDao: BookDao,
    private val characterDao: CharacterDao,
    private val preferencesRepository: UserPreferencesRepository,
    private val backupManager: BackupManager,
    private val syncMutex: Mutex
) {
    fun observeCharactersForBook(bookId: Long): Flow<List<BookCharacterEntity>> =
        characterDao.observeCharactersForBook(bookId)

    fun observeRelationsForBook(bookId: Long): Flow<List<CharacterRelationEntity>> =
        characterDao.observeRelationsForBook(bookId)

    fun observeCharacterCount(bookId: Long): Flow<Int> =
        characterDao.observeCharacterCount(bookId)

    fun observeRelationCount(bookId: Long): Flow<Int> =
        characterDao.observeRelationCount(bookId)

    fun observeCharacterCountsByBook(): Flow<Map<Long, Int>> =
        characterDao.observeCharacterCountsByBook().map { list ->
            list.associate { it.bookId to it.characterCount }
        }

    fun observeAllCharacterSyncStamps(): Flow<List<CharacterSyncStamp>> =
        characterDao.observeAllCharacterSyncStamps()

    fun observeAllRelationSyncStamps(): Flow<List<RelationSyncStamp>> =
        characterDao.observeAllRelationSyncStamps()

    suspend fun addCharacter(
        bookId: Long,
        name: String,
        alias: String?,
        description: String,
        role: CharacterRole,
        customGroup: String? = null,
        customColorHex: String? = null
    ): Long {
        val trimmedName = name.trim()
        require(trimmedName.isNotEmpty()) { "O nome do personagem não pode ficar vazio." }
        val existing = characterDao.getCharactersForBookOnce(bookId)
        val duplicate = existing.firstOrNull { it.name.trim().equals(trimmedName, ignoreCase = true) }
        if (duplicate != null) return duplicate.id
        val (spawnX, spawnY) = CharacterGraphPhysics.computeNonOverlappingSpawn(existing)
        val now = System.currentTimeMillis()
        val id = characterDao.insertCharacter(
            BookCharacterEntity(
                bookId = bookId,
                name = trimmedName,
                alias = alias?.trim()?.takeIf { it.isNotEmpty() },
                description = description.trim(),
                role = role,
                customGroup = customGroup?.trim()?.takeIf { it.isNotEmpty() },
                customColorHex = customColorHex?.trim()?.takeIf { it.isNotEmpty() },
                posX = spawnX,
                posY = spawnY,
                createdAt = now,
                updatedAt = now
            )
        )
        touchBookUpdatedAt(bookId, markCharacterMapUpdated = true)
        return id
    }

    suspend fun updateCharacter(character: BookCharacterEntity) {
        val trimmedName = character.name.trim()
        require(trimmedName.isNotEmpty()) { "O nome do personagem não pode ficar vazio." }
        characterDao.updateCharacter(
            character.copy(
                name = trimmedName,
                alias = character.alias?.trim()?.takeIf { it.isNotEmpty() },
                description = character.description.trim(),
                customGroup = character.customGroup?.trim()?.takeIf { it.isNotEmpty() },
                customColorHex = character.customColorHex?.trim()?.takeIf { it.isNotEmpty() },
                updatedAt = System.currentTimeMillis()
            )
        )
        touchBookUpdatedAt(character.bookId, markCharacterMapUpdated = true)
    }

    suspend fun updateCharacterPosition(characterId: Long, posX: Float, posY: Float, bookId: Long? = null) {
        if (!posX.isFinite() || !posY.isFinite()) return
        characterDao.updateCharacterPosition(characterId, posX, posY)
        val resolvedBookId = bookId ?: characterDao.getBookIdForCharacter(characterId)
        if (resolvedBookId != null) {
            touchBookUpdatedAt(resolvedBookId, markCharacterMapUpdated = true)
        }
    }

    suspend fun updateCharacterPositions(positions: Map<Long, Pair<Float, Float>>, bookId: Long? = null) {
        val safePositions = positions.filterValues { (x, y) -> x.isFinite() && y.isFinite() }
        if (safePositions.isEmpty()) return
        val now = System.currentTimeMillis()
        characterDao.runInTransaction {
            safePositions.forEach { (id, pos) ->
                characterDao.updateCharacterPosition(id, pos.first, pos.second, now)
            }
        }
        val resolvedBookId = bookId ?: characterDao.getAllCharactersOnce()
            .firstOrNull { it.id in safePositions.keys }?.bookId
        if (resolvedBookId != null) {
            touchBookUpdatedAt(resolvedBookId, markCharacterMapUpdated = true)
        }
    }

    suspend fun deleteCharacter(bookId: Long, characterId: Long) {
        characterDao.deleteCharacterById(characterId)
        touchBookUpdatedAt(bookId, markCharacterMapUpdated = true)
    }

    suspend fun addRelation(
        bookId: Long,
        fromCharacterId: Long,
        toCharacterId: Long,
        label: String,
        relationType: RelationType,
        isDirected: Boolean
    ): Long {
        if (fromCharacterId == toCharacterId) return -1L
        val id = characterDao.insertRelation(
            CharacterRelationEntity(
                bookId = bookId,
                fromCharacterId = fromCharacterId,
                toCharacterId = toCharacterId,
                label = label.trim().ifBlank { relationType.label },
                relationType = relationType,
                isDirected = isDirected
            )
        )
        touchBookUpdatedAt(bookId, markCharacterMapUpdated = true)
        return id
    }

    suspend fun updateRelation(relation: CharacterRelationEntity) {
        characterDao.updateRelation(
            relation.copy(label = relation.label.trim().ifBlank { relation.relationType.label })
        )
        touchBookUpdatedAt(relation.bookId, markCharacterMapUpdated = true)
    }

    suspend fun deleteRelation(bookId: Long, relationId: Long) {
        characterDao.deleteRelationById(relationId)
        touchBookUpdatedAt(bookId, markCharacterMapUpdated = true)
    }

    /**
     * Arranges all characters of a book using force-directed physics (strong pairwise repulsion +
     * spring attraction along relations + overlap separation) so nodes never crowd or overlap.
     */
    suspend fun autoLayoutCharacters(bookId: Long) {
        val characters = characterDao.getCharactersForBookOnce(bookId)
        if (characters.isEmpty()) return
        val relations = characterDao.getRelationsForBookOnce(bookId)
        val layout = CharacterGraphPhysics.computeForceDirectedLayout(characters, relations)

        val now = System.currentTimeMillis()
        characterDao.runInTransaction {
            layout.forEach { (id, pos) ->
                if (pos.first.isFinite() && pos.second.isFinite()) {
                    characterDao.updateCharacterPosition(id, pos.first, pos.second, now)
                }
            }
        }
        touchBookUpdatedAt(bookId, markCharacterMapUpdated = true)
    }

    /**
     * Imports characters and their relations from another book (ideal for book series/trilogies),
     * skipping duplicates by normalized name and remapping relation IDs cleanly.
     */
    suspend fun importCharactersFromBook(sourceBookId: Long, targetBookId: Long): Pair<Int, Int> {
        if (sourceBookId == targetBookId) return 0 to 0
        val sourceChars = characterDao.getCharactersForBookOnce(sourceBookId)
        if (sourceChars.isEmpty()) return 0 to 0
        val sourceRels = characterDao.getRelationsForBookOnce(sourceBookId)

        var addedChars = 0
        var addedRels = 0
        characterDao.runInTransaction {
            val targetExistingChars = characterDao.getCharactersForBookOnce(targetBookId)
            val targetIdByNormName = targetExistingChars
                .associate { it.name.trim().lowercase() to it.id }
                .toMutableMap()
            val sourceToTargetId = mutableMapOf<Long, Long>()

            sourceChars.forEach { src ->
                val norm = src.name.trim().lowercase()
                val existingTargetId = targetIdByNormName[norm]
                if (existingTargetId != null) {
                    sourceToTargetId[src.id] = existingTargetId
                } else {
                    val newId = characterDao.insertCharacter(
                        src.copy(
                            id = 0,
                            bookId = targetBookId,
                            createdAt = System.currentTimeMillis(),
                            updatedAt = System.currentTimeMillis()
                        )
                    )
                    targetIdByNormName[norm] = newId
                    sourceToTargetId[src.id] = newId
                    addedChars++
                }
            }

            val existingTargetRelSigs = characterDao.getRelationsForBookOnce(targetBookId).map {
                listOf(it.fromCharacterId, it.toCharacterId, it.label.trim().lowercase())
            }.toMutableSet()

            sourceRels.forEach { rel ->
                val newFrom = sourceToTargetId[rel.fromCharacterId] ?: return@forEach
                val newTo = sourceToTargetId[rel.toCharacterId] ?: return@forEach
                val sig = listOf(newFrom, newTo, rel.label.trim().lowercase())
                if (newFrom != newTo && sig !in existingTargetRelSigs) {
                    characterDao.insertRelation(
                        rel.copy(
                            id = 0,
                            bookId = targetBookId,
                            fromCharacterId = newFrom,
                            toCharacterId = newTo,
                            createdAt = System.currentTimeMillis()
                        )
                    )
                    existingTargetRelSigs.add(sig)
                    addedRels++
                }
            }
        }

        if (addedChars > 0 || addedRels > 0) {
            touchBookUpdatedAt(targetBookId, markCharacterMapUpdated = true)
        }
        return addedChars to addedRels
    }

    suspend fun exportCharacterMapJson(bookId: Long): String {
        val book = bookDao.getBookById(bookId)
        val chars = characterDao.getCharactersForBookOnce(bookId)
        val rels = characterDao.getRelationsForBookOnce(bookId)
        val nameById = chars.associate { it.id to it.name }
        val payload = CharacterMapExchange(
            bookTitle = book?.title.orEmpty(),
            characters = chars.map {
                BackupCharacter(
                    name = it.name,
                    alias = it.alias,
                    description = it.description,
                    role = it.role,
                    customGroup = it.customGroup,
                    customColorHex = it.customColorHex,
                    posX = it.posX,
                    posY = it.posY,
                    createdAt = it.createdAt,
                    updatedAt = it.updatedAt
                )
            },
            relations = rels.mapNotNull { rel ->
                val from = nameById[rel.fromCharacterId] ?: return@mapNotNull null
                val to = nameById[rel.toCharacterId] ?: return@mapNotNull null
                BackupCharacterRelation(
                    fromName = from,
                    toName = to,
                    label = rel.label,
                    relationType = rel.relationType,
                    isDirected = rel.isDirected,
                    createdAt = rel.createdAt
                )
            }
        )
        val json = Json {
            prettyPrint = true
            encodeDefaults = true
        }
        return withContext(Dispatchers.Default) {
            json.encodeToString(CharacterMapExchange.serializer(), payload)
        }
    }

    suspend fun importCharacterMapJson(bookId: Long, rawJson: String): Result<Pair<Int, Int>> =
        syncMutex.withLock {
            runCatching {
                val json = Json {
                    ignoreUnknownKeys = true
                    coerceInputValues = true
                }
                val payload = withContext(Dispatchers.Default) {
                    json.decodeFromString(CharacterMapExchange.serializer(), rawJson)
                }
                val validChars = payload.characters
                    .filter { it.name.isNotBlank() }
                    .distinctBy { it.name.trim().lowercase() }
                require(validChars.isNotEmpty()) { "O arquivo JSON não contém personagens." }

                val beforeChars = characterDao.getCharactersForBookOnce(bookId).size
                val beforeRels = characterDao.getRelationsForBookOnce(bookId).size
                val allAtOrigin = validChars.all { it.posX == 0f && it.posY == 0f }

                characterDao.runInTransaction {
                    mergeBackupCharactersIntoBook(
                        bookId = bookId,
                        backupCharacters = validChars,
                        backupRelations = payload.relations
                    )
                }

                if (allAtOrigin && beforeChars == 0) {
                    autoLayoutCharacters(bookId)
                }

                val afterChars = characterDao.getCharactersForBookOnce(bookId).size
                val afterRels = characterDao.getRelationsForBookOnce(bookId).size
                val addedChars = (afterChars - beforeChars).coerceAtLeast(0)
                val addedRels = (afterRels - beforeRels).coerceAtLeast(0)
                touchBookUpdatedAt(bookId, markCharacterMapUpdated = true)
                addedChars to addedRels
            }
        }

    internal suspend fun touchBookUpdatedAt(bookId: Long, markCharacterMapUpdated: Boolean = false) {
        val book = bookDao.getBookById(bookId) ?: return
        val now = System.currentTimeMillis()
        bookDao.updateBook(book.copy(updatedAt = now))
        if (markCharacterMapUpdated) {
            preferencesRepository.recordCharacterMapUpdatedAt(backupManager.bookKey(book), now)
        }
    }

    internal suspend fun insertBackupCharactersAndRelations(
        bookId: Long,
        backupCharacters: List<BackupCharacter>,
        backupRelations: List<BackupCharacterRelation>
    ) {
        if (backupCharacters.isEmpty()) return
        val idByName = mutableMapOf<String, Long>()
        backupCharacters.forEach { ch ->
            val newId = characterDao.insertCharacter(
                BookCharacterEntity(
                    bookId = bookId,
                    name = ch.name,
                    alias = ch.alias,
                    description = ch.description,
                    role = ch.role,
                    customGroup = ch.customGroup,
                    customColorHex = ch.customColorHex,
                    posX = ch.posX,
                    posY = ch.posY,
                    createdAt = ch.createdAt,
                    updatedAt = ch.updatedAt
                )
            )
            idByName[ch.name.trim().lowercase()] = newId
        }
        backupRelations.forEach { rel ->
            val fromId = idByName[rel.fromName.trim().lowercase()] ?: return@forEach
            val toId = idByName[rel.toName.trim().lowercase()] ?: return@forEach
            if (fromId != toId) {
                characterDao.insertRelation(
                    CharacterRelationEntity(
                        bookId = bookId,
                        fromCharacterId = fromId,
                        toCharacterId = toId,
                        label = rel.label,
                        relationType = rel.relationType,
                        isDirected = rel.isDirected,
                        createdAt = rel.createdAt
                    )
                )
            }
        }
    }

    /**
     * Authoritative sync used by Google Drive merge: brings local Room characters & relations
     * for [bookId] into exact agreement with [backupCharacters] and [backupRelations],
     * including deletions, renames, position moves, and relation type/direction edits.
     */
    internal suspend fun syncBackupCharactersIntoBook(
        bookId: Long,
        backupCharacters: List<BackupCharacter>,
        backupRelations: List<BackupCharacterRelation>
    ) {
        val dedupedChars = backupCharacters
            .filter { it.name.isNotBlank() }
            .distinctBy { it.name.trim().lowercase() }
        val targetNormNames = dedupedChars.map { it.name.trim().lowercase() }.toSet()

        val existingChars = characterDao.getCharactersForBookOnce(bookId)
        val existingByName = mutableMapOf<String, BookCharacterEntity>()
        existingChars.forEach { ch ->
            val norm = ch.name.trim().lowercase()
            if (norm !in targetNormNames || norm in existingByName) {
                characterDao.deleteCharacterById(ch.id)
            } else {
                existingByName[norm] = ch
            }
        }

        val idByName = mutableMapOf<String, Long>()
        dedupedChars.forEach { ch ->
            val norm = ch.name.trim().lowercase()
            val safeX = if (ch.posX.isFinite()) ch.posX else 0f
            val safeY = if (ch.posY.isFinite()) ch.posY else 0f
            val existing = existingByName[norm]
            if (existing == null) {
                val newId = characterDao.insertCharacter(
                    BookCharacterEntity(
                        bookId = bookId,
                        name = ch.name.trim(),
                        alias = ch.alias?.trim()?.takeIf { it.isNotEmpty() },
                        description = ch.description.trim(),
                        role = ch.role,
                        customGroup = ch.customGroup?.trim()?.takeIf { it.isNotEmpty() },
                        customColorHex = ch.customColorHex?.trim()?.takeIf { it.isNotEmpty() },
                        posX = safeX,
                        posY = safeY,
                        createdAt = ch.createdAt,
                        updatedAt = ch.updatedAt
                    )
                )
                idByName[norm] = newId
            } else {
                characterDao.updateCharacter(
                    existing.copy(
                        name = ch.name.trim(),
                        alias = ch.alias?.trim()?.takeIf { it.isNotEmpty() },
                        description = ch.description.trim(),
                        role = ch.role,
                        customGroup = ch.customGroup?.trim()?.takeIf { it.isNotEmpty() },
                        customColorHex = ch.customColorHex?.trim()?.takeIf { it.isNotEmpty() },
                        posX = safeX,
                        posY = safeY,
                        updatedAt = ch.updatedAt
                    )
                )
                idByName[norm] = existing.id
            }
        }

        val targetRelBySig = LinkedHashMap<List<Any>, BackupCharacterRelation>()
        backupRelations.forEach { rel ->
            val fromId = idByName[rel.fromName.trim().lowercase()] ?: return@forEach
            val toId = idByName[rel.toName.trim().lowercase()] ?: return@forEach
            if (fromId != toId) {
                val sig = listOf<Any>(fromId, toId, rel.label.trim().lowercase())
                targetRelBySig.putIfAbsent(sig, rel)
            }
        }

        val existingRels = characterDao.getRelationsForBookOnce(bookId)
        val existingRelBySig = mutableMapOf<List<Any>, CharacterRelationEntity>()
        existingRels.forEach { rel ->
            val sig = listOf<Any>(rel.fromCharacterId, rel.toCharacterId, rel.label.trim().lowercase())
            if (sig !in targetRelBySig || sig in existingRelBySig) {
                characterDao.deleteRelationById(rel.id)
            } else {
                existingRelBySig[sig] = rel
            }
        }

        targetRelBySig.forEach { (sig, rel) ->
            val fromId = sig[0] as Long
            val toId = sig[1] as Long
            val existing = existingRelBySig[sig]
            if (existing == null) {
                characterDao.insertRelation(
                    CharacterRelationEntity(
                        bookId = bookId,
                        fromCharacterId = fromId,
                        toCharacterId = toId,
                        label = rel.label.trim(),
                        relationType = rel.relationType,
                        isDirected = rel.isDirected,
                        createdAt = rel.createdAt
                    )
                )
            } else if (existing.relationType != rel.relationType ||
                existing.isDirected != rel.isDirected ||
                existing.label != rel.label.trim()
            ) {
                characterDao.updateRelation(
                    existing.copy(
                        label = rel.label.trim(),
                        relationType = rel.relationType,
                        isDirected = rel.isDirected
                    )
                )
            }
        }
    }

    private suspend fun mergeBackupCharactersIntoBook(
        bookId: Long,
        backupCharacters: List<BackupCharacter>,
        backupRelations: List<BackupCharacterRelation>
    ) {
        if (backupCharacters.isEmpty()) return
        val existingChars = characterDao.getCharactersForBookOnce(bookId)
        val existingByName = existingChars.associateBy { it.name.trim().lowercase() }.toMutableMap()
        val idByName = existingChars.associate { it.name.trim().lowercase() to it.id }.toMutableMap()

        backupCharacters
            .filter { it.name.isNotBlank() }
            .distinctBy { it.name.trim().lowercase() }
            .forEach { ch ->
                val norm = ch.name.trim().lowercase()
                val safeX = if (ch.posX.isFinite()) ch.posX else 0f
                val safeY = if (ch.posY.isFinite()) ch.posY else 0f
                val existing = existingByName[norm]
                if (existing == null) {
                    val entity = BookCharacterEntity(
                        bookId = bookId,
                        name = ch.name.trim(),
                        alias = ch.alias?.trim()?.takeIf { it.isNotEmpty() },
                        description = ch.description.trim(),
                        role = ch.role,
                        customGroup = ch.customGroup?.trim()?.takeIf { it.isNotEmpty() },
                        customColorHex = ch.customColorHex?.trim()?.takeIf { it.isNotEmpty() },
                        posX = safeX,
                        posY = safeY,
                        createdAt = ch.createdAt,
                        updatedAt = ch.updatedAt
                    )
                    val newId = characterDao.insertCharacter(entity)
                    idByName[norm] = newId
                    existingByName[norm] = entity.copy(id = newId)
                } else if (ch.updatedAt > existing.updatedAt) {
                    val updated = existing.copy(
                        alias = ch.alias?.trim()?.takeIf { it.isNotEmpty() },
                        description = ch.description.trim(),
                        role = ch.role,
                        customGroup = ch.customGroup?.trim()?.takeIf { it.isNotEmpty() },
                        customColorHex = ch.customColorHex?.trim()?.takeIf { it.isNotEmpty() },
                        posX = safeX,
                        posY = safeY,
                        updatedAt = ch.updatedAt
                    )
                    characterDao.updateCharacter(updated)
                    existingByName[norm] = updated
                }
            }

        val existingRelsBySig = characterDao.getRelationsForBookOnce(bookId)
            .associateBy { listOf<Any>(it.fromCharacterId, it.toCharacterId, it.label.trim().lowercase()) }
            .toMutableMap()

        backupRelations.forEach { rel ->
            val fromId = idByName[rel.fromName.trim().lowercase()] ?: return@forEach
            val toId = idByName[rel.toName.trim().lowercase()] ?: return@forEach
            val sig = listOf<Any>(fromId, toId, rel.label.trim().lowercase())
            if (fromId == toId) return@forEach
            val existing = existingRelsBySig[sig]
            if (existing == null) {
                val entity = CharacterRelationEntity(
                    bookId = bookId,
                    fromCharacterId = fromId,
                    toCharacterId = toId,
                    label = rel.label.trim(),
                    relationType = rel.relationType,
                    isDirected = rel.isDirected,
                    createdAt = rel.createdAt
                )
                val newId = characterDao.insertRelation(entity)
                existingRelsBySig[sig] = entity.copy(id = newId)
            } else if (existing.relationType != rel.relationType || existing.isDirected != rel.isDirected) {
                val updated = existing.copy(relationType = rel.relationType, isDirected = rel.isDirected)
                characterDao.updateRelation(updated)
                existingRelsBySig[sig] = updated
            }
        }
    }
}
