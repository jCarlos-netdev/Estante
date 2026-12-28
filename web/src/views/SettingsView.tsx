import { useRef, useState } from "preact/hooks";
import {
  AppColorPalette,
  AppSettings,
  AppThemeMode,
  LocalBook,
} from "../models/types";
import { getEnvGoogleClientId, resolveGoogleClientId } from "../data/googleDriveSync";
import {
  BackIcon,
  CheckIcon,
  CloudIcon,
  DownloadIcon,
  PaletteIcon,
  UploadIcon,
} from "../components/Icons";

interface SettingsViewProps {
  settings: AppSettings;
  books: LocalBook[];
  isStoragePersisted: boolean;
  driveConnected: boolean;
  driveSyncing: boolean;
  onBack: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onDriveSync: (mode: "push" | "pull", switchAccount?: boolean) => void;
  onDriveSignOut: () => void;
  onExportJson: () => void;
  onImportJson: (raw: string, mode: "merge" | "replace") => void;
  onExportCsv: () => void;
  onImportCsv: (raw: string) => void;
}

const PALETTES: {
  key: AppColorPalette;
  name: string;
  swatch: string;
  glyph: string;
}[] = [
  { key: "terracotta", name: "Terracota", swatch: "#DF9243", glyph: "✓" },
  { key: "emerald", name: "Esmeralda", swatch: "#2DD4A3", glyph: "✦" },
  { key: "amethyst", name: "Ametista", swatch: "#A78BFA", glyph: "◆" },
  { key: "eink", name: "E-Ink", swatch: "#E5E5E0", glyph: "◐" },
];

export function SettingsView({
  settings,
  books,
  isStoragePersisted,
  driveConnected,
  driveSyncing,
  onBack,
  onUpdateSettings,
  onDriveSync,
  onDriveSignOut,
  onExportJson,
  onImportJson,
  onExportCsv,
  onImportCsv,
}: SettingsViewProps) {
  const mergeJsonInputRef = useRef<HTMLInputElement>(null);
  const replaceJsonInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const envClientId = getEnvGoogleClientId();
  const effectiveClientId = resolveGoogleClientId(settings.googleClientId);
  const [clientIdDraft, setClientIdDraft] = useState(settings.googleClientId || "");
  const [showClientConfig, setShowClientConfig] = useState(false);

  const readFileText = async (file: File | undefined, cb: (text: string) => void) => {
    if (!file) return;
    const text = await file.text();
    cb(text);
  };

  const charMapCount = books.filter((b) => (b.characters || []).length > 0).length;

  return (
    <div class="subscreen-wrap">
      <header class="subscreen-topbar">
        <button type="button" class="icon-circle-btn" onClick={onBack} aria-label="Voltar">
          <BackIcon />
        </button>
        <h1 class="subscreen-title">Configurações</h1>
      </header>

      <div class="main-content">
        {/* Aparência e Temas (matching Android configuracoes.png) */}
        <section class="settings-card">
          <div class="card-title-row">
            <span class="card-title-icon">
              <PaletteIcon />
            </span>
            <h3>Aparência e Temas</h3>
          </div>

          <div class="segmented-row" role="group" aria-label="Modo de tema">
            {(
              [
                ["light", "Claro"],
                ["dark", "Escuro"],
                ["system", "Sistema"],
              ] as [AppThemeMode, string][]
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                class={settings.themeMode === mode ? "active" : ""}
                onClick={() => onUpdateSettings({ themeMode: mode })}
              >
                {label}
              </button>
            ))}
          </div>

          <div class="palette-section-head">
            <span class="settings-sub">Paleta de destaque</span>
            <span class="accent-tag">✦ Papel &amp; Kindle</span>
          </div>

          <div class="palette-row-4">
            {PALETTES.map((p) => {
              const active = settings.palette === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  class={`palette-tile${active ? " active" : ""}`}
                  onClick={() => onUpdateSettings({ palette: p.key })}
                >
                  <span
                    class="palette-circle"
                    style={{
                      background: p.swatch,
                      color: p.key === "eink" ? "#111111" : "#FFFFFF",
                    }}
                  >
                    {active ? <CheckIcon size={15} /> : p.glyph}
                  </span>
                  <span class="palette-tile-label">{p.name}</span>
                </button>
              );
            })}
          </div>
        </section>

        <h2 class="section-title" style={{ marginTop: "4px" }}>
          Backup e dados
        </h2>

        {/* Backup no Google Drive (matching configuracoes.png) */}
        <section class="settings-card">
          <div class="section-header">
            <div class="card-title-row">
              <span class="card-title-icon">
                <CloudIcon />
              </span>
              <h3>Backup no Google Drive</h3>
            </div>
            <label class="toggle-switch" title="Sincronização automática enquanto conectado">
              <input
                type="checkbox"
                checked={Boolean(settings.driveAutoSync)}
                onChange={(e) =>
                  onUpdateSettings({ driveAutoSync: (e.target as HTMLInputElement).checked })
                }
              />
              <span class="toggle-slider" />
            </label>
          </div>

          <div class="drive-status-box">
            <strong>
              {driveConnected
                ? settings.driveAccountEmail || "Conta Google conectada"
                : settings.driveAccountEmail
                  ? `${settings.driveAccountEmail} (reconectar)`
                  : "Conta não conectada"}
            </strong>
            <span class="settings-sub">
              {driveSyncing
                ? "Sincronizando com appDataFolder..."
                : settings.driveLastSyncAt
                  ? `Último sync: ${new Date(settings.driveLastSyncAt).toLocaleString("pt-BR")}`
                  : settings.driveAutoSync
                    ? "Automático quando conectado"
                    : "Manual"}
            </span>
          </div>

          {!effectiveClientId && !showClientConfig && (
            <p class="settings-sub">
              Para conectar ao mesmo Drive do Android/Desktop, informe seu{" "}
              <strong>Client ID Web</strong> do Google Cloud.
            </p>
          )}

          {(showClientConfig || !effectiveClientId) && (
            <div class="inline-edit-row">
              <input
                type="text"
                placeholder="xxxxx.apps.googleusercontent.com"
                value={clientIdDraft}
                onInput={(e) => setClientIdDraft((e.target as HTMLInputElement).value)}
              />
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                onClick={() => {
                  onUpdateSettings({ googleClientId: clientIdDraft.trim() });
                  setShowClientConfig(false);
                }}
              >
                Salvar ID
              </button>
            </div>
          )}

          <div class="action-stack">
            <button
              type="button"
              class="btn btn-primary"
              disabled={driveSyncing || !effectiveClientId}
              onClick={() => onDriveSync("push", false)}
            >
              <UploadIcon size={15} />
              <span>{driveSyncing ? "Sincronizando..." : "Salvar agora"}</span>
            </button>
            <button
              type="button"
              class="btn btn-secondary"
              disabled={driveSyncing || !effectiveClientId}
              onClick={() => onDriveSync("pull", false)}
            >
              <DownloadIcon size={15} />
              <span>Restaurar</span>
            </button>
          </div>

          <div class="detail-inline-end">
            {!envClientId && (
              <button
                type="button"
                class="text-action-btn"
                onClick={() => setShowClientConfig((v) => !v)}
              >
                {showClientConfig ? "Ocultar Client ID" : "Configurar Client ID"}
              </button>
            )}
            {effectiveClientId && (
              <button
                type="button"
                class="text-action-btn"
                disabled={driveSyncing}
                onClick={() => onDriveSync("pull", true)}
              >
                Trocar conta
              </button>
            )}
            {driveConnected && (
              <button type="button" class="text-action-btn" onClick={onDriveSignOut}>
                Desconectar
              </button>
            )}
          </div>
        </section>

        {/* Importar / Exportar CSV */}
        <section class="settings-card">
          <div>
            <h3>Importar / Exportar CSV</h3>
            <p class="settings-sub">Compatível com planilhas do Skoob e Goodreads.</p>
          </div>
          <div class="action-stack">
            <button
              type="button"
              class="btn btn-secondary"
              onClick={() => {
                if (csvInputRef.current) {
                  csvInputRef.current.value = "";
                  csvInputRef.current.click();
                }
              }}
            >
              <UploadIcon size={15} />
              <span>Importar</span>
            </button>
            <button type="button" class="btn btn-secondary" onClick={onExportCsv}>
              <DownloadIcon size={15} />
              <span>Exportar</span>
            </button>
          </div>
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv,text/plain"
            style={{ display: "none" }}
            onChange={(e) =>
              readFileText((e.target as HTMLInputElement).files?.[0], onImportCsv)
            }
          />
        </section>

        {/* Backup JSON */}
        <section class="settings-card">
          <div>
            <h3>Backup JSON</h3>
            <p class="settings-sub">
              Arquivo completo do acervo, notas e mapa de personagens ({books.length}{" "}
              {books.length === 1 ? "livro" : "livros"}
              {charMapCount > 0 ? `, ${charMapCount} mapas` : ""}).
            </p>
          </div>

          <div class="action-stack">
            <button type="button" class="btn btn-primary" onClick={onExportJson}>
              <DownloadIcon size={15} />
              <span>Exportar JSON</span>
            </button>
            <button
              type="button"
              class="btn btn-secondary"
              onClick={() => {
                if (mergeJsonInputRef.current) {
                  mergeJsonInputRef.current.value = "";
                  mergeJsonInputRef.current.click();
                }
              }}
            >
              <UploadIcon size={15} />
              <span>Mesclar JSON</span>
            </button>
            <button
              type="button"
              class="btn btn-outline"
              onClick={() => {
                if (replaceJsonInputRef.current) {
                  replaceJsonInputRef.current.value = "";
                  replaceJsonInputRef.current.click();
                }
              }}
            >
              Restaurar (substituir)
            </button>
          </div>

          <input
            ref={mergeJsonInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: "none" }}
            onChange={(e) =>
              readFileText((e.target as HTMLInputElement).files?.[0], (raw) =>
                onImportJson(raw, "merge")
              )
            }
          />
          <input
            ref={replaceJsonInputRef}
            type="file"
            accept=".json,application/json"
            style={{ display: "none" }}
            onChange={(e) =>
              readFileText((e.target as HTMLInputElement).files?.[0], (raw) =>
                onImportJson(raw, "replace")
              )
            }
          />
        </section>

        {/* Meta Anual */}
        <section class="settings-card">
          <h3>Meta anual de leitura</h3>
          <div class="stepper-row">
            <div>
              <strong>Livros por ano</strong>
              <p class="settings-sub">Sincronizada no backup JSON</p>
            </div>
            <div class="stepper-controls">
              <button
                type="button"
                class="icon-circle-btn"
                aria-label="Diminuir meta"
                onClick={() =>
                  onUpdateSettings({
                    annualReadingGoal: Math.max(1, settings.annualReadingGoal - 1),
                  })
                }
              >
                −
              </button>
              <span class="stepper-val">{settings.annualReadingGoal}</span>
              <button
                type="button"
                class="icon-circle-btn"
                aria-label="Aumentar meta"
                onClick={() =>
                  onUpdateSettings({
                    annualReadingGoal: Math.min(365, settings.annualReadingGoal + 1),
                  })
                }
              >
                +
              </button>
            </div>
          </div>
        </section>

        {/* Instalar no iPhone */}
        <section class="settings-card">
          <h3>Instalar no iPhone / iPad (iOS)</h3>
          <ol class="ios-steps">
            <li>
              Abra o Estante no <strong>Safari</strong>.
            </li>
            <li>
              Toque em <strong>Compartilhar</strong> e escolha{" "}
              <strong>Adicionar à Tela de Início</strong>.
            </li>
          </ol>
          <p class="settings-sub">
            Estante PWA v1.3.1 · IndexedDB{" "}
            <strong>{isStoragePersisted ? "Persistente ✓" : "Ativo"}</strong>
          </p>
        </section>
      </div>
    </div>
  );
}
