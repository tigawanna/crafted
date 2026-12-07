import { Events, WML } from "@wailsio/runtime";
import { useEffect, useState } from "react";
import { AccountCard } from "../_dashboard/-components/AccountCard";

// Show the actual Wails version this project was generated against.

export function HomePage() {
  const [time, setTime] = useState<string>("Listening for Time event...");

  useEffect(() => {
    try {
      Events.On("time", (event: { data?: string }) => {
        const full = event.data ?? "";
        const compact = full.match(/\d{1,2}:\d{2}:\d{2}/)?.[0] ?? full;
        setTime(window.matchMedia("(max-width: 640px)").matches ? compact : full);
      });
      WML.Reload();
    } catch {
      // Browser preview: no Go host is listening.
    }
  }, []);

  return (
    <div className="h-full w-full flex flex-col bg-primary/10 p-5 min-h-screen">
      <div className="text-xl">{time}</div>
      <div className="mt-4 max-w-md">
        <AccountCard />
      </div>
    </div>
  );
}
