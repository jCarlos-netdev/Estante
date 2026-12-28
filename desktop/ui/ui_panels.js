(() => {
  "use strict";

  const Studio = window.EstanteStudio;
  const {
    DEFAULT_ROLES,
    RELATION_TYPES,
    CUSTOM_PALETTE,
    state,
    els,
    relTypeInfo,
    charColor,
    charRoleLabel,
    getBookCustomGroups,
    escapeHtml,
  } = Studio;

  const {
    stage,
    sidebarList,
    charCountEl,
    relCountEl,
    connectBanner,
    connectFromName,
    inspectorEmpty,
    charInspector,
    relInspector,
    edCharName,
    edCharAlias,
    edCharDesc,
    defaultRoleChips,
    customGroupChips,
    newGroupBox,
    newGroupNameInput,
    newGroupPalette,
    charRelationsList,
    edRelFrom,
    edRelTo,
    edRelLabel,
    edRelDirected,
    relTypeChips,
    btnSwapRelDir,
  } = els;

  function renderSidebar() {
    charCountEl.textContent = String(state.characters.length);
    relCountEl.textContent = String(state.relations.length);
    document.getElementById("tabChars").classList.toggle("active", state.sidebarTab === "chars");
    document.getElementById("tabRels").classList.toggle("active", state.sidebarTab === "rels");

    const q = state.searchQuery.trim().toLowerCase();
    sidebarList.innerHTML = "";

    if (state.sidebarTab === "chars") {
      const list = state.characters
        .filter((c) => {
          if (!q) return true;
          return (
            c.name.toLowerCase().includes(q) ||
            (c.alias || "").toLowerCase().includes(q) ||
            (c.description || "").toLowerCase().includes(q) ||
            charRoleLabel(c).toLowerCase().includes(q)
          );
        })
        .sort((a, b) => a.name.localeCompare(b.name));

      if (list.length === 0) {
        sidebarList.innerHTML = `<p class="muted" style="padding:12px;font-size:12px">Nenhum personagem encontrado.</p>`;
        return;
      }

      for (const ch of list) {
        const el = document.createElement("div");
        el.className = "list-item" + (state.selectedCharId === ch.id ? " selected" : "");
        const col = charColor(ch);
        el.innerHTML = `
          <div class="list-item-top">
            <span class="list-item-name">
              <span class="dot" style="background:${col}"></span>
              <span>${escapeHtml(ch.name)}</span>
            </span>
            <span class="role-pill" style="background:${col}28;color:${col}">${escapeHtml(charRoleLabel(ch))}</span>
          </div>
          ${ch.alias ? `<div class="list-item-sub">${escapeHtml(ch.alias)}</div>` : ""}
        `;
        el.addEventListener("click", () => {
          state.selectedCharId = ch.id;
          state.selectedRelId = null;
          // Gently center on node
          state.panX = -ch.posX * state.scale;
          state.panY = -ch.posY * state.scale;
          Studio.renderAll();
        });
        sidebarList.appendChild(el);
      }
    } else {
      const byId = new Map(state.characters.map((c) => [c.id, c]));
      const list = state.relations.filter((r) => {
        if (!q) return true;
        const a = byId.get(r.fromId)?.name || "";
        const b = byId.get(r.toId)?.name || "";
        return (
          r.label.toLowerCase().includes(q) ||
          a.toLowerCase().includes(q) ||
          b.toLowerCase().includes(q)
        );
      });

      if (list.length === 0) {
        sidebarList.innerHTML = `<p class="muted" style="padding:12px;font-size:12px">Nenhuma relação encontrada.</p>`;
        return;
      }

      for (const rel of list) {
        const a = byId.get(rel.fromId);
        const b = byId.get(rel.toId);
        if (!a || !b) continue;
        const col = relTypeInfo(rel.relationType).color;
        const arrow = rel.isDirected ? "→" : "—";
        const el = document.createElement("div");
        el.className = "list-item" + (state.selectedRelId === rel.id ? " selected" : "");
        el.innerHTML = `
          <div class="list-item-top">
            <span class="list-item-name">
              <span class="dot" style="background:${col}"></span>
              <span>${escapeHtml(rel.label)}</span>
            </span>
          </div>
          <div class="list-item-sub">${escapeHtml(a.name)} ${arrow} ${escapeHtml(b.name)}</div>
        `;
        el.addEventListener("click", () => {
          state.selectedRelId = rel.id;
          state.selectedCharId = null;
          Studio.renderAll();
        });
        sidebarList.appendChild(el);
      }
    }
  }

  function renderSwatches() {
    newGroupPalette.innerHTML = "";
    for (const hex of CUSTOM_PALETTE) {
      const s = document.createElement("div");
      s.className = "swatch" + (state.newGroupColor === hex ? " selected" : "");
      s.style.background = hex;
      s.addEventListener("click", () => {
        state.newGroupColor = hex;
        renderSwatches();
      });
      newGroupPalette.appendChild(s);
    }
  }

  function renderInspector() {
    const ch = state.characters.find((c) => c.id === state.selectedCharId);
    const rel = state.relations.find((r) => r.id === state.selectedRelId);

    inspectorEmpty.classList.toggle("hidden", Boolean(ch || rel));
    charInspector.classList.toggle("hidden", !ch);
    relInspector.classList.toggle("hidden", !rel);

    if (ch) {
      if (document.activeElement !== edCharName) edCharName.value = ch.name;
      if (document.activeElement !== edCharAlias) edCharAlias.value = ch.alias || "";
      if (document.activeElement !== edCharDesc) edCharDesc.value = ch.description || "";

      // Default role chips
      defaultRoleChips.innerHTML = "";
      for (const role of DEFAULT_ROLES) {
        const isSel = !ch.customGroup && ch.role === role.key;
        const btn = document.createElement("button");
        btn.className = "chip" + (isSel ? " selected" : "");
        if (isSel) {
          btn.style.background = role.color + "33";
          btn.style.borderColor = role.color;
        }
        btn.innerHTML = `<span class="dot" style="background:${role.color}"></span>${role.label}`;
        btn.addEventListener("click", () => {
          ch.role = role.key;
          ch.customGroup = null;
          ch.customColorHex = null;
          ch.updatedAt = Date.now();
          Studio.persistLocal();
          Studio.renderAll();
        });
        defaultRoleChips.appendChild(btn);
      }

      // Custom groups for this book
      customGroupChips.innerHTML = "";
      for (const grp of getBookCustomGroups()) {
        const isSel = ch.customGroup && ch.customGroup.toLowerCase() === grp.name.toLowerCase();
        const btn = document.createElement("button");
        btn.className = "chip" + (isSel ? " selected" : "");
        if (isSel) {
          btn.style.background = grp.color + "33";
          btn.style.borderColor = grp.color;
        }
        btn.innerHTML = `<span class="dot" style="background:${grp.color}"></span>${escapeHtml(grp.name)}`;
        btn.addEventListener("click", () => {
          ch.customGroup = grp.name;
          ch.customColorHex = grp.color;
          ch.updatedAt = Date.now();
          Studio.persistLocal();
          Studio.renderAll();
        });
        customGroupChips.appendChild(btn);
      }

      const addGrpBtn = document.createElement("button");
      addGrpBtn.className = "chip chip-add";
      addGrpBtn.textContent = "+ Novo grupo";
      addGrpBtn.addEventListener("click", () => {
        newGroupBox.classList.toggle("hidden");
        if (!newGroupBox.classList.contains("hidden")) {
          renderSwatches();
          newGroupNameInput.focus();
        }
      });
      customGroupChips.appendChild(addGrpBtn);

      // Character's relations
      const byId = new Map(state.characters.map((c) => [c.id, c]));
      const myRels = state.relations.filter((r) => r.fromId === ch.id || r.toId === ch.id);
      charRelationsList.innerHTML = "";
      if (myRels.length === 0) {
        charRelationsList.innerHTML = `<span class="muted" style="font-size:11.5px">Sem conexões ainda.</span>`;
      } else {
        for (const r of myRels) {
          const isFrom = r.fromId === ch.id;
          const other = byId.get(isFrom ? r.toId : r.fromId);
          if (!other) continue;
          const arrow = !r.isDirected ? "—" : (isFrom ? "→" : "←");
          const col = relTypeInfo(r.relationType).color;
          const pill = document.createElement("div");
          pill.className = "mini-rel-pill";
          pill.style.borderColor = col + "88";
          pill.innerHTML = `<span><strong style="color:${col}">${arrow}</strong> ${escapeHtml(r.label)} · ${escapeHtml(other.name)}</span>`;
          pill.addEventListener("click", () => {
            state.selectedRelId = r.id;
            state.selectedCharId = null;
            Studio.renderAll();
          });
          charRelationsList.appendChild(pill);
        }
      }
    }

    if (rel) {
      edRelFrom.innerHTML = "";
      edRelTo.innerHTML = "";
      for (const c of state.characters) {
        const o1 = new Option(c.name, String(c.id), false, c.id === rel.fromId);
        const o2 = new Option(c.name, String(c.id), false, c.id === rel.toId);
        edRelFrom.add(o1);
        edRelTo.add(o2);
      }
      if (document.activeElement !== edRelLabel) edRelLabel.value = rel.label;
      edRelDirected.checked = Boolean(rel.isDirected);
      const col = relTypeInfo(rel.relationType).color;
      if (btnSwapRelDir) {
        btnSwapRelDir.style.color = col;
        btnSwapRelDir.style.borderColor = col + "88";
      }

      relTypeChips.innerHTML = "";
      for (const rt of RELATION_TYPES) {
        const isSel = rel.relationType === rt.key;
        const btn = document.createElement("button");
        btn.className = "chip" + (isSel ? " selected" : "");
        if (isSel) {
          btn.style.background = rt.color + "33";
          btn.style.borderColor = rt.color;
        }
        btn.innerHTML = `<span class="dot" style="background:${rt.color}"></span>${rt.label}`;
        btn.addEventListener("click", () => {
          rel.relationType = rt.key;
          Studio.persistLocal();
          Studio.renderAll();
        });
        relTypeChips.appendChild(btn);
      }
    }
  }

  function renderConnectBanner() {
    const src = state.characters.find((c) => c.id === state.connectFromId);
    connectBanner.classList.toggle("hidden", !src);
    stage.classList.toggle("connect-mode", Boolean(src));
    if (src) connectFromName.textContent = src.name;
  }

  Object.assign(Studio, {
    renderSidebar,
    renderSwatches,
    renderInspector,
    renderConnectBanner,
  });
})();
