package com.carlos.estante.ui.characters

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.carlos.estante.data.local.entity.BookCharacterEntity
import com.carlos.estante.data.local.entity.CharacterRelationEntity
import com.carlos.estante.ui.components.EditorialCard
import com.carlos.estante.ui.theme.EstanteThemeColors

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun CharacterInspectorCard(
    selectedCharacter: BookCharacterEntity,
    charactersCount: Int,
    charactersById: Map<Long, BookCharacterEntity>,
    relations: List<CharacterRelationEntity>,
    onClose: () -> Unit,
    onConnect: (BookCharacterEntity) -> Unit,
    onEdit: (BookCharacterEntity) -> Unit,
    onDelete: (BookCharacterEntity) -> Unit,
    onEditRelation: (CharacterRelationEntity) -> Unit,
    modifier: Modifier = Modifier
) {
    val ext = EstanteThemeColors.extended
    val charRelations = relations.filter {
        it.fromCharacterId == selectedCharacter.id || it.toCharacterId == selectedCharacter.id
    }

    Surface(
        shape = RoundedCornerShape(20.dp),
        color = ext.cardBackground,
        border = BorderStroke(1.dp, ext.cardBorder),
        shadowElevation = 10.dp,
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 10.dp)
            .pointerInput(Unit) {
                detectTapGestures { /* consume taps so canvas does not dismiss card */ }
            }
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(10.dp)
                                    .clip(CircleShape)
                                    .background(selectedCharacter.displayAccentColor())
                            )
                            Text(
                                text = selectedCharacter.name,
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold
                            )
                        }
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = selectedCharacter.displayAccentColor().copy(alpha = 0.18f)
                        ) {
                            Text(
                                text = selectedCharacter.displayRoleLabel(),
                                style = MaterialTheme.typography.labelSmall,
                                color = selectedCharacter.displayAccentColor(),
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                    }
                    if (!selectedCharacter.alias.isNullOrBlank()) {
                        Text(
                            text = "Também chamado de: ${selectedCharacter.alias}",
                            style = MaterialTheme.typography.labelSmall,
                            color = ext.mutedText
                        )
                    }
                }
                IconButton(
                    onClick = onClose,
                    modifier = Modifier.size(28.dp)
                ) {
                    Icon(Icons.Rounded.Close, contentDescription = "Fechar", tint = ext.mutedText, modifier = Modifier.size(18.dp))
                }
            }

            if (selectedCharacter.description.isNotBlank() || charRelations.isNotEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 260.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (selectedCharacter.description.isNotBlank()) {
                        Text(
                            text = selectedCharacter.description,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }

                    if (charRelations.isNotEmpty()) {
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            charRelations.forEach { rel ->
                                val isFrom = rel.fromCharacterId == selectedCharacter.id
                                val other = charactersById[if (isFrom) rel.toCharacterId else rel.fromCharacterId]
                                    ?: return@forEach
                                val arrow = when {
                                    !rel.isDirected -> "—"
                                    isFrom -> "→"
                                    else -> "←"
                                }
                                Surface(
                                    shape = RoundedCornerShape(50),
                                    color = rel.relationType.lineColor().copy(alpha = 0.16f),
                                    modifier = Modifier.clickable { onEditRelation(rel) }
                                ) {
                                    Text(
                                        text = "$arrow ${rel.label} · ${other.name}",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                    )
                                }
                            }
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                if (charactersCount >= 2) {
                    Button(
                        onClick = { onConnect(selectedCharacter) },
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 0.dp),
                        modifier = Modifier
                            .weight(1f)
                            .height(38.dp)
                    ) {
                        Icon(Icons.Rounded.Link, contentDescription = null, modifier = Modifier.size(15.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Conectar", style = MaterialTheme.typography.labelMedium)
                    }
                }
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = ext.softSurface,
                    border = BorderStroke(1.dp, ext.cardBorder),
                    modifier = Modifier
                        .weight(1f)
                        .height(38.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .clickable { onEdit(selectedCharacter) }
                ) {
                    Row(
                        modifier = Modifier.fillMaxSize(),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(Icons.Rounded.Edit, contentDescription = null, tint = MaterialTheme.colorScheme.onSurface, modifier = Modifier.size(15.dp))
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Editar", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onSurface)
                    }
                }
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = MaterialTheme.colorScheme.errorContainer,
                    modifier = Modifier
                        .weight(1f)
                        .height(38.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .clickable { onDelete(selectedCharacter) }
                ) {
                    Row(
                        modifier = Modifier.fillMaxSize(),
                        horizontalArrangement = Arrangement.Center,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            Icons.Rounded.Delete,
                            contentDescription = "Excluir personagem",
                            tint = MaterialTheme.colorScheme.onErrorContainer,
                            modifier = Modifier.size(15.dp)
                        )
                        Spacer(modifier = Modifier.width(4.dp))
                        Text("Excluir", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold, color = MaterialTheme.colorScheme.onErrorContainer)
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun CharacterListModeContent(
    characters: List<BookCharacterEntity>,
    charactersById: Map<Long, BookCharacterEntity>,
    relations: List<CharacterRelationEntity>,
    searchQuery: String,
    onSearchQueryChange: (String) -> Unit,
    onEditCharacter: (BookCharacterEntity) -> Unit,
    onDeleteCharacter: (BookCharacterEntity) -> Unit,
    onEditRelation: (CharacterRelationEntity) -> Unit,
    modifier: Modifier = Modifier
) {
    val ext = EstanteThemeColors.extended
    val filteredCharacters = remember(characters, searchQuery) {
        if (searchQuery.isBlank()) characters
        else characters.filter {
            it.name.contains(searchQuery, ignoreCase = true) ||
                (it.alias?.contains(searchQuery, ignoreCase = true) == true) ||
                it.description.contains(searchQuery, ignoreCase = true) ||
                it.displayRoleLabel().contains(searchQuery, ignoreCase = true)
        }
    }

    Column(modifier = modifier.fillMaxWidth()) {
        OutlinedTextField(
            value = searchQuery,
            onValueChange = onSearchQueryChange,
            placeholder = { Text("Buscar personagem, apelido ou descrição...") },
            leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null, tint = ext.mutedText) },
            trailingIcon = if (searchQuery.isNotEmpty()) {
                {
                    IconButton(onClick = { onSearchQueryChange("") }) {
                        Icon(Icons.Rounded.Close, contentDescription = "Limpar", tint = ext.mutedText)
                    }
                }
            } else null,
            singleLine = true,
            shape = RoundedCornerShape(12.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = ext.cardBackground,
                unfocusedContainerColor = ext.cardBackground,
                focusedBorderColor = MaterialTheme.colorScheme.primary,
                unfocusedBorderColor = ext.cardBorder
            ),
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp)
        )

        Spacer(modifier = Modifier.height(10.dp))

        LazyColumn(
            modifier = Modifier.weight(1f),
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            items(filteredCharacters, key = { it.id }) { character ->
                val charRelations = relations.filter {
                    it.fromCharacterId == character.id || it.toCharacterId == character.id
                }
                val roleColor = character.displayAccentColor()

                EditorialCard(modifier = Modifier.fillMaxWidth()) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.weight(1f)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(10.dp)
                                        .clip(CircleShape)
                                        .background(roleColor)
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = character.name,
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Bold
                                    )
                                    if (!character.alias.isNullOrBlank()) {
                                        Text(
                                            text = character.alias,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = ext.mutedText
                                        )
                                    }
                                }
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Surface(
                                    shape = RoundedCornerShape(50),
                                    color = roleColor.copy(alpha = 0.16f)
                                ) {
                                    Text(
                                        text = character.displayRoleLabel(),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = roleColor,
                                        fontWeight = FontWeight.SemiBold,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                    )
                                }
                                IconButton(
                                    onClick = { onEditCharacter(character) },
                                    modifier = Modifier.size(30.dp)
                                ) {
                                    Icon(Icons.Rounded.Edit, contentDescription = "Editar", tint = ext.mutedText, modifier = Modifier.size(16.dp))
                                }
                                IconButton(
                                    onClick = { onDeleteCharacter(character) },
                                    modifier = Modifier.size(30.dp)
                                ) {
                                    Icon(Icons.Rounded.Delete, contentDescription = "Excluir", tint = ext.mutedText, modifier = Modifier.size(16.dp))
                                }
                            }
                        }

                        if (character.description.isNotBlank()) {
                            Text(
                                text = character.description,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }

                        if (charRelations.isNotEmpty()) {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                charRelations.forEach { rel ->
                                    val isFrom = rel.fromCharacterId == character.id
                                    val other = charactersById[if (isFrom) rel.toCharacterId else rel.fromCharacterId]
                                        ?: return@forEach
                                    val arrow = when {
                                        !rel.isDirected -> "—"
                                        isFrom -> "→"
                                        else -> "←"
                                    }
                                    Surface(
                                        shape = RoundedCornerShape(50),
                                        color = rel.relationType.lineColor().copy(alpha = 0.16f),
                                        modifier = Modifier.clickable { onEditRelation(rel) }
                                    ) {
                                        Text(
                                            text = "$arrow ${rel.label} · ${other.name}",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurface,
                                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
