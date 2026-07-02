import * as React from "react";
import { AppHeader } from "@/components/AppHeader";
import { SkyCanvas } from "@/components/SkyCanvas";
import { SkyControls } from "@/components/SkyControls";
import { MosaicCanvas } from "@/components/MosaicCanvas";
import { MosaicControls } from "@/components/MosaicControls";
import { DEFAULT_CONFIG } from "@/lib/gradient";
import { DEFAULT_MOSAIC_CONFIG, loadImageFile } from "@/lib/mosaic";
import type { MosaicConfig, SkyConfig } from "@/lib/types";

type Tool = "skys" | "mosaics";

export default function App() {
  const [tool, setTool] = React.useState<Tool>("skys");
  const [uiMode, setUiMode] = React.useState<"light" | "dark">("light");
  const [config, setConfig] = React.useState<SkyConfig>(DEFAULT_CONFIG);
  const [mosaicConfig, setMosaicConfig] = React.useState<MosaicConfig>(DEFAULT_MOSAIC_CONFIG);
  const [mosaicSource, setMosaicSource] = React.useState<HTMLImageElement | null>(null);

  React.useEffect(() => {
    document.body.classList.toggle("dark", uiMode === "dark");
  }, [uiMode]);

  const handleMosaicUpload = React.useCallback(async (file: File) => {
    try {
      const img = await loadImageFile(file);
      setMosaicSource(img);
    } catch (err) {
      console.error("Failed to load image", err);
    }
  }, []);

  return (
    <div className="flex h-full flex-col bg-background text-foreground">
      <AppHeader tool={tool} setTool={setTool} uiMode={uiMode} setUiMode={setUiMode} />
      <main className="grid min-h-0 flex-1 grid-cols-[1fr_360px]">
        {tool === "skys" ? (
          <>
            <div className="flex min-h-0 flex-col p-6">
              <SkyCanvas
                config={config}
                onPositionChange={(p) => setConfig((c) => ({ ...c, position: p }))}
              />
            </div>
            <SkyControls config={config} setConfig={setConfig} />
          </>
        ) : (
          <>
            <div className="flex min-h-0 flex-col p-6">
              <MosaicCanvas
                config={mosaicConfig}
                source={mosaicSource}
                onUpload={handleMosaicUpload}
              />
            </div>
            <MosaicControls
              config={mosaicConfig}
              setConfig={setMosaicConfig}
              source={mosaicSource}
            />
          </>
        )}
      </main>
    </div>
  );
}
