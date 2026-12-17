import { createLucideIcon } from "lucide-react";

import { catNodes } from "./cat-nodes";

/**
 * Static Cravfted logo cat. It is a real `LucideIcon`, so it drops into any slot
 * typed for Lucide icons (nav items, tabs, settings sections).
 */
export const CatIcon = createLucideIcon("cravfted-cat", catNodes);
