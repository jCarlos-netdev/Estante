import { useEffect, useRef, useState } from "preact/hooks";
import { normalizeIsbn } from "../data/bookLookup";

interface IsbnScannerModalProps {
  onClose: () => void;
  onDetected: (isbn: string) => void;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<Array<{ rawValue?: string }>>;
}

type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

export function IsbnScannerModal({ onClose, onDetected }: IsbnScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [manualIsbn, setManualIsbn] = useState("");
  const [statusMsg, setStatusMsg] = useState("Iniciando câmera...");
  const [cameraActive, setCameraActive] = useState(false);

  useEffect(() => {
    let stopped = false;
    let stream: MediaStream | null = null;
    let rafId = 0;

    const DetectorCtor = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }
    ).BarcodeDetector;

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusMsg(
        "Câmera indisponível neste navegador (HTTPS obrigatório). Digite o ISBN da contracapa abaixo."
      );
      return;
    }

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
          setCameraActive(true);
        }

        if (!DetectorCtor) {
          setStatusMsg(
            "Aponte para o código para conferir os números e digite o ISBN abaixo (este navegador ainda não suporta detecção automática)."
          );
          return;
        }

        setStatusMsg("Aponte a câmera para o código de barras EAN-13 / ISBN na contracapa.");
        const detector = new DetectorCtor({ formats: ["ean_13", "ean_8", "upc_a"] });

        const tick = async () => {
          if (stopped || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            for (const c of codes) {
              if (c.rawValue) {
                const isbn = normalizeIsbn(c.rawValue);
                if (isbn) {
                  stopped = true;
                  stream?.getTracks().forEach((t) => t.stop());
                  onDetected(isbn);
                  return;
                }
              }
            }
          } catch {
            // Keep scanning
          }
          rafId = requestAnimationFrame(() => {
            setTimeout(tick, 220);
          });
        };
        tick();
      } catch {
        setStatusMsg(
          "Permissão de câmera negada ou indisponível. Digite o código ISBN da contracapa abaixo."
        );
      }
    })();

    return () => {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [onDetected]);

  const handleManualSubmit = (e: Event) => {
    e.preventDefault();
    const isbn = normalizeIsbn(manualIsbn);
    if (!isbn) {
      setStatusMsg("Digite um ISBN válido de 10 ou 13 dígitos (ex.: 9788535902778).");
      return;
    }
    onDetected(isbn);
  };

  return (
    <div
      class="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="sheet-card">
        <div class="sheet-header">
          <h3>Scanner ISBN</h3>
          <button type="button" class="icon-circle-btn" onClick={onClose} aria-label="Fechar">
            ✕
          </button>
        </div>

        <div class={`scanner-viewport${cameraActive ? " active" : ""}`}>
          <video ref={videoRef} playsInline muted class="scanner-video" />
          <div class="scanner-reticle" />
        </div>

        <p class="settings-sub">{statusMsg}</p>

        <form class="inline-edit-row" onSubmit={handleManualSubmit}>
          <input
            type="text"
            inputMode="numeric"
            placeholder="Ou digite o ISBN (10 ou 13 dígitos)..."
            value={manualIsbn}
            onInput={(e) => setManualIsbn((e.target as HTMLInputElement).value)}
          />
          <button type="submit" class="btn btn-primary btn-sm">
            Buscar
          </button>
        </form>
      </div>
    </div>
  );
}
