import type { LucideProps } from "lucide-react";

import { cn } from "@/components/lib/utils";

import { CatIcon } from "./CatIcon";

type CatMascotProps = Omit<LucideProps, "ref"> & {
  /** `working` wiggles the whiskers faster while the assistant runs. */
  mood?: "idle" | "working";
};

/**
 * The animated assistant cat: the logo with whiskers that wiggle now and then
 * (faster on hover). Motion lives in `styles/cat-mascot.css`
 * and is switched off for `prefers-reduced-motion`.
 */
export function CatMascot({ mood = "idle", className, ...props }: CatMascotProps) {
  return (
    <CatIcon
      className={cn("cat-mascot", mood === "working" && "cat-mascot--working", className)}
      {...props}
    />
  );
}
