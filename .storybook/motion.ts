export async function animationsDone(): Promise<void> {
  const running = document
    .getAnimations()
    .filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime));
  await Promise.all(running.map((a) => a.finished.catch(() => undefined)));
}
