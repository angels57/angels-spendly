"use client";
import { useEffect, useRef } from "react";

/** Brings its section into view when the URL points to it: streamed content
 * arrives after the browser has already looked for the anchor. */
export function ScrollToHash({ id }: { id: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (window.location.hash === `#${id}`)
      ref.current?.parentElement?.scrollIntoView({ block: "start" });
  }, [id]);
  return <span ref={ref} hidden />;
}
