// Shared by the homepage colour switch and the editor themes. The new colours
// spread out from the chosen swatch, and their edge breaks into the same 4×4
// Bayer screen as the dithered desk. Without view transitions, or when people
// prefer reduced motion, the theme changes at once.
let themeBloom = null;
function bloomTheme(from, apply) {
  const root = document.documentElement;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still || !from || typeof document.startViewTransition !== 'function') return apply();
  const box = from.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  // Grow until the dithered band, three 24px steps, clears the farthest corner.
  const reach = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 72;
  themeBloom?.skipTransition();
  root.style.setProperty('--bloom-x', x + 'px');
  root.style.setProperty('--bloom-y', y + 'px');
  root.dataset.bloom = '';
  const run = (themeBloom = document.startViewTransition(apply));
  run.ready
    .then(() =>
      root.animate(
        { '--bloom': ['0px', reach + 'px'] },
        {
          duration: 720,
          easing: 'cubic-bezier(0.3, 0, 0.2, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      ),
    )
    .catch(() => {});
  run.finished.finally(() => {
    if (themeBloom !== run) return;
    themeBloom = null;
    delete root.dataset.bloom;
    root.style.removeProperty('--bloom-x');
    root.style.removeProperty('--bloom-y');
  });
}
