package com.carlos.estante.ui.characters

import androidx.compose.ui.graphics.Color
import com.carlos.estante.data.local.entity.BookCharacterEntity
import com.carlos.estante.data.local.model.CharacterRole
import com.carlos.estante.data.local.model.RelationType

fun CharacterRole.accentColor(): Color = when (this) {
    CharacterRole.PROTAGONIST -> Color(0xFF6366F1)
    CharacterRole.ANTAGONIST -> Color(0xFFEF4444)
    CharacterRole.ALLY -> Color(0xFF14B8A6)
    CharacterRole.FAMILY -> Color(0xFFF59E0B)
    CharacterRole.MENTOR -> Color(0xFF8B5CF6)
    CharacterRole.ROMANCE -> Color(0xFFEC4899)
    CharacterRole.RIVAL -> Color(0xFFF97316)
    CharacterRole.HISTORICAL -> Color(0xFF06B6D4)
    CharacterRole.FACTION -> Color(0xFF10B981)
    CharacterRole.SUPPORTING -> Color(0xFF94A3B8)
}

internal val CUSTOM_GROUP_PALETTE: List<Pair<String, Color>> = listOf(
    "#8B5CF6" to Color(0xFF8B5CF6), // Violeta
    "#06B6D4" to Color(0xFF06B6D4), // Ciano
    "#10B981" to Color(0xFF10B981), // Esmeralda
    "#F59E0B" to Color(0xFFF59E0B), // Âmbar
    "#EC4899" to Color(0xFFEC4899), // Rosa
    "#F97316" to Color(0xFFF97316), // Laranja
    "#3B82F6" to Color(0xFF3B82F6), // Azul
    "#E11D48" to Color(0xFFE11D48)  // Carmesim
)

internal fun parseGroupHexColor(hex: String?): Color? {
    if (hex.isNullOrBlank()) return null
    val cleaned = hex.trim().removePrefix("#")
    val parsed = cleaned.toLongOrNull(16) ?: return null
    return when (cleaned.length) {
        6 -> Color(0xFF000000L or parsed)
        8 -> Color(parsed)
        else -> null
    }
}

fun BookCharacterEntity.displayRoleLabel(): String =
    customGroup?.takeIf { it.isNotBlank() } ?: role.label

fun BookCharacterEntity.displayAccentColor(): Color =
    parseGroupHexColor(customColorHex) ?: role.accentColor()

fun RelationType.lineColor(): Color = when (this) {
    RelationType.FAMILY -> Color(0xFFF59E0B)
    RelationType.ROMANCE -> Color(0xFFEC4899)
    RelationType.ALLY -> Color(0xFF14B8A6)
    RelationType.CONFLICT -> Color(0xFFEF4444)
    RelationType.NEUTRAL -> Color(0xFF94A3B8)
}
