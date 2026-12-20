/* Embeddings → Activity: everything about the work, top to bottom. What runs
   now (with Stop, Pause and Re-index), how the computer is coping, how hard
   embedding may work, how much of the library is indexed, and the recent
   passes. One page, so watching the work and tuning it happen in one place. */
import { useBackgroundTasks } from "@/modules/background-tasks/use-background-tasks";
import { MachineWidgets } from "@/modules/embeddings/controls/MachineWidgets";
import { SpeedControls } from "@/modules/embeddings/controls/SpeedControls";
import { embeddingIndexQueryOptions } from "@/modules/embeddings/queries";
import { useQuery } from "@tanstack/react-query";
import { TabHeader } from "../TabHeader";
import { CoverageTable } from "./CoverageTable";
import { Heading } from "./Heading";
import { NowSection } from "./NowSection";
import { RecentRuns } from "./RecentRuns";

export function ActivityTab() {
  const { data: status } = useQuery(embeddingIndexQueryOptions);
  const tasks = useBackgroundTasks();
  return (
    <section className="flex flex-col gap-6" data-test="embedding-activity">
      <TabHeader
        title="Activity"
        description="What embedding is doing now, how the computer is coping, how much of your library is indexed, and recent passes."
      />
      <NowSection status={status} tasks={tasks} />
      <div className="flex flex-col gap-2">
        <Heading>This computer</Heading>
        <MachineWidgets />
        {/* The status line keeps its slot, so the throttle toggling does not
            shove Speed and everything below it up and down. */}
        <p
          className="min-h-4 truncate text-xs text-warning"
          role="status"
          data-test="embedding-throttled"
        >
          {status?.throttled
            ? "The computer is busy, so indexing is resting longer between items until it calms down."
            : null}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Heading>Speed</Heading>
        <SpeedControls disabled={status?.disabled === true} />
      </div>
      <CoverageTable status={status} />
      <RecentRuns />
    </section>
  );
}
