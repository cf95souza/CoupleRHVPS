import { useState, useEffect } from 'react';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: 'accepted' | 'dismissed';
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export function usePwaInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(false);
  const [isDismissed, setIsDismissed] = useState<boolean>(false);
  const [isMobile, setIsMobile] = useState<boolean>(false);
  const [isIos, setIsIos] = useState<boolean>(false);

  useEffect(() => {
    // 1. Detectar se já está rodando instalado como PWA Standalone
    const checkStandalone = () => {
      const isStandaloneMode = 
        window.matchMedia('(display-mode: standalone)').matches ||
        (window.navigator as any).standalone === true ||
        document.referrer.includes('android-app://');
      setIsStandalone(isStandaloneMode);
    };

    checkStandalone();

    // 2. Detectar se é mobile e iOS
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isMobileDevice = /iphone|ipad|ipod|android|mobile/i.test(userAgent);
    const isIosDevice = /iphone|ipad|ipod/i.test(userAgent) && !(window as any).MSStream;
    setIsMobile(isMobileDevice);
    setIsIos(isIosDevice);

    // 3. Checar dismiss do localStorage (se dispensou recentemente nos últimos 5 dias)
    const dismissedUntil = localStorage.getItem('@coupleRH:pwaDismissedUntil');
    if (dismissedUntil && Number(dismissedUntil) > Date.now()) {
      setIsDismissed(true);
    }

    // 4. Capturar evento beforeinstallprompt nativo do browser (Chromium/Android)
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const promptInstall = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;

    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
        return true;
      }
    } catch (err) {
      console.warn('Erro ao disparar prompt PWA:', err);
    }
    return false;
  };

  const dismissPrompt = (days: number = 7) => {
    const expireTime = Date.now() + days * 24 * 60 * 60 * 1000;
    localStorage.setItem('@coupleRH:pwaDismissedUntil', expireTime.toString());
    setIsDismissed(true);
  };

  // Pode exibir modal se:
  // - Não estiver já em standalone
  // - Não tiver dispensado recentemente
  // - For mobile (ou tiver evento deferredPrompt disponível)
  const shouldShowModal = !isStandalone && !isDismissed && (isMobile || !!deferredPrompt);

  return {
    isStandalone,
    isMobile,
    isIos,
    canPrompt: !!deferredPrompt,
    shouldShowModal,
    promptInstall,
    dismissPrompt,
  };
}
