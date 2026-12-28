package com.carlos.estante.ui.settings

import android.accounts.Account
import android.app.Activity
import android.util.Log
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.carlos.estante.data.backup.GoogleDriveBackupClient
import com.carlos.estante.data.local.AppColorPalette
import com.carlos.estante.data.local.AppIconStyle
import com.carlos.estante.data.local.AppThemeMode
import com.carlos.estante.data.remote.BookLookupService
import com.carlos.estante.data.repository.BookRepository
import com.carlos.estante.ui.theme.EstanteThemeColors
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.time.LocalDate

private enum class PendingDriveAction { UPLOAD, RESTORE, ENABLE_AUTO }

@Composable
fun SettingsScreen(
    repository: BookRepository,
    lookupService: BookLookupService,
    driveBackupClient: GoogleDriveBackupClient,
    themeMode: AppThemeMode,
    colorPalette: AppColorPalette,
    iconStyle: AppIconStyle,
    onSelectTheme: (AppThemeMode) -> Unit,
    onSelectPalette: (AppColorPalette) -> Unit,
    onSelectIconStyle: (AppIconStyle) -> Unit,
    onNavigateBack: () -> Unit
) {
    val lastDriveBackupAt by repository.lastDriveBackupAt.collectAsStateWithLifecycle(initialValue = null)
    val autoDriveBackupEnabled by repository.autoDriveBackupEnabled.collectAsStateWithLifecycle(initialValue = false)
    val driveAccountEmail by repository.driveAccountEmail.collectAsStateWithLifecycle(initialValue = null)

    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val appScope = remember(context) {
        (context.applicationContext as? com.carlos.estante.EstanteApplication)?.applicationScope ?: scope
    }
    val snackbarHostState = remember { SnackbarHostState() }
    val ext = EstanteThemeColors.extended

    var showRestoreDriveConfirm by remember { mutableStateOf(false) }
    var isDriveBusy by remember { mutableStateOf(false) }
    var pendingDriveAction by rememberSaveable { mutableStateOf<PendingDriveAction?>(null) }
    var csvImportProgress by remember { mutableStateOf<String?>(null) }

    fun readUriTextSafely(uri: android.net.Uri, maxBytes: Long = 20L * 1024L * 1024L): String {
        context.contentResolver.openAssetFileDescriptor(uri, "r")?.use { afd ->
            if (afd.length > maxBytes) {
                error("Arquivo muito grande (máximo de 20 MB).")
            }
        }
        val stream = context.contentResolver.openInputStream(uri)
            ?: error("Não foi possível ler o arquivo")
        return stream.use { input ->
            val buffer = java.io.ByteArrayOutputStream()
            val chunk = ByteArray(8192)
            var total = 0L
            while (true) {
                val read = input.read(chunk)
                if (read <= 0) break
                total += read
                if (total > maxBytes) {
                    error("Arquivo muito grande (máximo de 20 MB).")
                }
                buffer.write(chunk, 0, read)
            }
            buffer.toString(Charsets.UTF_8.name())
        }
    }

    fun executeDriveAction(action: PendingDriveAction, accessToken: String, knownEmail: String? = null) {
        appScope.launch {
            withContext(kotlinx.coroutines.Dispatchers.Main) { isDriveBusy = true }
            val resultMessage: String = try {
                val resolvedEmail = knownEmail?.takeIf { it.isNotBlank() }
                    ?: driveAccountEmail?.takeIf { it.isNotBlank() }
                    ?: driveBackupClient.fetchAccountEmail(accessToken)
                if (!resolvedEmail.isNullOrBlank() && resolvedEmail != driveAccountEmail) {
                    repository.setDriveAccountEmail(resolvedEmail)
                }
                when (action) {
                    PendingDriveAction.UPLOAD -> {
                        val remoteCheck = driveBackupClient.downloadBackupIfExists(accessToken)
                        remoteCheck.fold(
                            onFailure = { err -> "Erro ao consultar o Google Drive: ${err.message}" },
                            onSuccess = { remote ->
                                repository.mergeWithRemoteAndPrepareUpload(remote.content).fold(
                                    onFailure = { err -> "Erro ao preparar backup: ${err.message}" },
                                    onSuccess = { (mergedJson, totalBooks) ->
                                        driveBackupClient.uploadBackup(accessToken, mergedJson, knownFileId = remote.fileId).fold(
                                            onFailure = { err -> "Erro no Google Drive: ${err.message}" },
                                            onSuccess = {
                                                repository.setLastDriveBackupAt(System.currentTimeMillis())
                                                if (remote.content != null) {
                                                    "Mesclado com o Drive e salvo ($totalBooks livros)!"
                                                } else {
                                                    "Backup salvo no Google Drive ($totalBooks livros)!"
                                                }
                                            }
                                        )
                                    }
                                )
                            }
                        )
                    }
                    PendingDriveAction.ENABLE_AUTO -> {
                        repository.setAutoDriveBackupEnabled(true)
                        val remoteCheck = driveBackupClient.downloadBackupIfExists(accessToken)
                        remoteCheck.fold(
                            onFailure = { err -> "Automático ativado, mas o envio inicial falhou: ${err.message}" },
                            onSuccess = { remote ->
                                repository.mergeWithRemoteAndPrepareUpload(remote.content).fold(
                                    onFailure = { err -> "Automático ativado, mas erro ao mesclar: ${err.message}" },
                                    onSuccess = { (mergedJson, totalBooks) ->
                                        driveBackupClient.uploadBackup(accessToken, mergedJson, knownFileId = remote.fileId).fold(
                                            onFailure = { err -> "Automático ativado, mas o envio inicial falhou: ${err.message}" },
                                            onSuccess = {
                                                repository.setLastDriveBackupAt(System.currentTimeMillis())
                                                "Backup automático ativado e mesclado ($totalBooks livros)!"
                                            }
                                        )
                                    }
                                )
                            }
                        )
                    }
                    PendingDriveAction.RESTORE -> {
                        driveBackupClient.downloadBackup(accessToken).fold(
                            onFailure = { err -> "Erro ao restaurar: ${err.message}" },
                            onSuccess = { rawJson ->
                                repository.importBackupJson(rawJson).fold(
                                    onFailure = { err -> "Arquivo inválido: ${err.message}" },
                                    onSuccess = { count -> "Restaurado do Google Drive: $count livros." }
                                )
                            }
                        )
                    }
                }
            } finally {
                withContext(kotlinx.coroutines.Dispatchers.Main) {
                    isDriveBusy = false
                    pendingDriveAction = null
                }
            }
            scope.launch {
                snackbarHostState.showSnackbar(resultMessage)
            }
        }
    }

    val driveAuthLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartIntentSenderForResult()
    ) { activityResult ->
        val action = pendingDriveAction ?: PendingDriveAction.UPLOAD
        Log.d(
            "EstanteDrive",
            "Auth result: resultCode=${activityResult.resultCode}, hasData=${activityResult.data != null}, action=$action"
        )
        if (activityResult.data != null) {
            runCatching {
                Identity.getAuthorizationClient(context)
                    .getAuthorizationResultFromIntent(activityResult.data)
            }.onSuccess { authResult ->
                val token = authResult.accessToken
                val email = authResult.toGoogleSignInAccount()?.email
                if (!token.isNullOrBlank()) {
                    executeDriveAction(action, token, email)
                } else {
                    isDriveBusy = false
                    pendingDriveAction = null
                    scope.launch {
                        snackbarHostState.showSnackbar("Google não retornou o token de acesso (tente novamente).")
                    }
                }
            }.onFailure { err ->
                Log.e("EstanteDrive", "getAuthorizationResultFromIntent failed", err)
                isDriveBusy = false
                pendingDriveAction = null
                scope.launch {
                    snackbarHostState.showSnackbar("Falha na autorização Google: ${err.message}")
                }
            }
        } else {
            isDriveBusy = false
            pendingDriveAction = null
            scope.launch {
                val msg = if (activityResult.resultCode == Activity.RESULT_CANCELED) {
                    "Autorização cancelada ou bloqueada pelo Google (verifique SHA-1 / OAuth no Google Cloud)."
                } else {
                    "Retorno inesperado do Google (código ${activityResult.resultCode})."
                }
                snackbarHostState.showSnackbar(msg)
            }
        }
    }

    fun startDriveAction(action: PendingDriveAction, forceAccountPicker: Boolean = false) {
        if (isDriveBusy || csvImportProgress != null) return
        isDriveBusy = true
        pendingDriveAction = action
        val builder = AuthorizationRequest.builder()
            .setRequestedScopes(listOf(Scope(GoogleDriveBackupClient.DRIVE_APPDATA_SCOPE)))
        val emailToUse = if (forceAccountPicker) null else driveAccountEmail
        if (!emailToUse.isNullOrBlank()) {
            builder.setAccount(Account(emailToUse, "com.google"))
        }

        Identity.getAuthorizationClient(context)
            .authorize(builder.build())
            .addOnSuccessListener { result ->
                if (result.hasResolution()) {
                    val intentSender = result.pendingIntent?.intentSender
                    if (intentSender != null) {
                        val launched = runCatching {
                            driveAuthLauncher.launch(IntentSenderRequest.Builder(intentSender).build())
                        }.isSuccess
                        if (!launched) {
                            isDriveBusy = false
                            pendingDriveAction = null
                        }
                    } else {
                        isDriveBusy = false
                        pendingDriveAction = null
                    }
                } else {
                    val token = result.accessToken
                    val email = result.toGoogleSignInAccount()?.email
                    if (!token.isNullOrBlank()) {
                        executeDriveAction(action, token, email)
                    } else {
                        isDriveBusy = false
                        pendingDriveAction = null
                    }
                }
            }
            .addOnFailureListener { err ->
                isDriveBusy = false
                pendingDriveAction = null
                scope.launch {
                    snackbarHostState.showSnackbar(
                        "Erro ao conectar ao Google Drive. Verifique a credencial OAuth Android no Google Cloud (${err.message})."
                    )
                }
            }
            .addOnCanceledListener {
                isDriveBusy = false
                pendingDriveAction = null
            }
    }

    val exportLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        if (uri != null) {
            scope.launch {
                runCatching {
                    val json = repository.exportBackupJson()
                    withContext(Dispatchers.IO) {
                        context.contentResolver.openOutputStream(uri, "wt")?.use { stream ->
                            stream.write(json.toByteArray(Charsets.UTF_8))
                        } ?: error("Não foi possível abrir o arquivo para gravação")
                    }
                }.onSuccess {
                    snackbarHostState.showSnackbar("Backup exportado com sucesso!")
                }.onFailure { err ->
                    snackbarHostState.showSnackbar("Erro ao exportar: ${err.message}")
                }
            }
        }
    }

    val importLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            appScope.launch {
                val msg = runCatching {
                    val rawJson = withContext(Dispatchers.IO) { readUriTextSafely(uri) }
                    repository.importBackupJson(rawJson).getOrThrow()
                }.fold(
                    onSuccess = { count -> "Backup restaurado: $count livros importados." },
                    onFailure = { err -> "Erro ao importar backup: ${err.message}" }
                )
                scope.launch { snackbarHostState.showSnackbar(msg) }
            }
        }
    }

    val exportCsvLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("text/csv")
    ) { uri ->
        if (uri != null) {
            scope.launch {
                runCatching {
                    val csv = repository.exportCsv()
                    withContext(Dispatchers.IO) {
                        context.contentResolver.openOutputStream(uri, "wt")?.use { stream ->
                            stream.write(csv.toByteArray(Charsets.UTF_8))
                        } ?: error("Não foi possível gravar o arquivo CSV")
                    }
                }.onSuccess {
                    snackbarHostState.showSnackbar("Estante exportada em CSV com sucesso!")
                }.onFailure { err ->
                    snackbarHostState.showSnackbar("Erro ao exportar CSV: ${err.message}")
                }
            }
        }
    }

    val importCsvLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.OpenDocument()
    ) { uri ->
        if (uri != null) {
            appScope.launch {
                withContext(kotlinx.coroutines.Dispatchers.Main) {
                    csvImportProgress = "Lendo arquivo CSV..."
                }
                val importResult = runCatching {
                    val rawCsv = withContext(Dispatchers.IO) { readUriTextSafely(uri) }
                    repository.importFromCsv(rawCsv).getOrThrow()
                }

                val msg = importResult.fold(
                    onSuccess = { summary ->
                        val parts = buildList {
                            if (summary.addedCount > 0) add("${summary.addedCount} novos")
                            if (summary.updatedCount > 0) add("${summary.updatedCount} atualizados")
                            if (summary.skippedCount > 0) add("${summary.skippedCount} já existentes")
                        }.joinToString(", ")

                        if (summary.importedBookIds.isNotEmpty()) {
                            withContext(kotlinx.coroutines.Dispatchers.Main) {
                                csvImportProgress = "Buscando capas e páginas (0/${summary.importedBookIds.size})..."
                            }
                            runCatching {
                                repository.enrichImportedBooks(
                                    bookIds = summary.importedBookIds,
                                    lookupService = lookupService
                                ) { done, total ->
                                    appScope.launch(kotlinx.coroutines.Dispatchers.Main) {
                                        csvImportProgress = "Buscando capas e páginas ($done/$total)..."
                                    }
                                }
                            }
                        }
                        "Skoob/CSV importado: ${parts.ifBlank { "nenhuma alteração" }}."
                    },
                    onFailure = { err ->
                        "Erro ao importar CSV: ${err.message}"
                    }
                )
                withContext(kotlinx.coroutines.Dispatchers.Main) {
                    csvImportProgress = null
                }
                scope.launch { snackbarHostState.showSnackbar(msg) }
            }
        }
    }

    Scaffold(
        containerColor = MaterialTheme.colorScheme.background,
        snackbarHost = { SnackbarHost(snackbarHostState) }
    ) { innerPadding ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .statusBarsPadding()
                .padding(bottom = innerPadding.calculateBottomPadding()),
            contentPadding = PaddingValues(horizontal = 18.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // Header (Stitch style: circular 36dp Back button + 1dp bottom divider)
            item {
                Column(modifier = Modifier.fillMaxWidth()) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically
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
                        Text(
                            text = "Configurações",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                    }
                    Spacer(modifier = Modifier.height(10.dp))
                    HorizontalDivider(color = ext.cardBorder, thickness = 1.dp)
                }
            }

            // Aparência e Temas Card
            item {
                SettingsAppearanceCard(
                    themeMode = themeMode,
                    colorPalette = colorPalette,
                    iconStyle = iconStyle,
                    onSelectTheme = onSelectTheme,
                    onSelectPalette = onSelectPalette,
                    onSelectIconStyle = onSelectIconStyle
                )
            }

            // Section: Backup e Dados
            item {
                Text(
                    text = "Backup e dados",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground
                )
            }

            // Google Drive Cloud Backup Card
            item {
                GoogleDriveBackupCard(
                    driveAccountEmail = driveAccountEmail,
                    autoDriveBackupEnabled = autoDriveBackupEnabled,
                    lastDriveBackupAt = lastDriveBackupAt,
                    isDriveBusy = isDriveBusy,
                    isCsvBusy = csvImportProgress != null,
                    onToggleAutoBackup = { enable ->
                        if (enable) {
                            startDriveAction(PendingDriveAction.ENABLE_AUTO)
                        } else {
                            scope.launch {
                                repository.setAutoDriveBackupEnabled(false)
                                snackbarHostState.showSnackbar("Backup automático desativado")
                            }
                        }
                    },
                    onSwitchAccount = {
                        scope.launch {
                            repository.setDriveAccountEmail(null)
                            startDriveAction(PendingDriveAction.UPLOAD, forceAccountPicker = true)
                        }
                    },
                    onUploadNow = { startDriveAction(PendingDriveAction.UPLOAD) },
                    onRestoreRequest = { showRestoreDriveConfirm = true }
                )
            }

            // Importar / Exportar CSV
            item {
                CsvImportExportCard(
                    csvImportProgress = csvImportProgress,
                    onImportCsv = {
                        importCsvLauncher.launch(
                            arrayOf(
                                "text/csv",
                                "text/comma-separated-values",
                                "application/csv",
                                "text/plain",
                                "*/*"
                            )
                        )
                    },
                    onExportCsv = {
                        exportCsvLauncher.launch("estante-${LocalDate.now()}.csv")
                    }
                )
            }

            // Backup JSON
            item {
                LocalJsonBackupCard(
                    enabled = !isDriveBusy && csvImportProgress == null,
                    onImportJson = {
                        importLauncher.launch(
                            arrayOf("application/json", "application/octet-stream", "text/plain")
                        )
                    },
                    onExportJson = {
                        exportLauncher.launch("estante-backup-${LocalDate.now()}.json")
                    }
                )
            }

            // Sobre & Atualizações
            item {
                AboutAndUpdatesCard()
            }

            item { Spacer(modifier = Modifier.height(16.dp)) }
        }
    }

    if (showRestoreDriveConfirm) {
        AlertDialog(
            onDismissRequest = { showRestoreDriveConfirm = false },
            title = { Text("Restaurar do Google Drive?") },
            text = {
                Text("Isso substituirá os livros e notas atuais pelos dados do último backup salvo na sua conta do Google Drive.")
            },
            confirmButton = {
                Button(
                    onClick = {
                        showRestoreDriveConfirm = false
                        startDriveAction(PendingDriveAction.RESTORE)
                    }
                ) {
                    Text("Restaurar")
                }
            },
            dismissButton = {
                TextButton(onClick = { showRestoreDriveConfirm = false }) {
                    Text("Cancelar")
                }
            }
        )
    }
}
