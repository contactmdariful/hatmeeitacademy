import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Shown on sign-in forms after the password when the account has two-step sign-in on. */
export function OtpField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return <div className="space-y-2 rounded-xl border border-primary/30 bg-primary/5 p-3">
    <Label htmlFor="otp">Authenticator code</Label>
    <Input id="otp" autoFocus inputMode="numeric" autoComplete="one-time-code" placeholder="6-digit code or a recovery code" value={value} onChange={(e) => onChange(e.target.value.slice(0, 20))} className="font-mono tracking-widest" />
    <p className="text-xs text-muted-foreground">Open your authenticator app and enter the current code for Hatmee IT Academy.</p>
  </div>;
}
