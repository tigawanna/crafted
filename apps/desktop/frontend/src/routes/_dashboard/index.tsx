import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { DashboardHome } from "./-components/DashboardHome";

export const Route = createFileRoute("/_dashboard/")({
  component: DashboardHome,
  // Same `q` param as web's `/dashboard`: present (even empty) means the search sheet is open.
  validateSearch: (search) => z.object({ q: z.string().optional() }).parse(search),
});
