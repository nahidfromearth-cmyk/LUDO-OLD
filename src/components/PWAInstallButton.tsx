import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types/ludo';

interface PWAInstallButtonProps {
  lang: Language;
}

export function PWAInstallButton({ lang }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  if (isInstalled) return null;

  const isBn = lang === 'bn';
  const label = isBn ? 'ডাউনলোড' : 'Install';

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setGuideOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        title={isBn ? 'অ্যাপ ডাউনলোড / ইনস্টল করুন' : 'Download / Install App'}
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 h-9 rounded-lg bg-amber-500/20 hover:bg-amber-400 text-amber-200 hover:text-slate-950 border border-amber-400/60 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">{label}</span>
      </button>

      {guideOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setGuideOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-[#10192b] border border-slate-700 p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-white">
                    {isBn ? 'Ludo Premium ইনস্টল করুন' : 'Install Ludo Premium'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    {isBn
                      ? 'ফোন বা কম্পিউটারে অফলাইনে খেলুন'
                      : 'Play directly from your home screen, even offline'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label={isBn ? 'বন্ধ করুন' : 'Close'}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-slate-200 space-y-2.5 list-decimal list-inside leading-relaxed">
                <li>
                  {isBn
                    ? 'Safari ব্রাউজারের নিচে Share আইকনে ট্যাপ করুন।'
                    : 'Tap the Share icon in the Safari toolbar.'}
                </li>
                <li>
                  {isBn
                    ? 'নিচে স্ক্রল করে "Add to Home Screen" সিলেক্ট করুন।'
                    : 'Scroll down and tap "Add to Home Screen".'}
                </li>
                <li>
                  {isBn
                    ? 'উপরে ডানদিকে "Add" ট্যাপ করলেই অ্যাপ ইনস্টল হবে।'
                    : 'Tap "Add" in the top corner to install.'}
                </li>
              </ol>
            ) : (
              <ol className="text-sm text-slate-200 space-y-2.5 list-decimal list-inside leading-relaxed">
                <li>
                  {isBn
                    ? 'ব্রাউজারের পাবলিশ করা লিংকটি সরাসরি Chrome বা Edge-এ খুলুন।'
                    : 'Open the published link directly in Chrome or Edge.'}
                </li>
                <li>
                  {isBn
                    ? 'অ্যাড্রেস বারের ইনস্টল আইকন বা ব্রাউজার মেনু (⋮) থেকে "Install app" / "Add to Home screen" সিলেক্ট করুন।'
                    : 'Tap the install icon in the address bar or open the browser menu (⋮) and select "Install app" / "Add to Home screen".'}
                </li>
                <li>
                  {isBn
                    ? 'এরপর আপনার ২টি সেভ করা গেমসহ অফলাইনেই খেলতে পারবেন।'
                    : 'Your app and both cached save slots will work offline.'}
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="w-full py-2.5 rounded-xl text-sm font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition cursor-pointer"
            >
              {isBn ? 'বুঝেছি' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
