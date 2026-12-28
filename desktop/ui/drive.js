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
    bookPickerWrap,
    bookPickerBtn,
    bookPickerBadge,
    bookPickerLabel,
    bookPickerCount,
    bookPickerMenu,
    bookPickerSearchWrap,
    bookPickerSearch,
    bookPickerList,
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
  let bookPickerOpen = false;
  let bookPickerQuery = "";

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

  function formatSeriesSubtitle(b) {
    if (!b || !b.seriesName || !String(b.seriesName).trim()) return "";
    const name = String(b.seriesName).trim();
    if (b.seriesOrder && b.seriesOrder > 0) {
      return `${name} #${Number.isInteger(b.seriesOrder) ? b.seriesOrder : b.seriesOrder}`;
    }
    return name;
  }

  function formatBookOptionLabel(b) {
    const count = (b.characters || []).length;
    const series = formatSeriesSubtitle(b);
    const seriesPart = series ? ` · ${series}` : "";
    return count > 0 ? `${b.title}${seriesPart} (${count})` : `${b.title}${seriesPart}`;
  }

  function setBookPickerOpen(open) {
    bookPickerOpen = Boolean(open);
    if (!bookPickerWrap || !bookPickerMenu || !bookPickerBtn) return;
    bookPickerWrap.classList.toggle("open", bookPickerOpen);
    bookPickerMenu.classList.toggle("hidden", !bookPickerOpen);
    bookPickerBtn.setAttribute("aria-expanded", bookPickerOpen ? "true" : "false");
    if (bookPickerOpen) {
      bookPickerQuery = "";
      if (bookPickerSearch) {
        bookPickerSearch.value = "";
        if (bookPickerSearchWrap && !bookPickerSearchWrap.classList.contains("hidden")) {
          bookPickerSearch.focus();
        }
      }
      renderBookPickerMenu();
    }
  }

  function selectBookValue(rawVal) {
    clearDriveSyncTimer();
    const val = String(rawVal || "");
    if (val.startsWith("local:")) {
      saveActiveLocalBookEdits();
      const localKey = val.slice("local:".length);
      const chosen = state.localBackupBooks.find((b) => b.key === localKey);
      if (chosen) loadLocalBackupBookIntoCanvas(chosen, false);
      return;
    }
    saveActiveLocalBookEdits();
    state.hasExplicitLocalFile = false;
    const driveKey = val.startsWith("drive:") ? val.slice("drive:".length) : val;
    const chosen = state.driveBooks.find((b) => b.key === driveKey);
    if (chosen) loadDriveBookIntoCanvas(chosen, false);
  }

  function renderBookPickerMenu() {
    if (!bookPickerList) return;
    const hasDriveBooks = state.driveConnected && state.driveBooks.length > 0;
    const hasLocalBackup = state.localBackupBooks.length > 0;
    const showingLocal = hasLocalBackup && !state.activeDriveBookKey;
    const totalBooks = (showingLocal ? state.localBackupBooks.length : 0) + (hasDriveBooks ? state.driveBooks.length : 0);

    if (bookPickerSearchWrap) {
      bookPickerSearchWrap.classList.toggle("hidden", totalBooks <= 6);
    }

    const q = bookPickerQuery.trim().toLowerCase();
    const matches = (b) => {
      if (!q) return true;
      const hay = `${b.title || ""} ${b.seriesName || ""}`.toLowerCase();
      return hay.includes(q);
    };

    bookPickerList.innerHTML = "";

    const appendSection = (heading, books, prefix, activeKey) => {
      const filtered = books.filter(matches);
      if (filtered.length === 0) return 0;
      if (heading) {
        const lbl = document.createElement("div");
        lbl.className = "book-picker-group-label";
        lbl.textContent = heading;
        bookPickerList.appendChild(lbl);
      }
      for (const b of filtered) {
        const isActive = b.key === activeKey;
        const count = (b.characters || []).length;
        const series = formatSeriesSubtitle(b);
        const item = document.createElement("button");
        item.type = "button";
        item.className = `book-picker-item${isActive ? " active" : ""}`;
        item.setAttribute("role", "option");
        item.setAttribute("aria-selected", isActive ? "true" : "false");

        const main = document.createElement("span");
        main.className = "book-picker-item-main";
        const titleEl = document.createElement("span");
        titleEl.className = "book-picker-item-title";
        titleEl.textContent = b.title || "Livro sem título";
        main.appendChild(titleEl);
        if (series) {
          const subEl = document.createElement("span");
          subEl.className = "book-picker-item-sub";
          subEl.textContent = series;
          main.appendChild(subEl);
        }
        item.appendChild(main);

        const pill = document.createElement("span");
        pill.className = `book-picker-item-pill${count > 0 ? " has-chars" : ""}`;
        pill.textContent = count > 0 ? `${count}` : "0";
        pill.title = count === 1 ? "1 personagem" : `${count} personagens`;
        item.appendChild(pill);

        item.addEventListener("click", () => {
          setBookPickerOpen(false);
          selectBookValue(`${prefix}:${b.key}`);
        });
        bookPickerList.appendChild(item);
      }
      return filtered.length;
    };

    let rendered = 0;
    if (showingLocal && hasDriveBooks) {
      rendered += appendSection("Backup local importado", state.localBackupBooks, "local", state.activeLocalBookKey);
      rendered += appendSection("Google Drive", state.driveBooks, "drive", null);
    } else if (showingLocal) {
      rendered += appendSection(null, state.localBackupBooks, "local", state.activeLocalBookKey);
    } else if (hasDriveBooks) {
      rendered += appendSection(null, state.driveBooks, "drive", state.activeDriveBookKey);
    }

    if (rendered === 0) {
      const empty = document.createElement("div");
      empty.className = "book-picker-empty";
      empty.textContent = "Nenhuma obra encontrada.";
      bookPickerList.appendChild(empty);
    }
  }

  function saveActiveLocalBookEdits() {
    if (!state.activeLocalBookKey || state.localBackupBooks.length === 0) return;
    const current = state.localBackupBooks.find((b) => b.key === state.activeLocalBookKey);
    if (!current || !Studio.buildAndroidExchangePayload) return;
    const payload = Studio.buildAndroidExchangePayload();
    if (payload.bookTitle) current.title = payload.bookTitle;
    current.characters = payload.characters;
    current.relations = payload.relations;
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

    // Book picker in top bar (custom editorial dropdown + synced hidden select)
    const hasDriveBooks = state.driveConnected && state.driveBooks.length > 0;
    const hasLocalBackup = state.localBackupBooks.length > 0;
    const showingLocal = hasLocalBackup && !state.activeDriveBookKey;

    if (showingLocal || hasDriveBooks) {
      if (bookPickerWrap) bookPickerWrap.classList.remove("hidden");
      driveBookSelect.classList.remove("hidden");
      bookTitleInput.classList.add("hidden");
      driveBookSelect.innerHTML = "";
      driveBookSelect.title = showingLocal
        ? `Escolher livro do backup importado (${state.localBackupFileName || "JSON"})`
        : "Escolher livro sincronizado do Google Drive";

      if (showingLocal && hasDriveBooks && typeof document.createElement === "function") {
        const localGroup = document.createElement("optgroup");
        localGroup.label = "Backup local importado";
        for (const b of state.localBackupBooks) {
          const opt = new Option(formatBookOptionLabel(b), `local:${b.key}`, false, b.key === state.activeLocalBookKey);
          localGroup.appendChild(opt);
        }
        const driveGroup = document.createElement("optgroup");
        driveGroup.label = "Google Drive";
        for (const b of state.driveBooks) {
          const opt = new Option(formatBookOptionLabel(b), `drive:${b.key}`, false, false);
          driveGroup.appendChild(opt);
        }
        driveBookSelect.appendChild(localGroup);
        driveBookSelect.appendChild(driveGroup);
      } else if (showingLocal) {
        for (const b of state.localBackupBooks) {
          const opt = new Option(formatBookOptionLabel(b), `local:${b.key}`, false, b.key === state.activeLocalBookKey);
          driveBookSelect.add(opt);
        }
      } else {
        for (const b of state.driveBooks) {
          const opt = new Option(formatBookOptionLabel(b), `drive:${b.key}`, false, b.key === state.activeDriveBookKey);
          driveBookSelect.add(opt);
        }
      }

      const activeBook = showingLocal
        ? (state.localBackupBooks.find((b) => b.key === state.activeLocalBookKey) || state.localBackupBooks[0])
        : (state.driveBooks.find((b) => b.key === state.activeDriveBookKey) || state.driveBooks[0]);

      if (bookPickerBadge) {
        bookPickerBadge.textContent = showingLocal ? "Backup" : "Drive";
        bookPickerBadge.classList.toggle("drive", !showingLocal);
      }
      if (bookPickerLabel) {
        bookPickerLabel.textContent = (activeBook && activeBook.title) || state.bookTitle || "Selecionar obra";
      }
      if (bookPickerCount) {
        const cnt = activeBook ? (activeBook.characters || []).length : state.characters.length;
        bookPickerCount.textContent = cnt > 0 ? `(${cnt})` : "";
      }
      if (bookPickerBtn) {
        bookPickerBtn.title = driveBookSelect.title;
      }
      if (bookPickerOpen) {
        renderBookPickerMenu();
      }
    } else {
      setBookPickerOpen(false);
      if (bookPickerWrap) bookPickerWrap.classList.add("hidden");
      driveBookSelect.classList.add("hidden");
      bookTitleInput.classList.remove("hidden");
    }
  }

  function loadLocalBackupBookIntoCanvas(bookObj, silent = false) {
    if (!bookObj) return;
    state.suppressAutoSync = true;
    state.activeDriveBookKey = null;
    state.activeLocalBookKey = bookObj.key;
    Studio.loadCharacterMapPayload(
      {
        bookTitle: bookObj.title,
        characters: bookObj.characters || [],
        relations: bookObj.relations || [],
      },
      {
        sourceName: bookObj.title,
        preserveLocalBackup: true,
        silent: true,
      }
    );
    state.suppressAutoSync = false;
    Studio.persistLocal(false);
    renderDriveUi();
    if (!silent) {
      showToast(`Livro carregado do backup: ${bookObj.title} (${state.characters.length} personagens).`);
    }
  }

  function loadDriveBookIntoCanvas(bookObj, silent = false) {
    if (!bookObj) return;
    state.suppressAutoSync = true;
    state.localBackupBooks = [];
    state.activeLocalBookKey = null;
    state.localBackupFileName = null;
    state.activeDriveBookKey = bookObj.key;
    Studio.loadCharacterMapPayload(
      {
        bookTitle: bookObj.title,
        characters: bookObj.characters || [],
        relations: bookObj.relations || [],
      },
      {
        sourceName: bookObj.title,
        preserveDriveKey: bookObj.key,
        silent: true,
      }
    );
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
      selectBookValue(driveBookSelect.value);
    });

    if (bookPickerBtn) {
      bookPickerBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        setBookPickerOpen(!bookPickerOpen);
      });
    }

    if (bookPickerSearch) {
      bookPickerSearch.addEventListener("input", () => {
        bookPickerQuery = bookPickerSearch.value;
        renderBookPickerMenu();
      });
      bookPickerSearch.addEventListener("click", (e) => e.stopPropagation());
    }

    if (typeof document.addEventListener === "function") {
      document.addEventListener("click", (e) => {
        if (!bookPickerOpen || !bookPickerWrap) return;
        if (typeof bookPickerWrap.contains === "function" && bookPickerWrap.contains(e.target)) return;
        setBookPickerOpen(false);
      });
    }

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && bookPickerOpen) {
        setBookPickerOpen(false);
      }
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
    saveActiveLocalBookEdits,
    renderDriveUi,
    loadLocalBackupBookIntoCanvas,
    loadDriveBookIntoCanvas,
    handleDriveResponse,
    driveFetchStatus,
    driveFetchBooks,
    driveSyncCurrentBook,
    scheduleDriveAutoSync,
    bindDriveEvents,
  });
})();
