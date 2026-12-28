(() => {
  "use strict";

  const Studio = window.EstanteStudio;
  const {
    state,
    els,
    showToast,
    hasGtkBridge,
    hasPyWebViewBridge,
    isLocalHttpMode,
    postGtk,
  } = Studio;

  const {
    bookTitleInput,
    btnDrive,
    driveBtnLabel,
    driveBookSelect,
    driveModalBackdrop,
    driveDisconnectedView,
    driveConnectedView,
    secretStatusText,
    driveEmailLabel,
    driveLastSyncLabel,
    chkDriveAutoSync,
    browserSecretInput,
  } = els;

  let driveSyncTimer = null;

  function clearDriveSyncTimer() {
    clearTimeout(driveSyncTimer);
  }

  function applyDriveStatus(st) {
    if (!st) return;
    state.driveHasSecret = Boolean(st.hasClientSecret);
    state.driveConnected = Boolean(st.connected);
    state.driveEmail = st.email || null;
    if (st.lastSyncAt) state.driveLastSyncAt = st.lastSyncAt;
    renderDriveUi();
  }

  function renderDriveUi() {
    btnDrive.classList.toggle("connected", state.driveConnected);
    btnDrive.classList.toggle("syncing", state.driveSyncing);
    if (state.driveSyncing) {
      driveBtnLabel.textContent = "Sincronizando...";
    } else if (state.driveConnected) {
      driveBtnLabel.textContent = "Drive · Ativo";
    } else {
      driveBtnLabel.textContent = "Google Drive";
    }

    driveDisconnectedView.classList.toggle("hidden", state.driveConnected);
    driveConnectedView.classList.toggle("hidden", !state.driveConnected);

    if (state.driveHasSecret) {
      secretStatusText.innerHTML = `<strong style="color:var(--teal)">✓ client_secret.json configurado!</strong> Você já pode entrar com sua conta Google.`;
    } else {
      secretStatusText.innerHTML = `Selecione o <code>client_secret.json</code> (Desktop app) do mesmo projeto Google Cloud do Estante Android.`;
    }

    if (state.driveConnected) {
      driveEmailLabel.textContent = state.driveEmail || "Google Drive conectado";
      if (state.driveLastSyncAt) {
        const dt = new Date(state.driveLastSyncAt);
        driveLastSyncLabel.textContent = `Última sincronização: ${dt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
      } else {
        driveLastSyncLabel.textContent = "Conectado · pronto para sincronizar";
      }
    }

    // Book picker dropdown in top bar
    if (state.driveConnected && state.driveBooks.length > 0) {
      driveBookSelect.classList.remove("hidden");
      bookTitleInput.classList.add("hidden");
      driveBookSelect.innerHTML = "";
      for (const b of state.driveBooks) {
        const count = (b.characters || []).length;
        const label = count > 0 ? `${b.title} (${count})` : b.title;
        const opt = new Option(label, b.key, false, b.key === state.activeDriveBookKey);
        driveBookSelect.add(opt);
      }
    } else {
      driveBookSelect.classList.add("hidden");
      bookTitleInput.classList.remove("hidden");
    }
  }

  function loadDriveBookIntoCanvas(bookObj, silent = false) {
    if (!bookObj) return;
    state.suppressAutoSync = true;
    state.activeDriveBookKey = bookObj.key;
    const fakeJson = JSON.stringify({
      bookTitle: bookObj.title,
      characters: bookObj.characters || [],
      relations: bookObj.relations || [],
    });
    Studio.importAndroidJson(fakeJson, bookObj.title);
    state.activeDriveBookKey = bookObj.key;
    state.suppressAutoSync = false;
    Studio.persistLocal(false);
    renderDriveUi();
    if (!silent) {
      showToast(`Livro carregado do Drive: ${bookObj.title}`);
    }
  }

  function handleDriveResponse(kind, res) {
    state.driveSyncing = false;
    if (kind === "status") {
      applyDriveStatus(res);
      if (state.driveConnected && state.driveBooks.length === 0) {
        driveFetchBooks(true);
      }
      return;
    }
    if (res && res.status) applyDriveStatus(res.status);

    if (kind === "pick_secret") {
      if (res && !res.cancelled) showToast(res.message, !res.ok);
    } else if (kind === "sign_in") {
      showToast(res.message || (res.ok ? "Conectado!" : "Falha no login"), !res.ok);
      if (res.ok) {
        driveFetchBooks(false);
      }
    } else if (kind === "sign_out") {
      state.driveBooks = [];
      state.activeDriveBookKey = null;
      renderDriveUi();
      showToast("Desconectado do Google Drive.");
    } else if (kind === "fetch_books") {
      if (!res.ok) {
        showToast(res.message || "Erro ao buscar livros do Drive.", true);
        return;
      }
      state.driveBooks = (res.books || []).sort((a, b) => {
        const ca = (a.characters || []).length;
        const cb = (b.characters || []).length;
        if ((ca > 0) !== (cb > 0)) return cb - ca;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });
      renderDriveUi();
      if (state.driveBooks.length === 0) {
        showToast(res.message || "Nenhum livro encontrado no backup do Drive.", true);
        return;
      }
      if (!state.hasExplicitLocalFile) {
        const match =
          state.driveBooks.find((b) => b.key === state.activeDriveBookKey) ||
          state.driveBooks.find((b) => b.title.toLowerCase() === state.bookTitle.trim().toLowerCase()) ||
          state.driveBooks[0];
        loadDriveBookIntoCanvas(match, true);
      }
      showToast(`Drive sincronizado: ${state.driveBooks.length} livros disponíveis.`);
    } else if (kind === "sync_book") {
      if (res.ok) {
        // Update local cache of the specific book that was synced (safe against fast book switches)
        const targetKey = res.syncedBookKey || state.activeDriveBookKey;
        const idx = state.driveBooks.findIndex((b) => b.key === targetKey);
        if (idx >= 0 && targetKey === state.activeDriveBookKey) {
          const payload = Studio.buildAndroidExchangePayload();
          state.driveBooks[idx].characters = payload.characters;
          state.driveBooks[idx].relations = payload.relations;
          renderDriveUi();
        }
        showToast(res.message || "Sincronizado com o Drive!");
      } else {
        showToast(res.message || "Erro ao sincronizar com Drive.", true);
      }
    }
  }

  async function driveFetchStatus() {
    if (hasGtkBridge()) {
      postGtk({ action: "drive_status" });
    } else if (hasPyWebViewBridge()) {
      try {
        handleDriveResponse("status", await window.pywebview.api.drive_status());
      } catch (_) {}
    } else if (isLocalHttpMode()) {
      try {
        const resp = await fetch("/api/drive/status");
        handleDriveResponse("status", await resp.json());
      } catch (_) {}
    }
  }

  async function driveFetchBooks(silent = false) {
    if (!state.driveConnected) return;
    state.driveSyncing = true;
    renderDriveUi();
    if (hasGtkBridge()) {
      postGtk({ action: "drive_fetch_books" });
    } else if (hasPyWebViewBridge()) {
      try {
        handleDriveResponse("fetch_books", await window.pywebview.api.drive_fetch_books());
      } catch (err) {
        state.driveSyncing = false;
        renderDriveUi();
        if (!silent) showToast("Erro ao consultar Google Drive.", true);
      }
    } else if (isLocalHttpMode()) {
      try {
        const resp = await fetch("/api/drive/books");
        handleDriveResponse("fetch_books", await resp.json());
      } catch (err) {
        state.driveSyncing = false;
        renderDriveUi();
        if (!silent) showToast("Erro ao consultar Drive local.", true);
      }
    }
  }

  async function driveSyncCurrentBook() {
    if (!state.driveConnected || !state.activeDriveBookKey) return;
    const bookKeyToSync = state.activeDriveBookKey;
    const payload = Studio.buildAndroidExchangePayload();
    state.driveSyncing = true;
    renderDriveUi();
    if (hasGtkBridge()) {
      postGtk({
        action: "drive_sync_book",
        bookKey: bookKeyToSync,
        bookTitle: payload.bookTitle,
        characters: payload.characters,
        relations: payload.relations,
      });
    } else if (hasPyWebViewBridge()) {
      try {
        const res = await window.pywebview.api.drive_sync_book(
          bookKeyToSync,
          payload.bookTitle,
          payload.characters,
          payload.relations
        );
        handleDriveResponse("sync_book", Object.assign({ syncedBookKey: bookKeyToSync }, res));
      } catch (err) {
        state.driveSyncing = false;
        renderDriveUi();
        showToast("Erro ao sincronizar com Google Drive.", true);
      }
    } else if (isLocalHttpMode()) {
      try {
        const resp = await fetch("/api/drive/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            bookKey: bookKeyToSync,
            bookTitle: payload.bookTitle,
            characters: payload.characters,
            relations: payload.relations,
          }),
        });
        handleDriveResponse("sync_book", await resp.json());
      } catch (_) {
        state.driveSyncing = false;
        renderDriveUi();
        showToast("Erro ao enviar alterações para o Drive.", true);
      }
    }
  }

  function scheduleDriveAutoSync() {
    if (!state.driveConnected || !state.driveAutoSync || !state.activeDriveBookKey) return;
    clearTimeout(driveSyncTimer);
    driveSyncTimer = setTimeout(() => {
      driveSyncCurrentBook();
    }, 3000);
  }

  function bindDriveEvents() {
    btnDrive.addEventListener("click", () => {
      renderDriveUi();
      driveModalBackdrop.classList.remove("hidden");
    });
    document.getElementById("btnCloseDriveModal").addEventListener("click", () => {
      driveModalBackdrop.classList.add("hidden");
    });
    driveModalBackdrop.addEventListener("click", (e) => {
      if (e.target === driveModalBackdrop) driveModalBackdrop.classList.add("hidden");
    });

    driveBookSelect.addEventListener("change", () => {
      clearDriveSyncTimer();
      state.hasExplicitLocalFile = false;
      const chosen = state.driveBooks.find((b) => b.key === driveBookSelect.value);
      if (chosen) loadDriveBookIntoCanvas(chosen, false);
    });

    document.getElementById("btnPickSecret").addEventListener("click", async () => {
      if (hasGtkBridge()) {
        postGtk({ action: "drive_pick_secret" });
      } else if (hasPyWebViewBridge()) {
        handleDriveResponse("pick_secret", await window.pywebview.api.drive_pick_secret());
      } else if (isLocalHttpMode()) {
        browserSecretInput.value = "";
        browserSecretInput.click();
      } else {
        showToast("Execute pelo app desktop para conectar ao Google Drive.", true);
      }
    });

    browserSecretInput.addEventListener("change", async () => {
      const file = browserSecretInput.files && browserSecretInput.files[0];
      if (!file) return;
      const text = await file.text();
      const resp = await fetch("/api/drive/secret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: text }),
      });
      handleDriveResponse("pick_secret", await resp.json());
    });

    document.getElementById("btnDriveSignIn").addEventListener("click", async () => {
      state.driveSyncing = true;
      renderDriveUi();
      showToast("Abrindo navegador para login no Google...");
      if (hasGtkBridge()) {
        postGtk({ action: "drive_sign_in" });
      } else if (hasPyWebViewBridge()) {
        try {
          handleDriveResponse("sign_in", await window.pywebview.api.drive_sign_in());
        } catch (_) {
          state.driveSyncing = false;
          renderDriveUi();
          showToast("Falha ao conectar com o Google Drive.", true);
        }
      } else if (isLocalHttpMode()) {
        try {
          const resp = await fetch("/api/drive/signin", { method: "POST" });
          handleDriveResponse("sign_in", await resp.json());
        } catch (_) {
          state.driveSyncing = false;
          renderDriveUi();
          showToast("Falha ao conectar com o Google Drive.", true);
        }
      }
    });

    document.getElementById("btnDriveSignOut").addEventListener("click", async () => {
      if (hasGtkBridge()) {
        postGtk({ action: "drive_sign_out" });
      } else if (hasPyWebViewBridge()) {
        handleDriveResponse("sign_out", await window.pywebview.api.drive_sign_out());
      } else if (isLocalHttpMode()) {
        const resp = await fetch("/api/drive/signout", { method: "POST" });
        handleDriveResponse("sign_out", await resp.json());
      }
    });

    chkDriveAutoSync.addEventListener("change", () => {
      state.driveAutoSync = chkDriveAutoSync.checked;
      Studio.persistLocal(false);
    });

    document.getElementById("btnDrivePull").addEventListener("click", () => {
      driveFetchBooks(false);
    });

    document.getElementById("btnDrivePushNow").addEventListener("click", () => {
      if (!state.activeDriveBookKey) {
        showToast("Selecione um livro do Drive no topo primeiro.", true);
        return;
      }
      driveSyncCurrentBook();
    });
  }

  Object.assign(Studio, {
    clearDriveSyncTimer,
    applyDriveStatus,
    renderDriveUi,
    loadDriveBookIntoCanvas,
    handleDriveResponse,
    driveFetchStatus,
    driveFetchBooks,
    driveSyncCurrentBook,
    scheduleDriveAutoSync,
    bindDriveEvents,
  });
})();
