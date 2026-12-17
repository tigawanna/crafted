import type { IconNode } from "lucide-react";

/**
 * The Cravfted logo (`apps/web/public/logo.svg`) rescaled onto Lucide's 24×24
 * grid, so it sits at the same size and weight as the other Lucide icons.
 *
 * The whiskers are separate paths tagged `cat-whiskers-l` / `cat-whiskers-r`
 * so `CatMascot` can wiggle them (`styles/cat-mascot.css`). As a plain
 * `CatIcon` the class names do nothing.
 */
export const catNodes: IconNode = [
  [
    "path",
    {
      d: "M9.01 14.39C11.39 14.08 13.94 14.12 16.15 14.47 M10.59 15.43C10.78 15.10 10.58 14.82 10.54 14.52 M14.26 15.32C14.26 15.04 14.26 14.77 14.26 14.50 M9.10 9.43C9.20 8.94 9.05 8.35 9.00 7.93 M12.21 10.09C12.22 9.05 12.21 8.01 12.21 6.97 M15.02 9.00C14.98 8.43 14.97 7.86 14.97 7.28 M2.59 8.04C-1.66 4.25 3.72 4.11 5.96 7.60 M18.41 6.83C20.00 2.13 23.88 4.11 20.73 8.28 M12.52 17.53C14.25 16.98 13.52 18.99 12.33 17.43 M12.85 18.68C12.21 19.56 11.84 19.68 11.28 19.89 M13.21 18.92C13.49 19.56 13.95 19.52 14.40 19.68",
      strokeWidth: "1.6",
      key: "face",
    },
  ],
  [
    "path",
    {
      d: "M5.01 15.79C3.75 15.65 2.10 15.60 1.01 15.47 M5.10 18.20C3.98 18.59 2.88 19.02 1.75 19.39",
      className: "cat-whiskers cat-whiskers-l",
      strokeWidth: "1.6",
      key: "whiskers-l",
    },
  ],
  [
    "path",
    {
      d: "M22.69 14.50C21.56 14.77 20.49 15.29 19.44 15.80 M23.00 18.07C21.97 17.99 20.91 17.94 19.44 18.03",
      className: "cat-whiskers cat-whiskers-r",
      strokeWidth: "1.6",
      key: "whiskers-r",
    },
  ],
];
