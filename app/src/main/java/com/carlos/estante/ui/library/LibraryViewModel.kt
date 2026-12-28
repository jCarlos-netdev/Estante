package com.carlos.estante.ui.library

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.carlos.estante.data.local.ShelfViewMode
import com.carlos.estante.data.local.entity.BookEntity
import com.carlos.estante.data.local.model.ReadingStatus
import com.carlos.estante.data.repository.BookRepository
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

internal data class LibraryFilterControls(
    val searchQuery: String = "",
    val showSearchBar: Boolean = false,
    val activeFilter: ShelfFilter = ShelfFilter.ALL,
    val sortOrder: LibrarySortOrder = LibrarySortOrder.RECENT,
    val selectedYear: Int? = null
)

internal data class LibraryUiState(
    val books: List<BookEntity> = emptyList(),
    val isBooksLoaded: Boolean = false,
    val noteCounts: Map<Long, Int> = emptyMap(),
    val viewMode: ShelfViewMode = ShelfViewMode.LIST,
    val searchQuery: String = "",
    val showSearchBar: Boolean = false,
    val activeFilter: ShelfFilter = ShelfFilter.ALL,
    val sortOrder: LibrarySortOrder = LibrarySortOrder.RECENT,
    val selectedYear: Int? = null,
    val availableYears: List<Int> = emptyList(),
    val effectiveSelectedYear: Int? = null,
    val readingBooks: List<BookEntity> = emptyList(),
    val filteredBooks: List<BookEntity> = emptyList()
)

internal class LibraryViewModel(
    private val repository: BookRepository
) : ViewModel() {

    private val controls = MutableStateFlow(LibraryFilterControls())

    private val _snackbarMessages = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val snackbarMessages: SharedFlow<String> = _snackbarMessages.asSharedFlow()

    val uiState: StateFlow<LibraryUiState> = combine(
        repository.observeAllBooks().map<List<BookEntity>, List<BookEntity>?> { it },
        repository.observeNoteCounts(),
        repository.shelfViewMode,
        controls
    ) { booksOrNull, noteCounts, viewMode, ctrl ->
        val books = booksOrNull.orEmpty()
        val readingBooks = books.filter { it.status == ReadingStatus.READING }
        val availableYears = books.flatMap(::bookYears).distinct().sortedDescending()
        val effectiveYear = ctrl.selectedYear?.takeIf { it in availableYears }
        val filteredBooks = filterAndSortLibraryBooks(
            books = books,
            searchQuery = ctrl.searchQuery,
            activeFilter = ctrl.activeFilter,
            selectedYear = effectiveYear,
            sortOrder = ctrl.sortOrder
        )
        LibraryUiState(
            books = books,
            isBooksLoaded = booksOrNull != null,
            noteCounts = noteCounts,
            viewMode = viewMode,
            searchQuery = ctrl.searchQuery,
            showSearchBar = ctrl.showSearchBar,
            activeFilter = ctrl.activeFilter,
            sortOrder = ctrl.sortOrder,
            selectedYear = ctrl.selectedYear,
            availableYears = availableYears,
            effectiveSelectedYear = effectiveYear,
            readingBooks = readingBooks,
            filteredBooks = filteredBooks
        )
    }
        .flowOn(Dispatchers.Default)
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000),
            initialValue = LibraryUiState(viewMode = repository.initialShelfViewMode)
        )

    fun onSearchQueryChange(query: String) {
        controls.update { it.copy(searchQuery = query) }
    }

    fun onToggleSearchBar() {
        controls.update { current ->
            if (current.showSearchBar && current.searchQuery.isNotEmpty()) {
                current.copy(searchQuery = "", showSearchBar = false)
            } else {
                current.copy(showSearchBar = !current.showSearchBar)
            }
        }
    }

    fun onCloseSearch() {
        controls.update { it.copy(searchQuery = "", showSearchBar = false) }
    }

    fun onSelectFilter(filter: ShelfFilter) {
        controls.update { it.copy(activeFilter = filter) }
    }

    fun onSelectSortOrder(order: LibrarySortOrder) {
        controls.update { it.copy(sortOrder = order) }
    }

    fun onSelectYear(year: Int?) {
        controls.update { it.copy(selectedYear = year) }
    }

    fun onSelectViewMode(mode: ShelfViewMode) {
        viewModelScope.launch {
            repository.setShelfViewMode(mode)
        }
    }

    fun markBookAsRead(book: BookEntity) {
        viewModelScope.launch {
            repository.updateBookStatus(book.id, ReadingStatus.READ)
            _snackbarMessages.tryEmit("\"${book.title}\" marcado como Lido hoje!")
        }
    }

    fun recordQuickProgress(
        book: BookEntity,
        page: Int?,
        durationMinutes: Int?,
        percentage: Float?,
        note: String
    ) {
        viewModelScope.launch {
            repository.addReadingHistoryEntry(
                bookId = book.id,
                pageNumber = page,
                durationMinutes = durationMinutes,
                percentage = percentage,
                note = note
            )
            _snackbarMessages.tryEmit("Nota registrada em \"${book.title}\"")
        }
    }

    companion object {
        fun factory(repository: BookRepository): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T =
                    LibraryViewModel(repository) as T
            }
    }
}
