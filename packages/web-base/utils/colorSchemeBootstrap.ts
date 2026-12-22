/**
 * Applies the stored colour scheme before first paint.
 *
 * Runs inline in <head> so a returning dark-mode visitor never sees a light flash on a
 * prerendered page. Mirrors the migration in composables/useColorScheme.ts: only an explicit
 * dark choice survives from the old five-colourway picker. Anything else means "auto", which
 * is no class at all — the stylesheet then follows prefers-color-scheme.
 */
export const COLOR_SCHEME_BOOTSTRAP = `(function () {
  try {
    var s = localStorage.getItem('colorScheme')
    if (s !== 'dark' && s !== 'light') s = localStorage.getItem('isDarkMode') === 'true' ? 'dark' : ''
    if (s) document.documentElement.classList.add('theme-' + s)
  } catch (e) {}
})()`
