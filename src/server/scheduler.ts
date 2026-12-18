import { runReminders } from "@/server/push";

export function startScheduler() {
  const g = globalThis as { rsTimer?: ReturnType<typeof setInterval> };
  if (g.rsTimer) return;
  const run = () => {
    void runReminders().catch(() => {
      console.error("reminder check failed");
    });
  };
  g.rsTimer = setInterval(run, 60_000);
  setTimeout(run, 5_000);
}
