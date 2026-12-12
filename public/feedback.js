// Sends the Send Feedback form (/feedback/) to the community Worker, with the page the visitor came from.
// A separate file because the site's Content Security Policy blocks inline scripts.
(() => {
  const form = document.getElementById('feedback');
  if (!form) return;
  const sent = document.getElementById('feedback-sent');
  const error = form.querySelector('.form-error');
  const button = form.querySelector('button[type=submit]');

  // The builder passes ?from=/#build; other pages are read from the referrer, which on our own site is the full address.
  let from = new URLSearchParams(location.search).get('from') || '';
  if (!from && document.referrer) {
    try {
      const r = new URL(document.referrer);
      if (r.origin === location.origin && r.pathname !== '/feedback/') from = r.pathname;
    } catch {}
  }
  // Only a page on this site is taken. The path is read the way a browser will read it (tabs and line breaks dropped,
  // \ as /), so one that would lead to another site is refused, and the link gets the full address that was checked.
  let to = null;
  if (from.startsWith('/')) {
    try {
      const u = new URL(from, location.origin);
      if (u.origin === location.origin) to = u;
    } catch {}
  }
  form.elements.page.value = to ? to.pathname + to.search + to.hash : '';
  if (to) {
    const back = sent.querySelector('.back-link');
    back.setAttribute('href', to.href);
    back.textContent = 'Back to Where You Were';
  }

  const show = (msg) => { error.textContent = msg; error.hidden = !msg; };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const message = form.elements.message.value.trim();
    const email = form.elements.email.value.trim();
    if (message.length < 5) { show('Write a few more words so we know what you mean.'); form.elements.message.focus(); return; }
    if (email && !form.elements.email.checkValidity()) { show('That email address doesn\'t look right. You can also leave it blank.'); form.elements.email.focus(); return; }
    show('');
    button.disabled = true;
    button.textContent = 'Sending…';
    const unreachable = 'We couldn\'t reach the server. Check your connection and try again.';
    // A request that hangs is given up on after 10 seconds, like the alert calls (src/alerts.ts). A browser from before
    // AbortSignal.timeout (Safari before 16, Chrome before 103, Firefox before 100) sends it with no limit, as before.
    const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(10000) : undefined;
    try {
      let res;
      try {
        res = await fetch(`${form.dataset.api}/api/feedback`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ message, email, page: form.elements.page.value, website: form.elements.website.value }),
          ...(signal ? { signal } : {}),
        });
      } catch {
        // No connection, or time ran out: the browser's own words for it never reach the page.
        show(unreachable);
        return;
      }
      const body = await res.json().catch(() => ({}));
      // Time ran out while the answer was still arriving: there is no answer to read.
      if (signal && signal.aborted) { show(unreachable); return; }
      // Only a reason given as text is shown; anything else (a table, a list, nothing) gets the general line.
      const reason = body && typeof body.error === 'string' ? body.error : '';
      if (!res.ok) { show(reason || 'Something went wrong. Please try again.'); return; }
      form.hidden = true;
      sent.hidden = false;
      sent.querySelector('h2').focus();
    } catch {
      show('Something went wrong. Please try again.');
    } finally {
      button.disabled = false;
      button.textContent = 'Send Feedback';
    }
  });
})();
