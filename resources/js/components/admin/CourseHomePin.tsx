import { useEffect, useState } from "react";
import { Check, Pin, PinOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function CourseHomePin({ pinned, position, disabled, onSave }: { pinned: boolean; position: number; disabled: boolean; onSave: (pinned: boolean, position: number) => void }) {
  const [order, setOrder] = useState(String(position));
  useEffect(() => setOrder(String(position)), [position]);
  const value = Number(order);
  const valid = Number.isInteger(value) && value > 0 && value <= 100000;
  return <div className="flex items-center gap-1">
    <Button variant={pinned ? "secondary" : "ghost"} size="icon" aria-label={pinned ? "Unpin from homepage" : "Pin on homepage"} title={pinned ? "Unpin from homepage" : "Pin on homepage"} aria-pressed={pinned} disabled={disabled} onClick={() => onSave(!pinned, valid ? value : position)}>{pinned ? <PinOff /> : <Pin />}</Button>
    {pinned && <><Input type="number" min={1} max={100000} step={1} aria-label="Homepage position" className="w-20" value={order} disabled={disabled} onChange={(e) => setOrder(e.target.value)} /><Button variant="ghost" size="icon" aria-label="Save homepage position" title="Save homepage position" disabled={disabled || !valid || value === position} onClick={() => onSave(true, value)}><Check /></Button></>}
  </div>;
}