import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, X } from 'lucide-react';

/** The browser's built-in QR reader (Chrome on Android and others): fast and adds no download. */
interface NativeDetector { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> }
type NativeDetectorClass = (new (opts: { formats: string[] }) => NativeDetector) & { getSupportedFormats?: () => Promise<string[]> };

async function nativeQrDetector(): Promise<NativeDetector | null> {
  const BD = (window as unknown as { BarcodeDetector?: NativeDetectorClass }).BarcodeDetector;
  if (!BD) return null;
  try {
    const formats = (await BD.getSupportedFormats?.()) ?? ['qr_code'];
    return formats.includes('qr_code') ? new BD({ formats: ['qr_code'] }) : null;
  } catch {
    return null;
  }
}

/** Look for a code about this often: quick enough to feel instant, light on older phones. */
const SCAN_EVERY_MS = 120;

/**
 * Full-screen camera that reads a QR code with the phone's back camera and returns its text.
 * Uses the browser's own QR reader when there is one, otherwise loads a small decoder only now
 * (it is not part of the app's first download). Needs a secure (https) page.
 */
export function QrScanner({ onResult, onClose }: { onResult: (text: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(true);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let frame = 0;
    let stopped = false;

    const stop = () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach(t => t.stop());
    };

    let native: NativeDetector | null = null;
    let jsQR: typeof import('jsqr').default | null = null;
    let last = 0;

    const found = (text: string) => {
      stop();
      navigator.vibrate?.(60);
      onResult(text);
    };

    /** The middle square of the picture (where the code is aimed), scaled down: far less to decode. */
    const centreSquare = (video: HTMLVideoElement, canvas: HTMLCanvasElement) => {
      const side = Math.min(video.videoWidth, video.videoHeight) * 0.85;
      const size = Math.min(480, Math.round(side));
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;
      ctx.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, size, size);
      return ctx.getImageData(0, 0, size, size);
    };

    const scan = async (now: number) => {
      if (stopped) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (now - last >= SCAN_EVERY_MS && video && canvas && video.readyState >= video.HAVE_ENOUGH_DATA) {
        last = now;
        try {
          if (native) {
            const codes = await native.detect(video);
            if (stopped) return;
            if (codes[0]?.rawValue) { found(codes[0].rawValue); return; }
          } else if (jsQR) {
            const image = centreSquare(video, canvas);
            const code = image && jsQR(image.data, image.width, image.height, { inversionAttempts: 'attemptBoth' });
            if (code?.data) { found(code.data); return; }
          }
        } catch { /* a frame that could not be read: try the next one */ }
      }
      frame = requestAnimationFrame(t => void scan(t));
    };

    (async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError('The camera only works on a secure (https) page. You can also scan the code with your phone\'s camera app.');
        setStarting(false);
        return;
      }
      try {
        // Start the camera and get the decoder ready at the same time.
        const decoderReady = nativeQrDetector().then(async d => {
          native = d;
          if (!d) jsQR = (await import('jsqr')).default;
        });
        // A modest resolution starts faster and is plenty for a QR code.
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        await decoderReady;
        if (stopped) return;
        setStarting(false);
        frame = requestAnimationFrame(t => void scan(t));
      } catch (e) {
        setStarting(false);
        const name = (e as DOMException)?.name;
        setError(name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow the camera for this site in your browser settings, or scan the code with your phone\'s camera app.'
          : name === 'NotFoundError'
          ? 'No camera was found on this device.'
          : 'The camera could not be started. Close other apps using it and try again.');
      }
    })();

    return stop;
  }, [onResult]);

  return (
    <div className="fixed inset-0 z-[60] bg-black flex flex-col" role="dialog" aria-label="Scan the attendance QR code">
      <div className="flex items-center justify-between p-4 text-white">
        <span className="flex items-center gap-2 text-sm font-semibold"><Camera className="w-4 h-4" /> Scan the institute QR code</span>
        <button onClick={onClose} aria-label="Close scanner" className="p-2 rounded-md hover:bg-white/10"><X className="w-5 h-5" /></button>
      </div>
      <div className="relative flex-1 flex items-center justify-center overflow-hidden">
        <video ref={videoRef} playsInline muted className="absolute inset-0 w-full h-full object-cover" />
        <canvas ref={canvasRef} className="hidden" />
        {!error && (
          <div className="relative w-64 h-64 max-w-[70vw] max-h-[70vw] rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.55)]" aria-hidden />
        )}
        {starting && <Loader2 className="absolute w-8 h-8 text-white animate-spin" />}
        {error && <p className="relative max-w-sm mx-6 p-4 rounded-md bg-white text-black text-sm">{error}</p>}
      </div>
      <p className="p-4 text-center text-xs text-white/70">Point your camera at the QR code displayed at Dare Beauty Institute.</p>
    </div>
  );
}
