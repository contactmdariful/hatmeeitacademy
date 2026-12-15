import type { CertDesign } from "@/lib/certificate.functions";

/** The certificate itself — used by the public page and the admin designer preview. */
export function CertificateView({ d, name, course, date, code }: { d: CertDesign; name: string; course: string; date: string; code: string }) {
  return <div className="aspect-[1.414/1] w-full rounded-lg bg-white p-4 text-center text-neutral-900 shadow-xl md:p-8" style={{ border: `8px solid ${d.accent}` }}>
    <div className="flex h-full flex-col items-center justify-center rounded p-4 md:p-6" style={{ border: `1px solid ${d.accent}55` }}>
      {d.logo_url ? <img src={d.logo_url} alt={d.org_name} className="h-10 object-contain md:h-14" /> : <p className="text-lg font-bold md:text-2xl">{d.org_name}</p>}
      <p className="mt-4 text-[10px] uppercase tracking-[0.3em] text-neutral-500 md:mt-6 md:text-sm">{d.heading}</p>
      <p className="mt-4 text-xs text-neutral-500 md:text-sm">{d.intro}</p>
      <p className="mt-1 text-2xl font-bold md:mt-2 md:text-5xl" style={{ color: d.accent }}>{name}</p>
      <p className="mt-3 text-xs text-neutral-500 md:text-sm">{d.middle}</p>
      <p className="mt-1 text-base font-semibold md:mt-2 md:text-2xl">{course}</p>
      <div className="mt-auto flex w-full items-end justify-between gap-2 pt-4 text-[10px] text-neutral-500 md:text-xs">
        <span className="text-left">Issued {date}<br />Verify: {code}</span>
        {d.footer_note && <span className="max-w-[40%]">{d.footer_note}</span>}
        {(d.signer_name || d.signer_title) && <span className="text-right"><b className="block border-t border-neutral-400 pt-1 text-neutral-800">{d.signer_name}</b>{d.signer_title}</span>}
      </div>
    </div>
  </div>;
}
