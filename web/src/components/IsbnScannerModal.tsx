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
    let zxingStop: (() => void) | null = null;
    let rafId = 0;
    let timerId = 0;

    const cleanupStreams = () => {
      try {
        zxingStop?.();
      } catch {
        // Ignore scanner stop errors
      }
      zxingStop = null;
      stream?.getTracks().forEach((t) => t.stop());
      stream = null;
      if (videoRef.current) {
        const src = videoRef.current.srcObject as MediaStream | null;
        src?.getTracks().forEach((t) => t.stop());
        videoRef.current.srcObject = null;
      }
    };

    const emitIsbn = (raw: string): boolean => {
      const isbn = normalizeIsbn(raw);
      if (!isbn || stopped) return false;
      stopped = true;
      cleanupStreams();
      onDetected(isbn);
      return true;
    };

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
        if (DetectorCtor) {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
            audio: false,
          });
          if (stopped) {
            cleanupStreams();
            return;
          }
          const video = videoRef.current;
          if (video) {
            video.srcObject = stream;
            await video.play();
            setCameraActive(true);
          }
          setStatusMsg("Aponte a câmera para o código de barras EAN-13 / ISBN na contracapa.");
          const detector = new DetectorCtor({ formats: ["ean_13", "ean_8", "upc_a"] });

          const tick = async () => {
            if (stopped || !videoRef.current) return;
            try {
              const codes = await detector.detect(videoRef.current);
              for (const c of codes) {
                if (c.rawValue && emitIsbn(c.rawValue)) return;
              }
            } catch {
              // Keep scanning
            }
            if (!stopped) {
              timerId = window.setTimeout(() => {
                rafId = requestAnimationFrame(tick);
              }, 200);
            }
          };
          tick();
          return;
        }

        // Lazy-loaded ZXing fallback for Safari iOS / Firefox (zero impact on main bundle)
        setStatusMsg("Carregando leitor de código de barras...");
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        if (stopped || !videoRef.current) return;

        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);

        const reader = new BrowserMultiFormatReader(hints, {
          delayBetweenScanAttempts: 180,
          delayBetweenScanSuccess: 500,
        });

        const controls = await reader.decodeFromConstraints(
          { video: { facingMode: { ideal: "environment" } }, audio: false },
          videoRef.current,
          (result) => {
            if (result && !stopped) {
              emitIsbn(result.getText());
            }
          }
        );

        if (stopped) {
          controls.stop();
          cleanupStreams();
          return;
        }

        zxingStop = () => controls.stop();
        setCameraActive(true);
        setStatusMsg("Aponte a câmera para o código de barras EAN-13 / ISBN na contracapa.");
      } catch {
        setStatusMsg(
          "Permissão de câmera negada ou indisponível. Digite o código ISBN da contracapa abaixo."
        );
      }
    })();

    return () => {
      stopped = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (timerId) window.clearTimeout(timerId);
      cleanupStreams();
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
