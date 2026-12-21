import type React from "react";
import { Background, Caption } from "../../components";
import { Ring, ScreenshotZoom, TopScrim } from "../../zoom";

/** The Embeddings page: the on-device model that powers search by meaning. */
export const Embeddings: React.FC = () => (
  <Background>
    <ScreenshotZoom
      src="desktop/embeddings-models"
      focus={{ x: 790, y: 400 }}
      target={{ x: 960, y: 660 }}
      scale={[0.86, 1.3]}
      from={4}
      to={60}
    >
      <Ring rect={{ x: 312, y: 322, w: 959, h: 64 }} showAt={62} pulseAt={70} />
    </ScreenshotZoom>
    <TopScrim />
    <div style={{ position: "absolute", left: 120, top: 64 }}>
      <Caption
        title="EmbeddingGemma runs on this computer."
        sub="Vectors stay in the local database and never sync. A model downloads once, shared with other apps."
        delay={10}
        width={1680}
        size={64}
      />
    </div>
  </Background>
);
