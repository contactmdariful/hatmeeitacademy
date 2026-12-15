import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";

type TextNode = { type: string; value?: string; children?: TextNode[] };
function textOf(node: TextNode): string {
  return node.children ? node.children.map(textOf).join("") : node.value ?? "";
}

/** Parse real Markdown so fenced code and formatted headings keep navigation accurate. */
export function policyOutline(body: string) {
  const tree = unified().use(remarkParse).use(remarkGfm).parse(body);
  return tree.children.filter((node) => node.type === "heading" && node.depth === 2)
    .map((node, index) => ({ id: `policy-section-${index + 1}`, title: textOf(node) }));
}