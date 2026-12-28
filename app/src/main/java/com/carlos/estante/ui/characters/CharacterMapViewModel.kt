package com.carlos.estante.ui.characters

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.carlos.estante.data.local.entity.BookCharacterEntity
import com.carlos.estante.data.local.entity.BookEntity
import com.carlos.estante.data.local.entity.CharacterRelationEntity
import com.carlos.estante.data.local.model.CharacterRole
import com.carlos.estante.data.local.model.RelationType
import com.carlos.estante.data.repository.BookRepository
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal data class CharacterMapControls(
    val activeTab: Int = 0,
    val selectedCharacterId: Long? = null,
    val searchQuery: String = ""
)

internal data class CharacterMapUiState(
    val book: BookEntity? = null,
    val characters: List<BookCharacterEntity> = emptyList(),
    val relations: List<CharacterRelationEntity> = emptyList(),
    val charactersById: Map<Long, BookCharacterEntity> = emptyMap(),
    val importableBooks: List<BookEntity> = emptyList(),
    val charCountsByBook: Map<Long, Int> = emptyMap(),
    val bookCustomGroups: List<Pair<String, String>> = emptyList(),
    val activeTab: Int = 0,
    val selectedCharacterId: Long? = null,
    val searchQuery: String = ""
) {
    val selectedCharacter: BookCharacterEntity?
        get() = selectedCharacterId?.let { charactersById[it] }
}

internal class CharacterMapViewModel(
    private val bookId: Long,
    private val repository: BookRepository
) : ViewModel() {

    private val controls = MutableStateFlow(CharacterMapControls())

    private val _snackbarMessages = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val snackbarMessages: SharedFlow<String> = _snackbarMessages.asSharedFlow()

    // High-frequency gesture/viewport state kept on ViewModel so zoom/pan survives config changes
    var scale by mutableFloatStateOf(1f)
    var panOffset by mutableStateOf(Offset.Zero)
    var didAutoFit by mutableStateOf(false)
    var pendingAutoFitAfterLayout by mutableStateOf(false)

    private val libraryMetaFlow = combine(
        repository.observeAllBooks(),
        repository.observeCharacterCountsByBook()
    ) { allBooks, counts -> allBooks to counts }

    val uiState: StateFlow<CharacterMapUiState> = combine(
        repository.observeBook(bookId),
        repository.observeCharactersForBook(bookId),
        repository.observeRelationsForBook(bookId),
        libraryMetaFlow,
        controls
    ) { book, characters, relations, (allBooks, charCountsByBook), ctrl ->
        val charactersById = characters.associateBy { it.id }
        val importableBooks = allBooks.filter { it.id != bookId && (charCountsByBook[it.id] ?: 0) > 0 }
        val seenGroups = LinkedHashMap<String, Pair<String, String>>()
        characters.forEach { ch ->
            val group = ch.customGroup?.trim()?.takeIf { it.isNotEmpty() } ?: return@forEach
            val key = group.lowercase()
            if (key !in seenGroups) {
                seenGroups[key] = group to (ch.customColorHex ?: CUSTOM_GROUP_PALETTE.first().first)
            }
        }
        CharacterMapUiState(
            book = book,
            characters = characters,
            relations = relations,
            charactersById = charactersById,
            importableBooks = importableBooks,
            charCountsByBook = charCountsByBook,
            bookCustomGroups = seenGroups.values.toList(),
            activeTab = ctrl.activeTab,
            selectedCharacterId = ctrl.selectedCharacterId,
            searchQuery = ctrl.searchQuery
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = CharacterMapUiState()
    )

    fun selectTab(tabIndex: Int) {
        controls.update { it.copy(activeTab = tabIndex) }
    }

    fun selectCharacter(characterId: Long?) {
        controls.update { it.copy(selectedCharacterId = characterId) }
    }

    fun updateSearchQuery(query: String) {
        controls.update { it.copy(searchQuery = query) }
    }

    fun addCharacter(
        name: String,
        alias: String?,
        description: String,
        role: CharacterRole,
        customGroup: String?,
        customColorHex: String?
    ) {
        viewModelScope.launch {
            val newId = repository.addCharacter(
                bookId = bookId,
                name = name,
                alias = alias,
                description = description,
                role = role,
                customGroup = customGroup,
                customColorHex = customColorHex
            )
            controls.update { it.copy(selectedCharacterId = newId) }
        }
    }

    fun updateCharacter(character: BookCharacterEntity) {
        viewModelScope.launch {
            repository.updateCharacter(character)
        }
    }

    fun deleteCharacter(characterId: Long) {
        controls.update { current ->
            if (current.selectedCharacterId == characterId) current.copy(selectedCharacterId = null) else current
        }
        viewModelScope.launch {
            repository.deleteCharacter(bookId, characterId)
            _snackbarMessages.tryEmit("Personagem excluído")
        }
    }

    fun persistCharacterPositions(positions: Map<Long, Pair<Float, Float>>, onDone: () -> Unit) {
        if (positions.isEmpty()) {
            onDone()
            return
        }
        viewModelScope.launch {
            repository.updateCharacterPositions(positions, bookId)
            onDone()
        }
    }

    fun addRelation(
        fromId: Long,
        toId: Long,
        label: String,
        type: RelationType,
        directed: Boolean
    ) {
        viewModelScope.launch {
            repository.addRelation(bookId, fromId, toId, label, type, directed)
        }
    }

    fun updateRelation(relation: CharacterRelationEntity) {
        viewModelScope.launch {
            repository.updateRelation(relation)
        }
    }

    fun deleteRelation(relationId: Long) {
        viewModelScope.launch {
            repository.deleteRelation(bookId, relationId)
            _snackbarMessages.tryEmit("Relação removida")
        }
    }

    fun autoLayout(onDone: () -> Unit) {
        viewModelScope.launch {
            pendingAutoFitAfterLayout = true
            repository.autoLayoutCharacters(bookId)
            onDone()
            _snackbarMessages.tryEmit("Mapa reorganizado com repulsão")
        }
    }

    fun importFromBook(sourceBook: BookEntity, onDone: () -> Unit) {
        viewModelScope.launch {
            val (addedChars, addedRels) = repository.importCharactersFromBook(
                sourceBookId = sourceBook.id,
                targetBookId = bookId
            )
            didAutoFit = false
            onDone()
            _snackbarMessages.tryEmit(
                "Importado de \"${sourceBook.title}\": $addedChars personagens e $addedRels relações."
            )
        }
    }

    suspend fun importFromJson(rawJson: String): Result<Pair<Int, Int>> =
        repository.importCharacterMapJson(bookId, rawJson)

    suspend fun exportToJson(): String =
        repository.exportCharacterMapJson(bookId)

    companion object {
        fun factory(bookId: Long, repository: BookRepository): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T =
                    CharacterMapViewModel(bookId, repository) as T
            }
    }
}
