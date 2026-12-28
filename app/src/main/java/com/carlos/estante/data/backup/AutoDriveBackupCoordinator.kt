package com.carlos.estante.data.backup

import android.accounts.Account
import android.content.Context
import com.carlos.estante.data.local.CharacterSyncStamp
import com.carlos.estante.data.local.RelationSyncStamp
import com.carlos.estante.data.repository.BookRepository
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

private data class LocalSyncSnapshot(
    val books: List<Pair<Long, Long>>,
    val history: List<Pair<Long, Long>>,
    val goal: Int,
    val characters: List<CharacterSyncStamp>,
    val relations: List<RelationSyncStamp>
)

/**
 * Watches library, reading history, goal, and character map (characters + relations) changes
 * when automatic Drive backup is enabled.
 * Coalesces rapid edits with a 5-second debounce and syncs silently when authorized.
 */
class AutoDriveBackupCoordinator(
    private val context: Context,
    private val repository: BookRepository,
    private val driveBackupClient: GoogleDriveBackupClient
) {
    @Volatile
    private var isApplyingRemotePull = false

    @OptIn(ExperimentalCoroutinesApi::class)
    suspend fun observeAndSync() {
        repository.autoDriveBackupEnabled
            .distinctUntilChanged()
            .flatMapLatest { enabled ->
                if (!enabled) {
                    emptyFlow()
                } else {
                    // Pull & merge latest remote changes (e.g., from Desktop app) on startup
                    pullLatestFromDriveSilently()

                    combine(
                        repository.observeAllBooks(),
                        repository.observeRecentHistory(),
                        repository.annualReadingGoal,
                        repository.observeAllCharacterSyncStamps(),
                        repository.observeAllRelationSyncStamps()
                    ) { books, history, goal, characterStamps, relationStamps ->
                        LocalSyncSnapshot(
                            books = books.map { it.id to it.updatedAt },
                            history = history.map { it.id to it.recordedAt },
                            goal = goal,
                            characters = characterStamps,
                            relations = relationStamps
                        )
                    }
                        .distinctUntilChanged()
                        .drop(1) // Skip initial snapshot when enabled/started
                        .filter { !isApplyingRemotePull }
                }
            }
            .collectLatest {
                delay(DEBOUNCE_MILLIS)
                val token = fetchSilentAccessToken() ?: return@collectLatest
                // Abort safely if Drive check/download fails (never risk overwriting remote backup)
                val remoteResult = driveBackupClient.downloadBackupIfExists(token).getOrNull()
                    ?: return@collectLatest
                isApplyingRemotePull = true
                val prepared = try {
                    repository.prepareRemoteSync(remoteResult.content).getOrNull()
                } finally {
                    delay(300L) // Let Room flows settle from remote merge writes
                    isApplyingRemotePull = false
                } ?: return@collectLatest

                if (prepared.needsRemoteUpload) {
                    driveBackupClient.uploadBackup(
                        accessToken = token,
                        backupJson = prepared.backupJson,
                        knownFileId = remoteResult.fileId
                    ).onSuccess {
                        repository.setLastDriveBackupAt(System.currentTimeMillis())
                    }
                }
            }
    }

    private suspend fun pullLatestFromDriveSilently() {
        val token = fetchSilentAccessToken() ?: return
        if (repository.getDriveAccountEmail().isNullOrBlank()) {
            driveBackupClient.fetchAccountEmail(token)?.takeIf { it.isNotBlank() }?.let { email ->
                repository.setDriveAccountEmail(email)
            }
        }
        val remoteResult = driveBackupClient.downloadBackupIfExists(token).getOrNull() ?: return
        val remoteContent = remoteResult.content ?: return
        isApplyingRemotePull = true
        val prepared = try {
            repository.prepareRemoteSync(remoteContent).getOrNull()
        } finally {
            delay(300L)
            isApplyingRemotePull = false
        } ?: return

        // Only push back to Drive if local actually had pending deletions/changes not yet on Drive
        if (prepared.needsRemoteUpload) {
            driveBackupClient.uploadBackup(
                accessToken = token,
                backupJson = prepared.backupJson,
                knownFileId = remoteResult.fileId
            ).onSuccess {
                repository.setLastDriveBackupAt(System.currentTimeMillis())
            }
        }
    }

    private suspend fun fetchSilentAccessToken(): String? {
        val savedEmail = repository.getDriveAccountEmail()
        return suspendCancellableCoroutine { cont ->
            val builder = AuthorizationRequest.builder()
                .setRequestedScopes(listOf(Scope(GoogleDriveBackupClient.DRIVE_APPDATA_SCOPE)))
            if (!savedEmail.isNullOrBlank()) {
                builder.setAccount(Account(savedEmail, "com.google"))
            }

            Identity.getAuthorizationClient(context)
                .authorize(builder.build())
                .addOnSuccessListener { result ->
                    if (cont.isActive) {
                        if (!result.hasResolution() && !result.accessToken.isNullOrBlank()) {
                            cont.resume(result.accessToken)
                        } else {
                            cont.resume(null)
                        }
                    }
                }
                .addOnFailureListener {
                    if (cont.isActive) cont.resume(null)
                }
                .addOnCanceledListener {
                    if (cont.isActive) cont.resume(null)
                }
        }
    }

    companion object {
        private const val DEBOUNCE_MILLIS = 5_000L
    }
}
