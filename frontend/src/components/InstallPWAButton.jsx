import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

function isIosSafari() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isWebkit = /WebKit/.test(ua);
  const isCriOS = /CriOS|FxiOS|OPiOS|EdgiOS/.test(ua);
  return isIos && isWebkit && !isCriOS;
}

function isRunningStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true
  );
}

export function InstallPWAButton() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [installed, setInstalled] = useState(() => isRunningStandalone());
  const [iosModalOpen, setIosModalOpen] = useState(false);
  const ios = isIosSafari();

  useEffect(() => {
    if (isRunningStandalone()) {
      setInstalled(true);
      return undefined;
    }

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const onDisplayChange = (e) => {
      if (e.matches) setInstalled(true);
    };
    mediaQuery.addEventListener?.('change', onDisplayChange);

    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalled(true);
      setIosModalOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      mediaQuery.removeEventListener?.('change', onDisplayChange);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (installed) return null;
  if (!deferredPrompt && !ios) return null;

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      try {
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          setDeferredPrompt(null);
          setInstalled(true);
        }
      } catch {
        // Ignore cancelled prompt errors
      }
      return;
    }
    if (ios) {
      setIosModalOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-secondary btn-sm w-full"
        onClick={handleInstallClick}
        style={{ justifyContent: 'flex-start', gap: '0.5rem' }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1="12" y1="15" x2="12" y2="3" />
        </svg>
        <span>Instalar App</span>
      </button>

      {iosModalOpen &&
        createPortal(
          <div className="modal-overlay" onClick={() => setIosModalOpen(false)}>
            <div
              className="modal card"
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: '380px', width: '92%' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Instalar Recadito</h3>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setIosModalOpen(false)}
                  aria-label="Cerrar"
                >
                  ✕
                </button>
              </div>
              <p className="text-muted text-sm" style={{ marginBottom: '0.75rem' }}>
                Para instalar la app en tu iPhone o iPad desde Safari:
              </p>
              <ol style={{ paddingLeft: '1.2rem', margin: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.9rem' }}>
                <li style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span>1. Toca el botón</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                    <polyline points="16 6 12 2 8 6" />
                    <line x1="12" y1="2" x2="12" y2="15" />
                  </svg>
                  <strong>Compartir</strong>
                  <span>en la barra inferior.</span>
                </li>
                <li style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span>2. Selecciona</span>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <rect x="3" y="3" width="18" height="18" rx="2" />
                    <line x1="12" y1="8" x2="12" y2="16" />
                    <line x1="8" y1="12" x2="16" y2="12" />
                  </svg>
                  <strong>Agregar a inicio</strong>.
                </li>
              </ol>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
