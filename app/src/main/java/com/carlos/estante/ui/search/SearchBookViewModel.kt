package com.carlos.estante.ui.search

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.carlos.estante.data.local.entity.BookEntity
import com.carlos.estante.data.local.model.BookFormat
import com.carlos.estante.data.local.model.ReadingStatus
import com.carlos.estante.data.remote.BookLookupService
import com.carlos.estante.data.remote.BookSearchResult
import com.carlos.estante.data.repository.AddBookResult
import com.carlos.estante.data.repository.BookRepository
import com.carlos.estante.domain.StatusTransitionHelper
import kotlinx.coroutines.Job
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

internal sealed interface SearchBookEvent {
    data class BookAdded(val bookId: Long) : SearchBookEvent
}

internal data class SearchBookUiState(
    val query: String = "",
    val isLoading: Boolean = false,
    val errorMessage: String? = null,
    val hasSearched: Boolean = false,
    val searchedIsbn: String? = null,
    val results: List<BookSearchResult> = emptyList(),
    val expandedIndex: Int = 0,
    val selectedFormat: BookFormat = BookFormat.PHYSICAL,
    val isSaving: Boolean = false,
    val existingBooks: List<BookEntity> = emptyList()
)

internal class SearchBookViewModel(
    private val lookupService: BookLookupService,
    private val repository: BookRepository,
    initialQuery: String?
) : ViewModel() {

    private val localState = MutableStateFlow(SearchBookUiState(query = initialQuery.orEmpty()))
    private var searchJob: Job? = null

    private val _snackbarMessages = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val snackbarMessages: SharedFlow<String> = _snackbarMessages.asSharedFlow()

    private val _events = MutableSharedFlow<SearchBookEvent>(extraBufferCapacity = 2)
    val events: SharedFlow<SearchBookEvent> = _events.asSharedFlow()

    val uiState: StateFlow<SearchBookUiState> = combine(
        localState,
        repository.observeAllBooks()
    ) { state, existing ->
        state.copy(existingBooks = existing)
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = SearchBookUiState(query = initialQuery.orEmpty())
    )

    init {
        if (!initialQuery.isNullOrBlank()) {
            performSearch(initialQuery)
        }
    }

    fun onQueryChange(newQuery: String) {
        localState.update { it.copy(query = newQuery) }
    }

    fun onClearQuery() {
        localState.update { it.copy(query = "") }
    }

    fun onSelectExpanded(index: Int) {
        localState.update { it.copy(expandedIndex = index) }
    }

    fun onSelectFormat(format: BookFormat) {
        localState.update { it.copy(selectedFormat = format) }
    }

    fun performSearch(searchText: String = localState.value.query) {
        val trimmed = searchText.trim()
        if (trimmed.isEmpty()) return
        searchJob?.cancel()
        searchJob = viewModelScope.launch {
            localState.update {
                it.copy(
                    query = searchText,
                    isLoading = true,
                    errorMessage = null,
                    hasSearched = true,
                    searchedIsbn = StatusTransitionHelper.normalizeIsbn(trimmed),
                    expandedIndex = 0
                )
            }
            lookupService.search(trimmed)
                .onSuccess { list ->
                    localState.update { it.copy(results = list, isLoading = false) }
                }
                .onFailure { err ->
                    localState.update {
                        it.copy(
                            results = emptyList(),
                            errorMessage = err.message ?: "Erro ao buscar livros. Verifique sua conexão.",
                            isLoading = false
                        )
                    }
                }
        }
    }

    fun addBook(item: BookSearchResult, status: ReadingStatus) {
        if (localState.value.isSaving) return
        val format = localState.value.selectedFormat
        localState.update { it.copy(isSaving = true) }
        viewModelScope.launch {
            try {
                when (val res = repository.addBook(item.toBookEntity(format = format, status = status))) {
                    is AddBookResult.Added -> {
                        _events.tryEmit(SearchBookEvent.BookAdded(res.bookId))
                    }
                    is AddBookResult.Duplicate -> {
                        localState.update { it.copy(isSaving = false) }
                        _snackbarMessages.tryEmit("\"${res.existingBook.title}\" já está na sua estante.")
                    }
                }
            } catch (err: Throwable) {
                localState.update { it.copy(isSaving = false) }
                _snackbarMessages.tryEmit("Erro ao salvar livro: ${err.message}")
            }
        }
    }

    companion object {
        fun factory(
            lookupService: BookLookupService,
            repository: BookRepository,
            initialQuery: String?
        ): ViewModelProvider.Factory = object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T =
                SearchBookViewModel(lookupService, repository, initialQuery) as T
        }
    }
}
