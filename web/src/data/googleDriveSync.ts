import { EstanteBackup } from "../models/types";
import { parseBackupJson, serializeBackup } from "./backupManager";

const DRIVE_FILENAME = "estante-backup.json";
const DRIVE_SCOPE =
  "https://www.googleapis.com/auth/drive.appdata https://www.googleapis.com/auth/userinfo.email";
const GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleGisGlobal {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (resp: GisTokenResponse) => void;
        error_callback?: (err: { type?: string; message?: string }) => void;
      }) => GisTokenClient;
      revoke: (token: string, done?: () => void) => void;
    };
  };
}

export interface DriveSession {
  accessToken: string;
  expiresAt: number;
  email: string | null;
}

let activeSession: DriveSession | null = null;
let gisLoadPromise: Promise<void> | null = null;

export function getEnvGoogleClientId(): string {
  const val = (import.meta.env?.VITE_GOOGLE_CLIENT_ID as string | undefined) || "";
  return val.trim();
}

export function resolveGoogleClientId(savedClientId?: string): string {
  return (savedClientId || "").trim() || getEnvGoogleClientId();
}

export function getActiveDriveSession(): DriveSession | null {
  if (!activeSession) return null;
  if (Date.now() >= activeSession.expiresAt - 60_000) {
    activeSession = null;
    return null;
  }
  return activeSession;
}

export function clearDriveSession(): void {
  const token = activeSession?.accessToken;
  activeSession = null;
  const g = (window as unknown as { google?: GoogleGisGlobal }).google;
  if (token && g?.accounts?.oauth2?.revoke) {
    try {
      g.accounts.oauth2.revoke(token);
    } catch {
      // Ignore revoke errors when offline
    }
  }
}

function loadGisScript(): Promise<void> {
  const g = (window as unknown as { google?: GoogleGisGlobal }).google;
  if (g?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;
  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error("Não foi possível carregar o login do Google (verifique sua conexão)."));
    };
    document.head.appendChild(script);
  });
  return gisLoadPromise;
}

async function fetchUserEmail(accessToken: string): Promise<string | null> {
  try {
    const resp = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { email?: string };
    return data.email || null;
  } catch {
    return null;
  }
}

export async function signInGoogleDrive(
  clientId: string,
  prompt: "" | "consent" | "select_account" = "select_account"
): Promise<DriveSession> {
  const cleanId = clientId.trim();
  if (!cleanId) {
    throw new Error(
      "Informe o Client ID Web do Google Cloud (ou configure VITE_GOOGLE_CLIENT_ID no GitHub Pages)."
    );
  }
  await loadGisScript();
  const g = (window as unknown as { google?: GoogleGisGlobal }).google;
  const oauth2 = g?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error("Serviço OAuth do Google indisponível neste navegador.");
  }

  const tokenResp = await new Promise<GisTokenResponse>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: cleanId,
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || "Login Google cancelado."));
          return;
        }
        resolve(resp);
      },
      error_callback: (err) => {
        reject(new Error(err.message || "Falha ao abrir janela de login do Google."));
      },
    });
    client.requestAccessToken({ prompt });
  });

  const accessToken = tokenResp.access_token!;
  const expiresInSec = Number(tokenResp.expires_in) || 3500;
  const email = await fetchUserEmail(accessToken);

  activeSession = {
    accessToken,
    expiresAt: Date.now() + expiresInSec * 1000,
    email,
  };
  return activeSession;
}

async function findBackupFileId(accessToken: string): Promise<string | null> {
  const q = encodeURIComponent(`name='${DRIVE_FILENAME}' and trashed=false`);
  const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&fields=files(id,name,modifiedTime)&q=${q}&orderBy=modifiedTime%20desc&pageSize=1`;
  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (resp.status === 401) {
    activeSession = null;
    throw new Error("Sessão do Google expirada. Toque em Conectar novamente.");
  }
  if (!resp.ok) {
    throw new Error(`Erro ao consultar Google Drive (HTTP ${resp.status}).`);
  }
  const data = (await resp.json()) as { files?: Array<{ id?: string }> };
  return data.files?.[0]?.id || null;
}

export async function downloadDriveBackup(
  accessToken: string
): Promise<{ fileId: string | null; backup: EstanteBackup | null }> {
  const fileId = await findBackupFileId(accessToken);
  if (!fileId) return { fileId: null, backup: null };

  const resp = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (resp.status === 401) {
    activeSession = null;
    throw new Error("Sessão do Google expirada. Toque em Conectar novamente.");
  }
  if (!resp.ok) {
    throw new Error(`Erro ao baixar backup do Drive (HTTP ${resp.status}).`);
  }
  const raw = await resp.text();
  return { fileId, backup: parseBackupJson(raw) };
}

export async function uploadDriveBackup(
  accessToken: string,
  backup: EstanteBackup,
  existingFileId: string | null
): Promise<void> {
  const jsonBody = serializeBackup(backup);

  if (existingFileId) {
    const resp = await fetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=media`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json; charset=UTF-8",
        },
        body: jsonBody,
      }
    );
    if (!resp.ok) {
      throw new Error(`Erro ao atualizar backup no Drive (HTTP ${resp.status}).`);
    }
    return;
  }

  const boundary = "estante_pwa_boundary_v1";
  const metadata = JSON.stringify({
    name: DRIVE_FILENAME,
    parents: ["appDataFolder"],
    mimeType: "application/json",
  });
  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonBody}\r\n` +
    `--${boundary}--`;

  const resp = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );
  if (!resp.ok) {
    throw new Error(`Erro ao criar backup no Drive (HTTP ${resp.status}).`);
  }
}
