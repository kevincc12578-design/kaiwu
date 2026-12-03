  function readActiveWebGLContexts() {
    var attr = document.documentElement.getAttribute('data-webgl-active-contexts');
    var parsed = attr !== null ? Number(attr) : 0;
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }

  window.addEventListener('scroll', postTelemetry, { passive: true });
  if (typeof MutationObserver === 'function') {
    new MutationObserver(function () { postTelemetry(); }).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-webgl-active-contexts']
    });
  }
