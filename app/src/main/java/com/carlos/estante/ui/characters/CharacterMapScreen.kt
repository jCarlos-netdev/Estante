package com.carlos.estante.ui.characters

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AutoFixHigh
import androidx.compose.material.icons.rounded.CenterFocusStrong
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.PersonAdd
import androidx.compose.material.icons.rounded.Upload
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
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
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.carlos.estante.data.local.entity.BookCharacterEntity
import com.carlos.estante.data.local.entity.CharacterRelationEntity
import com.carlos.estante.data.local.model.CharacterRole
import com.carlos.estante.data.local.model.RelationType
import com.carlos.estante.data.repository.BookRepository
import com.carlos.estante.ui.theme.EstanteThemeColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.roundToInt
import kotlin.math.sin

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CharacterMapScreen(
    bookId: Long,
    repository: BookRepository,
    onNavigateBack: () -> Unit
) {
    val viewModel: CharacterMapViewModel = viewModel(
        key = "character_map_$bookId",
        factory = CharacterMapViewModel.factory(bookId, repository)
    )
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()

    val book = uiState.book
    val characters = uiState.characters
    val relations = uiState.relations
    val charCountsByBook = uiState.charCountsByBook
    val importableBooks = uiState.importableBooks
    val charactersById = uiState.charactersById
    val bookCustomGroups = uiState.bookCustomGroups
    val activeTab = uiState.activeTab
    val selectedCharacterId = uiState.selectedCharacterId
    val selectedCharacter = uiState.selectedCharacter
    val searchQuery = uiState.searchQuery
    val scale = viewModel.scale
    val panOffset = viewModel.panOffset

    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val snackbarHostState = remember { SnackbarHostState() }
    val ext = EstanteThemeColors.extended
    val liveDragPositions = remember(bookId) { mutableStateMapOf<Long, Offset>() }

    LaunchedEffect(viewModel) {
        viewModel.snackbarMessages.collect { message ->
            snackbarHostState.showSnackbar(message)
        }
    }

    val importJsonLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                runCatching {
                    val rawJson = withContext(Dispatchers.IO) {
                        context.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
                            ?: error("Não foi possível ler o arquivo")
                    }
                    viewModel.importFromJson(rawJson).getOrThrow()
                }.onSuccess { (addedChars, addedRels) ->
                    liveDragPositions.clear()
                    viewModel.didAutoFit = false
                    snackbarHostState.showSnackbar("Mapa importado: $addedChars personagens e $addedRels relações.")
                }.onFailure { err ->
                    snackbarHostState.showSnackbar("Erro ao importar mapa: ${err.message}")
                }
            }
        }
    }

    val exportJsonLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        if (uri != null) {
            scope.launch {
                runCatching {
                    val rawJson = viewModel.exportToJson()
                    withContext(Dispatchers.IO) {
                        context.contentResolver.openOutputStream(uri, "wt")?.use { stream ->
                            stream.write(rawJson.toByteArray(Charsets.UTF_8))
                        } ?: error("Não foi possível gravar o arquivo")
                    }
                }.onSuccess {
                    snackbarHostState.showSnackbar("Mapa de personagens exportado!")
                }.onFailure { err ->
                    snackbarHostState.showSnackbar("Erro ao exportar mapa: ${err.message}")
                }
            }
        }
    }

    var showAddCharacterDialog by remember { mutableStateOf(false) }
    var editingCharacter by remember { mutableStateOf<BookCharacterEntity?>(null) }
    var deletingCharacter by remember { mutableStateOf<BookCharacterEntity?>(null) }

    var showAddRelationDialog by remember { mutableStateOf(false) }
    var preselectedFromId by remember { mutableStateOf<Long?>(null) }
    var editingRelation by remember { mutableStateOf<CharacterRelationEntity?>(null) }
    var showImportDialog by remember { mutableStateOf(false) }

    val latestCharacters by rememberUpdatedState(characters)

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) },
        floatingActionButton = {
            // In Map mode (activeTab == 0), floating controls live cleanly INSIDE the framed canvas
            if (activeTab == 1 && selectedCharacter == null) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (characters.size >= 2) {
                        Surface(
                            shape = CircleShape,
                            color = ext.cardBackground,
                            border = BorderStroke(1.dp, ext.cardBorder),
                            shadowElevation = 4.dp,
                            modifier = Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                                .clickable {
                                    preselectedFromId = null
                                    showAddRelationDialog = true
                                }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = Icons.Rounded.Link,
                                    contentDescription = "Nova conexão",
                                    tint = MaterialTheme.colorScheme.primary,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                        }
                    }
                    Surface(
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.primary,
                        shadowElevation = 5.dp,
                        modifier = Modifier
                            .size(50.dp)
                            .clip(CircleShape)
                            .clickable { showAddCharacterDialog = true }
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Rounded.PersonAdd,
                                contentDescription = "Novo personagem",
                                tint = MaterialTheme.colorScheme.onPrimary,
                                modifier = Modifier.size(22.dp)
                            )
                        }
                    }
                }
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .padding(bottom = innerPadding.calculateBottomPadding())
        ) {
            // Top bar (Stitch style: circular 36dp buttons + 1dp bottom divider)
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        modifier = Modifier.weight(1f)
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = ext.cardBackground,
                            border = BorderStroke(1.dp, ext.cardBorder),
                            modifier = Modifier
                                .size(36.dp)
                                .clip(CircleShape)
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
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Mapa de personagens",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            val bookSubtitle = listOfNotNull(
                                book?.title?.takeIf { it.isNotBlank() },
                                book?.authors?.takeIf { it.isNotBlank() }
                            ).joinToString(" · ")
                            Text(
                                text = bookSubtitle,
                                style = MaterialTheme.typography.labelSmall,
                                color = ext.mutedText,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    Spacer(modifier = Modifier.width(8.dp))

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = ext.cardBackground,
                            border = BorderStroke(1.dp, ext.cardBorder),
                            modifier = Modifier
                                .size(36.dp)
                                .clip(CircleShape)
                                .clickable { showImportDialog = true }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                Icon(
                                    imageVector = Icons.Rounded.Upload,
                                    contentDescription = "Importar mapa",
                                    tint = MaterialTheme.colorScheme.onSurface,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                        if (characters.isNotEmpty()) {
                            var showExportMenu by remember { mutableStateOf(false) }
                            Box {
                                Surface(
                                    shape = CircleShape,
                                    color = ext.cardBackground,
                                    border = BorderStroke(1.dp, ext.cardBorder),
                                    modifier = Modifier
                                        .size(36.dp)
                                        .clip(CircleShape)
                                        .clickable { showExportMenu = true }
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(
                                            imageVector = Icons.Rounded.Download,
                                            contentDescription = "Exportar mapa",
                                            tint = MaterialTheme.colorScheme.onSurface,
                                            modifier = Modifier.size(18.dp)
                                        )
                                    }
                                }
                                androidx.compose.material3.DropdownMenu(
                                    expanded = showExportMenu,
                                    onDismissRequest = { showExportMenu = false }
                                ) {
                                    androidx.compose.material3.DropdownMenuItem(
                                        text = { Text("Exportar JSON (Desktop / Backup)") },
                                        onClick = {
                                            showExportMenu = false
                                            val slug = (book?.title ?: "mapa")
                                                .lowercase()
                                                .replace(Regex("[^a-z0-9]+"), "-")
                                                .trim('-')
                                                .ifBlank { "mapa" }
                                            exportJsonLauncher.launch("mapa-$slug.json")
                                        }
                                    )
                                    androidx.compose.material3.DropdownMenuItem(
                                        text = { Text("Salvar imagem PNG na Galeria") },
                                        onClick = {
                                            showExportMenu = false
                                            scope.launch {
                                                CharacterMapPngRenderer.renderAndSaveToGallery(
                                                    context = context,
                                                    bookTitle = book?.title ?: "Estante",
                                                    characters = characters,
                                                    relations = relations
                                                ).onSuccess {
                                                    snackbarHostState.showSnackbar("Mapa salvo em Pictures/Estante!")
                                                }.onFailure { err ->
                                                    snackbarHostState.showSnackbar("Erro ao gerar PNG: ${err.message}")
                                                }
                                            }
                                        }
                                    )
                                }
                            }
                        }
                        if (activeTab == 0 && characters.isNotEmpty()) {
                            Surface(
                                shape = CircleShape,
                                color = ext.cardBackground,
                                border = BorderStroke(1.dp, ext.cardBorder),
                                modifier = Modifier
                                    .size(36.dp)
                                    .clip(CircleShape)
                                    .clickable {
                                        viewModel.autoLayout { liveDragPositions.clear() }
                                    }
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Rounded.AutoFixHigh,
                                        contentDescription = "Auto-organizar mapa",
                                        tint = MaterialTheme.colorScheme.primary,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                            }
                        }
                    }
                }
                androidx.compose.material3.HorizontalDivider(color = ext.cardBorder, thickness = 1.dp)
            }

            Spacer(modifier = Modifier.height(10.dp))

            // Segmented Toggle: Mapa | Lista (Stitch softSurface tray)
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = ext.softSurface,
                border = BorderStroke(1.dp, ext.cardBorder),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(4.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    listOf(
                        0 to "Mapa (${characters.size})",
                        1 to "Lista (${relations.size} relações)"
                    ).forEach { (idx, label) ->
                        val selected = activeTab == idx
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = if (selected) MaterialTheme.colorScheme.primary else Color.Transparent,
                            modifier = Modifier
                                .weight(1f)
                                .height(36.dp)
                                .clickable { viewModel.selectTab(idx) }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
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

            Spacer(modifier = Modifier.height(10.dp))

            if (characters.isEmpty()) {
                // Empty State
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(32.dp),
                    verticalArrangement = Arrangement.Center,
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = "Nenhum personagem ainda",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(modifier = Modifier.height(8.dp))
                    Text(
                        text = "Adicione os personagens deste livro e conecte suas relações para nunca mais se perder na história.",
                        style = MaterialTheme.typography.bodySmall,
                        color = ext.mutedText
                    )
                    Spacer(modifier = Modifier.height(20.dp))
                    Button(
                        onClick = { showAddCharacterDialog = true },
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Icon(Icons.Rounded.PersonAdd, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(modifier = Modifier.width(8.dp))
                        Text("Adicionar primeiro personagem")
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedButton(
                        onClick = { showImportDialog = true },
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, ext.cardBorder)
                    ) {
                        Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(modifier = Modifier.width(6.dp))
                        Text("Importar mapa (JSON ou outro livro)")
                    }
                }
            } else if (activeTab == 0) {
                // Interactive Graph Canvas Mode (Stitch framed dotted canvas)
                val isDarkTheme = MaterialTheme.colorScheme.background.red < 0.5f
                val canvasBg = if (isDarkTheme) MaterialTheme.colorScheme.surfaceContainerLowest else ext.softSurface.copy(alpha = 0.45f)
                BoxWithConstraints(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .padding(start = 16.dp, end = 16.dp, bottom = 12.dp)
                        .clip(RoundedCornerShape(20.dp))
                        .background(canvasBg)
                        .border(1.dp, ext.cardBorder, RoundedCornerShape(20.dp))
                        .pointerInput(Unit) {
                            detectTapGestures(onTap = { viewModel.selectCharacter(null) })
                        }
                        .pointerInput(Unit) {
                            detectTransformGestures { centroid, pan, zoom, _ ->
                                val oldScale = viewModel.scale
                                val newScale = (oldScale * zoom).coerceIn(0.3f, 2.2f)
                                val zoomRatio = newScale / oldScale
                                val canvasCenter = Offset(size.width / 2f, size.height / 2f)
                                val focus = centroid - canvasCenter
                                viewModel.panOffset = focus + (viewModel.panOffset - focus) * zoomRatio + pan
                                viewModel.scale = newScale
                            }
                        }
                ) {
                    val density = LocalDensity.current
                    val dpToPx = density.density
                    val centerX = with(density) { (maxWidth / 2).toPx() }
                    val centerY = with(density) { (maxHeight / 2).toPx() }
                    val viewportWidthDp = maxWidth.value
                    val viewportHeightDp = maxHeight.value
                    val dotColor = ext.cardBorder.copy(alpha = 0.45f)

                    fun fitAllNodes() {
                        if (characters.isEmpty()) return
                        val minX = characters.minOf { it.posX } - 96f
                        val maxX = characters.maxOf { it.posX } + 96f
                        val minY = characters.minOf { it.posY } - 56f
                        val maxY = characters.maxOf { it.posY } + 56f
                        val spanW = (maxX - minX).coerceAtLeast(180f)
                        val spanH = (maxY - minY).coerceAtLeast(120f)
                        val availW = (viewportWidthDp - 24f).coerceAtLeast(200f)
                        val availH = (viewportHeightDp - 56f).coerceAtLeast(200f)
                        val fitScale = minOf(availW / spanW, availH / spanH).coerceIn(0.22f, 1.1f)
                        val worldCenterX = (minX + maxX) / 2f
                        val worldCenterY = (minY + maxY) / 2f
                        viewModel.scale = fitScale
                        viewModel.panOffset = Offset(
                            x = -worldCenterX * dpToPx * fitScale,
                            y = -worldCenterY * dpToPx * fitScale
                        )
                    }

                    // Auto-fit all nodes cleanly into viewport on first load or after auto-layout updates positions
                    LaunchedEffect(characters, viewportWidthDp, viewportHeightDp) {
                        if (characters.isNotEmpty() && (!viewModel.didAutoFit || viewModel.pendingAutoFitAfterLayout)) {
                            viewModel.didAutoFit = true
                            viewModel.pendingAutoFitAfterLayout = false
                            fitAllNodes()
                        }
                    }

                    // #1 Focus Mode: IDs directly connected to the selected character
                    val connectedToSelectedIds = remember(selectedCharacterId, relations) {
                        val sel = selectedCharacterId ?: return@remember emptySet<Long>()
                        buildSet {
                            add(sel)
                            relations.forEach { rel ->
                                if (rel.fromCharacterId == sel) add(rel.toCharacterId)
                                if (rel.toCharacterId == sel) add(rel.fromCharacterId)
                            }
                        }
                    }

                    fun screenPos(ch: BookCharacterEntity): Offset {
                        val world = liveDragPositions[ch.id] ?: Offset(ch.posX, ch.posY)
                        return Offset(
                            x = centerX + world.x * dpToPx * scale + panOffset.x,
                            y = centerY + world.y * dpToPx * scale + panOffset.y
                        )
                    }

                    // Precompute perpendicular offsets for parallel relations between the same pair of characters
                    val relationOffsets = remember(relations) {
                        val grouped = relations.groupBy { rel ->
                            minOf(rel.fromCharacterId, rel.toCharacterId) to maxOf(rel.fromCharacterId, rel.toCharacterId)
                        }
                        buildMap<Long, Float> {
                            grouped.values.forEach { group ->
                                val count = group.size
                                group.forEachIndexed { idx, rel ->
                                    val centered = idx - (count - 1) / 2f
                                    put(rel.id, centered * 32f)
                                }
                            }
                        }
                    }

                    // Helper computing smooth quadratic Bézier control point that avoids blocking nodes
                    fun edgeControlPoint(rel: CharacterRelationEntity, p1: Offset, p2: Offset): Offset {
                        val dx = p2.x - p1.x
                        val dy = p2.y - p1.y
                        val dist = kotlin.math.hypot(dx.toDouble(), dy.toDouble()).toFloat().coerceAtLeast(1f)
                        val nx = -dy / dist
                        val ny = dx / dist
                        val parallelOffset = (relationOffsets[rel.id] ?: 0f) * dpToPx * scale
                        val midX = (p1.x + p2.x) / 2f
                        val midY = (p1.y + p2.y) / 2f

                        // Check if any OTHER character node sits near the midpoint and would overlap the pill
                        val clearW = 105f * dpToPx * scale
                        val clearH = 54f * dpToPx * scale
                        var avoidBend = 0f
                        for (other in characters) {
                            if (other.id == rel.fromCharacterId || other.id == rel.toCharacterId) continue
                            val op = screenPos(other)
                            if (kotlin.math.abs(op.x - midX) < clearW && kotlin.math.abs(op.y - midY) < clearH) {
                                // Push curve away from the blocking node along normal vector
                                val dot = (op.x - midX) * nx + (op.y - midY) * ny
                                val pushDir = if (dot >= 0f) -1f else 1f
                                avoidBend = pushDir * (145f * dpToPx * scale)
                                break
                            }
                        }

                        // Gentle organic arc for long edges if not already bent
                        val autoBend = if (parallelOffset == 0f && avoidBend == 0f && dist > 175f * dpToPx * scale) {
                            val sign = if (rel.fromCharacterId < rel.toCharacterId) 1f else -1f
                            sign * (dist * 0.10f).coerceIn(14f, 44f)
                        } else {
                            0f
                        }
                        val bend = parallelOffset * 1.6f + avoidBend + autoBend
                        return Offset(midX + nx * bend, midY + ny * bend)
                    }

                    // Background dot grid + curved relation edges
                    Canvas(modifier = Modifier.fillMaxSize()) {
                        // Subtle dot grid
                        val step = (44f * scale).coerceAtLeast(24f)
                        val startX = ((panOffset.x % step) + step) % step
                        val startY = ((panOffset.y % step) + step) % step
                        var gx = startX
                        while (gx < size.width) {
                            var gy = startY
                            while (gy < size.height) {
                                drawCircle(color = dotColor, radius = 1.6f, center = Offset(gx, gy))
                                gy += step
                            }
                            gx += step
                        }

                        val conflictDash = PathEffect.dashPathEffect(floatArrayOf(14f, 9f), 0f)

                        // Curved relation edges (#2 Bézier + dashed conflict style)
                        relations.forEach { rel ->
                            val fromCh = charactersById[rel.fromCharacterId] ?: return@forEach
                            val toCh = charactersById[rel.toCharacterId] ?: return@forEach
                            val p1 = screenPos(fromCh)
                            val p2 = screenPos(toCh)
                            val ctrl = edgeControlPoint(rel, p1, p2)

                            val isHighlighted = selectedCharacterId == null ||
                                selectedCharacterId == rel.fromCharacterId ||
                                selectedCharacterId == rel.toCharacterId
                            val baseColor = rel.relationType.lineColor()
                            val strokeColor = if (isHighlighted) baseColor.copy(alpha = 0.88f) else baseColor.copy(alpha = 0.20f)
                            val strokeWidth = if (isHighlighted) 3.5f else 2f

                            val edgePath = Path().apply {
                                moveTo(p1.x, p1.y)
                                quadraticTo(ctrl.x, ctrl.y, p2.x, p2.y)
                            }
                            drawPath(
                                path = edgePath,
                                color = strokeColor,
                                style = Stroke(
                                    width = strokeWidth,
                                    cap = StrokeCap.Round,
                                    pathEffect = if (rel.relationType == RelationType.CONFLICT) conflictDash else null
                                )
                            )

                            if (rel.isDirected) {
                                // Tangent angle of quadratic Bézier at target p2 points from ctrl -> p2
                                val angle = atan2((p2.y - ctrl.y).toDouble(), (p2.x - ctrl.x).toDouble())
                                val dist = kotlin.math.hypot((p2.x - p1.x).toDouble(), (p2.y - p1.y).toDouble()).toFloat().coerceAtLeast(1f)
                                val halfW = 74f * dpToPx * scale
                                val halfH = 30f * dpToPx * scale
                                val absCos = kotlin.math.abs(cos(angle)).toFloat().coerceAtLeast(0.01f)
                                val absSin = kotlin.math.abs(sin(angle)).toFloat().coerceAtLeast(0.01f)
                                val arrowDist = minOf(halfW / absCos, halfH / absSin, dist * 0.45f)
                                val tip = Offset(
                                    x = p2.x - (arrowDist * cos(angle)).toFloat(),
                                    y = p2.y - (arrowDist * sin(angle)).toFloat()
                                )
                                val arrowSize = (10f * dpToPx * scale).coerceIn(8f, 22f)
                                val arrowPath = Path().apply {
                                    moveTo(tip.x, tip.y)
                                    lineTo(
                                        tip.x - (arrowSize * cos(angle - 0.5)).toFloat(),
                                        tip.y - (arrowSize * sin(angle - 0.5)).toFloat()
                                    )
                                    lineTo(
                                        tip.x - (arrowSize * cos(angle + 0.5)).toFloat(),
                                        tip.y - (arrowSize * sin(angle + 0.5)).toFloat()
                                    )
                                    close()
                                }
                                drawPath(path = arrowPath, color = strokeColor)
                            }
                        }
                    }

                    // Draggable character nodes (#1 Focus Mode dimming for unconnected nodes)
                    characters.forEach { character ->
                        val pos = screenPos(character)
                        val isSelected = selectedCharacterId == character.id
                        val isInFocus = selectedCharacterId == null || character.id in connectedToSelectedIds
                        val roleColor = character.displayAccentColor()

                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = ext.cardBackground,
                            border = BorderStroke(
                                width = if (isSelected) 2.dp else 1.2.dp,
                                color = if (isSelected) roleColor else roleColor.copy(alpha = 0.55f)
                            ),
                            shadowElevation = 0.dp,
                            modifier = Modifier
                                .zIndex(if (isSelected) 2f else 1f)
                                .layout { measurable, constraints ->
                                    val placeable = measurable.measure(constraints)
                                    layout(placeable.width, placeable.height) {
                                        placeable.placeRelative(
                                            x = (pos.x - placeable.width / 2f).roundToInt(),
                                            y = (pos.y - placeable.height / 2f).roundToInt()
                                        )
                                    }
                                }
                                .graphicsLayer {
                                    scaleX = scale
                                    scaleY = scale
                                    alpha = if (isInFocus) 1f else 0.28f
                                }
                                .widthIn(min = 124.dp, max = 168.dp)
                                .pointerInput(character.id, scale, dpToPx) {
                                    detectDragGestures(
                                        onDragStart = {
                                            latestCharacters.forEach { ch ->
                                                if (ch.id !in liveDragPositions) {
                                                    liveDragPositions[ch.id] = Offset(ch.posX, ch.posY)
                                                }
                                            }
                                        },
                                        onDrag = { change, dragAmount ->
                                            change.consume()
                                            val current = liveDragPositions[character.id]
                                                ?: Offset(character.posX, character.posY)
                                            val nextX = current.x + dragAmount.x / dpToPx
                                            val nextY = current.y + dragAmount.y / dpToPx

                                            val snapshot = latestCharacters.associate { ch ->
                                                val p = liveDragPositions[ch.id] ?: Offset(ch.posX, ch.posY)
                                                ch.id to (p.x to p.y)
                                            }
                                            val resolved = CharacterGraphPhysics.applyDragRepulsion(
                                                positions = snapshot,
                                                draggedId = character.id,
                                                targetX = nextX,
                                                targetY = nextY
                                            )
                                            resolved.forEach { (id, posPair) ->
                                                liveDragPositions[id] = Offset(posPair.first, posPair.second)
                                            }
                                        },
                                        onDragEnd = {
                                            val moved = liveDragPositions.mapValues { (_, off) -> off.x to off.y }
                                            viewModel.persistCharacterPositions(moved) { liveDragPositions.clear() }
                                        },
                                        onDragCancel = {
                                            val moved = liveDragPositions.mapValues { (_, off) -> off.x to off.y }
                                            viewModel.persistCharacterPositions(moved) { liveDragPositions.clear() }
                                        }
                                    )
                                }
                                .clickable {
                                    viewModel.selectCharacter(if (isSelected) null else character.id)
                                }
                        ) {
                            Column(
                                modifier = Modifier.padding(horizontal = 11.dp, vertical = 8.dp),
                                verticalArrangement = Arrangement.spacedBy(3.dp)
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(7.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(10.dp)
                                            .clip(CircleShape)
                                            .background(roleColor)
                                    )
                                    Text(
                                        text = character.name,
                                        style = MaterialTheme.typography.labelLarge,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Text(
                                    text = character.displayRoleLabel(),
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    color = roleColor,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }

                    // Relation midpoint pill labels drawn ABOVE character nodes so nodes never hide them
                    relations.forEach { rel ->
                        val fromCh = charactersById[rel.fromCharacterId] ?: return@forEach
                        val toCh = charactersById[rel.toCharacterId] ?: return@forEach
                        val p1 = screenPos(fromCh)
                        val p2 = screenPos(toCh)
                        val ctrl = edgeControlPoint(rel, p1, p2)
                        // Exact Bézier point at t = 0.5: 0.25*p1 + 0.5*ctrl + 0.25*p2
                        val mid = Offset(
                            x = 0.25f * p1.x + 0.5f * ctrl.x + 0.25f * p2.x,
                            y = 0.25f * p1.y + 0.5f * ctrl.y + 0.25f * p2.y
                        )
                        val isHighlighted = selectedCharacterId == null ||
                            selectedCharacterId == rel.fromCharacterId ||
                            selectedCharacterId == rel.toCharacterId
                        val pillScale = if (selectedCharacterId != null && isHighlighted) {
                            scale.coerceAtLeast(0.76f)
                        } else {
                            scale.coerceAtLeast(0.56f)
                        }

                        Surface(
                            shape = RoundedCornerShape(50),
                            color = ext.softSurface.copy(alpha = if (isHighlighted) 0.98f else 0.35f),
                            border = BorderStroke(
                                1.dp,
                                if (isHighlighted) ext.cardBorder else ext.cardBorder.copy(alpha = 0.35f)
                            ),
                            shadowElevation = if (isHighlighted) 2.dp else 0.dp,
                            modifier = Modifier
                                .zIndex(10f)
                                .layout { measurable, constraints ->
                                    val placeable = measurable.measure(constraints)
                                    layout(placeable.width, placeable.height) {
                                        placeable.placeRelative(
                                            x = (mid.x - placeable.width / 2f).roundToInt(),
                                            y = (mid.y - placeable.height / 2f).roundToInt()
                                        )
                                    }
                                }
                                .graphicsLayer {
                                    scaleX = pillScale
                                    scaleY = pillScale
                                    alpha = if (isHighlighted) 1f else 0.35f
                                }
                                .clickable { editingRelation = rel }
                        ) {
                            Text(
                                text = rel.label,
                                style = MaterialTheme.typography.labelSmall,
                                color = if (isHighlighted) MaterialTheme.colorScheme.onSurface else ext.mutedText,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier
                                    .widthIn(max = 108.dp)
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }

                    // Unified bottom floating controls INSIDE the framed canvas (Stitch circular style, never clipping border)
                    if (selectedCharacter == null) {
                        Row(
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .fillMaxWidth()
                                .zIndex(20f)
                                .padding(horizontal = 14.dp, vertical = 14.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            // Bottom-left: Center / Fit All
                            Surface(
                                shape = CircleShape,
                                color = ext.cardBackground.copy(alpha = 0.95f),
                                border = BorderStroke(1.dp, ext.cardBorder),
                                shadowElevation = 4.dp,
                                modifier = Modifier
                                    .size(44.dp)
                                    .clip(CircleShape)
                                    .clickable { fitAllNodes() }
                            ) {
                                Box(contentAlignment = Alignment.Center) {
                                    Icon(
                                        imageVector = Icons.Rounded.CenterFocusStrong,
                                        contentDescription = "Centralizar mapa",
                                        tint = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.size(20.dp)
                                    )
                                }
                            }

                            // Bottom-right: Create Link + Add Character
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                if (characters.size >= 2) {
                                    Surface(
                                        shape = CircleShape,
                                        color = ext.cardBackground.copy(alpha = 0.95f),
                                        border = BorderStroke(1.dp, ext.cardBorder),
                                        shadowElevation = 4.dp,
                                        modifier = Modifier
                                            .size(44.dp)
                                            .clip(CircleShape)
                                            .clickable {
                                                preselectedFromId = null
                                                showAddRelationDialog = true
                                            }
                                    ) {
                                        Box(contentAlignment = Alignment.Center) {
                                            Icon(
                                                imageVector = Icons.Rounded.Link,
                                                contentDescription = "Nova conexão",
                                                tint = MaterialTheme.colorScheme.primary,
                                                modifier = Modifier.size(20.dp)
                                            )
                                        }
                                    }
                                }

                                Surface(
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.primary,
                                    shadowElevation = 5.dp,
                                    modifier = Modifier
                                        .size(50.dp)
                                        .clip(CircleShape)
                                        .clickable { showAddCharacterDialog = true }
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(
                                            imageVector = Icons.Rounded.PersonAdd,
                                            contentDescription = "Novo personagem",
                                            tint = MaterialTheme.colorScheme.onPrimary,
                                            modifier = Modifier.size(22.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // Bottom inspector card when a character is selected
                    if (selectedCharacter != null) {
                        CharacterInspectorCard(
                            selectedCharacter = selectedCharacter,
                            charactersCount = characters.size,
                            charactersById = charactersById,
                            relations = relations,
                            onClose = { viewModel.selectCharacter(null) },
                            onConnect = { ch ->
                                preselectedFromId = ch.id
                                showAddRelationDialog = true
                            },
                            onEdit = { editingCharacter = it },
                            onDelete = { deletingCharacter = it },
                            onEditRelation = { editingRelation = it },
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .zIndex(25f)
                        )
                    }
                }
            } else {
                // List Mode with quick search
                CharacterListModeContent(
                    characters = characters,
                    charactersById = charactersById,
                    relations = relations,
                    searchQuery = searchQuery,
                    onSearchQueryChange = { viewModel.updateSearchQuery(it) },
                    onEditCharacter = { editingCharacter = it },
                    onDeleteCharacter = { deletingCharacter = it },
                    onEditRelation = { editingRelation = it },
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }

    // Add Character Dialog
    if (showAddCharacterDialog) {
        CharacterEditorDialog(
            title = "Novo personagem",
            initialName = "",
            initialAlias = "",
            initialDescription = "",
            initialRole = CharacterRole.SUPPORTING,
            initialCustomGroup = null,
            initialCustomColorHex = null,
            bookCustomGroups = bookCustomGroups,
            onDismiss = { showAddCharacterDialog = false },
            onSave = { name, alias, desc, role, customGroup, customColorHex ->
                showAddCharacterDialog = false
                viewModel.addCharacter(
                    name = name,
                    alias = alias,
                    description = desc,
                    role = role,
                    customGroup = customGroup,
                    customColorHex = customColorHex
                )
            }
        )
    }

    // Edit Character Dialog
    val charToEdit = editingCharacter
    if (charToEdit != null) {
        CharacterEditorDialog(
            title = "Editar personagem",
            initialName = charToEdit.name,
            initialAlias = charToEdit.alias.orEmpty(),
            initialDescription = charToEdit.description,
            initialRole = charToEdit.role,
            initialCustomGroup = charToEdit.customGroup,
            initialCustomColorHex = charToEdit.customColorHex,
            bookCustomGroups = bookCustomGroups,
            onDismiss = { editingCharacter = null },
            onSave = { name, alias, desc, role, customGroup, customColorHex ->
                editingCharacter = null
                val fresh = latestCharacters.find { it.id == charToEdit.id } ?: charToEdit
                viewModel.updateCharacter(
                    fresh.copy(
                        name = name,
                        alias = alias,
                        description = desc,
                        role = role,
                        customGroup = customGroup,
                        customColorHex = customColorHex
                    )
                )
            }
        )
    }

    // Delete Character Confirm
    val charToDelete = deletingCharacter
    if (charToDelete != null) {
        AlertDialog(
            onDismissRequest = { deletingCharacter = null },
            title = { Text("Excluir personagem?") },
            text = { Text("Isso removerá \"${charToDelete.name}\" e todas as relações ligadas a ele.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        deletingCharacter = null
                        liveDragPositions.remove(charToDelete.id)
                        viewModel.deleteCharacter(charToDelete.id)
                    }
                ) {
                    Text("Excluir", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = {
                TextButton(onClick = { deletingCharacter = null }) { Text("Cancelar") }
            }
        )
    }

    // Add Relation Dialog
    if (showAddRelationDialog && characters.size >= 2) {
        val initialFrom = preselectedFromId ?: characters.first().id
        val initialTo = characters.firstOrNull { it.id != initialFrom }?.id ?: characters.last().id
        RelationEditorDialog(
            title = "Conectar personagens",
            characters = characters,
            initialFromId = initialFrom,
            initialToId = initialTo,
            initialLabel = "",
            initialType = RelationType.NEUTRAL,
            initialDirected = false,
            onDelete = null,
            onDismiss = { showAddRelationDialog = false },
            onSave = { fromId, toId, label, type, directed ->
                showAddRelationDialog = false
                viewModel.addRelation(fromId, toId, label, type, directed)
            }
        )
    }

    // Edit Relation Dialog
    val relToEdit = editingRelation
    if (relToEdit != null && characters.size >= 2) {
        RelationEditorDialog(
            title = "Editar relação",
            characters = characters,
            initialFromId = relToEdit.fromCharacterId,
            initialToId = relToEdit.toCharacterId,
            initialLabel = relToEdit.label,
            initialType = relToEdit.relationType,
            initialDirected = relToEdit.isDirected,
            onDelete = {
                editingRelation = null
                viewModel.deleteRelation(relToEdit.id)
            },
            onDismiss = { editingRelation = null },
            onSave = { fromId, toId, label, type, directed ->
                editingRelation = null
                viewModel.updateRelation(
                    relToEdit.copy(
                        fromCharacterId = fromId,
                        toCharacterId = toId,
                        label = label,
                        relationType = type,
                        isDirected = directed
                    )
                )
            }
        )
    }

    // Import Characters Dialog (JSON file or Another Book)
    if (showImportDialog) {
        ImportCharactersDialog(
            books = importableBooks,
            charCountsByBook = charCountsByBook,
            onDismiss = { showImportDialog = false },
            onImportJsonFile = {
                showImportDialog = false
                importJsonLauncher.launch(arrayOf("application/json", "text/plain", "*/*"))
            },
            onSelectSourceBook = { sourceBook ->
                showImportDialog = false
                viewModel.importFromBook(sourceBook) { liveDragPositions.clear() }
            }
        )
    }
}
