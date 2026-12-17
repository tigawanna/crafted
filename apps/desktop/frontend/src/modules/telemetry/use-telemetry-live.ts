/* One subscription to Go's telemetry events for the whole app, mounted by the
   dashboard shell. Samples append to the recent-samples cache, so the status
   bar and the live chart read the same numbers. */
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { appendSample } from "./samples";
import { TELEMETRY_RECENT_KEY, TELEMETRY_SPIKES_KEY } from "./queries";
import { telemetryClient, type Sample } from "./telemetry-client";

export function useTelemetryLive() {
  const queryClient = useQueryClient();
  useEffect(() => {
    const offSample = telemetryClient.onSample({
      listener: (sample) => {
        queryClient.setQueryData<Sample[]>(TELEMETRY_RECENT_KEY, (samples) =>
          appendSample({ samples: samples ?? [], sample }),
        );
      },
    });
    const offSpike = telemetryClient.onSpike({
      listener: () => void queryClient.invalidateQueries({ queryKey: TELEMETRY_SPIKES_KEY }),
    });
    return () => {
      offSample();
      offSpike();
    };
  }, [queryClient]);
}
