import { Composition } from "remotion";
import { DesktopPromo, desktopPromoFrames } from "./desktop/DesktopPromo";
import { Promo, sceneSeconds, transitionCount, transitionFrames } from "./Promo";

const fps = 30;
const totalSeconds = Object.values(sceneSeconds).reduce((a, b) => a + b, 0);

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Promo"
        component={Promo}
        durationInFrames={totalSeconds * fps - transitionCount * transitionFrames}
        fps={fps}
        width={1920}
        height={1080}
      />
      <Composition
        id="DesktopPromo"
        component={DesktopPromo}
        durationInFrames={desktopPromoFrames({ fps })}
        fps={fps}
        width={1920}
        height={1080}
      />
    </>
  );
};
