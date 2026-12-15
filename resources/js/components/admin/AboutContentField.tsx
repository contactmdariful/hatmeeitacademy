import { aboutEditorGroups, emptyAboutContent, readAboutContent, type AboutContent } from "@/lib/about-page";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { ImageField } from "./ImageField";

export function AboutContentField({ value, onChange }: { value: unknown; onChange: (value: AboutContent) => void }) {
  const content = readAboutContent(value) ?? emptyAboutContent;
  return <Accordion type="multiple" defaultValue={["Introduction"]}>
    {aboutEditorGroups.map((group) => <AccordionItem key={group.label} value={group.label}>
      <AccordionTrigger>{group.label}</AccordionTrigger>
      <AccordionContent><div className="space-y-4">
        {group.fields.map((key) => {
          const id = `about-${key}`;
          const update = (text: string) => onChange({ ...content, [key]: text });
          return <div key={key} className="space-y-2">
            <Label htmlFor={id} className="capitalize">{key.replaceAll("_", " ").replace(/value([123])/, "Value $1")}</Label>
            {key === "image_url" ? <ImageField id={id} value={content[key]} onChange={update} />
              : /intro|_text/.test(key) ? <Textarea id={id} rows={3} value={content[key]} onChange={(event) => update(event.target.value)} maxLength={2000} />
                : <Input id={id} value={content[key]} onChange={(event) => update(event.target.value)} maxLength={2000} />}
          </div>;
        })}
      </div></AccordionContent>
    </AccordionItem>)}
  </Accordion>;
}