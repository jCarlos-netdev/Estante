package com.carlos.estante.ui.detail

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.carlos.estante.data.local.entity.BookEntity
import com.carlos.estante.data.local.entity.ReadingHistoryEntity
import com.carlos.estante.data.local.model.BookFormat
import com.carlos.estante.data.local.model.HistoryEntryType
import com.carlos.estante.data.local.model.ReadingStatus
import com.carlos.estante.data.repository.BookRepository
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.time.LocalDate

internal sealed interface BookDetailEvent {
    data object NavigateBack : BookDetailEvent
}

internal data class BookDetailUiState(
    val book: BookEntity? = null,
    val isLoaded: Boolean = false,
    val history: List<ReadingHistoryEntity> = emptyList(),
    val progressHistory: List<ReadingHistoryEntity> = emptyList(),
    val bookNotes: List<ReadingHistoryEntity> = emptyList(),
    val allBooks: List<BookEntity> = emptyList(),
    val characterCount: Int = 0,
    val relationCount: Int = 0,
    val selectedRecordsTab: Int = 0,
    val isUpdatingStatus: Boolean = false
)

internal class BookDetailViewModel(
    private val bookId: Long,
    private val repository: BookRepository
) : ViewModel() {

    private val selectedRecordsTab = MutableStateFlow(0)
    private val isUpdatingStatus = MutableStateFlow(false)
    private val loadGraceElapsed = MutableStateFlow(false)

    private val _snackbarMessages = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val snackbarMessages: SharedFlow<String> = _snackbarMessages.asSharedFlow()

    private val _events = MutableSharedFlow<BookDetailEvent>(extraBufferCapacity = 2)
    val events: SharedFlow<BookDetailEvent> = _events.asSharedFlow()

    init {
        viewModelScope.launch {
            delay(250L)
            loadGraceElapsed.value = true
        }
    }

    private val countsFlow = combine(
        repository.observeCharacterCount(bookId),
        repository.observeRelationCount(bookId)
    ) { chars, rels -> chars to rels }

    private val uiFlagsFlow = combine(
        selectedRecordsTab,
        isUpdatingStatus,
        loadGraceElapsed
    ) { tab, updating, elapsed -> Triple(tab, updating, elapsed) }

    val uiState: StateFlow<BookDetailUiState> = combine(
        repository.observeBook(bookId),
        repository.observeHistoryForBook(bookId),
        repository.observeAllBooks(),
        countsFlow,
        uiFlagsFlow
    ) { book, history, allBooks, counts, flags ->
        val (charCount, relCount) = counts
        val (tab, updating, elapsed) = flags
        val progressHistory = history.filter { it.entryType != HistoryEntryType.NOTE }
        val bookNotes = history.filter {
            it.entryType == HistoryEntryType.NOTE ||
                (it.entryType == HistoryEntryType.PROGRESS && it.note.isNotBlank())
        }
        BookDetailUiState(
            book = book,
            isLoaded = book != null || elapsed,
            history = history,
            progressHistory = progressHistory,
            bookNotes = bookNotes,
            allBooks = allBooks,
            characterCount = charCount,
            relationCount = relCount,
            selectedRecordsTab = tab,
            isUpdatingStatus = updating
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = BookDetailUiState()
    )

    fun selectRecordsTab(tabIndex: Int) {
        selectedRecordsTab.value = tabIndex
    }

    fun toggleFavorite() {
        viewModelScope.launch {
            repository.toggleFavorite(bookId)
        }
    }

    fun updateFormat(newFormat: BookFormat) {
        viewModelScope.launch {
            repository.updateBookFormat(bookId, newFormat)
        }
    }

    fun updateStatus(status: ReadingStatus) {
        if (isUpdatingStatus.value) return
        isUpdatingStatus.value = true
        viewModelScope.launch {
            try {
                repository.updateBookStatus(bookId, status)
                val msg = when (status) {
                    ReadingStatus.READING -> "Início da leitura registrado!"
                    ReadingStatus.READ -> "Conclusão da leitura registrada hoje!"
                    ReadingStatus.ABANDONED -> "Marcado como abandonado"
                    else -> "Status atualizado para ${status.label}"
                }
                _snackbarMessages.tryEmit(msg)
            } finally {
                isUpdatingStatus.value = false
            }
        }
    }

    fun startReread() {
        viewModelScope.launch {
            repository.startReread(bookId)
            _snackbarMessages.tryEmit("Releitura iniciada!")
        }
    }

    fun updateReadingDate(target: DateTarget, selectedEpochDay: Long) {
        val currentBook = uiState.value.book ?: return
        viewModelScope.launch {
            when (target) {
                DateTarget.START -> {
                    val finish = currentBook.finishedAt
                    if (finish != null && selectedEpochDay > finish) {
                        _snackbarMessages.tryEmit("A data de início não pode ser posterior à data de conclusão.")
                    } else {
                        repository.updateReadingDates(
                            bookId = currentBook.id,
                            startedAt = selectedEpochDay,
                            finishedAt = finish
                        )
                    }
                }
                DateTarget.FINISH -> {
                    val start = currentBook.startedAt
                    if (start != null && selectedEpochDay < start) {
                        _snackbarMessages.tryEmit("A data de conclusão não pode ser anterior à data de início.")
                    } else {
                        repository.updateReadingDates(
                            bookId = currentBook.id,
                            startedAt = start,
                            finishedAt = selectedEpochDay
                        )
                    }
                }
            }
        }
    }

    fun updateTotalTarget(newTotalPages: Int?, newTotalDurationMinutes: Int?) {
        val isAudio = uiState.value.book?.isAudiobook == true
        viewModelScope.launch {
            repository.updateBookTotalTarget(
                bookId = bookId,
                totalPages = newTotalPages,
                totalDurationMinutes = newTotalDurationMinutes
            )
            _snackbarMessages.tryEmit(
                if (isAudio) "Duração total atualizada" else "Total de páginas atualizado"
            )
        }
    }

    fun updateRatingAndReview(rating: Float?, reviewComment: String) {
        viewModelScope.launch {
            repository.updateBookRatingAndReview(
                bookId = bookId,
                rating = rating,
                reviewComment = reviewComment
            )
            _snackbarMessages.tryEmit("Comentário atualizado")
        }
    }

    fun toggleOwned() {
        viewModelScope.launch {
            repository.toggleOwned(bookId)
        }
    }

    fun addTag(tag: String) {
        val currentBook = uiState.value.book ?: return
        viewModelScope.launch {
            repository.updateBookTags(currentBook.id, currentBook.tagList + tag)
        }
    }

    fun removeTag(tag: String) {
        val currentBook = uiState.value.book ?: return
        val remaining = currentBook.tagList.filterNot { it.equals(tag, ignoreCase = true) }
        viewModelScope.launch {
            repository.updateBookTags(currentBook.id, remaining)
        }
    }

    fun updateSeries(seriesName: String?, seriesOrder: Float?) {
        viewModelScope.launch {
            repository.updateBookSeries(bookId, seriesName, seriesOrder)
            _snackbarMessages.tryEmit(
                if (seriesName != null) "Série atualizada!" else "Série removida."
            )
        }
    }

    fun registerLoan(borrower: String) {
        viewModelScope.launch {
            repository.updateBookLoan(bookId, borrower, LocalDate.now().toEpochDay())
            _snackbarMessages.tryEmit("Empréstimo registrado para $borrower")
        }
    }

    fun returnLoan() {
        viewModelScope.launch {
            repository.updateBookLoan(bookId, null, null)
            _snackbarMessages.tryEmit("Devolução registrada")
        }
    }

    fun addProgressEntry(page: Int?, durationMinutes: Int?, pct: Float?, note: String) {
        viewModelScope.launch {
            repository.addReadingHistoryEntry(
                bookId = bookId,
                pageNumber = page,
                durationMinutes = durationMinutes,
                percentage = pct,
                note = note
            )
            _snackbarMessages.tryEmit("Progresso registrado no histórico")
        }
    }

    fun addNote(noteText: String, refPage: Int?) {
        selectedRecordsTab.value = 1
        viewModelScope.launch {
            repository.addBookNote(
                bookId = bookId,
                note = noteText,
                referencePage = refPage
            )
            _snackbarMessages.tryEmit("Nota salva")
        }
    }

    fun updateHistoryEntry(entry: ReadingHistoryEntity) {
        viewModelScope.launch {
            repository.updateReadingHistoryEntry(entry)
        }
    }

    fun deleteHistoryEntry(entryId: Long) {
        viewModelScope.launch {
            repository.deleteReadingHistoryEntry(entryId)
        }
    }

    fun deleteBook() {
        viewModelScope.launch {
            repository.deleteBook(bookId)
            _events.tryEmit(BookDetailEvent.NavigateBack)
        }
    }

    suspend fun exportNotesMarkdown(): String = repository.exportBookNotesMarkdown(bookId)

    companion object {
        fun factory(bookId: Long, repository: BookRepository): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T =
                    BookDetailViewModel(bookId, repository) as T
            }
    }
}
