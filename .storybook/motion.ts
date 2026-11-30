const running = () =>
  document
    .getAnimations()
    .filter((a) => a.playState === "running" && Number.isFinite(a.effect?.getComputedTiming().endTime));

const frame = () => new Promise<void>((done) => requestAnimationFrame(() => done()));

export async function animationsDone(): Promise<void> {
  for (let round = 0; round < 20; round++) {
    await frame();
    const now = running();
    if (!now.length) return;
    await Promise.all(now.map((a) => a.finished.catch(() => undefined)));
  }
}
