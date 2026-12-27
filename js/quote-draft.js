/* Lifetime of the unsent quote draft. It holds personal details, so it lives only in this tab
   (sessionStorage), for at most 24 hours, and is removed on logout or when the session ends. */
(function () {
  "use strict";
  const DRAFT = "ap_quote_draft", EXPIRED = "ap_quote_expired", RETRY = "ap_quote_retry";
  const USER = "ap_signed_in", ENDED_AT = "ap_signed_out_at"; // no personal details in these
  const MAX_AGE = 24 * 60 * 60 * 1000;
  const listeners = [];
  const get = (store, key) => { try { return window[store].getItem(key); } catch (_) { return null; } };
  const set = (store, key, value) => { try { window[store].setItem(key, value); } catch (_) {} };
  const drop = (store, key) => { try { window[store].removeItem(key); } catch (_) {} };

  // Earlier versions kept the draft in localStorage, where every tab and later visitor could read it.
  drop("localStorage", DRAFT);

  const isExpired = (at) => !(Date.now() - at < MAX_AGE && at - Date.now() < 60000);
  const clear = () => { drop("sessionStorage", DRAFT); drop("sessionStorage", RETRY); };

  function peek() {
    const raw = get("sessionStorage", DRAFT);
    if (!raw) return null;
    let draft = null;
    try { draft = JSON.parse(raw); } catch (_) {}
    if (!draft || !Array.isArray(draft.fields) || typeof draft.at !== "number") { clear(); return null; }
    if (draft.at < Number(get("localStorage", ENDED_AT))) { clear(); return null; } // logged out since, in another tab
    if (isExpired(draft.at)) { clear(); set("sessionStorage", EXPIRED, "1"); return null; }
    return draft;
  }

  function end() {
    clear();
    drop("sessionStorage", EXPIRED);
    drop("localStorage", USER);
    set("localStorage", ENDED_AT, String(Date.now()));
    listeners.forEach((listener) => listener());
  }

  function seen(userId) {
    const previous = get("localStorage", USER);
    if (previous && previous !== userId) end();
    set("localStorage", USER, userId);
  }

  window.APDraft = {
    isExpired, clear, end, seen,
    save(fields) {
      drop("sessionStorage", EXPIRED);
      set("sessionStorage", DRAFT, JSON.stringify({ at: Date.now(), fields }));
    },
    // Call only for a signed-in customer. The first account to open a draft becomes its owner.
    restore(userId) {
      const draft = peek();
      if (!draft) {
        const expired = !!get("sessionStorage", EXPIRED);
        drop("sessionStorage", EXPIRED);
        return { expired };
      }
      if (draft.owner && draft.owner !== userId) { clear(); return {}; }
      draft.owner = userId;
      set("sessionStorage", DRAFT, JSON.stringify(draft));
      return { fields: draft.fields, at: draft.at };
    },
    pending: () => !!(peek() || get("sessionStorage", EXPIRED)),
    watch(client, onEnd) {
      if (onEnd) listeners.push(onEnd);
      client.auth.onAuthStateChange((event, session) => {
        if (session) seen(session.user.id);
        else if (event === "SIGNED_OUT") end();
        // No session at page load: expired only if the stored sign-in is gone too (not just offline).
        else if (event === "INITIAL_SESSION" && get("localStorage", USER) && !get("localStorage", client.auth.storageKey)) end();
      });
    }
  };

  // Pages outside the sign-in flow drop a draft no account has claimed, so it cannot reach the next visitor.
  if (document.currentScript.hasAttribute("data-discard-pending")) {
    const draft = peek();
    if (draft && !draft.owner) clear();
  } else {
    peek();
  }
})();
