"use client";

import { flatten, type PathNode } from "@/lib/analytics/paths";
import { rate } from "@/lib/analytics/reports";
import { Card, cell, useCode, useFormat, useText } from "./parts";

export function PathTree({ root }: { root: PathNode }) {
  const t = useText();
  const f = useFormat();
  const code = useCode();
  const ends = (node: PathNode) =>
    [
      node.ended > 0 && t.ended(node.ended),
      node.active > 0 && t.active(node.active),
      node.more > 0 && t.deeper(node.more),
    ]
      .filter(Boolean)
      .join(" · ");
  return (
    <Card title={t.tabs.paths} hint={t.pathsHint}>
      {root.sessions === 0 ? (
        <p>{t.noData}</p>
      ) : (
        <>
          <Branch parent={root} depth={0} ends={ends} />
          <details>
            <summary className="min-h-11 cursor-pointer py-3 font-semibold">
              {t.asTable}
            </summary>
            <div className="overflow-x-auto">
              <table className="w-full tabular-nums">
                <thead>
                  <tr className="border-b text-muted-foreground">
                    {[t.path, t.sessions, t.share].map((label) => (
                      <th key={label} scope="col" className={cell}>
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {flatten(root).map(({ path, node, parent }) => (
                    <tr key={path.join()} className="border-b last:border-0">
                      <th scope="row" className={cell + " font-normal"}>
                        {path.map(code).join(" → ")}
                      </th>
                      <td className={cell}>{f.number(node.sessions)}</td>
                      <td className={cell}>
                        {f.percent(rate(node.sessions, parent.sessions))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </Card>
  );
}

function Branch({
  parent,
  depth,
  ends,
}: {
  parent: PathNode;
  depth: number;
  ends: (node: PathNode) => string;
}) {
  const f = useFormat();
  const code = useCode();
  return (
    <ul className={depth ? "ml-2 border-l pl-3" : undefined}>
      {parent.children.map((node) => {
        const label = (
          <>
            <span className="font-semibold">{code(node.key)}</span>{" "}
            <span className="tabular-nums">
              {f.number(node.sessions)} ·{" "}
              {f.percent(rate(node.sessions, parent.sessions))}
            </span>
            <span className="block text-xs text-muted-foreground">
              {ends(node)}
            </span>
          </>
        );
        return (
          <li key={node.key}>
            {node.children.length > 0 ? (
              <details open={depth < 2}>
                <summary className="min-h-11 cursor-pointer py-2 [&>*]:align-top">
                  {label}
                </summary>
                <Branch parent={node} depth={depth + 1} ends={ends} />
              </details>
            ) : (
              <div className="min-h-11 py-2 pl-4">{label}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
