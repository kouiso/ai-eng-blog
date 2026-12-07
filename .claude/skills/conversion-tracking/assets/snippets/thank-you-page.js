/*! Thank-you page conversion detection (MIT)
 *  Detects: confirmation-page arrival after a same-tab form submit. Pushes dataLayer event: thank_you_page_view
 *  From the conversion-tracking skill in Marketing Skills */
(function () {
  if (window.__ctDetectThankYouPage) return;
  window.__ctDetectThankYouPage = true;
  window.dataLayer = window.dataLayer || [];

  /* ---------------------------------------------------------------
     EDIT THIS. Paths that mean "the conversion happened".
     Matched against location.pathname, case-insensitively, as a
     prefix. '/thank-you' matches '/thank-you' and '/thank-you/order/9'.
     --------------------------------------------------------------- */
  var THANK_YOU_PATHS = [
    '/thank-you',
    '/thanks',
    '/confirmation',
    '/success'
  ];

  // Set true only if your confirmation page is genuinely reachable more than
  // once per conversion and you want every view counted. Leave false. The
  // submit marker below is not required in that mode.
  var COUNT_EVERY_VIEW = false;

  // A confirmation view counts only after a first-party form submit in this
  // tab, including single-page-app submits whose navigation the page itself
  // cancels. Without that handoff, a bookmark or typed visit to the
  // confirmation page is indistinguishable from a real redirect and would
  // count as a lead. Forms inside a cross-origin frame or hosted on an
  // external processor cannot set this marker. When a first-party form posts
  // out and returns, the marker still proves only the submit; use the tool's
  // own success event or a server-side send where rejection matters.
  var SUBMIT_KEY = '__ctThankYouSubmitV1';
  var SUBMIT_TTL_MS = 120000;

  var fired = {};

  function storeSubmitMarker() {
    try {
      window.sessionStorage.setItem(SUBMIT_KEY, JSON.stringify({
        time: Date.now(),
        path: window.location.pathname
      }));
    } catch (e) { /* storage unavailable — the confirmation stays uncounted */ }
  }

  function takeSubmitMarker() {
    try {
      var raw = window.sessionStorage.getItem(SUBMIT_KEY);
      if (!raw) return false;
      window.sessionStorage.removeItem(SUBMIT_KEY);
      var marker = JSON.parse(raw);
      if (!marker || typeof marker.time !== 'number') return false;
      if (Date.now() < marker.time || Date.now() - marker.time > SUBMIT_TTL_MS) return false;
      return typeof marker.path !== 'string' || marker.path !== window.location.pathname;
    } catch (e) {
      return false;
    }
  }

  // Capture phase, on purpose. React 17+ listens at the root element and
  // Vue's @submit.prevent listens on the form itself, so by the time a
  // bubble-phase document listener runs, their preventDefault has already
  // landed and defaultPrevented reads true — yet the form IS being submitted
  // (via fetch) and the router will push the confirmation path. Listening in
  // the capture phase means the marker is written before the page's own
  // handlers can cancel the navigation. The marker only pays out when a
  // confirmation path actually arrives within SUBMIT_TTL_MS, and any other
  // route change consumes it, so a submit that leads nowhere cannot arm a
  // later typed visit for long.
  document.addEventListener('submit', function (event) {
    try {
      var form = event && event.target;
      if (!form || (form.tagName || '').toLowerCase() !== 'form') return;
      // No defaultPrevented check: at capture time the page's own handlers
      // have not run yet, so it cannot tell a canceled submit from a normal
      // SPA one. The validity gate, the TTL and the consume-on-any-route
      // semantics bound what the marker can pay for.
      if (typeof form.checkValidity === 'function' && form.checkValidity() === false) return;
      storeSubmitMarker();
    } catch (e) {
      // Never throw back into the page's own form handling.
    }
  }, true);

  // The browser already knows whether this page load is a refresh or a
  // back/forward return rather than a fresh arrival. Navigation Timing
  // reports it; older WebKit only has the Level 1 field.
  function isRepeatPageLoad() {
    try {
      var perf = window.performance;
      if (!perf) return false;
      var entries = typeof perf.getEntriesByType === 'function' ?
        perf.getEntriesByType('navigation') : null;
      if (entries && entries.length && entries[0].type) {
        return entries[0].type === 'reload' || entries[0].type === 'back_forward';
      }
      if (perf.navigation) {
        return perf.navigation.type === 1 || perf.navigation.type === 2;
      }
    } catch (e) { /* fall through */ }
    return false;
  }

  function matches(path) {
    var p = String(path || '').toLowerCase();
    for (var i = 0; i < THANK_YOU_PATHS.length; i++) {
      var want = String(THANK_YOU_PATHS[i] || '').toLowerCase();
      if (want && p.indexOf(want) === 0) return want;
    }
    return null;
  }

  function check(pageLoad) {
    try {
      var handoff = COUNT_EVERY_VIEW ? true : takeSubmitMarker();
      var path = window.location.pathname;
      var matched = matches(path);
      if (!matched) return;

      // The submit handoff is consumed by the next page or route, even when
      // that page is not a confirmation. An unrelated earlier submit cannot
      // arm a later direct visit. The in-memory guard then covers repeated
      // route checks in a single-page app.
      if (!COUNT_EVERY_VIEW && !handoff) return;
      if (!COUNT_EVERY_VIEW && fired[path]) return;
      fired[path] = true;
      if (!COUNT_EVERY_VIEW && pageLoad === true && isRepeatPageLoad()) return;

      window.dataLayer.push({
        event: 'thank_you_page_view',
        page_path: path,
        matched_rule: matched
      });
    } catch (e) {
      // Never throw back into the page.
    }
  }

  // Single-page apps are the reason this is not just a one-shot call. A
  // React, Vue or Next site changes the URL without a page load, so no
  // pageview ever fires and a thank-you page TRIGGER silently counts zero.
  // Wrapping history means we see those route changes too.
  function wrapHistory(method) {
    var original = window.history[method];
    if (typeof original !== 'function') return;
    window.history[method] = function () {
      var result = original.apply(this, arguments);
      try { setTimeout(check, 0); } catch (e) { /* ignore */ }
      return result;
    };
  }

  // A refresh or back/forward return to the confirmation page is suppressed
  // up front, before the history wrappers exist. Otherwise a router calling
  // replaceState on the same path before DOMContentLoaded would run check()
  // without pageLoad and count the repeat visit.
  try {
    var initialPath = window.location.pathname;
    if (!COUNT_EVERY_VIEW && matches(initialPath) && isRepeatPageLoad()) {
      fired[initialPath] = true;
    }
  } catch (e) { /* ignore */ }

  try {
    wrapHistory('pushState');
    wrapHistory('replaceState');
    window.addEventListener('popstate', function () { setTimeout(check, 0); });
  } catch (e) {
    // History API unavailable — the initial check below still runs.
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { check(true); });
  } else {
    check(true);
  }
})();
