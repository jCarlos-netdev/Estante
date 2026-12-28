package com.carlos.estante.ui.settings

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Backup
import androidx.compose.material.icons.rounded.CloudDone
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.FileOpen
import androidx.compose.material.icons.rounded.Restore
import androidx.compose.material.icons.rounded.SaveAlt
import androidx.compose.material.icons.rounded.UploadFile
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.carlos.estante.BuildConfig
import com.carlos.estante.ui.components.EditorialCard
import com.carlos.estante.ui.components.formatEpochMillis
import com.carlos.estante.ui.theme.EstanteThemeColors
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

@Composable
internal fun GoogleDriveBackupCard(
    driveAccountEmail: String?,
    autoDriveBackupEnabled: Boolean,
    lastDriveBackupAt: Long?,
    isDriveBusy: Boolean,
    isCsvBusy: Boolean,
    onToggleAutoBackup: (Boolean) -> Unit,
    onSwitchAccount: () -> Unit,
    onUploadNow: () -> Unit,
    onRestoreRequest: () -> Unit
) {
    val ext = EstanteThemeColors.extended
    EditorialCard(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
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
                    Icon(
                        imageVector = Icons.Rounded.CloudDone,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp)
                    )
                    Text(
                        text = "Backup no Google Drive",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                Spacer(modifier = Modifier.width(8.dp))
                if (isDriveBusy) {
                    CircularProgressIndicator(
                        strokeWidth = 2.dp,
                        modifier = Modifier.size(22.dp)
                    )
                } else {
                    Switch(
                        checked = autoDriveBackupEnabled,
                        onCheckedChange = onToggleAutoBackup
                    )
                }
            }

            // Inner account & status box
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = ext.softSurface.copy(alpha = 0.55f),
                border = BorderStroke(1.dp, ext.cardBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 12.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        Text(
                            text = driveAccountEmail?.takeIf { it.isNotBlank() } ?: "Conta não conectada",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        val statusSubtitle = buildString {
                            append(if (autoDriveBackupEnabled) "Automático" else "Manual")
                            if (lastDriveBackupAt != null) {
                                append(" · Último backup: ${formatEpochMillis(lastDriveBackupAt)}")
                            }
                        }
                        Text(
                            text = statusSubtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = ext.mutedText,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    if (!driveAccountEmail.isNullOrBlank()) {
                        Spacer(modifier = Modifier.width(10.dp))
                        Text(
                            text = "Trocar conta",
                            style = MaterialTheme.typography.labelMedium,
                            color = if (isDriveBusy) ext.mutedText else MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.clickable(enabled = !isDriveBusy && !isCsvBusy) {
                                onSwitchAccount()
                            }
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                SettingsActionPill(
                    label = "Salvar agora",
                    icon = Icons.Rounded.Backup,
                    isPrimary = true,
                    enabled = !isDriveBusy,
                    modifier = Modifier.weight(1f),
                    onClick = onUploadNow
                )
                SettingsActionPill(
                    label = "Restaurar",
                    icon = Icons.Rounded.Restore,
                    enabled = !isDriveBusy,
                    modifier = Modifier.weight(1f),
                    onClick = onRestoreRequest
                )
            }
        }
    }
}

@Composable
internal fun CsvImportExportCard(
    csvImportProgress: String?,
    onImportCsv: () -> Unit,
    onExportCsv: () -> Unit
) {
    val ext = EstanteThemeColors.extended
    EditorialCard(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    text = "Importar / Exportar CSV",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "Compatível com planilhas do Skoob e Goodreads.",
                    style = MaterialTheme.typography.bodySmall,
                    color = ext.mutedText
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                SettingsActionPill(
                    label = "Importar",
                    icon = Icons.Rounded.UploadFile,
                    enabled = csvImportProgress == null,
                    modifier = Modifier.weight(1f),
                    onClick = onImportCsv
                )
                SettingsActionPill(
                    label = "Exportar",
                    icon = Icons.Rounded.Download,
                    enabled = csvImportProgress == null,
                    modifier = Modifier.weight(1f),
                    onClick = onExportCsv
                )
            }
            if (csvImportProgress != null) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    CircularProgressIndicator(
                        modifier = Modifier.size(14.dp),
                        strokeWidth = 2.dp
                    )
                    Text(
                        text = csvImportProgress,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.primary
                    )
                }
            }
        }
    }
}

@Composable
internal fun LocalJsonBackupCard(
    enabled: Boolean,
    onImportJson: () -> Unit,
    onExportJson: () -> Unit
) {
    val ext = EstanteThemeColors.extended
    EditorialCard(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    text = "Backup JSON",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = "Arquivo completo do acervo, notas e mapa de personagens.",
                    style = MaterialTheme.typography.bodySmall,
                    color = ext.mutedText
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                SettingsActionPill(
                    label = "Importar",
                    icon = Icons.Rounded.FileOpen,
                    enabled = enabled,
                    modifier = Modifier.weight(1f),
                    onClick = onImportJson
                )
                SettingsActionPill(
                    label = "Exportar",
                    icon = Icons.Rounded.SaveAlt,
                    enabled = enabled,
                    modifier = Modifier.weight(1f),
                    onClick = onExportJson
                )
            }
        }
    }
}

@Composable
internal fun AboutAndUpdatesCard() {
    val ext = EstanteThemeColors.extended
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var isCheckingUpdate by remember { mutableStateOf(false) }
    var updateStatusText by remember { mutableStateOf<String?>(null) }
    var latestReleaseUrl by remember { mutableStateOf<String?>(null) }

    EditorialCard(modifier = Modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    Text(
                        text = "Sobre o Estante",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = updateStatusText ?: "Estante v${BuildConfig.VERSION_NAME} · Open source (MIT)",
                        style = MaterialTheme.typography.bodySmall,
                        color = ext.mutedText
                    )
                }
                Spacer(modifier = Modifier.width(10.dp))
                if (latestReleaseUrl != null) {
                    SettingsActionPill(
                        label = "Baixar",
                        isPrimary = true,
                        onClick = {
                            runCatching {
                                val intent = Intent(
                                    Intent.ACTION_VIEW,
                                    Uri.parse(latestReleaseUrl)
                                )
                                context.startActivity(intent)
                            }
                        }
                    )
                } else {
                    SettingsActionPill(
                        label = if (isCheckingUpdate) "Verificando..." else "Atualizações",
                        isOutlinedPrimary = true,
                        enabled = !isCheckingUpdate,
                        onClick = {
                            isCheckingUpdate = true
                            scope.launch {
                                val result = withContext(Dispatchers.IO) {
                                    runCatching {
                                        val conn = URL(
                                            "https://api.github.com/repos/jCarlos-netdev/Estante/releases/latest"
                                        ).openConnection() as HttpURLConnection
                                        conn.requestMethod = "GET"
                                        conn.connectTimeout = 8000
                                        conn.readTimeout = 8000
                                        conn.setRequestProperty("Accept", "application/vnd.github+json")
                                        conn.setRequestProperty("User-Agent", "EstanteAndroid")
                                        val body = conn.inputStream.bufferedReader().use { it.readText() }
                                        conn.disconnect()
                                        val tagRegex = Regex(""""tag_name"\s*:\s*"([^"]+)"""")
                                        val urlRegex = Regex(""""html_url"\s*:\s*"(https://github\.com/[^"]+/releases/tag/[^"]+)"""")
                                        val latestTag = tagRegex.find(body)?.groupValues?.get(1)
                                            ?: error("Tag não encontrada")
                                        val releaseUrl = urlRegex.find(body)?.groupValues?.get(1)
                                            ?: "https://github.com/jCarlos-netdev/Estante/releases/latest"
                                        latestTag to releaseUrl
                                    }
                                }
                                isCheckingUpdate = false
                                result.onSuccess { (latestTag, releaseUrl) ->
                                    val cleanLatest = latestTag.removePrefix("v")
                                    val current = BuildConfig.VERSION_NAME
                                    if (cleanLatest != current) {
                                        updateStatusText = "Nova versão disponível: $latestTag"
                                        latestReleaseUrl = releaseUrl
                                    } else {
                                        updateStatusText = "Você já está na versão mais recente ($latestTag)."
                                    }
                                }.onFailure {
                                    updateStatusText = "Não foi possível verificar agora (sem conexão?)."
                                }
                            }
                        }
                    )
                }
            }
        }
    }
}

@Composable
internal fun SettingsActionPill(
    label: String,
    icon: ImageVector? = null,
    isPrimary: Boolean = false,
    isOutlinedPrimary: Boolean = false,
    enabled: Boolean = true,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    val ext = EstanteThemeColors.extended
    val containerColor = when {
        isPrimary && enabled -> MaterialTheme.colorScheme.primary
        isPrimary -> MaterialTheme.colorScheme.primary.copy(alpha = 0.5f)
        isOutlinedPrimary -> Color.Transparent
        else -> ext.softSurface
    }
    val contentColor = when {
        isPrimary -> MaterialTheme.colorScheme.onPrimary
        isOutlinedPrimary && enabled -> MaterialTheme.colorScheme.primary
        enabled -> MaterialTheme.colorScheme.onSurface
        else -> ext.mutedText
    }
    val border = when {
        isPrimary -> null
        isOutlinedPrimary -> BorderStroke(1.dp, MaterialTheme.colorScheme.primary)
        else -> BorderStroke(1.dp, ext.cardBorder)
    }
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = containerColor,
        border = border,
        modifier = modifier
            .height(38.dp)
            .clip(RoundedCornerShape(10.dp))
            .clickable(enabled = enabled, onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (icon != null) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = contentColor,
                    modifier = Modifier.size(16.dp)
                )
                Spacer(modifier = Modifier.width(6.dp))
            }
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
                color = contentColor,
                maxLines = 1
            )
        }
    }
}
