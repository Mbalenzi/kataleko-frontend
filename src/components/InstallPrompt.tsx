import { useEffect, useState } from 'react';

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState<any>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if ((window as any).katalekoInstallEvent) setDeferred((window as any).katalekoInstallEvent);
    const onReady = () => setDeferred((window as any).katalekoInstallEvent);
    const onInstalled = () => {
      (window as any).katalekoInstallEvent = null;
      setDeferred(null);
      setInstalled(true);
    };
    window.addEventListener('kataleko-install-ready', onReady);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('kataleko-install-ready', onReady);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!deferred || installed) return null;
  return (
    <div className="fixed bottom-20 left-1/2 z-50 w-[92%] max-w-md -translate-x-1/2 rounded-2xl bg-forest-900 p-4 text-white shadow-2xl ring-1 ring-maize-400/40 sm:bottom-6">
      <div className="flex items-center gap-3">
        <img src="/icon-512.png" alt="Kataleko" className="h-12 w-12 rounded-xl" />
        <div className="flex-1">
          <p className="font-display font-extrabold">Install Kataleko 🌽</p>
          <p className="text-xs text-white/70">One tap — the market lives on your home screen.</p>
        </div>
        <button
          onClick={async () => {
            deferred.prompt();
            (window as any).katalekoInstallEvent = null;
            setDeferred(null);
          }}
          className="rounded-xl bg-maize-400 px-3 py-2 font-display text-sm font-extrabold text-forest-950"
        >
          Install
        </button>
        <button onClick={() => setDeferred(null)} className="px-1 text-white/60">✕</button>
      </div>
    </div>
  );
}