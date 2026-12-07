/* The résumé rendered as React components, in a light or dark paper. */
import type { Spec } from "@json-render/core";
import { ResumeComponentPaper } from "../../render/ResumeComponentPaper";

export type PreviewTheme = "light" | "dark";

export function ComponentPreviewPanel({ spec, theme }: { spec: Spec; theme: PreviewTheme }) {
  return (
    <section
      className="bg-base-200 border-base-content/10 min-w-0 overflow-hidden rounded-lg border"
      data-test={`resume-component-preview-${theme}`}
    >
      <div className="border-base-content/10 border-b px-4 py-3">
        <h2 className="text-sm font-semibold">
          {theme === "light" ? "Light" : "Dark"} component preview
        </h2>
      </div>
      <div
        className="h-[72vh] min-h-150 overflow-auto bg-base-100 p-6"
        data-test={`resume-preview-paper-${theme}`}
      >
        <ResumeComponentPaper spec={spec} theme={theme} />
      </div>
    </section>
  );
}
