/* Apply the saved or system theme before Angular renders. */
(function () {
  var choice = 'system';
  try { choice = localStorage.getItem('library-theme') || 'system'; } catch (_) { /* storage unavailable */ }
  var dark = choice === 'dark' || (choice !== 'light' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
})();
