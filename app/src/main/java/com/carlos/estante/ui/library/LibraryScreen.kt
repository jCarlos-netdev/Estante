package com.carlos.estante.ui.library

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ViewList
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.BrightnessAuto
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.GridView
import androidx.compose.material.icons.rounded.LightMode
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.SwapVert
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.carlos.estante.data.local.AppThemeMode
import com.carlos.estante.data.local.ShelfViewMode
import com.carlos.estante.data.local.entity.BookEntity
import com.carlos.estante.data.local.model.BookFormat
import com.carlos.estante.data.repository.BookRepository
import com.carlos.estante.ui.components.BarcodeScannerIcon
import com.carlos.estante.ui.components.BookshelfIcon
import com.carlos.estante.ui.components.EditorialCard
import com.carlos.estante.ui.components.icon
import com.carlos.estante.ui.components.tactileClickable
import com.carlos.estante.ui.theme.EstanteThemeColors

@Composable
fun LibraryScreen(
    repository: BookRepository,
    themeMode: AppThemeMode,
    onToggleTheme: () -> Unit,
    onOpenSettings: () -> Unit,
    onBookClick: (Long) -> Unit,
    onScanBarcodeClick: () -> Unit
) {
    val viewModel: LibraryViewModel = viewModel(factory = LibraryViewModel.factory(repository))
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    LaunchedEffect(viewModel) {
        viewModel.snackbarMessages.collect { message ->
            snackbarHostState.showSnackbar(message)
        }
    }

    var showSortMenu by remember { mutableStateOf(false) }
    var showYearMenu by remember { mutableStateOf(false) }
    var quickNoteBook by remember { mutableStateOf<BookEntity?>(null) }

    val books = uiState.books
    val isBooksLoaded = uiState.isBooksLoaded
    val noteCounts = uiState.noteCounts
    val viewMode = uiState.viewMode
    val searchQuery = uiState.searchQuery
    val showSearchBar = uiState.showSearchBar
    val activeFilter = uiState.activeFilter
    val sortOrder = uiState.sortOrder
    val selectedYear = uiState.selectedYear
    val readingBooks = uiState.readingBooks
    val availableYears = uiState.availableYears
    val effectiveSelectedYear = uiState.effectiveSelectedYear
    val filteredBooks = uiState.filteredBooks

    val ext = EstanteThemeColors.extended

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .padding(bottom = innerPadding.calculateBottomPadding()),
            contentPadding = PaddingValues(bottom = 24.dp)
        ) {
            // Editorial Top Header
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(start = 18.dp, end = 14.dp, top = 16.dp, bottom = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = "estante.",
                                style = MaterialTheme.typography.headlineMedium,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onBackground
                            )
                            Surface(
                                shape = RoundedCornerShape(50),
                                color = ext.softSurface
                            ) {
                                Text(
                                    text = "${books.size} ${if (books.size == 1) "livro" else "livros"}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = ext.mutedText,
                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp)
                                )
                            }
                        }
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = if (showSearchBar || searchQuery.isNotEmpty()) MaterialTheme.colorScheme.primaryContainer else ext.cardBackground,
                            border = BorderStroke(1.dp, ext.cardBorder),
                            modifier = Modifier
                                .size(36.dp)
                                .clip(CircleShape)
                                .clickable { viewModel.onToggleSearchBar() }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = Icons.Rounded.Search,
                                    contentDescription = "Buscar livro",
                                    tint = if (showSearchBar || searchQuery.isNotEmpty()) {
                                        MaterialTheme.colorScheme.onPrimaryContainer
                                    } else {
                                        MaterialTheme.colorScheme.onSurface
                                    },
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }

                        Surface(
                            shape = CircleShape,
                            color = ext.cardBackground,
                            border = BorderStroke(1.dp, ext.cardBorder),
                            modifier = Modifier
                                .size(36.dp)
                                .clip(CircleShape)
                                .clickable { onScanBarcodeClick() }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = BarcodeScannerIcon,
                                    contentDescription = "Escanear código de barras",
                                    tint = MaterialTheme.colorScheme.onSurface,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }

                        Surface(
                            shape = CircleShape,
                            color = ext.cardBackground,
                            border = BorderStroke(1.dp, ext.cardBorder),
                            modifier = Modifier
                                .size(36.dp)
                                .clip(CircleShape)
                                .clickable { onToggleTheme() }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = when (themeMode) {
                                        AppThemeMode.LIGHT -> Icons.Rounded.LightMode
                                        AppThemeMode.DARK -> Icons.Rounded.Bedtime
                                        AppThemeMode.SYSTEM -> Icons.Rounded.BrightnessAuto
                                    },
                                    contentDescription = "Alternar tema (${themeMode.label})",
                                    tint = MaterialTheme.colorScheme.onSurface,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }

                        Surface(
                            shape = CircleShape,
                            color = ext.cardBackground,
                            border = BorderStroke(1.dp, ext.cardBorder),
                            modifier = Modifier
                                .size(36.dp)
                                .clip(CircleShape)
                                .clickable { onOpenSettings() }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = Icons.Rounded.Settings,
                                    contentDescription = "Configurações",
                                    tint = MaterialTheme.colorScheme.onSurface,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    }
                }
            }

            // Collapsible Editorial Search Bar (shown when Search icon tapped or query active)
            if (showSearchBar || searchQuery.isNotEmpty()) {
                item {
                    Surface(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 18.dp),
                        shape = RoundedCornerShape(14.dp),
                        color = ext.cardBackground,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.5f))
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Search,
                                contentDescription = null,
                                tint = ext.mutedText,
                                modifier = Modifier.size(20.dp)
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Box(modifier = Modifier.weight(1f)) {
                                if (searchQuery.isEmpty()) {
                                    Text(
                                        text = "Buscar título, autor, série ou ISBN...",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = ext.mutedText
                                    )
                                }
                                BasicTextField(
                                    value = searchQuery,
                                    onValueChange = { viewModel.onSearchQueryChange(it) },
                                    singleLine = true,
                                    textStyle = MaterialTheme.typography.bodyMedium.copy(
                                        color = MaterialTheme.colorScheme.onSurface
                                    ),
                                    cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                            IconButton(
                                onClick = { viewModel.onCloseSearch() },
                                modifier = Modifier.size(30.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Close,
                                    contentDescription = "Fechar busca",
                                    tint = ext.mutedText,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    }
                    Spacer(modifier = Modifier.height(12.dp))
                }
            }

            // Controls Bar: [Sort] [Year] on left + [List | Grid | 3D] segmented toggle on right (Stitch order: ABOVE "Lendo agora")
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        // Sort dropdown pill
                        Box {
                            val isCustomSort = sortOrder != LibrarySortOrder.RECENT
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (isCustomSort) MaterialTheme.colorScheme.primary else ext.cardBackground,
                                border = if (isCustomSort) null else BorderStroke(1.dp, ext.cardBorder),
                                modifier = Modifier
                                    .height(34.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .tactileClickable(pressedScale = 0.94f) { showSortMenu = true }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.SwapVert,
                                        contentDescription = "Ordenar acervo",
                                        tint = if (isCustomSort) MaterialTheme.colorScheme.onPrimary else ext.mutedText,
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(
                                        text = sortOrder.label,
                                        style = MaterialTheme.typography.labelMedium,
                                        color = if (isCustomSort) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                            DropdownMenu(
                                expanded = showSortMenu,
                                onDismissRequest = { showSortMenu = false }
                            ) {
                                LibrarySortOrder.entries.forEach { order ->
                                    DropdownMenuItem(
                                        text = {
                                            Text(
                                                text = order.label,
                                                fontWeight = if (sortOrder == order) FontWeight.Bold else FontWeight.Normal
                                            )
                                        },
                                        onClick = {
                                            viewModel.onSelectSortOrder(order)
                                            showSortMenu = false
                                        }
                                    )
                                }
                            }
                        }

                        // Year dropdown pill
                        Box {
                            val yearSelected = effectiveSelectedYear != null
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (yearSelected) MaterialTheme.colorScheme.primary else ext.cardBackground,
                                border = if (yearSelected) null else BorderStroke(1.dp, ext.cardBorder),
                                modifier = Modifier
                                    .height(34.dp)
                                    .clip(RoundedCornerShape(10.dp))
                                    .tactileClickable(pressedScale = 0.94f) { showYearMenu = true }
                            ) {
                                Row(
                                    modifier = Modifier.padding(start = 10.dp, end = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = effectiveSelectedYear?.let { "Ano: $it" } ?: "Ano",
                                        style = MaterialTheme.typography.labelMedium,
                                        color = if (yearSelected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
                                    )
                                    Icon(
                                        imageVector = Icons.Rounded.ExpandMore,
                                        contentDescription = "Selecionar ano",
                                        tint = if (yearSelected) MaterialTheme.colorScheme.onPrimary else ext.mutedText,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }

                            DropdownMenu(
                                expanded = showYearMenu,
                                onDismissRequest = { showYearMenu = false }
                            ) {
                                DropdownMenuItem(
                                    text = {
                                        Text(
                                            text = "Todos os anos",
                                            fontWeight = if (selectedYear == null) FontWeight.Bold else FontWeight.Normal
                                        )
                                    },
                                    onClick = {
                                        viewModel.onSelectYear(null)
                                        showYearMenu = false
                                    }
                                )
                                availableYears.forEach { year ->
                                    DropdownMenuItem(
                                        text = {
                                            Text(
                                                text = year.toString(),
                                                fontWeight = if (selectedYear == year) FontWeight.Bold else FontWeight.Normal
                                            )
                                        },
                                        onClick = {
                                            viewModel.onSelectYear(year)
                                            showYearMenu = false
                                        }
                                    )
                                }
                            }
                        }
                    }

                    // Compact List / Grid / 3D Shelf segmented toggle
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = ext.softSurface,
                        border = BorderStroke(1.dp, ext.cardBorder)
                    ) {
                        Row(
                            modifier = Modifier.padding(2.dp),
                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            val toggleItems = listOf(
                                Triple(ShelfViewMode.LIST, Icons.AutoMirrored.Rounded.ViewList, "Exibir em lista"),
                                Triple(ShelfViewMode.GRID, Icons.Rounded.GridView, "Exibir em grade"),
                                Triple(ShelfViewMode.SHELF_3D, BookshelfIcon, "Exibir estante 3D")
                            )
                            toggleItems.forEach { (mode, icon, desc) ->
                                val selected = viewMode == mode
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = if (selected) MaterialTheme.colorScheme.primary else Color.Transparent,
                                    modifier = Modifier.clickable {
                                        viewModel.onSelectViewMode(mode)
                                    }
                                ) {
                                    Icon(
                                        imageVector = icon,
                                        contentDescription = desc,
                                        tint = if (selected) MaterialTheme.colorScheme.onPrimary else ext.mutedText,
                                        modifier = Modifier
                                            .padding(horizontal = 7.dp, vertical = 5.dp)
                                            .size(18.dp)
                                    )
                                }
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(10.dp))
            }

            // Pill Filter Chips Row (CircleShape, Stitch style)
            item {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = 18.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(ShelfFilter.entries) { filter ->
                        val selected = activeFilter == filter
                        val icon = when (filter) {
                            ShelfFilter.PHYSICAL -> BookFormat.PHYSICAL.icon()
                            ShelfFilter.KINDLE -> BookFormat.KINDLE.icon()
                            ShelfFilter.MOBILE -> BookFormat.MOBILE.icon()
                            ShelfFilter.AUDIOBOOK -> BookFormat.AUDIOBOOK.icon()
                            else -> null
                        }
                        Surface(
                            shape = CircleShape,
                            color = if (selected) MaterialTheme.colorScheme.primary else ext.cardBackground,
                            border = if (selected) null else BorderStroke(1.dp, ext.cardBorder),
                            modifier = Modifier
                                .height(34.dp)
                                .clip(CircleShape)
                                .tactileClickable(pressedScale = 0.94f) { viewModel.onSelectFilter(filter) }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                if (icon != null) {
                                    Icon(
                                        imageVector = icon,
                                        contentDescription = null,
                                        tint = if (selected) MaterialTheme.colorScheme.onPrimary else ext.mutedText,
                                        modifier = Modifier.size(14.dp)
                                    )
                                    Spacer(modifier = Modifier.width(5.dp))
                                }
                                Text(
                                    text = filter.label,
                                    style = MaterialTheme.typography.labelMedium,
                                    color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                    }
                }
                Spacer(modifier = Modifier.height(18.dp))
            }

            // "Lendo agora" Carousel Section
            if (readingBooks.isNotEmpty() && searchQuery.isBlank()) {
                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 18.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Lendo agora",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                        Text(
                            text = "${readingBooks.size} em andamento",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                }

                item {
                    if (readingBooks.size == 1) {
                        val book = readingBooks.first()
                        ReadingNowCard(
                            book = book,
                            noteCount = noteCounts[book.id] ?: 0,
                            onClick = { onBookClick(book.id) },
                            onAddNoteClick = { quickNoteBook = book },
                            onMarkReadClick = { viewModel.markBookAsRead(book) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 18.dp)
                        )
                    } else {
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 18.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            items(readingBooks, key = { "reading_${it.id}" }) { book ->
                                ReadingNowCard(
                                    book = book,
                                    noteCount = noteCounts[book.id] ?: 0,
                                    onClick = { onBookClick(book.id) },
                                    onAddNoteClick = { quickNoteBook = book },
                                    onMarkReadClick = { viewModel.markBookAsRead(book) },
                                    modifier = Modifier.width(296.dp)
                                )
                            }
                        }
                    }
                    Spacer(modifier = Modifier.height(22.dp))
                }
            }

            // "Seu acervo" Section Header
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 18.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Seu acervo",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                    Text(
                        text = if (filteredBooks.size == books.size) {
                            "${books.size} ${if (books.size == 1) "livro" else "livros"}"
                        } else {
                            "Mostrando ${filteredBooks.size} de ${books.size}"
                        },
                        style = MaterialTheme.typography.labelMedium,
                        color = ext.mutedText
                    )
                }
                Spacer(modifier = Modifier.height(12.dp))
            }

            // Shelf List / Grid / 3D
            if (!isBooksLoaded) {
                item { Spacer(modifier = Modifier.height(120.dp)) }
            } else if (filteredBooks.isEmpty()) {
                item {
                    EditorialCard(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 18.dp)
                    ) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(24.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text(
                                text = if (books.isEmpty()) "Sua estante está vazia" else "Nenhum livro encontrado",
                                style = MaterialTheme.typography.titleSmall
                            )
                            Spacer(modifier = Modifier.height(6.dp))
                            Text(
                                text = if (books.isEmpty()) {
                                    "Toque em \"+ Adicionar\" abaixo para buscar por nome, ISBN ou ler o código de barras."
                                } else {
                                    "Tente outro filtro ou limpe a busca."
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = ext.mutedText
                            )
                        }
                    }
                }
            } else if (viewMode == ShelfViewMode.LIST) {
                items(filteredBooks, key = { it.id }) { book ->
                    ShelfBookCard(
                        book = book,
                        noteCount = noteCounts[book.id] ?: 0,
                        onClick = { onBookClick(book.id) },
                        modifier = Modifier
                            .animateItem()
                            .fillMaxWidth()
                            .padding(horizontal = 18.dp, vertical = 5.dp)
                    )
                }
            } else if (viewMode == ShelfViewMode.GRID) {
                val rows = filteredBooks.chunked(2)
                items(rows, key = { row -> "grid_${row.first().id}" }) { rowBooks ->
                    Row(
                        modifier = Modifier
                            .animateItem()
                            .fillMaxWidth()
                            .padding(horizontal = 18.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        rowBooks.forEach { book ->
                            ShelfBookGridCard(
                                book = book,
                                noteCount = noteCounts[book.id] ?: 0,
                                onClick = { onBookClick(book.id) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                        if (rowBooks.size == 1) {
                            Spacer(modifier = Modifier.weight(1f))
                        }
                    }
                }
            } else {
                val shelfRows = filteredBooks.chunked(3)
                items(shelfRows, key = { row -> "shelf3d_${row.first().id}" }) { rowBooks ->
                    Bookshelf3DRow(
                        books = rowBooks,
                        noteCounts = noteCounts,
                        onBookClick = onBookClick,
                        modifier = Modifier.animateItem()
                    )
                }
            }
        }
    }

    val noteTarget = quickNoteBook
    if (noteTarget != null) {
        QuickProgressNoteDialog(
            book = noteTarget,
            onDismiss = { quickNoteBook = null },
            onSave = { page, durationMinutes, pct, note ->
                quickNoteBook = null
                viewModel.recordQuickProgress(
                    book = noteTarget,
                    page = page,
                    durationMinutes = durationMinutes,
                    percentage = pct,
                    note = note
                )
            }
        )
    }
}
