import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Html5Qrcode, type CameraDevice } from 'html5-qrcode';
import { Camera, CameraOff, Upload, ArrowRight, RefreshCw } from 'lucide-react';
import { Navbar } from '../components/Navbar.tsx';
import { Footer } from '../components/Footer.tsx';

function extractCertificateIdFromScan(decodedText: string): string | null {
  const trimmed = decodedText.trim();
  // Match URLs like https://.../verify/CERT-2026-0001
  const urlMatch = trimmed.match(/\/verify\/([A-Z0-9-]+)/i);
  if (urlMatch?.[1]) return decodeURIComponent(urlMatch[1]).toUpperCase();

  // Match raw certificate ID
  const directMatch = trimmed.match(/^(CERT-[0-9]{4}-[A-Z0-9]+)$/i);
  if (directMatch?.[1]) return directMatch[1].toUpperCase();

  return null;
}

export function QrScannerPage() {
  const navigate = useNavigate();
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledScanRef = useRef(false);

  const [scanning, setScanning] = useState(false);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [manualId, setManualId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [lastRawScan, setLastRawScan] = useState('');

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        if (scannerRef.current.isScanning) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch {
        // ignore cleanup errors
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleDecoded = async (decodedText: string) => {
    if (handledScanRef.current) return;
    setLastRawScan(decodedText);
    const certId = extractCertificateIdFromScan(decodedText);
    if (!certId) {
      setErrorMsg(
        'Scanned QR code does not contain a valid VeriLedger verification URL or Certificate ID.'
      );
      return;
    }
    handledScanRef.current = true;
    await stopCamera();
    navigate(`/verify/${encodeURIComponent(certId)}`);
  };

  const startCamera = async (preferredId?: string) => {
    setErrorMsg('');
    setLastRawScan('');
    handledScanRef.current = false;

    try {
      await stopCamera();
      let cameraConfig: string | { facingMode: 'environment' } = { facingMode: 'environment' };

      if (preferredId) {
        cameraConfig = preferredId;
      } else {
        try {
          const devices = await Html5Qrcode.getCameras();
          if (devices && devices.length > 0) {
            setCameras(devices);
            const rear = devices.find((d) => /back|rear|environment/i.test(d.label));
            const chosen = rear || devices[0];
            setSelectedCameraId(chosen.id);
            cameraConfig = chosen.id;
          }
        } catch {
          // Fall back to facingMode environment if enumerate fails
        }
      }

      const scanner = new Html5Qrcode('qr-reader-viewport');
      scannerRef.current = scanner;
      setScanning(true);

      await scanner.start(
        cameraConfig,
        {
          fps: 12,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const edge = Math.min(260, Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.72));
            return { width: Math.max(160, edge), height: Math.max(160, edge) };
          },
          aspectRatio: 1,
        },
        (decodedText) => {
          handleDecoded(decodedText);
        },
        () => {
          // frame decode miss is normal while positioning camera
        }
      );
    } catch (err) {
      setScanning(false);
      setErrorMsg(
        `Camera access failed or no webcam was detected (${(err as Error).message}). Upload a QR code PNG/JPG or enter the Certificate ID manually below.`
      );
    }
  };

  const handleCameraSwitch = async (nextCameraId: string) => {
    setSelectedCameraId(nextCameraId);
    if (scanning) {
      await startCamera(nextCameraId);
    }
  };

  const handleQrImageUpload = async (file: File | null) => {
    if (!file) return;
    setErrorMsg('');
    handledScanRef.current = false;
    try {
      await stopCamera();
      const scanner = new Html5Qrcode('qr-file-hidden');
      const decoded = await scanner.scanFile(file, true);
      scanner.clear();
      await handleDecoded(decoded);
    } catch {
      setErrorMsg('Could not detect a valid QR code in the uploaded image.');
    }
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = manualId.trim().toUpperCase();
    if (!cleaned) {
      setErrorMsg('Please enter a Certificate ID.');
      return;
    }
    navigate(`/verify/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F7FB]">
      <Navbar />

      <main className="flex-1 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-10 w-full">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
          className="max-w-3xl mx-auto"
        >
          <div className="mb-8">
            <p className="text-xs font-medium text-[#2563EB] mb-1.5">Mobile & Desktop Scanner</p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#142B4A]">
              Scan Certificate QR Code
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Point your camera at the QR seal printed on an academic certificate, upload a QR PNG,
              or enter a Certificate ID to query the{' '}
              <span className="font-mono text-xs text-slate-800">DocumentVerification</span> smart
              contract.
            </p>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-6">
            {/* Camera Viewport */}
            <div className="rounded-xl bg-slate-900 overflow-hidden relative min-h-[300px] sm:min-h-[340px] flex flex-col items-center justify-center">
              <div id="qr-reader-viewport" className="w-full max-w-sm" />
              {!scanning && (
                <div className="p-8 text-center text-slate-300 space-y-4">
                  <Camera className="w-10 h-10 mx-auto text-slate-400" />
                  <p className="text-sm max-w-sm">
                    Camera preview is inactive. Grant camera permission to scan a physical diploma
                    or on-screen QR seal.
                  </p>
                  <button
                    type="button"
                    onClick={() => startCamera()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#2563EB] rounded-lg hover:bg-blue-700 transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Start Camera Scanner</span>
                  </button>
                </div>
              )}
            </div>

            {scanning && (
              <div className="flex flex-wrap items-center justify-center gap-3">
                {cameras.length > 1 && (
                  <div className="inline-flex items-center gap-2">
                    <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
                    <select
                      aria-label="Select camera device"
                      value={selectedCameraId}
                      onChange={(e) => handleCameraSwitch(e.target.value)}
                      className="h-9 px-3 text-xs border border-slate-300 rounded-lg bg-white text-slate-700"
                    >
                      {cameras.map((cam, idx) => (
                        <option key={cam.id} value={cam.id}>
                          {cam.label || `Camera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <button
                  type="button"
                  onClick={stopCamera}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  <CameraOff className="w-4 h-4" />
                  <span>Stop Camera</span>
                </button>
              </div>
            )}

            <div id="qr-file-hidden" className="hidden" />

            {errorMsg && (
              <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-[#DC2626]">
                {errorMsg}
                {lastRawScan && (
                  <div className="mt-1 font-mono text-xs text-slate-600 break-all">
                    Decoded content: {lastRawScan}
                  </div>
                )}
              </div>
            )}

            {/* Alternatives: Upload QR Image or Manual Entry */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
              <div>
                <h2 className="text-sm font-semibold text-[#142B4A] mb-2">
                  Scan from QR Image File
                </h2>
                <label className="flex items-center justify-center gap-2 h-11 px-4 border border-slate-300 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-[#2563EB]" />
                  <span>Upload QR PNG/JPG</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => handleQrImageUpload(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <form onSubmit={handleManualSubmit}>
                <h2 className="text-sm font-semibold text-[#142B4A] mb-2">
                  Manual Certificate ID Entry
                </h2>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={manualId}
                    onChange={(e) => setManualId(e.target.value)}
                    placeholder="CERT-2026-0001"
                    className="flex-1 h-11 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB]"
                  />
                  <button
                    type="submit"
                    className="h-11 px-4 bg-[#142B4A] hover:bg-[#1e3d68] text-white text-sm font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 shrink-0"
                  >
                    <span>Verify</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </form>
            </div>
          </div>
        </motion.div>
      </main>

      <Footer />
    </div>
  );
}
