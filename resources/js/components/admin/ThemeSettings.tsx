import { useState } from "react";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { parseThemeSettings, type ThemeSettings as Settings } from "@/lib/theme-rules";
import { siteSettingsQuery, updateThemeSettings } from "@/lib/site.functions";
import { queryKeys } from "@/lib/query-keys";

export function ThemeSettings() {
  const { data } = useSuspenseQuery(siteSettingsQuery());
  const [settings, setSettings] = useState<Settings>(parseThemeSettings(data.theme_settings));
  const qc = useQueryClient();
  const save = useServerFn(updateThemeSettings);
  const mutation = useMutation({ mutationFn: () => save({ data: settings }), onSuccess: (row) => { qc.setQueryData(queryKeys.siteSettings, row); qc.invalidateQueries({ queryKey: queryKeys.auditLogs }); toast.success("Theme settings saved"); }, onError: (e: Error) => toast.error(e.message) });
  return <section className="mt-10 space-y-5 border-t border-border pt-8"><h2 className="text-xl font-semibold">Theme settings</h2>
    <div className="flex items-center justify-between gap-4"><Label htmlFor="theme-glow">Subtle orange glow</Label><Switch id="theme-glow" checked={settings.glow} onCheckedChange={(glow) => setSettings({ ...settings, glow })} /></div>
    <div className="space-y-2"><Label htmlFor="theme-density">Spacing</Label><Select value={settings.density} onValueChange={(density: Settings["density"]) => setSettings({ ...settings, density })}><SelectTrigger id="theme-density"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="comfortable">Comfortable</SelectItem><SelectItem value="compact">Compact</SelectItem></SelectContent></Select></div>
    <Button onClick={() => mutation.mutate()} disabled={mutation.isPending}>{mutation.isPending ? "Saving…" : "Save theme settings"}</Button>
  </section>;
}