// Turns every `export const x = createServerFn(...)....handler(...)` into `__sfn("<file>:x", opts)`,
// dropping server-only imports, so server code never reaches the browser bundle.
import ts from "typescript";
import MagicString from "magic-string";
import path from "node:path";

const SERVER_IMPORT = /(\.server(\.[tj]sx?)?$|\/server\/|auth-middleware|auth-attacher|client\.server)/;

export default function serverFn(root) {
  const base = path.join(root, "resources/js");
  return {
    name: "hatmee-server-fn",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0];
      if (!/\.(ts|tsx)$/.test(file) || file.includes("node_modules") || !code.includes("createServerFn")) return null;
      const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
      const s = new MagicString(code);
      const rel = path.relative(base, file).replace(/\.tsx?$/, "");
      let count = 0;
      const rootCall = (e) => {
        for (;;) {
          if (ts.isCallExpression(e)) {
            if (ts.isIdentifier(e.expression) && e.expression.text === "createServerFn") return e;
            e = e.expression;
          } else if (ts.isPropertyAccessExpression(e)) e = e.expression;
          else return null;
        }
      };
      const visit = (n) => {
        if (ts.isVariableDeclaration(n) && n.initializer && ts.isIdentifier(n.name)) {
          const rc = rootCall(n.initializer);
          if (rc) {
            const opts = rc.arguments[0] ? rc.arguments[0].getText(sf) : "{}";
            s.overwrite(n.initializer.getStart(sf), n.initializer.getEnd(), `__sfn(${JSON.stringify(rel + ":" + n.name.text)}, ${opts})`);
            count++;
            return;
          }
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
      if (!count) return null;
      for (const st of sf.statements) {
        if (ts.isImportDeclaration(st) && SERVER_IMPORT.test(st.moduleSpecifier.text)) s.remove(st.getFullStart(), st.getEnd());
      }
      // Imports that were only used inside the stripped server code (zod, validation schemas, …)
      // would still drag their modules (and module-level side effects) into the client bundle.
      // Drop any value import whose bindings no longer appear in the rewritten code.
      const rest = s.toString();
      for (const st of sf.statements) {
        if (!ts.isImportDeclaration(st) || !st.importClause || st.importClause.isTypeOnly) continue;
        if (SERVER_IMPORT.test(st.moduleSpecifier.text)) continue;
        const names = [];
        const ic = st.importClause;
        if (ic.name) names.push(ic.name.text);
        if (ic.namedBindings) {
          if (ts.isNamespaceImport(ic.namedBindings)) names.push(ic.namedBindings.name.text);
          else for (const el of ic.namedBindings.elements) if (!el.isTypeOnly) names.push(el.name.text);
        }
        if (!names.length) continue;
        const without = rest.replace(st.getText(sf), "");
        const used = names.some((n) => new RegExp(`(^|[^\\w$.])${n.replace(/\$/g, "\\$")}([^\\w$]|$)`, "m").test(without));
        if (!used) s.remove(st.getFullStart(), st.getEnd());
      }
      s.prepend(`import { __sfn } from "@/shims/rpc";\n`);
      return { code: s.toString(), map: s.generateMap({ hires: true }) };
    },
  };
}
