package com.carlos.estante.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import androidx.room.Update
import com.carlos.estante.data.local.entity.BookCharacterEntity
import com.carlos.estante.data.local.entity.CharacterRelationEntity
import kotlinx.coroutines.flow.Flow

data class BookCharacterSummaryCount(
    val bookId: Long,
    val characterCount: Int
)

data class CharacterSyncStamp(
    val id: Long,
    val bookId: Long,
    val updatedAt: Long,
    val posX: Float,
    val posY: Float
)

data class RelationSyncStamp(
    val id: Long,
    val bookId: Long,
    val fromCharacterId: Long,
    val toCharacterId: Long,
    val label: String,
    val relationType: String,
    val isDirected: Boolean
)

@Dao
interface CharacterDao {
    @Query("SELECT * FROM book_characters WHERE bookId = :bookId ORDER BY name COLLATE NOCASE ASC")
    fun observeCharactersForBook(bookId: Long): Flow<List<BookCharacterEntity>>

    @Query("SELECT * FROM character_relations WHERE bookId = :bookId ORDER BY createdAt ASC")
    fun observeRelationsForBook(bookId: Long): Flow<List<CharacterRelationEntity>>

    @Query("SELECT COUNT(*) FROM book_characters WHERE bookId = :bookId")
    fun observeCharacterCount(bookId: Long): Flow<Int>

    @Query("SELECT COUNT(*) FROM character_relations WHERE bookId = :bookId")
    fun observeRelationCount(bookId: Long): Flow<Int>

    @Query("SELECT bookId, COUNT(*) AS characterCount FROM book_characters GROUP BY bookId")
    fun observeCharacterCountsByBook(): Flow<List<BookCharacterSummaryCount>>

    @Query("SELECT id, bookId, updatedAt, posX, posY FROM book_characters ORDER BY id ASC")
    fun observeAllCharacterSyncStamps(): Flow<List<CharacterSyncStamp>>

    @Query("SELECT id, bookId, fromCharacterId, toCharacterId, label, relationType, isDirected FROM character_relations ORDER BY id ASC")
    fun observeAllRelationSyncStamps(): Flow<List<RelationSyncStamp>>

    @Query("SELECT bookId FROM book_characters WHERE id = :characterId LIMIT 1")
    suspend fun getBookIdForCharacter(characterId: Long): Long?

    @Query("SELECT * FROM book_characters WHERE bookId = :bookId ORDER BY id ASC")
    suspend fun getCharactersForBookOnce(bookId: Long): List<BookCharacterEntity>

    @Query("SELECT * FROM character_relations WHERE bookId = :bookId ORDER BY id ASC")
    suspend fun getRelationsForBookOnce(bookId: Long): List<CharacterRelationEntity>

    @Query("SELECT * FROM book_characters")
    suspend fun getAllCharactersOnce(): List<BookCharacterEntity>

    @Query("SELECT * FROM character_relations")
    suspend fun getAllRelationsOnce(): List<CharacterRelationEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertCharacter(character: BookCharacterEntity): Long

    @Update
    suspend fun updateCharacter(character: BookCharacterEntity)

    @Query("UPDATE book_characters SET posX = :posX, posY = :posY, updatedAt = :updatedAt WHERE id = :id")
    suspend fun updateCharacterPosition(id: Long, posX: Float, posY: Float, updatedAt: Long = System.currentTimeMillis())

    @Query("DELETE FROM book_characters WHERE id = :id")
    suspend fun deleteCharacterById(id: Long)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertRelation(relation: CharacterRelationEntity): Long

    @Update
    suspend fun updateRelation(relation: CharacterRelationEntity)

    @Query("DELETE FROM character_relations WHERE id = :id")
    suspend fun deleteRelationById(id: Long)

    @Query("DELETE FROM book_characters WHERE bookId = :bookId")
    suspend fun deleteCharactersForBook(bookId: Long)

    @Transaction
    suspend fun runInTransaction(block: suspend () -> Unit) {
        block()
    }
}
