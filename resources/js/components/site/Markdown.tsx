import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/** Renders staff-written Markdown safely: raw HTML and scripts are never executed. */
export function Markdown({ children, sectionIds }: { children: string; sectionIds?: string[] }) {
  let sectionIndex = 0;
  return (
    <div className="md-content">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          h2: ({ children, node }) => {
            const isTopLevel = node?.position?.start.column === 1;
            const id = isTopLevel ? sectionIds?.[sectionIndex++] : undefined;
            return <h2 id={id} className={id ? "scroll-mt-28" : undefined}>{children}</h2>;
          },
          a: ({ href, children }) => {
            const safe = href && /^(https?:|mailto:|tel:|\/|#)/.test(href) ? href : "#";
            const ext = safe.startsWith("http");
            return (
              <a href={safe} {...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                {children}
              </a>
            );
          },
          img: ({ src, alt }) => <img src={typeof src === "string" ? src : ""} alt={alt ?? ""} loading="lazy" />,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
