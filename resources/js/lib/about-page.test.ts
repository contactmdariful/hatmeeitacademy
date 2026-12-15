import { expect, it } from "vitest";
import { aboutContentSchema, emptyAboutContent } from "./about-page";
import { buildSchema, RESOURCES } from "./cms-config";

it("preserves editable About sections and existing narrative in the Pages CMS", () => {
  const result = buildSchema(RESOURCES.pages).parse({ title: "About", slug: "about", body: "Our original story", status: "published", about_content: { ...emptyAboutContent, founder_name: "MD Ariful Islam", intro: "Our next chapter" } });
  expect(result['body']).toBe("Our original story");
  const about = aboutContentSchema.parse(result['about_content']);
  expect(about.founder_name).toBe("MD Ariful Islam");
  expect(about.intro).toBe("Our next chapter");
});
it("rejects unsafe About button destinations", () => {
  expect(aboutContentSchema.safeParse({ ...emptyAboutContent, cta_url: "javascript:alert(1)" }).success).toBe(false);
  expect(aboutContentSchema.safeParse({ ...emptyAboutContent, cta_url: "//outside.example" }).success).toBe(false);
  expect(aboutContentSchema.safeParse({ ...emptyAboutContent, cta_url: "/courses" }).success).toBe(true);
});