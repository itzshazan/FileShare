export function between(x: number, start: number, end: number) {
  const n = Math.min(1, Math.max(0, (x - start) / (end - start)))
  return n * n * (3 - 2 * n)
}

export function phase(progress: number) {
  const index = Math.min(4, Math.max(0, Math.floor(progress)))
  return { index, t: between(progress - index, 0.2, 0.8) }
}
