import React, { useState } from 'react';
import { Smartphone, WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { InstallAndroidModal } from './InstallAndroidModal';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const [openModal, setOpenModal] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpenModal(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-2 min-h-[38px]' : 'w-full px-3.5 py-2.5 min-h-[40px]'
        }`}
      >
        <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{compact ? 'Android App' : 'Install Android App'}</span>
      </button>

      <InstallAndroidModal open={openModal} onClose={() => setOpenModal(false)} />
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
      <span>Offline Mode · Local DSP & library active</span>
    </div>
  );
};
