import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

/**
 * A short, muted, looping screen recording of one task in the app. It plays
 * only while on screen, so off-screen clips cost nothing. Clips live in
 * `public/landing/<name>.{webm,mp4,jpg}`.
 */
export function DemoClip({
  name,
  label,
  className,
}: {
  name: string;
  label: string;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    // React leaves `muted` out of server HTML, and browsers only autoplay muted video.
    video.muted = true;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) void video.play().catch(() => undefined);
          else video.pause();
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  return (
    <figure
      className={cn(
        "overflow-hidden border border-border/60 bg-base-100 shadow-xl shadow-black/20",
        className,
      )}
    >
      <video
        ref={ref}
        data-test={`landing-clip-${name}`}
        aria-label={label}
        poster={`/landing/${name}.jpg`}
        className="block aspect-video w-full"
        muted
        loop
        playsInline
        preload="metadata"
      >
        <source src={`/landing/${name}.webm`} type="video/webm" />
        <source src={`/landing/${name}.mp4`} type="video/mp4" />
      </video>
    </figure>
  );
}
