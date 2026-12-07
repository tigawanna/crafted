/* Preview tab body: component or PDF view, theme toggle, regenerate and download. */
import type { ResumeDocumentV1, TemplateId } from "@repo/isomorphic/resume/schema";
import { useThemeContext } from "@repo/libs/tanstack/router/theme-provider";
import { Download, FileDown, FileText, Loader2, Moon, RefreshCw, Sun } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "../../../ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../../ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "../../../ui/toggle-group";
import { resumeDocumentToSpec } from "../../render/spec/templates";
import { useResumePdf } from "../../render/use-resume-pdf";
import { ComponentPreviewPanel, type PreviewTheme } from "./ComponentPreviewPanel";
import { PdfPreviewPanel } from "./PdfPreviewPanel";

type PreviewPane = "component" | "pdf";

function isPreviewPane(value: string): value is PreviewPane {
  return value === "component" || value === "pdf";
}

interface ResumePreviewViewProps {
  resumeName: string;
  selectedTemplate: TemplateId;
  doc: ResumeDocumentV1;
  /** Host buttons after Download (web: Make public). */
  actions?: ReactNode;
}

export function ResumePreviewView({
  resumeName,
  selectedTemplate,
  doc,
  actions,
}: ResumePreviewViewProps) {
  const { resolvedTheme } = useThemeContext();

  const spec = resumeDocumentToSpec(doc, selectedTemplate);
  const [previewPane, setPreviewPane] = useState<PreviewPane>("component");
  const [previewTheme, setPreviewTheme] = useState<PreviewTheme>(resolvedTheme);
  const [downloading, setDownloading] = useState(false);
  const {
    blobUrl,
    generating,
    fileLabel,
    regenerate: buildPdfPreview,
  } = useResumePdf({ doc, templateId: selectedTemplate, resumeName });

  async function handleDownload() {
    setDownloading(true);
    try {
      const url = blobUrl;
      if (!url) {
        await buildPdfPreview();
        return;
      }
      const a = document.createElement("a");
      a.href = url;
      a.download = fileLabel;
      a.click();
      toast.success("PDF downloaded");
    } catch (err: unknown) {
      toast.error("Failed to generate PDF", {
        description: err instanceof Error ? err.message : "Unknown error",
      });
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-400" data-test="resume-preview-tab">
      <div className="mb-4">
        <p className="text-muted-foreground text-sm">
          Preview of <span className="font-medium">{resumeName}</span>
        </p>
      </div>

      <Tabs
        value={previewPane}
        onValueChange={(value) => {
          if (isPreviewPane(value)) setPreviewPane(value);
        }}
        className="w-full"
      >
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <TabsList className="w-full sm:w-auto">
            <TabsTrigger value="component">
              <FileText className="size-4" />
              Component
            </TabsTrigger>
            <TabsTrigger value="pdf">
              <Download className="size-4" />
              PDF
            </TabsTrigger>
          </TabsList>

          <div className="flex flex-wrap items-center gap-2">
            {previewPane === "component" ? (
              <ToggleGroup
                type="single"
                value={previewTheme}
                onValueChange={(value) => {
                  if (value === "light" || value === "dark") setPreviewTheme(value);
                }}
                variant="outline"
                size="sm"
                data-test="resume-preview-theme-toggle"
              >
                <ToggleGroupItem value="light" aria-label="Show light component preview">
                  <Sun className="size-4" />
                  Light
                </ToggleGroupItem>
                <ToggleGroupItem value="dark" aria-label="Show dark component preview">
                  <Moon className="size-4" />
                  Dark
                </ToggleGroupItem>
              </ToggleGroup>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="gap-2"
                disabled={generating}
                onClick={() => void buildPdfPreview()}
                data-test="resume-regenerate-pdf-btn"
              >
                {generating ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <RefreshCw className="size-4" />
                )}
                Regenerate PDF
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              disabled={downloading || generating || !blobUrl}
              onClick={handleDownload}
              data-test="resume-download-pdf-btn"
            >
              {downloading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <FileDown className="size-4" />
              )}
              Download
            </Button>
            {actions}
          </div>
        </div>

        <TabsContent value="component" className="mt-0">
          <ComponentPreviewPanel spec={spec} theme={previewTheme} />
        </TabsContent>

        <TabsContent value="pdf" className="mt-0">
          <PdfPreviewPanel generating={generating} blobUrl={blobUrl} fileLabel={fileLabel} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
