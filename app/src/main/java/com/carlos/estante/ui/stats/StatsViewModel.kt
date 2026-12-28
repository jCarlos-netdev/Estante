package com.carlos.estante.ui.stats

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.carlos.estante.data.local.UserPreferencesRepository
import com.carlos.estante.data.local.entity.BookEntity
import com.carlos.estante.data.local.entity.ReadingHistoryEntity
import com.carlos.estante.data.repository.BookRepository
import com.carlos.estante.domain.ReadingStats
import com.carlos.estante.domain.StatsCalculator
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.time.LocalDate

internal data class StatsUiState(
    val currentYear: Int = LocalDate.now().year,
    val books: List<BookEntity> = emptyList(),
    val booksById: Map<Long, BookEntity> = emptyMap(),
    val recentHistory: List<ReadingHistoryEntity> = emptyList(),
    val annualGoal: Int = UserPreferencesRepository.DEFAULT_ANNUAL_GOAL,
    val stats: ReadingStats = StatsCalculator.calculate(emptyList(), LocalDate.now().year)
)

internal class StatsViewModel(
    private val repository: BookRepository
) : ViewModel() {

    private val currentYear: Int = LocalDate.now().year

    val uiState: StateFlow<StatsUiState> = combine(
        repository.observeAllBooks(),
        repository.observeAllHistory(),
        repository.annualReadingGoal
    ) { books, allHistory, annualGoal ->
        val stats = StatsCalculator.calculate(books, currentYear, allHistory)
        StatsUiState(
            currentYear = currentYear,
            books = books,
            booksById = books.associateBy { it.id },
            recentHistory = allHistory.take(50),
            annualGoal = annualGoal,
            stats = stats
        )
    }
        .flowOn(Dispatchers.Default)
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5_000),
            initialValue = StatsUiState(currentYear = currentYear)
        )

    fun updateAnnualGoal(goal: Int) {
        viewModelScope.launch {
            repository.setAnnualReadingGoal(goal)
        }
    }

    companion object {
        fun factory(repository: BookRepository): ViewModelProvider.Factory =
            object : ViewModelProvider.Factory {
                @Suppress("UNCHECKED_CAST")
                override fun <T : ViewModel> create(modelClass: Class<T>): T =
                    StatsViewModel(repository) as T
            }
    }
}
