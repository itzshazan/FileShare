/**
 * The opening animation lives in index.html, so it is on screen from the very first paint while the app downloads.
 * When the first screen can be shown in full (web fonts and the home artwork ready), this tells index.html to play
 * its exit. index.html also exits on its own after a few seconds, so a slow or failed start never hides the page.
 */
type IntroWindow = Window & { __introLeave?: () => void }

const MAX_WAIT_MS = 2500

export function finishIntro() {
  const leave = (window as IntroWindow).__introLeave
  if (!leave) return
  const art = document.querySelector<HTMLImageElement>('.ss-s0 .ss-still')
  const ready = Promise.all([document.fonts?.ready, art?.decode().catch(() => undefined)])
  const cap = new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS))
  void Promise.race([ready, cap]).then(() => requestAnimationFrame(() => leave()))
}
