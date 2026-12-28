package com.carlos.estante.ui.characters

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import com.carlos.estante.data.local.model.CharacterRole
import com.carlos.estante.ui.theme.EstanteThemeColors

@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun CharacterEditorDialog(
    title: String,
    initialName: String,
    initialAlias: String,
    initialDescription: String,
    initialRole: CharacterRole,
    initialCustomGroup: String?,
    initialCustomColorHex: String?,
    bookCustomGroups: List<Pair<String, String>>,
    onDismiss: () -> Unit,
    onSave: (
        name: String,
        alias: String?,
        description: String,
        role: CharacterRole,
        customGroup: String?,
        customColorHex: String?
    ) -> Unit
) {
    val ext = EstanteThemeColors.extended
    var name by remember { mutableStateOf(initialName) }
    var alias by remember { mutableStateOf(initialAlias) }
    var description by remember { mutableStateOf(initialDescription) }
    var role by remember { mutableStateOf(initialRole) }
    var selectedCustomGroup by remember { mutableStateOf(initialCustomGroup?.takeIf { it.isNotBlank() }) }
    var selectedCustomColorHex by remember { mutableStateOf(initialCustomColorHex) }

    var showNewGroupCreator by remember { mutableStateOf(false) }
    var newGroupName by remember { mutableStateOf("") }
    var newGroupColorHex by remember { mutableStateOf(CUSTOM_GROUP_PALETTE.first().first) }

    // Combine existing book custom groups with any newly created group in this dialog session
    val availableCustomGroups = remember(bookCustomGroups, selectedCustomGroup, selectedCustomColorHex) {
        val list = bookCustomGroups.toMutableList()
        val cur = selectedCustomGroup?.trim()
        if (!cur.isNullOrEmpty() && list.none { it.first.equals(cur, ignoreCase = true) }) {
            list.add(cur to (selectedCustomColorHex ?: CUSTOM_GROUP_PALETTE.first().first))
        }
        list
    }

    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedContainerColor = ext.softSurface,
        unfocusedContainerColor = ext.softSurface,
        focusedBorderColor = MaterialTheme.colorScheme.primary,
        unfocusedBorderColor = ext.cardBorder
    )

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = ext.cardBackground,
            border = BorderStroke(1.dp, ext.cardBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier
                    .padding(20.dp)
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                // Drag handle (Stitch modal sheet pattern)
                Box(
                    modifier = Modifier
                        .width(40.dp)
                        .height(4.dp)
                        .clip(RoundedCornerShape(50))
                        .background(ext.cardBorder)
                        .align(Alignment.CenterHorizontally)
                )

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
                            text = "Mapa de personagens",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.primary
                        )
                        Text(
                            text = title,
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                    Surface(
                        shape = CircleShape,
                        color = ext.softSurface,
                        border = BorderStroke(1.dp, ext.cardBorder),
                        modifier = Modifier
                            .size(34.dp)
                            .clip(CircleShape)
                            .clickable(onClick = onDismiss)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Rounded.Close,
                                contentDescription = "Fechar",
                                tint = ext.mutedText,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }

                // Live 2-line Stitch node preview
                val previewColor = parseGroupHexColor(selectedCustomColorHex) ?: role.accentColor()
                val previewRole = selectedCustomGroup?.takeIf { it.isNotBlank() } ?: role.label
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = ext.softSurface.copy(alpha = 0.55f),
                    border = BorderStroke(1.5.dp, previewColor.copy(alpha = 0.7f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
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
                                    .background(previewColor)
                            )
                            Text(
                                text = name.trim().ifBlank { "Nome do personagem" },
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = if (name.isBlank()) ext.mutedText else MaterialTheme.colorScheme.onSurface,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        Text(
                            text = previewRole,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = previewColor,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                OutlinedTextField(
                    value = name,
                    onValueChange = { name = it },
                    label = { Text("Nome do personagem *") },
                    placeholder = { Text("Ex.: Aragorn") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    colors = fieldColors,
                    modifier = Modifier.fillMaxWidth()
                )

                OutlinedTextField(
                    value = alias,
                    onValueChange = { alias = it },
                    label = { Text("Apelido ou título (opcional)") },
                    placeholder = { Text("Ex.: Passolargo, Herdeiro de Isildur") },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    colors = fieldColors,
                    modifier = Modifier.fillMaxWidth()
                )

                Text("Grupo / papel padrão", style = MaterialTheme.typography.labelMedium, color = ext.mutedText)
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    CharacterRole.entries.forEach { option ->
                        val selected = selectedCustomGroup == null && role == option
                        val color = option.accentColor()
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = if (selected) color.copy(alpha = 0.25f) else ext.softSurface,
                            border = BorderStroke(1.dp, if (selected) color else ext.cardBorder),
                            modifier = Modifier.clickable {
                                role = option
                                selectedCustomGroup = null
                                selectedCustomColorHex = null
                            }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(color)
                                )
                                Text(
                                    text = option.label,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                    }
                }

                Text("Grupos personalizados deste livro", style = MaterialTheme.typography.labelMedium, color = ext.mutedText)
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    availableCustomGroups.forEach { (groupName, hex) ->
                        val selected = selectedCustomGroup.equals(groupName, ignoreCase = true)
                        val color = parseGroupHexColor(hex) ?: CUSTOM_GROUP_PALETTE.first().second
                        Surface(
                            shape = RoundedCornerShape(50),
                            color = if (selected) color.copy(alpha = 0.25f) else ext.softSurface,
                            border = BorderStroke(1.dp, if (selected) color else ext.cardBorder),
                            modifier = Modifier.clickable {
                                selectedCustomGroup = groupName
                                selectedCustomColorHex = hex
                            }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(color)
                                )
                                Text(
                                    text = groupName,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(50),
                        color = if (showNewGroupCreator) MaterialTheme.colorScheme.primary.copy(alpha = 0.16f) else ext.softSurface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.6f)),
                        modifier = Modifier.clickable { showNewGroupCreator = !showNewGroupCreator }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                Icons.Rounded.Add,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = "Novo grupo",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                    }
                }

                if (showNewGroupCreator) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = ext.softSurface,
                        border = BorderStroke(1.dp, ext.cardBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            OutlinedTextField(
                                value = newGroupName,
                                onValueChange = { newGroupName = it },
                                label = { Text("Nome do grupo para este livro") },
                                placeholder = { Text("Ex.: Escola de Mileto, Casa Stark") },
                                singleLine = true,
                                shape = RoundedCornerShape(10.dp),
                                colors = fieldColors,
                                modifier = Modifier.fillMaxWidth()
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                CUSTOM_GROUP_PALETTE.forEach { (hex, swatchColor) ->
                                    val isChosen = newGroupColorHex == hex
                                    Box(
                                        modifier = Modifier
                                            .size(if (isChosen) 26.dp else 22.dp)
                                            .clip(CircleShape)
                                            .background(swatchColor)
                                            .border(
                                                width = if (isChosen) 2.5.dp else 1.dp,
                                                color = if (isChosen) MaterialTheme.colorScheme.onSurface else Color.Transparent,
                                                shape = CircleShape
                                            )
                                            .clickable { newGroupColorHex = hex }
                                    )
                                }
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.End
                            ) {
                                TextButton(
                                    onClick = {
                                        showNewGroupCreator = false
                                        newGroupName = ""
                                    }
                                ) {
                                    Text("Cancelar")
                                }
                                Button(
                                    enabled = newGroupName.isNotBlank(),
                                    onClick = {
                                        selectedCustomGroup = newGroupName.trim()
                                        selectedCustomColorHex = newGroupColorHex
                                        newGroupName = ""
                                        showNewGroupCreator = false
                                    },
                                    shape = RoundedCornerShape(10.dp),
                                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp)
                                ) {
                                    Text("Aplicar grupo")
                                }
                            }
                        }
                    }
                }

                OutlinedTextField(
                    value = description,
                    onValueChange = { description = it },
                    label = { Text("Descrição e anotações (opcional)") },
                    placeholder = { Text("Quem é, traços marcantes, onde apareceu...") },
                    minLines = 3,
                    shape = RoundedCornerShape(12.dp),
                    colors = fieldColors,
                    modifier = Modifier.fillMaxWidth()
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = ext.softSurface,
                        border = BorderStroke(1.dp, ext.cardBorder),
                        modifier = Modifier
                            .weight(1f)
                            .height(42.dp)
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(onClick = onDismiss)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(
                                "Cancelar",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                    Button(
                        enabled = name.isNotBlank(),
                        onClick = {
                            onSave(
                                name.trim(),
                                alias.trim().takeIf { it.isNotEmpty() },
                                description.trim(),
                                role,
                                selectedCustomGroup,
                                selectedCustomColorHex
                            )
                        },
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .weight(1f)
                            .height(42.dp)
                    ) {
                        Text("Salvar", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}
