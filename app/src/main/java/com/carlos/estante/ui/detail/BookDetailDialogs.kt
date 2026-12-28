package com.carlos.estante.ui.detail

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.carlos.estante.data.local.entity.BookEntity
import com.carlos.estante.ui.components.ProgressNoteBottomSheet
import com.carlos.estante.ui.components.StarRatingBar
import com.carlos.estante.ui.theme.EstanteThemeColors
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

@Composable
internal fun BookReviewDialog(
    book: BookEntity,
    onDismiss: () -> Unit,
    onSave: (rating: Float?, comment: String) -> Unit
) {
    var ratingDraft by remember(book.effectiveRating) { mutableStateOf(book.effectiveRating) }
    var commentDraft by remember(book.reviewComment) { mutableStateOf(book.reviewComment.orEmpty()) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Comentário e avaliação") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "Sua avaliação (toque 2x na estrela para meia estrela):",
                    style = MaterialTheme.typography.labelMedium
                )
                StarRatingBar(
                    rating = ratingDraft,
                    onRatingChange = { ratingDraft = it },
                    starSize = 30.dp
                )
                OutlinedTextField(
                    value = commentDraft,
                    onValueChange = { commentDraft = it },
                    label = { Text("Comentário sobre o livro") },
                    minLines = 4,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            Button(onClick = { onSave(ratingDraft, commentDraft) }) {
                Text("Salvar")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancelar")
            }
        }
    )
}

@Composable
internal fun AddTagDialog(
    onDismiss: () -> Unit,
    onAddTag: (String) -> Unit
) {
    var tagInput by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Adicionar tag") },
        text = {
            OutlinedTextField(
                value = tagInput,
                onValueChange = { tagInput = it },
                label = { Text("Ex.: Ficção Científica, Clássicos") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
        },
        confirmButton = {
            Button(
                onClick = {
                    val cleaned = tagInput.trim()
                    if (cleaned.isNotEmpty()) onAddTag(cleaned)
                    onDismiss()
                }
            ) {
                Text("Adicionar")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancelar")
            }
        }
    )
}

@Composable
internal fun BookLoanDialog(
    initialBorrower: String,
    onDismiss: () -> Unit,
    onSave: (String) -> Unit
) {
    var borrowerInput by remember { mutableStateOf(initialBorrower) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Registrar empréstimo") },
        text = {
            OutlinedTextField(
                value = borrowerInput,
                onValueChange = { borrowerInput = it },
                label = { Text("Para quem você emprestou?") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
        },
        confirmButton = {
            Button(
                onClick = {
                    val cleaned = borrowerInput.trim()
                    if (cleaned.isNotEmpty()) onSave(cleaned)
                    onDismiss()
                }
            ) {
                Text("Salvar")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancelar")
            }
        }
    )
}

@Composable
internal fun BookSeriesDialog(
    book: BookEntity,
    onDismiss: () -> Unit,
    onSave: (seriesName: String?, seriesOrder: Float?) -> Unit
) {
    var seriesNameInput by remember(book.seriesName) {
        mutableStateOf(book.seriesName.orEmpty())
    }
    var seriesOrderInput by remember(book.seriesOrder) {
        mutableStateOf(
            book.seriesOrder?.let { ord ->
                if (ord % 1f == 0f) ord.toInt().toString() else ord.toString()
            }.orEmpty()
        )
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Série / Saga") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = seriesNameInput,
                    onValueChange = { seriesNameInput = it },
                    label = { Text("Nome da série") },
                    placeholder = { Text("Ex.: Duna, O Senhor dos Anéis") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                OutlinedTextField(
                    value = seriesOrderInput,
                    onValueChange = { raw ->
                        val norm = raw.replace(',', '.')
                        val filtered = buildString {
                            var dot = false
                            for (c in norm) {
                                if (c.isDigit()) append(c)
                                else if (c == '.' && !dot) {
                                    append(c)
                                    dot = true
                                }
                            }
                        }.take(5)
                        seriesOrderInput = filtered
                    },
                    label = { Text("Número do volume (opcional)") },
                    placeholder = { Text("Ex.: 1, 2, 2.5") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    val cleanName = seriesNameInput.trim().takeIf { it.isNotEmpty() }
                    val cleanOrder = seriesOrderInput.toFloatOrNull()?.takeIf { it > 0f && it.isFinite() }
                    onSave(cleanName, cleanOrder)
                }
            ) {
                Text("Salvar")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancelar")
            }
        }
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun BookDatePickerDialog(
    target: DateTarget,
    book: BookEntity,
    onDismiss: () -> Unit,
    onDateSelected: (Long) -> Unit
) {
    val initialEpochDay = when (target) {
        DateTarget.START -> book.startedAt
        DateTarget.FINISH -> book.finishedAt
    } ?: LocalDate.now().toEpochDay()

    val datePickerState = rememberDatePickerState(
        initialSelectedDateMillis = LocalDate.ofEpochDay(initialEpochDay)
            .atStartOfDay(ZoneOffset.UTC)
            .toInstant()
            .toEpochMilli()
    )

    DatePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(
                onClick = {
                    val selectedMillis = datePickerState.selectedDateMillis
                    if (selectedMillis != null) {
                        val selectedEpochDay = Instant.ofEpochMilli(selectedMillis)
                            .atZone(ZoneOffset.UTC)
                            .toLocalDate()
                            .toEpochDay()
                        onDateSelected(selectedEpochDay)
                    }
                    onDismiss()
                }
            ) {
                Text("Confirmar")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancelar")
            }
        }
    ) {
        DatePicker(state = datePickerState)
    }
}

@Composable
internal fun EditTotalTargetDialog(
    book: BookEntity,
    onDismiss: () -> Unit,
    onSave: (totalPages: Int?, totalDurationMinutes: Int?) -> Unit
) {
    var pagesInput by remember(book.totalPages) {
        mutableStateOf(book.totalPages.takeIf { it > 0 }?.toString().orEmpty())
    }
    var hoursInput by remember(book.totalDurationMinutes) {
        mutableStateOf((book.totalDurationMinutes / 60).takeIf { it > 0 }?.toString().orEmpty())
    }
    var minsInput by remember(book.totalDurationMinutes) {
        mutableStateOf((book.totalDurationMinutes % 60).takeIf { it > 0 }?.toString().orEmpty())
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Text(if (book.isAudiobook) "Duração total do audiobook" else "Total de páginas do livro")
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = if (book.isAudiobook) {
                        "Ajuste o tempo total caso queira ignorar créditos finais ou faixas bônus."
                    } else {
                        "Ajuste o total de páginas caso queira ignorar notas finais, posfácio ou nota do autor."
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = EstanteThemeColors.extended.mutedText
                )
                if (book.isAudiobook) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = hoursInput,
                            onValueChange = { hoursInput = it.filter { c -> c.isDigit() } },
                            label = { Text("Horas") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                        OutlinedTextField(
                            value = minsInput,
                            onValueChange = { minsInput = it.filter { c -> c.isDigit() } },
                            label = { Text("Minutos") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            modifier = Modifier.weight(1f)
                        )
                    }
                } else {
                    OutlinedTextField(
                        value = pagesInput,
                        onValueChange = { pagesInput = it.filter { c -> c.isDigit() } },
                        label = { Text("Total de páginas") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (book.isAudiobook) {
                        val totalMins = ((hoursInput.toIntOrNull() ?: 0) * 60) + (minsInput.toIntOrNull() ?: 0)
                        onSave(null, totalMins)
                    } else {
                        onSave(pagesInput.toIntOrNull() ?: 0, null)
                    }
                }
            ) {
                Text("Salvar")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancelar")
            }
        }
    )
}

@Composable
internal fun ReadingHistoryDialog(
    title: String,
    bookTitle: String,
    bookSubtitle: String,
    isAudiobook: Boolean,
    totalPages: Int,
    totalDurationMinutes: Int,
    initialPage: Int?,
    initialDurationMinutes: Int?,
    initialPercentage: Float?,
    initialNote: String,
    onDismiss: () -> Unit,
    onConfirm: (page: Int?, durationMinutes: Int?, percentage: Float?, note: String) -> Unit
) {
    ProgressNoteBottomSheet(
        eyebrowTitle = title,
        bookTitle = bookTitle,
        bookSubtitle = bookSubtitle,
        isAudiobook = isAudiobook,
        totalPages = totalPages,
        totalDurationMinutes = totalDurationMinutes,
        initialPage = initialPage,
        initialDurationMinutes = initialDurationMinutes,
        initialPercentage = initialPercentage,
        initialNote = initialNote,
        allowNoteOnly = false,
        onDismiss = onDismiss,
        onConfirm = onConfirm
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun BookNoteDialog(
    title: String,
    initialNote: String,
    initialReferencePage: Int?,
    onDismiss: () -> Unit,
    onConfirm: (note: String, referencePage: Int?) -> Unit
) {
    val ext = EstanteThemeColors.extended
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    var noteInput by remember { mutableStateOf(initialNote) }
    var refPageInput by remember { mutableStateOf(initialReferencePage?.toString().orEmpty()) }
    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedContainerColor = MaterialTheme.colorScheme.background,
        unfocusedContainerColor = MaterialTheme.colorScheme.background,
        focusedBorderColor = MaterialTheme.colorScheme.primary,
        unfocusedBorderColor = ext.cardBorder
    )

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
        containerColor = ext.cardBackground,
        dragHandle = null
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .navigationBarsPadding()
                .imePadding()
                .padding(horizontal = 20.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Surface(
                shape = CircleShape,
                color = ext.cardBorder,
                modifier = Modifier
                    .width(40.dp)
                    .height(4.dp)
                    .align(Alignment.CenterHorizontally)
            ) {}

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.primary
                    )
                    Text(
                        text = "Salve citações, ideias ou reflexões",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
                Surface(
                    shape = CircleShape,
                    color = ext.softSurface,
                    modifier = Modifier
                        .size(36.dp)
                        .clip(CircleShape)
                        .clickable(onClick = onDismiss)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(
                            imageVector = Icons.Rounded.Close,
                            contentDescription = "Fechar",
                            tint = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = "Nota / citação / reflexão",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
                OutlinedTextField(
                    value = noteInput,
                    onValueChange = { noteInput = it },
                    placeholder = { Text("Escreva uma citação ou pensamento sobre o livro...") },
                    minLines = 4,
                    shape = RoundedCornerShape(12.dp),
                    colors = fieldColors,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = "Página de referência (opcional)",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
                OutlinedTextField(
                    value = refPageInput,
                    onValueChange = { refPageInput = it.filter { ch -> ch.isDigit() } },
                    placeholder = { Text("Ex.: 142") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    colors = fieldColors,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 2.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Surface(
                    onClick = onDismiss,
                    shape = RoundedCornerShape(12.dp),
                    color = ext.softSurface,
                    border = BorderStroke(1.dp, ext.cardBorder),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                ) {
                    Box(contentAlignment = Alignment.Center) {
                        Text(
                            text = "Cancelar",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
                Button(
                    enabled = noteInput.isNotBlank(),
                    onClick = {
                        onConfirm(noteInput.trim(), refPageInput.toIntOrNull()?.takeIf { it > 0 })
                    },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                ) {
                    Text(
                        text = "Salvar",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }
    }
}
