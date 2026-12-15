import { queryOptions } from "@tanstack/react-query";
import { rpc } from "@/shims/rpc";

export type CertDesign = { org_name: string; heading: string; intro: string; middle: string; accent: string; signer_name: string; signer_title: string; logo_url: string; footer_note: string; show_qr: boolean };
export const saveCertificateDesign = (d: CertDesign) => rpc<CertDesign>("lib/certificate.functions:saveCertificateDesign", d);
export const certq = { design: () => queryOptions({ queryKey: ["public", "certificate-design"], queryFn: () => rpc<CertDesign>("lib/certificate.functions:certificateDesign"), staleTime: 60_000 }) };
