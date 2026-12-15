import { describe, expect, it } from "vitest";
import { policyOutline } from "./policy-outline";

describe("policy navigation from saved Markdown", () => {
  it("extracts formatted headings and skips code blocks and nested headings", () => {
    expect(policyOutline("## **Account** & [privacy](/privacy)\n\n```md\n## Hidden\n```\n\n### Subtopic\n\n## Data"))
      .toEqual([{ id: "policy-section-1", title: "Account & privacy" }, { id: "policy-section-2", title: "Data" }]);
  });
  it("gives repeated headings unique anchors and accepts unstructured content", () => {
    expect(policyOutline("## Data\n\n## Data").map((s) => s.id)).toEqual(["policy-section-1", "policy-section-2"]);
    expect(policyOutline("A policy without headings.")).toEqual([]);
  });
});