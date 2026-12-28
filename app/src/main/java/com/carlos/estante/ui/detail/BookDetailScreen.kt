package com.carlos.estante.ui.detail

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Description
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.Hub
import androidx.compose.material.icons.rounded.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.carlos.estante.data.local.entity.ReadingHistoryEntity
import com.carlos.estante.data.local.model.HistoryEntryType
import com.carlos.estante.data.local.model.ReadingStatus
import com.carlos.estante.data.repository.BookRepository
import com.carlos.estante.ui.components.EditorialCard
import com.carlos.estante.ui.components.StarRatingBar
import com.carlos.estante.ui.components.formatDurationMinutes
import com.carlos.estante.ui.theme.EstanteThemeColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
fun BookDetailScreen(
    bookId: Long,
    repository: BookRepository,
    onNavigateBack: () -> Unit,
    onEditBook: (Long) -> Unit,
    onGeneratePost: (Long) -> Unit,
    onOpenCharacterMap: (Long) -> Unit
) {
    val viewModel: BookDetailViewModel = viewModel(
        key = "book_detail_$bookId",
        factory = BookDetailViewModel.factory(bookId, repository)
    )
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }
    val ext = EstanteThemeColors.extended

    LaunchedEffect(viewModel) {
        viewModel.snackbarMessages.collect { message ->
            snackbarHostState.showSnackbar(message)
        }
    }
    LaunchedEffect(viewModel) {
        viewModel.events.collect { event ->
            when (event) {
                BookDetailEvent.NavigateBack -> onNavigateBack()
            }
        }
    }

    val exportMarkdownLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("text/markdown")
    ) { uri ->
        if (uri != null) {
            scope.launch {
                runCatching {
                    val md = viewModel.exportNotesMarkdown()
                    withContext(Dispatchers.IO) {
                        context.contentResolver.openOutputStream(uri, "wt")?.use { out ->
                            out.write(md.toByteArray(Charsets.UTF_8))
                        } ?: error("Não foi possível gravar o arquivo Markdown")
                    }
                }.onSuccess {
                    snackbarHostState.showSnackbar("Notas exportadas em Markdown (.md)!")
                }.onFailure { err ->
                    snackbarHostState.showSnackbar("Erro ao exportar notas: ${err.message}")
                }
            }
        }
    }

    var showDeleteConfirm by remember { mutableStateOf(false) }
    var showAddHistoryDialog by remember { mutableStateOf(false) }
    var showAddNoteDialog by remember { mutableStateOf(false) }
    var showEditCommentDialog by remember { mutableStateOf(false) }
    var showEditTotalDialog by remember { mutableStateOf(false) }
    var showAddTagDialog by remember { mutableStateOf(false) }
    var showSeriesDialog by remember { mutableStateOf(false) }
    var showLoanDialog by remember { mutableStateOf(false) }
    var showRereadConfirm by remember { mutableStateOf(false) }
    var editingHistoryEntry by remember { mutableStateOf<ReadingHistoryEntity?>(null) }
    var datePickerTarget by remember { mutableStateOf<DateTarget?>(null) }

    val book = uiState.book
    val bookLoaded = uiState.isLoaded
    val allBooks = uiState.allBooks
    val characterCount = uiState.characterCount
    val relationCount = uiState.relationCount
    val selectedRecordsTab = uiState.selectedRecordsTab
    val isUpdatingStatus = uiState.isUpdatingStatus
    val progressHistory = uiState.progressHistory
    val bookNotes = uiState.bookNotes

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { innerPadding ->
        val currentBook = book
        if (currentBook == null) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .statusBarsPadding()
                    .padding(24.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                if (bookLoaded) {
                    Text("Livro não encontrado.", style = MaterialTheme.typography.titleMedium)
                    Spacer(modifier = Modifier.height(16.dp))
                    OutlinedButton(onClick = onNavigateBack) {
                        Text("Voltar para a estante")
                    }
                }
            }
            return@Scaffold
        }

        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .padding(bottom = innerPadding.calculateBottomPadding()),
            contentPadding = PaddingValues(horizontal = 18.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Top bar
            item {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f)
                        ) {
                            Surface(
                                shape = RoundedCornerShape(50),
                                color = ext.cardBackground,
                                border = BorderStroke(1.dp, ext.cardBorder),
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(RoundedCornerShape(50))
                                    .clickable { onNavigateBack() }
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                        contentDescription = "Voltar",
                                        tint = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.size(19.dp)
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.width(10.dp))
                            Text(
                                text = "Detalhes da edição",
                                style = MaterialTheme.typography.titleLarge,
                                color = MaterialTheme.colorScheme.onBackground,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            IconButton(
                                onClick = { viewModel.toggleFavorite() },
                                modifier = Modifier.size(36.dp)
                            ) {
                                Icon(
                                    imageVector = if (currentBook.isFavorite) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                                    contentDescription = if (currentBook.isFavorite) "Remover dos favoritos" else "Favoritar",
                                    tint = if (currentBook.isFavorite) Color(0xFFEF4444) else MaterialTheme.colorScheme.onBackground,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                            IconButton(
                                onClick = { onGeneratePost(bookId) },
                                modifier = Modifier.size(36.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Share,
                                    contentDescription = "Gerar post para redes sociais",
                                    tint = MaterialTheme.colorScheme.onBackground,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                            IconButton(
                                onClick = { onEditBook(bookId) },
                                modifier = Modifier.size(36.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Edit,
                                    contentDescription = "Editar edição",
                                    tint = MaterialTheme.colorScheme.onBackground,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                            IconButton(
                                onClick = { showDeleteConfirm = true },
                                modifier = Modifier.size(36.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Delete,
                                    contentDescription = "Excluir livro",
                                    tint = ext.mutedText,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                        }
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                    HorizontalDivider(color = ext.cardBorder, thickness = 1.dp)
                }
            }

            // Hero Header
            item {
                BookHeroHeader(
                    book = currentBook,
                    onFormatSelected = { viewModel.updateFormat(it) }
                )
            }

            // "Status e datas exatas" Card
            item {
                BookStatusDatesCard(
                    book = currentBook,
                    isUpdatingStatus = isUpdatingStatus,
                    onSelectStatus = { viewModel.updateStatus(it) },
                    onRequestReread = { showRereadConfirm = true },
                    onAbandon = { viewModel.updateStatus(ReadingStatus.ABANDONED) },
                    onPickDate = { datePickerTarget = it }
                )
            }

            // "Progresso da leitura" / "Progresso do áudio" Card
            item {
                BookProgressCard(
                    book = currentBook,
                    onEditTotal = { showEditTotalDialog = true },
                    onAddProgress = { showAddHistoryDialog = true },
                    onAddNote = { showAddNoteDialog = true }
                )
            }

            // "Comentário sobre o livro" Section
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Comentário sobre o livro",
                            style = MaterialTheme.typography.titleMedium
                        )
                        Text(
                            text = "Editar",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier
                                .clickable { showEditCommentDialog = true }
                                .padding(horizontal = 4.dp, vertical = 2.dp)
                        )
                    }

                    EditorialCard(
                        modifier = Modifier.fillMaxWidth(),
                        onClick = { showEditCommentDialog = true }
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            if (currentBook.effectiveRating != null) {
                                StarRatingBar(rating = currentBook.effectiveRating, starSize = 20.dp)
                            }
                            Text(
                                text = currentBook.reviewComment?.takeIf { it.isNotBlank() }
                                    ?: "Toque em Editar para registrar sua avaliação e comentário geral sobre este livro.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = if (currentBook.reviewComment.isNullOrBlank()) {
                                    ext.mutedText
                                } else {
                                    MaterialTheme.colorScheme.onSurface
                                }
                            )
                        }
                    }
                }
            }

            // Mapa de Personagens e Relações card
            item {
                EditorialCard(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = { onOpenCharacterMap(currentBook.id) }
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 14.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f)
                        ) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = MaterialTheme.colorScheme.primaryContainer,
                                modifier = Modifier.size(40.dp)
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxSize(),
                                    horizontalArrangement = Arrangement.Center,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Icon(
                                        imageVector = Icons.Rounded.Hub,
                                        contentDescription = null,
                                        tint = MaterialTheme.colorScheme.onPrimaryContainer,
                                        modifier = Modifier.size(22.dp)
                                    )
                                }
                            }
                            Spacer(modifier = Modifier.width(12.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Mapa de personagens",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.SemiBold
                                )
                                val subtitle = if (characterCount > 0) {
                                    "$characterCount ${if (characterCount == 1) "personagem" else "personagens"} · $relationCount ${if (relationCount == 1) "relação" else "relações"}"
                                } else {
                                    "Mapeie personagens, descrições e relações"
                                }
                                Text(
                                    text = subtitle,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = ext.mutedText
                                )
                            }
                        }
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                            contentDescription = "Abrir mapa de personagens",
                            tint = ext.mutedText
                        )
                    }
                }
            }

            // Organização ("Tenho na estante", Tags personalizadas, Série & Empréstimos)
            item {
                BookOrganizationCard(
                    book = currentBook,
                    allBooks = allBooks,
                    onToggleOwned = { viewModel.toggleOwned() },
                    onRemoveTag = { viewModel.removeTag(it) },
                    onAddTagClick = { showAddTagDialog = true },
                    onEditSeriesClick = { showSeriesDialog = true },
                    onRegisterLoanClick = { showLoanDialog = true },
                    onReturnLoanClick = { viewModel.returnLoan() }
                )
            }

            // Segmented "Histórico (X)" | "Notas (Y)" pill container
            item {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = ext.softSurface,
                    border = BorderStroke(1.dp, ext.cardBorder),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(4.dp),
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        listOf(
                            0 to "Histórico (${progressHistory.size})",
                            1 to "Notas (${bookNotes.size})"
                        ).forEach { (tabIdx, label) ->
                            val selected = selectedRecordsTab == tabIdx
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = if (selected) MaterialTheme.colorScheme.primary else Color.Transparent,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(40.dp)
                                    .clickable { viewModel.selectRecordsTab(tabIdx) }
                            ) {
                                Row(
                                    modifier = Modifier.fillMaxSize(),
                                    horizontalArrangement = Arrangement.Center,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = label,
                                        style = MaterialTheme.typography.labelLarge,
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                        color = if (selected) MaterialTheme.colorScheme.onPrimary else ext.mutedText
                                    )
                                }
                            }
                        }
                    }
                }
            }

            val displayedEntries = if (selectedRecordsTab == 0) progressHistory else bookNotes
            if (selectedRecordsTab == 1) {
                item {
                    OutlinedButton(
                        onClick = {
                            val slug = currentBook.title
                                .lowercase()
                                .replace(Regex("[^a-z0-9]+"), "-")
                                .trim('-')
                                .take(32)
                                .ifBlank { "livro" }
                            exportMarkdownLauncher.launch("notas-$slug.md")
                        },
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, ext.cardBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Description,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Exportar notas e citações (.md)")
                    }
                }
            }
            if (displayedEntries.isEmpty()) {
                item {
                    EditorialCard(modifier = Modifier.fillMaxWidth()) {
                        Text(
                            text = if (selectedRecordsTab == 0) {
                                "Nenhum registro de progresso ainda. Toque em \"+ Progresso\" acima para atualizar páginas, tempo ou porcentagem."
                            } else {
                                "Nenhuma nota ainda. Toque em \"+ Nova nota\" acima ou escreva uma nota ao registrar seu progresso."
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = ext.mutedText,
                            modifier = Modifier.padding(16.dp)
                        )
                    }
                }
            } else {
                items(displayedEntries.size, key = { idx -> "${selectedRecordsTab}_${displayedEntries[idx].id}" }) { index ->
                    val entry = displayedEntries[index]
                    val previousPage = if (selectedRecordsTab == 0) {
                        displayedEntries.drop(index + 1).firstNotNullOfOrNull { it.pageNumber }
                    } else null
                    EditorialHistoryCard(
                        entry = entry,
                        previousPage = previousPage,
                        isLatest = index == 0,
                        isNotesTab = selectedRecordsTab == 1,
                        onEdit = { editingHistoryEntry = entry },
                        onDelete = { viewModel.deleteHistoryEntry(entry.id) }
                    )
                }
            }

            item { Spacer(modifier = Modifier.height(16.dp)) }
        }
    }

    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text("Excluir livro?") },
            text = { Text("Isso removerá o livro e todo o seu histórico de leituras e notas.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        showDeleteConfirm = false
                        viewModel.deleteBook()
                    }
                ) {
                    Text("Excluir", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = {
                TextButton(onClick = { showDeleteConfirm = false }) {
                    Text("Cancelar")
                }
            }
        )
    }

    val currentBook = book
    if (showEditCommentDialog && currentBook != null) {
        BookReviewDialog(
            book = currentBook,
            onDismiss = { showEditCommentDialog = false },
            onSave = { ratingDraft, commentDraft ->
                showEditCommentDialog = false
                viewModel.updateRatingAndReview(ratingDraft, commentDraft)
            }
        )
    }

    if (showAddTagDialog && currentBook != null) {
        AddTagDialog(
            onDismiss = { showAddTagDialog = false },
            onAddTag = { viewModel.addTag(it) }
        )
    }

    if (showLoanDialog && currentBook != null) {
        BookLoanDialog(
            initialBorrower = currentBook.lentTo.orEmpty(),
            onDismiss = { showLoanDialog = false },
            onSave = { viewModel.registerLoan(it) }
        )
    }

    if (showRereadConfirm && currentBook != null) {
        AlertDialog(
            onDismissRequest = { showRereadConfirm = false },
            title = { Text("Iniciar releitura?") },
            text = {
                Text("O progresso será reiniciado para 0%, o status mudará para Lendo com data de início hoje e seu histórico anterior será preservado.")
            },
            confirmButton = {
                Button(
                    onClick = {
                        showRereadConfirm = false
                        viewModel.startReread()
                    }
                ) {
                    Text("Iniciar")
                }
            },
            dismissButton = {
                TextButton(onClick = { showRereadConfirm = false }) {
                    Text("Cancelar")
                }
            }
        )
    }

    if (showEditTotalDialog && currentBook != null) {
        EditTotalTargetDialog(
            book = currentBook,
            onDismiss = { showEditTotalDialog = false },
            onSave = { newTotalPages, newTotalDuration ->
                showEditTotalDialog = false
                viewModel.updateTotalTarget(newTotalPages, newTotalDuration)
            }
        )
    }

    if (showAddHistoryDialog && currentBook != null) {
        val curSummary = if (currentBook.isAudiobook) {
            "${currentBook.authors} · Atual: ${formatDurationMinutes(currentBook.currentDurationMinutes)}"
        } else if (currentBook.totalPages > 0) {
            "${currentBook.authors} · Atual: Pág. ${currentBook.currentPage} de ${currentBook.totalPages}"
        } else {
            "${currentBook.authors} · Atual: Pág. ${currentBook.currentPage}"
        }
        ReadingHistoryDialog(
            title = if (currentBook.isAudiobook) "Registrar progresso de áudio" else "Registrar progresso",
            bookTitle = currentBook.title,
            bookSubtitle = curSummary,
            isAudiobook = currentBook.isAudiobook,
            totalPages = currentBook.totalPages,
            totalDurationMinutes = currentBook.totalDurationMinutes,
            initialPage = currentBook.currentPage.takeIf { it > 0 },
            initialDurationMinutes = currentBook.currentDurationMinutes.takeIf { it > 0 },
            initialPercentage = null,
            initialNote = "",
            onDismiss = { showAddHistoryDialog = false },
            onConfirm = { page, durationMinutes, pct, note ->
                showAddHistoryDialog = false
                viewModel.addProgressEntry(page, durationMinutes, pct, note)
            }
        )
    }

    if (showAddNoteDialog && currentBook != null) {
        BookNoteDialog(
            title = "Nova nota",
            initialNote = "",
            initialReferencePage = null,
            onDismiss = { showAddNoteDialog = false },
            onConfirm = { noteText, refPage ->
                showAddNoteDialog = false
                viewModel.addNote(noteText, refPage)
            }
        )
    }

    val entryToEdit = editingHistoryEntry
    if (entryToEdit != null && currentBook != null) {
        if (entryToEdit.entryType == HistoryEntryType.NOTE) {
            BookNoteDialog(
                title = "Editar nota",
                initialNote = entryToEdit.note,
                initialReferencePage = entryToEdit.pageNumber,
                onDismiss = { editingHistoryEntry = null },
                onConfirm = { noteText, refPage ->
                    editingHistoryEntry = null
                    viewModel.updateHistoryEntry(
                        entryToEdit.copy(
                            pageNumber = refPage,
                            note = noteText.trim()
                        )
                    )
                }
            )
        } else {
            val curSummary = if (currentBook.isAudiobook) {
                "${currentBook.authors} · Atual: ${formatDurationMinutes(currentBook.currentDurationMinutes)}"
            } else if (currentBook.totalPages > 0) {
                "${currentBook.authors} · Atual: Pág. ${currentBook.currentPage} de ${currentBook.totalPages}"
            } else {
                "${currentBook.authors} · Atual: Pág. ${currentBook.currentPage}"
            }
            ReadingHistoryDialog(
                title = "Editar progresso",
                bookTitle = currentBook.title,
                bookSubtitle = curSummary,
                isAudiobook = currentBook.isAudiobook,
                totalPages = currentBook.totalPages,
                totalDurationMinutes = currentBook.totalDurationMinutes,
                initialPage = entryToEdit.pageNumber,
                initialDurationMinutes = entryToEdit.durationMinutes,
                initialPercentage = entryToEdit.percentage,
                initialNote = entryToEdit.note,
                onDismiss = { editingHistoryEntry = null },
                onConfirm = { page, durationMinutes, pct, note ->
                    editingHistoryEntry = null
                    viewModel.updateHistoryEntry(
                        entryToEdit.copy(
                            pageNumber = page,
                            durationMinutes = durationMinutes,
                            percentage = pct,
                            note = note.trim()
                        )
                    )
                }
            )
        }
    }

    val pickerTarget = datePickerTarget
    if (pickerTarget != null && currentBook != null) {
        BookDatePickerDialog(
            target = pickerTarget,
            book = currentBook,
            onDismiss = { datePickerTarget = null },
            onDateSelected = { selectedEpochDay ->
                viewModel.updateReadingDate(pickerTarget, selectedEpochDay)
            }
        )
    }

    if (showSeriesDialog && currentBook != null) {
        BookSeriesDialog(
            book = currentBook,
            onDismiss = { showSeriesDialog = false },
            onSave = { cleanName, cleanOrder ->
                viewModel.updateSeries(cleanName, cleanOrder)
                showSeriesDialog = false
            }
        )
    }
}
