package com.carlos.estante.ui.library

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Bookmark
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.carlos.estante.data.local.entity.BookEntity
import com.carlos.estante.data.local.model.BookFormat
import com.carlos.estante.data.local.model.ReadingStatus
import com.carlos.estante.ui.components.BookCover
import com.carlos.estante.ui.components.EditorialCard
import com.carlos.estante.ui.components.ProgressNoteBottomSheet
import com.carlos.estante.ui.components.StatusPillBadge
import com.carlos.estante.ui.components.formatDurationMinutes
import com.carlos.estante.ui.components.formatEpochDay
import com.carlos.estante.ui.theme.EstanteThemeColors

@Composable
internal fun ReadingNowCard(
    book: BookEntity,
    noteCount: Int,
    onClick: () -> Unit,
    onAddNoteClick: () -> Unit,
    onMarkReadClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val ext = EstanteThemeColors.extended
    EditorialCard(
        modifier = modifier,
        cornerRadius = 20.dp,
        onClick = onClick
    ) {
        Box(modifier = Modifier.fillMaxWidth()) {
            // Stitch signature bookmark ribbon hanging from top-right edge
            Box(
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .padding(end = 20.dp)
                    .width(24.dp)
                    .height(30.dp)
                    .clip(RoundedCornerShape(bottomStart = 6.dp, bottomEnd = 6.dp))
                    .background(MaterialTheme.colorScheme.primary),
                contentAlignment = Alignment.BottomCenter
            ) {
                Icon(
                    imageVector = Icons.Rounded.Bookmark,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onPrimary,
                    modifier = Modifier
                        .padding(bottom = 4.dp)
                        .size(13.dp)
                )
            }

            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(end = 22.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    BookCover(
                        coverUrl = book.coverUrl,
                        title = book.title,
                        format = book.format,
                        width = 80.dp,
                        height = 120.dp
                    )
                    Spacer(modifier = Modifier.width(14.dp))
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = MaterialTheme.colorScheme.primaryContainer
                        ) {
                            Text(
                                text = book.format.label,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                        Text(
                            text = book.title,
                            style = MaterialTheme.typography.titleMedium,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = book.authors,
                            style = MaterialTheme.typography.bodySmall.copy(
                                fontFamily = FontFamily.Serif,
                                fontStyle = FontStyle.Italic
                            ),
                            color = ext.mutedText,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = when {
                                    book.isAudiobook && book.totalDurationMinutes > 0 ->
                                        "${formatDurationMinutes(book.currentDurationMinutes)} de ${formatDurationMinutes(book.totalDurationMinutes)}"
                                    book.isAudiobook ->
                                        "Ouvido: ${formatDurationMinutes(book.currentDurationMinutes)}"
                                    book.totalPages > 0 ->
                                        "Pág. ${book.currentPage} de ${book.totalPages}"
                                    else ->
                                        "Pág. ${book.currentPage}"
                                },
                                style = MaterialTheme.typography.labelSmall,
                                color = ext.mutedText
                            )
                            Text(
                                text = if (book.isAudiobook) {
                                    "${book.progressPercent}% ouvido"
                                } else {
                                    "${book.progressPercent}% lido"
                                },
                                style = MaterialTheme.typography.labelSmall.copy(
                                    fontFamily = FontFamily.Monospace
                                ),
                                color = MaterialTheme.colorScheme.primary,
                                fontWeight = FontWeight.Bold
                            )
                        }
                        val animatedProgress by animateFloatAsState(
                            targetValue = book.progressFraction,
                            animationSpec = tween(durationMillis = 420),
                            label = "readingProgress"
                        )
                        LinearProgressIndicator(
                            progress = { animatedProgress },
                            color = MaterialTheme.colorScheme.primary,
                            trackColor = ext.softSurface,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(6.dp)
                                .clip(RoundedCornerShape(3.dp))
                        )
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Button(
                        onClick = onAddNoteClick,
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = MaterialTheme.colorScheme.primary,
                            contentColor = MaterialTheme.colorScheme.onPrimary
                        ),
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
                            .clickable(onClick = onMarkReadClick)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxSize(),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Concluir",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun ShelfBookCard(
    book: BookEntity,
    noteCount: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val ext = EstanteThemeColors.extended
    EditorialCard(
        modifier = modifier,
        onClick = onClick
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(12.dp),
            verticalAlignment = Alignment.Top
        ) {
            BookCover(
                coverUrl = book.coverUrl,
                title = book.title,
                format = book.format,
                width = 50.dp,
                height = 72.dp
            )
            Spacer(modifier = Modifier.width(12.dp))
            Column(modifier = Modifier.weight(1f)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.Top
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        val eyebrow = listOfNotNull(
                            book.format.label,
                            book.publisher?.takeIf { it.isNotBlank() }
                        ).joinToString(" · ")
                        Text(
                            text = eyebrow,
                            style = MaterialTheme.typography.labelSmall,
                            color = when (book.format) {
                                BookFormat.KINDLE -> ext.tealAccent
                                BookFormat.AUDIOBOOK -> ext.tealAccent
                                BookFormat.MOBILE -> MaterialTheme.colorScheme.tertiary
                                BookFormat.PHYSICAL -> MaterialTheme.colorScheme.primary
                            },
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Text(
                            text = book.title,
                            style = MaterialTheme.typography.titleSmall,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Spacer(modifier = Modifier.width(8.dp))
                    StatusPillBadge(status = book.status)
                }

                val lengthMeta = if (book.isAudiobook) {
                    book.totalDurationMinutes.takeIf { it > 0 }?.let { formatDurationMinutes(it) }
                } else {
                    book.totalPages.takeIf { it > 0 }?.let { "$it págs." }
                }
                val authorLine = listOfNotNull(
                    book.authors.takeIf { it.isNotBlank() },
                    lengthMeta
                ).joinToString(" · ")
                Text(
                    text = authorLine,
                    style = MaterialTheme.typography.bodySmall,
                    color = ext.mutedText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )

                Spacer(modifier = Modifier.height(6.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    val leftFooter = when {
                        book.status == ReadingStatus.READ && book.finishedAt != null ->
                            formatEpochDay(book.finishedAt)
                        book.status == ReadingStatus.READING && book.startedAt != null ->
                            "Início ${formatEpochDay(book.startedAt)}"
                        !book.isbn.isNullOrBlank() -> "ISBN ${book.isbn}"
                        else -> ""
                    }
                    Text(
                        text = leftFooter,
                        style = MaterialTheme.typography.labelSmall,
                        color = ext.mutedText,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Spacer(modifier = Modifier.width(8.dp))
                    val pctText = if (book.isAudiobook) "${book.progressPercent}% ouvido" else "${book.progressPercent}% lido"
                    val rightFooter = if (noteCount > 0) {
                        "$pctText · $noteCount ${if (noteCount == 1) "nota" else "notas"}"
                    } else {
                        pctText
                    }
                    Text(
                        text = rightFooter,
                        style = MaterialTheme.typography.labelSmall,
                        color = ext.tealAccent,
                        fontWeight = FontWeight.Medium,
                        maxLines = 1
                    )
                }
            }
        }
    }
}

@Composable
internal fun ShelfBookGridCard(
    book: BookEntity,
    noteCount: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val ext = EstanteThemeColors.extended
    EditorialCard(
        modifier = modifier,
        onClick = onClick
    ) {
        Column(modifier = Modifier.padding(8.dp)) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(2f / 3f)
            ) {
                BookCover(
                    coverUrl = book.coverUrl,
                    title = book.title,
                    format = book.format,
                    width = 160.dp,
                    height = 240.dp,
                    modifier = Modifier.fillMaxSize()
                )
                Surface(
                    shape = RoundedCornerShape(50),
                    color = ext.cardBackground.copy(alpha = 0.94f),
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(6.dp)
                ) {
                    Text(
                        text = book.format.label,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            Text(
                text = book.title,
                style = MaterialTheme.typography.titleSmall,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(horizontal = 2.dp)
            )
            Text(
                text = book.authors,
                style = MaterialTheme.typography.bodySmall,
                color = ext.mutedText,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.padding(horizontal = 2.dp)
            )

            Spacer(modifier = Modifier.height(8.dp))
            HorizontalDivider(color = ext.cardBorder)
            Spacer(modifier = Modifier.height(6.dp))

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 2.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                val pctColor = if (book.progressPercent >= 100) ext.tealAccent else MaterialTheme.colorScheme.primary
                Text(
                    text = if (book.isAudiobook) "${book.progressPercent}% ouvido" else "${book.progressPercent}% lido",
                    style = MaterialTheme.typography.labelSmall,
                    color = pctColor,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1
                )
                Text(
                    text = "$noteCount ${if (noteCount == 1) "nota" else "notas"}",
                    style = MaterialTheme.typography.labelSmall,
                    color = ext.mutedText,
                    maxLines = 1
                )
            }
        }
    }
}

@Composable
internal fun QuickProgressNoteDialog(
    book: BookEntity,
    onDismiss: () -> Unit,
    onSave: (page: Int?, durationMinutes: Int?, pct: Float?, note: String) -> Unit
) {
    val curSummary = if (book.isAudiobook) {
        "${book.authors} · Atual: ${formatDurationMinutes(book.currentDurationMinutes)}"
    } else if (book.totalPages > 0) {
        "${book.authors} · Atual: Pág. ${book.currentPage} de ${book.totalPages}"
    } else {
        "${book.authors} · Atual: Pág. ${book.currentPage}"
    }
    ProgressNoteBottomSheet(
        eyebrowTitle = if (book.isAudiobook) "Registrar progresso de áudio" else "Registrar progresso",
        bookTitle = book.title,
        bookSubtitle = curSummary,
        isAudiobook = book.isAudiobook,
        totalPages = book.totalPages,
        totalDurationMinutes = book.totalDurationMinutes,
        initialPage = book.currentPage.takeIf { it > 0 },
        initialDurationMinutes = book.currentDurationMinutes.takeIf { it > 0 },
        initialPercentage = null,
        initialNote = "",
        allowNoteOnly = true,
        onDismiss = onDismiss,
        onConfirm = onSave
    )
}
