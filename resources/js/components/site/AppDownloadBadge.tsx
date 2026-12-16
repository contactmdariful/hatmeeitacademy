import { Download } from "lucide-react";

// Until the app is on Play Store this serves the APK; afterwards point it at the Play Store listing.
export const APP_DOWNLOAD_URL = "/download/app";

export function AppDownloadBadge({ className = "" }: { className?: string }) {
  return (
    <a href={APP_DOWNLOAD_URL} download className={`inline-flex items-center gap-3 rounded-xl border border-white/30 bg-black px-4 py-2.5 text-white transition-colors hover:border-primary ${className}`}>
      <img src="/icons/app-logo.png" alt="" className="h-9 w-9" loading="lazy" />
      <span className="text-left leading-tight">
        <span className="block text-[10px] uppercase tracking-wider text-white/75">Download for</span>
        <span className="block text-base font-semibold">Android App</span>
      </span>
      <Download className="ml-1 h-5 w-5 text-primary" aria-hidden />
    </a>
  );
}
