package com.carlos.estante.ui.detail

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.KeyboardArrowRight
import androidx.compose.material.icons.automirrored.rounded.LibraryBooks
import androidx.compose.material.icons.rounded.Block
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.HowToReg
import androidx.compose.material.icons.rounded.Replay
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.carlos.estante.data.local.entity.BookEntity
import com.carlos.estante.data.local.entity.ReadingHistoryEntity
import com.carlos.estante.data.local.model.BookFormat
import com.carlos.estante.data.local.model.HistoryEntryType
import com.carlos.estante.data.local.model.ReadingStatus
import com.carlos.estante.ui.components.BookCover
import com.carlos.estante.ui.components.EditorialCard
import com.carlos.estante.ui.components.StatusPillBadge
import com.carlos.estante.ui.components.formatDurationMinutes
import com.carlos.estante.ui.components.formatEpochDay
import com.carlos.estante.ui.components.formatEpochMillis
import com.carlos.estante.ui.components.icon
import com.carlos.estante.ui.components.tactileClickable
import com.carlos.estante.ui.theme.EstanteThemeColors

internal enum class DateTarget { START, FINISH }

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun BookHeroHeader(
    book: BookEntity,
    onFormatSelected: (BookFormat) -> Unit
) {
    val ext = EstanteThemeColors.extended
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.Top
    ) {
        BookCover(
            coverUrl = book.coverUrl,
            title = book.title,
            format = book.format,
            width = 112.dp,
            height = 168.dp
        )
        Spacer(modifier = Modifier.width(16.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = book.title,
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onBackground
            )
            Spacer(modifier = Modifier.height(3.dp))
            Text(
                text = book.authors,
                style = MaterialTheme.typography.bodyMedium.copy(
                    fontFamily = FontFamily.Serif,
                    fontStyle = FontStyle.Italic
                ),
                color = ext.mutedText
            )
            if (!book.narrator.isNullOrBlank()) {
                Text(
                    text = "Narrado por ${book.narrator}",
                    style = MaterialTheme.typography.bodySmall,
                    color = ext.tealAccent
                )
            }
            Spacer(modifier = Modifier.height(6.dp))
            val lengthLabel = if (book.isAudiobook) {
                if (book.totalDurationMinutes > 0) {
                    "Duração: ${formatDurationMinutes(book.totalDurationMinutes)}"
                } else {
                    "Duração não informada"
                }
            } else {
                if (book.totalPages > 0) {
                    "${book.totalPages} páginas"
                } else {
                    "Páginas não informadas"
                }
            }
            val metaLine = listOfNotNull(
                book.publisher?.takeIf { it.isNotBlank() },
                book.publishedYear?.takeIf { it.isNotBlank() },
                lengthLabel
            ).joinToString(" · ")
            if (metaLine.isNotEmpty()) {
                Text(
                    text = metaLine,
                    style = MaterialTheme.typography.bodySmall,
                    color = ext.mutedText
                )
            }
            if (!book.isbn.isNullOrBlank()) {
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = "ISBN ${book.isbn}",
                    style = MaterialTheme.typography.labelSmall,
                    color = ext.mutedText
                )
            }

            Spacer(modifier = Modifier.height(10.dp))

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                BookFormat.entries.forEach { format ->
                    val selected = book.format == format
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = if (selected) MaterialTheme.colorScheme.primary else ext.cardBackground,
                        border = if (selected) null else BorderStroke(1.dp, ext.cardBorder),
                        modifier = Modifier
                            .clip(RoundedCornerShape(50))
                            .clickable { onFormatSelected(format) }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = format.icon(),
                                contentDescription = null,
                                tint = if (selected) MaterialTheme.colorScheme.onPrimary else ext.mutedText,
                                modifier = Modifier.size(13.dp)
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            Text(
                                text = format.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (selected) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun BookStatusDatesCard(
    book: BookEntity,
    isUpdatingStatus: Boolean,
    onSelectStatus: (ReadingStatus) -> Unit,
    onRequestReread: () -> Unit,
    onAbandon: () -> Unit,
    onPickDate: (DateTarget) -> Unit
) {
    val ext = EstanteThemeColors.extended
    EditorialCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Status e datas exatas",
                    style = MaterialTheme.typography.titleMedium
                )
                StatusPillBadge(status = book.status)
            }

            Spacer(modifier = Modifier.height(12.dp))

            // 3-way segmented control: Quero ler | Lendo | Lido (Stitch unified tray)
            val mainStatuses = listOf(
                ReadingStatus.WANT_TO_READ,
                ReadingStatus.READING,
                ReadingStatus.READ
            )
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
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    mainStatuses.forEach { status ->
                        val selected = book.status == status
                        Surface(
                            shape = RoundedCornerShape(9.dp),
                            color = if (selected) MaterialTheme.colorScheme.primary else Color.Transparent,
                            modifier = Modifier
                                .weight(1f)
                                .height(36.dp)
                                .clip(RoundedCornerShape(9.dp))
                                .tactileClickable(pressedScale = 0.95f) {
                                    if (!selected && !isUpdatingStatus) {
                                        onSelectStatus(status)
                                    }
                                }
                        ) {
                            Box(
                                modifier = Modifier.fillMaxSize(),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = status.label,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                    color = if (selected) MaterialTheme.colorScheme.onPrimary else ext.mutedText,
                                    maxLines = 1
                                )
                            }
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            // Subtle Reread + Abandoned options
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (book.status == ReadingStatus.READ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier
                            .clickable(onClick = onRequestReread)
                            .padding(vertical = 2.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Replay,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text(
                            text = if (book.rereadCount > 0) {
                                "Iniciar releitura (${book.rereadCount}x)"
                            } else {
                                "Iniciar releitura"
                            },
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                } else if (book.rereadCount > 0) {
                    Text(
                        text = "Releitura #${book.rereadCount}",
                        style = MaterialTheme.typography.labelSmall,
                        color = ext.tealAccent,
                        fontWeight = FontWeight.SemiBold
                    )
                } else {
                    Spacer(modifier = Modifier.width(1.dp))
                }

                val isAbandoned = book.status == ReadingStatus.ABANDONED
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    modifier = Modifier
                        .clickable {
                            if (!isAbandoned) onAbandon()
                        }
                        .padding(vertical = 2.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Block,
                        contentDescription = null,
                        tint = if (isAbandoned) MaterialTheme.colorScheme.error else ext.mutedText,
                        modifier = Modifier.size(15.dp)
                    )
                    Text(
                        text = if (isAbandoned) "Abandonado" else "Abandonar",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (isAbandoned) MaterialTheme.colorScheme.error else ext.mutedText,
                        fontWeight = FontWeight.Medium
                    )
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // 2 clickable date cards side by side (Stitch style)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = ext.softSurface.copy(alpha = 0.55f),
                    border = BorderStroke(1.dp, ext.cardBorder),
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .clickable { onPickDate(DateTarget.START) }
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Text(
                            text = "Início",
                            style = MaterialTheme.typography.labelSmall,
                            color = ext.mutedText
                        )
                        Text(
                            text = book.startedAt?.let { formatEpochDay(it) } ?: "Definir data",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                            color = if (book.startedAt != null) MaterialTheme.colorScheme.onSurface else ext.mutedText
                        )
                    }
                }

                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = ext.softSurface.copy(alpha = 0.55f),
                    border = BorderStroke(1.dp, ext.cardBorder),
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .clickable { onPickDate(DateTarget.FINISH) }
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Text(
                            text = "Conclusão",
                            style = MaterialTheme.typography.labelSmall,
                            color = ext.mutedText
                        )
                        val finishText = book.finishedAt?.let { formatEpochDay(it) } ?: "Definir data"
                        Text(
                            text = finishText,
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                            color = if (book.finishedAt != null) MaterialTheme.colorScheme.onSurface else ext.mutedText
                        )
                    }
                }
            }
        }
    }
}

@Composable
internal fun BookProgressCard(
    book: BookEntity,
    onEditTotal: () -> Unit,
    onAddProgress: () -> Unit,
    onAddNote: () -> Unit
) {
    val ext = EstanteThemeColors.extended
    EditorialCard(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = if (book.isAudiobook) "Progresso do áudio" else "Progresso da leitura",
                    style = MaterialTheme.typography.titleMedium
                )
                Text(
                    text = if (book.isAudiobook) "Editar duração" else "Editar páginas",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.primary,
                    modifier = Modifier
                        .clickable(onClick = onEditTotal)
                        .padding(horizontal = 4.dp, vertical = 2.dp)
                )
            }

            Spacer(modifier = Modifier.height(12.dp))

            val animatedDetailProgress by animateFloatAsState(
                targetValue = book.progressFraction,
                animationSpec = tween(durationMillis = 420),
                label = "detailProgress"
            )
            LinearProgressIndicator(
                progress = { animatedDetailProgress },
                color = MaterialTheme.colorScheme.primary,
                trackColor = ext.softSurface,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
                    .clip(RoundedCornerShape(4.dp))
            )

            Spacer(modifier = Modifier.height(8.dp))

            val hasTarget = if (book.isAudiobook) {
                book.totalDurationMinutes > 0
            } else {
                book.totalPages > 0
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                val progressText = when {
                    book.isAudiobook && book.totalDurationMinutes > 0 ->
                        "Ouvido ${formatDurationMinutes(book.currentDurationMinutes)} de ${formatDurationMinutes(book.totalDurationMinutes)}"
                    book.isAudiobook ->
                        "Ouvido ${formatDurationMinutes(book.currentDurationMinutes)} • Defina a duração total"
                    book.totalPages > 0 ->
                        "Página ${book.currentPage} de ${book.totalPages}"
                    else ->
                        "Página ${book.currentPage} • Defina o total de páginas"
                }
                Text(
                    text = progressText,
                    style = MaterialTheme.typography.bodySmall,
                    color = ext.mutedText,
                    modifier = Modifier.weight(1f)
                )
                if (hasTarget || book.status == ReadingStatus.READ) {
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = "${book.progressPercent}%",
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = onAddProgress,
                    shape = RoundedCornerShape(10.dp),
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                    modifier = Modifier
                        .weight(1f)
                        .height(40.dp)
                ) {
                    Text(
                        text = "+ Progresso",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1
                    )
                }
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = ext.softSurface,
                    border = BorderStroke(1.dp, ext.cardBorder),
                    modifier = Modifier
                        .weight(1f)
                        .height(40.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .clickable(onClick = onAddNote)
                ) {
                    Row(
                        modifier = Modifier.fillMaxSize(),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "+ Nova nota",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun BookOrganizationCard(
    book: BookEntity,
    allBooks: List<BookEntity>,
    onToggleOwned: () -> Unit,
    onRemoveTag: (String) -> Unit,
    onAddTagClick: () -> Unit,
    onEditSeriesClick: () -> Unit,
    onRegisterLoanClick: () -> Unit,
    onReturnLoanClick: () -> Unit
) {
    val ext = EstanteThemeColors.extended
    EditorialCard(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text(
                text = "Organização",
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Tenho na estante",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Switch(
                    checked = book.isOwned,
                    onCheckedChange = { onToggleOwned() }
                )
            }

            // Pill-shaped custom tags
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                book.tagList.forEach { tag ->
                    Surface(
                        shape = RoundedCornerShape(50),
                        color = MaterialTheme.colorScheme.primaryContainer,
                        modifier = Modifier.clickable { onRemoveTag(tag) }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text(
                                text = tag,
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onPrimaryContainer
                            )
                            Icon(
                                imageVector = Icons.Rounded.Close,
                                contentDescription = "Remover tag $tag",
                                tint = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.7f),
                                modifier = Modifier.size(13.dp)
                            )
                        }
                    }
                }
                Surface(
                    shape = RoundedCornerShape(50),
                    color = ext.softSurface,
                    border = BorderStroke(1.dp, ext.cardBorder),
                    modifier = Modifier.clickable(onClick = onAddTagClick)
                ) {
                    Text(
                        text = "+ Tag",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                    )
                }
            }

            // Série / Saga container
            val seriesBooks = remember(allBooks, book.seriesName) {
                val sName = book.seriesName?.trim()?.takeIf { it.isNotEmpty() }
                if (sName == null) emptyList()
                else allBooks.filter { it.seriesName?.trim().equals(sName, ignoreCase = true) }
                    .sortedWith(compareBy<BookEntity> { it.seriesOrder ?: Float.MAX_VALUE }.thenBy { it.title })
            }
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = ext.softSurface.copy(alpha = 0.55f),
                border = BorderStroke(1.dp, ext.cardBorder),
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .clickable(onClick = onEditSeriesClick)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.weight(1f)
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.LibraryBooks,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(modifier = Modifier.width(10.dp))
                        Column {
                            val label = book.formattedSeriesLabel
                            Text(
                                text = label?.let { "Série / Saga: $it" } ?: "Adicionar a uma série / saga",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = if (label != null) FontWeight.SemiBold else FontWeight.Medium,
                                color = if (label != null) MaterialTheme.colorScheme.onSurface else ext.mutedText
                            )
                            if (seriesBooks.size > 1) {
                                val readInSeries = seriesBooks.count { it.status == ReadingStatus.READ }
                                Text(
                                    text = "$readInSeries de ${seriesBooks.size} lidos nesta série",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = ext.mutedText
                                )
                            }
                        }
                    }
                    Icon(
                        imageVector = Icons.AutoMirrored.Rounded.KeyboardArrowRight,
                        contentDescription = "Editar série",
                        tint = ext.mutedText,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }

            // Empréstimo inner rounded container
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = ext.softSurface.copy(alpha = 0.55f),
                border = BorderStroke(1.dp, ext.cardBorder),
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(12.dp))
                    .then(if (!book.isLent) Modifier.clickable(onClick = onRegisterLoanClick) else Modifier)
            ) {
                if (book.isLent) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.HowToReg,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.tertiary,
                                modifier = Modifier.size(18.dp)
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            val sincePart = book.lentAt?.let { " desde ${formatEpochDay(it).take(5)}" }.orEmpty()
                            Text(
                                text = "Emprestado para ${book.lentTo}$sincePart",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                        Spacer(modifier = Modifier.width(10.dp))
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = ext.tealContainer,
                            modifier = Modifier.clickable(onClick = onReturnLoanClick)
                        ) {
                            Text(
                                text = "Devolvido",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = ext.onTealContainer,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }
                } else {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.HowToReg,
                            contentDescription = null,
                            tint = ext.mutedText,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(modifier = Modifier.width(8.dp))
                        Text(
                            text = "Registrar empréstimo",
                            style = MaterialTheme.typography.labelMedium,
                            color = ext.mutedText,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }
            }
        }
    }
}

@Composable
internal fun EditorialHistoryCard(
    entry: ReadingHistoryEntity,
    previousPage: Int? = null,
    isLatest: Boolean = false,
    isNotesTab: Boolean = false,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    val ext = EstanteThemeColors.extended
    val isMilestone = entry.entryType == HistoryEntryType.STARTED ||
        entry.entryType == HistoryEntryType.FINISHED ||
        entry.entryType == HistoryEntryType.STATUS_CHANGE

    val primaryHeadline = when {
        isNotesTab -> entry.pageNumber?.let { "Nota · Pág. $it" } ?: "Nota"
        entry.entryType == HistoryEntryType.STARTED -> entry.note.ifBlank { "Leitura iniciada" }
        entry.entryType == HistoryEntryType.FINISHED -> "Leitura concluída"
        entry.durationMinutes != null -> "Ouvido: ${formatDurationMinutes(entry.durationMinutes)}"
        entry.pageNumber != null -> {
            if (previousPage != null && entry.pageNumber > previousPage) {
                val delta = entry.pageNumber - previousPage
                "Página $previousPage → ${entry.pageNumber} (+$delta págs.)"
            } else {
                "Página ${entry.pageNumber}"
            }
        }
        entry.percentage != null -> "Progresso: ${entry.percentage.toInt()}%"
        else -> "Registro de leitura"
    }

    EditorialCard(
        modifier = Modifier.fillMaxWidth(),
        backgroundColor = if (isMilestone) ext.softSurface else ext.cardBackground
    ) {
        Column(modifier = Modifier.padding(horizontal = 16.dp, vertical = 14.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = primaryHeadline,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (isMilestone) ext.tealAccent else MaterialTheme.colorScheme.onSurface
                    )
                    Spacer(modifier = Modifier.height(3.dp))
                    Text(
                        text = formatEpochMillis(entry.recordedAt),
                        style = MaterialTheme.typography.labelSmall,
                        color = ext.mutedText
                    )
                }

                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (!isNotesTab && entry.percentage != null) {
                        Text(
                            text = "${entry.percentage.toInt()}%",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.Bold,
                            color = if (isLatest) MaterialTheme.colorScheme.primary else ext.mutedText,
                            modifier = Modifier.padding(end = 6.dp)
                        )
                    }
                    if (!isMilestone) {
                        IconButton(onClick = onEdit, modifier = Modifier.size(28.dp)) {
                            Icon(
                                imageVector = Icons.Rounded.Edit,
                                contentDescription = "Editar",
                                tint = ext.mutedText,
                                modifier = Modifier.size(15.dp)
                            )
                        }
                    }
                    IconButton(onClick = onDelete, modifier = Modifier.size(28.dp)) {
                        Icon(
                            imageVector = Icons.Rounded.Delete,
                            contentDescription = "Excluir",
                            tint = ext.mutedText,
                            modifier = Modifier.size(15.dp)
                        )
                    }
                }
            }

            if (entry.note.isNotBlank() && !isMilestone) {
                Spacer(modifier = Modifier.height(8.dp))
                Text(
                    text = entry.note,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        }
    }
}
