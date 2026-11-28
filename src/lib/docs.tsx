import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { downloadPdf } from "./pdf";

/** Renders a document off-screen, saves it as a PDF, and cleans up. Works from anywhere, including mid-conversation. */
export async function renderToPdf(doc: ReactNode, filename: string): Promise<void> {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:0;width:800px";
  document.body.appendChild(host);
  const root = createRoot(host);
  try {
    flushSync(() => root.render(doc));
    await document.fonts.ready;
    const el = host.firstElementChild as HTMLElement | null;
    if (!el) throw new Error("document did not render");
    await downloadPdf(el, filename);
  } finally {
    root.unmount();
    host.remove();
  }
}
