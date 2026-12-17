export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.npm_lifecycle_event === "build") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  const { startScheduler } = await import("./src/server/scheduler");
  startScheduler();
}
