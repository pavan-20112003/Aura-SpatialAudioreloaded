import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, CheckCircle2, Download, Smartphone, Terminal, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface AndroidReleaseStatus {
  apkAvailable: boolean;
  apkDownloadUrl: string | null;
  apkFileName: string | null;
  apkSizeBytes: number | null;
  androidProjectIncluded: boolean;
  packageName: string;
  minAndroidVersion: string;
  targetAndroidVersion: string;
  reason: string;
}

interface InstallAndroidModalProps {
  open: boolean;
  onClose: () => void;
}

export const InstallAndroidModal: React.FC<InstallAndroidModalProps> = ({ open, onClose }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [status, setStatus] = useState<AndroidReleaseStatus | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true);
    fetch('/api/android/release-status')
      .then((r) => r.json())
      .then((data: AndroidReleaseStatus) => {
        if (active) setStatus(data);
      })
      .catch(() => {
        if (active) {
          setStatus({
            apkAvailable: false,
            apkDownloadUrl: null,
            apkFileName: null,
            apkSizeBytes: null,
            androidProjectIncluded: true,
            packageName: 'com.aura.spatialaudio',
            minAndroidVersion: 'Android 10 (API 29)',
            targetAndroidVersion: 'Android 15 (API 35)',
            reason:
              'No pre-compiled APK binary is hosted on this server. Build the native Kotlin project inside /android/ using Android Studio or Gradle.',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-android-modal-title"
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#0d101b] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <Smartphone className="w-5 h-5 text-blue-500 shrink-0" aria-hidden="true" />
            <div>
              <h2
                id="install-android-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                Install AURA on Android
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Native Kotlin App ({status?.packageName ?? 'com.aura.spatialaudio'}) & Offline Android Web App
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Android installation guide"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. Native APK availability check (honest — never fakes a download link) */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080b14] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              Native Android APK Status ({status?.minAndroidVersion ?? 'Android 10+'})
            </span>
            {status?.apkAvailable ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500">
                <CheckCircle2 className="w-3.5 h-3.5" /> Signed APK Available
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-500">
                <AlertCircle className="w-3.5 h-3.5" /> Source Ready · APK Not Built Here
              </span>
            )}
          </div>

          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            {loading
              ? 'Checking server for compiled Android APK release...'
              : status?.reason}
          </p>

          {status?.apkAvailable && status.apkDownloadUrl && (
            <a
              href={status.apkDownloadUrl}
              download={status.apkFileName ?? 'aura-spatial-release.apk'}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Download {status.apkFileName ?? 'APK'}
            </a>
          )}
        </div>

        {/* 2. Android Chrome PWA Installation */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080b14] p-4 space-y-2.5">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
            Option A · Install Web Studio App (Chrome / Android PWA)
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Runs AURA Player Mode offline with full spatial DSP, 10/20-band EQ, presets, and IndexedDB library. Note: Browser PWAs run sandboxed and cannot modify audio in Spotify or Apple Music.
          </p>

          {isInstalled ? (
            <p className="text-xs font-medium text-emerald-500">
              AURA Web Studio is already installed on this device.
            </p>
          ) : isInstallable ? (
            <button
              type="button"
              onClick={() => void install()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white transition-colors"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Install AURA Web App Now
            </button>
          ) : isIOS ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              On iOS Safari: tap Share → Add to Home Screen.
            </p>
          ) : (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              In Chrome for Android: open the browser menu (⋮) and tap &ldquo;Install app&rdquo; or &ldquo;Add to Home screen&rdquo;.
            </p>
          )}
        </div>

        {/* 3. Building, Signing & Installing the Native Kotlin Project */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#080b14] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-violet-500 shrink-0" aria-hidden="true" />
            <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
              Option B · Build & Install Native Kotlin APK from /android
            </h3>
          </div>
          <ol className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5 list-decimal list-inside leading-relaxed">
            <li>
              Open <code className="font-mono text-slate-800 dark:text-slate-200">/android</code> in Android Studio (JDK 17 + Android SDK 35) or run <code className="font-mono text-slate-800 dark:text-slate-200">./gradlew assembleRelease</code>.
            </li>
            <li>
              Sign the release APK / App Bundle (<code className="font-mono">.aab</code>) with your Android keystore (<code className="font-mono">keytool</code> / Android Studio Generate Signed Bundle/APK).
            </li>
            <li>
              To sideload an APK directly on an Android phone: transfer <code className="font-mono">app-release.apk</code>, open it, and grant &ldquo;Install unknown apps&rdquo; for your file manager, or run <code className="font-mono">adb install app-release.apk</code>.
            </li>
            <li>
              For Google Play distribution, upload the signed <code className="font-mono">.aab</code> generated via <code className="font-mono">./gradlew bundleRelease</code>.
            </li>
          </ol>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-900 dark:bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-semibold text-white transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
