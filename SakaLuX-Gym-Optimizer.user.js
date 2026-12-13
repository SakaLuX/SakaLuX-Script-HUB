// ==UserScript==
// @name         SakaLuX Gym Optimizer
// @namespace    https://sakalux.ro/
// @version      1.7.20
// @description  Safe Gym stat planner with confirmed-only gym suggestions. TornPDA/Tampermonkey.
// @author       SakaLuX
// @match        https://www.torn.com/*
// @grant        none
// @license      All Rights Reserved
// @homepageURL  https://github.com/SakaLuX/SakaLuX-Script-HUB
// @supportURL   https://github.com/SakaLuX/SakaLuX-Script-HUB/issues
// @downloadURL  https://raw.githubusercontent.com/SakaLuX/SakaLuX-Script-HUB/main/SakaLuX-Gym-Optimizer.user.js
// @updateURL    https://raw.githubusercontent.com/SakaLuX/SakaLuX-Script-HUB/main/SakaLuX-Gym-Optimizer.meta.js
// ==/UserScript==

// Gym bootstrap: publish proof of script execution before Shared Core or UI initializes.
;(() => {
  try {
    const id='gym-optimizer',v='1.7.20',root=document.documentElement;
    if(!root)return;
    root.setAttribute('data-sakalux-installed-'+id,v);
    root.setAttribute('data-sakalux-gym-boot','loaded');
    let marker=document.getElementById('sakalux-module-bridge-'+id);
    if(!marker){marker=document.createElement('span');marker.id='sakalux-module-bridge-'+id;marker.hidden=true;root.appendChild(marker)}
    marker.dataset.version=v;
    marker.dataset.stage='loaded';
    addEventListener('error',event=>{
      const source=String(event.filename||'');
      if(source.includes('SakaLuX-Gym-Optimizer')||source.includes('sakalux-gym')){
        root.setAttribute('data-sakalux-gym-boot','error');
        marker.dataset.stage='error';
      }
    });
  } catch(e) {}
})();

/* SakaLuX Shared Core — BEGIN */
/* SakaLuX Shared Core v1 - shared runtime
 * Source-only module. Not installed directly by users.
 * Embedded into each managed userscript by the validated release pipeline.
 * Keep runtime behavior consistent when TornPDA loads scripts in any order.
 */
(() => {
  'use strict';

  const g = globalThis;
  const CORE_VERSION = '1.2.9';
  const NS = 'SakaLuXCore';

  const SETTINGS_CATALOG = Object.freeze([
    { match: /Account Auditor/i, id: 'account-auditor', version: 1, keys: ['SakaLuX_AUDITOR_SETTINGS_V3'] },
    { match: /Bazaar Smart Pricer/i, id: 'bazaar-smart-pricer', version: 1, keys: ['SakaLuX_BAZAAR_SMART_PRICER_SETTINGS'] },
    { match: /Bazaar Thanker/i, id: 'bazaar', version: 1, keys: ['sakalux_bazaar_thanker_v5'] },
    { match: /Bounty Hunter/i, id: 'bounty-hunter', version: 1, keys: ['SLX_BOUNTY_SETTINGS_V3','SLX_BOUNTY_WATCH_V1','SLX_BOUNTY_BLACK_V1','SLX_BOUNTY_CACHE_V2','SLX_BOUNTY_USER_CACHE_V1','SLX_BOUNTY_FF_CACHE_V1','SLX_BOUNTY_SCAN_STATE_V1'] },
    { match: /Chat Intelligence/i, id: 'chat-intelligence', version: 1, keys: ['SLX_CHAT_CFG4'] },
    { match: /Company Intelligence/i, id: 'company-intelligence', version: 1, keys: ['sak_ci:mode', 'sak_ci:tab', 'sak_ci:compact', 'sak_ci:enabled'] },
    { match: /Elimination Assistant/i, id: 'elimination-assistant', version: 1, keys: ['slx_elim_ui_v1'] },
    { match: /Enhancer Guard/i, id: 'enhancer', version: 1, keys: ['SakaLuX_EG_FAVORITES'] },
    { match: /Market Intelligence/i, id: 'market-intelligence', version: 1, keys: ['SakaLuX_MI_SETTINGS_V2'] },
    { match: /Mission Rewards/i, id: 'mission-rewards', version: 1, keys: ['SakaLuX_MR_SETTINGS_V1'] },
    { match: /Script Hub/i, id: 'script-hub', version: 1, keys: ['SakaLuX_HUB_SETTINGS_V16'] },
    { match: /Stock Manager/i, id: 'stock-manager-advisor', version: 1, keys: ['SLX_STOCK_PRESETS', 'SLX_STOCK_BENEFIT_VALUES'] },
    { match: /SakaLuX Suite/i, id: 'suite', version: 1, keys: ['sakalux_master_suite_settings_v1'] }
  ]);

  function currentScriptSettingsDefinition() {
    let name = '';
    try { name = String(g.GM_info?.script?.name || ''); } catch {}
    return SETTINGS_CATALOG.find(entry => entry.match.test(name)) || null;
  }

  function currentTransportEnvironment() {
    let gm = null;
    try { if (typeof GM_xmlhttpRequest === 'function') gm = GM_xmlhttpRequest; } catch {}
    return {
      pda: typeof g.PDA_httpGet === 'function' ? g.PDA_httpGet.bind(g) : null,
      gm,
      fetch: typeof g.fetch === 'function' ? g.fetch.bind(g) : null
    };
  }

  // Older embedded userscripts may execute after a newer module in TornPDA.
  // Never downgrade an already loaded Shared Core just because versions differ.
  function compareCoreVersion(a, b) {
    const parse = value => String(value || '').split('.').map(x => Number(x));
    const left = parse(a), right = parse(b);
    if (!left.length || left.some(x => !Number.isFinite(x))) return -1;
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
      const diff = (left[i] || 0) - (right[i] || 0);
      if (diff) return diff > 0 ? 1 : -1;
    }
    return 0;
  }

  if (g[NS]?.version && compareCoreVersion(g[NS].version, CORE_VERSION) >= 0) {
    g[NS].api?.registerEnvironment?.(currentTransportEnvironment());
    g[NS].settings?.autoGuardCurrentScript?.();
    if (!g.SakaLuXPerf && g[NS].perf) g.SakaLuXPerf = g[NS].perf;
    return;
  }

  const timers = new Map();
  const listeners = new Set();
  let routeKey = '';
  let routeEpoch = 0;
  let routerBound = false;
  let routeAbortHook = null;

  const perf = {
    debounce(key, fn, wait = 220) {
      const old = timers.get(key);
      if (old) clearTimeout(old);
      const id = setTimeout(() => {
        timers.delete(key);
        fn();
      }, Math.max(120, Number(wait) || 220));
      timers.set(key, id);
      return id;
    },
    idle(fn, timeout = 700) {
      if (typeof requestIdleCallback === 'function') return requestIdleCallback(fn, { timeout });
      return setTimeout(fn, 32);
    },
    unrelated(records) {
      return Array.isArray(records) && records.length > 0 && records.every(record => {
        const node = record?.target;
        const target = node?.nodeType === 1 ? node : node?.parentElement;
        return !!target?.closest?.('#chat-box,[id^="chat-box"],[class*="chat-box"],[class*="chatBox"],#sakalux-standalone-dock,[id^="sakalux-inline-footer-"]');
      });
    }
  };

  const hub = {
    installed() {
      if (typeof document === 'undefined') return false;
      const html = document.documentElement;
      const body = document.body;
      return !!(
        g.SakaLuXScriptHub ||
        document.getElementById('sakalux-hub-button') ||
        document.getElementById('sakalux-hub-top-skull') ||
        document.getElementById('sakalux-hub-nav-skull') ||
        document.getElementById('sakalux-hub-panel') ||
        document.getElementById('sakalux-hub-style') ||
        html?.getAttribute('data-sakalux-hub-installed') === '1' ||
        body?.getAttribute('data-sakalux-hub-installed') === '1' ||
        html?.getAttribute('data-sakalux-hub-active') === '1' ||
        body?.getAttribute('data-sakalux-hub-active') === '1'
      );
    }
  };

  const storage = {
    get(key, fallback = null) {
      try {
        const raw = localStorage.getItem(key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch { return fallback; }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch { return false; }
    },
    remove(key) {
      try {
        localStorage.removeItem(key);
        return true;
      } catch { return false; }
    }
  };

  const settings = (() => {
    const statuses = new Map();
    const prefix = 'SakaLuX_SettingsSchema::';
    const backupPrefix = 'SakaLuX_SettingsBackup::';

    function normalizeDefinition(definition = {}) {
      const id = String(definition.id || '').trim();
      const version = Math.max(1, Math.floor(Number(definition.version) || 1));
      const keys = [...new Set((definition.keys || []).map(String).filter(Boolean))];
      if (!id) throw new Error('Settings schema id is required');
      if (!keys.length) throw new Error(`Settings schema ${id} has no storage keys`);
      return { ...definition, id, version, keys };
    }

    function readJson(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw == null ? fallback : JSON.parse(raw);
      } catch { return fallback; }
    }

    function writeJson(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; }
      catch { return false; }
    }

    function snapshot(keys) {
      const values = {};
      for (const key of keys) {
        try {
          const raw = localStorage.getItem(key);
          if (raw != null) values[key] = raw;
        } catch {}
      }
      return values;
    }

    function validateAndRecover(def, backup) {
      const recovered = [];
      const reset = [];
      const valid = [];
      for (const key of def.keys) {
        let raw = null;
        try { raw = localStorage.getItem(key); } catch {}
        if (raw == null) continue;
        try { JSON.parse(raw); valid.push(key); continue; } catch {}
        const previous = backup?.values?.[key];
        if (typeof previous === 'string') {
          try { JSON.parse(previous); localStorage.setItem(key, previous); recovered.push(key); continue; } catch {}
        }
        try { localStorage.removeItem(key); } catch {}
        reset.push(key);
      }
      return { recovered, reset, valid };
    }

    function register(definition = {}) {
      const def = normalizeDefinition(definition);
      const metaKey = prefix + def.id;
      const backupKey = backupPrefix + def.id;
      const previousMeta = readJson(metaKey, {}) || {};
      const previousVersion = Math.max(0, Math.floor(Number(previousMeta.version) || 0));
      const existingBackup = readJson(backupKey, null);
      const before = snapshot(def.keys);
      if (Object.keys(before).length) writeJson(backupKey, { version: previousVersion, at: Date.now(), values: before });
      const recovery = validateAndRecover(def, existingBackup);
      let migrated = false;
      let fallback = recovery.reset.length > 0;
      let error = '';

      if (previousVersion < def.version) {
        try {
          for (let target = previousVersion + 1; target <= def.version; target++) {
            const migrate = def.migrations?.[target];
            if (typeof migrate !== 'function') continue;
            for (const key of def.keys) {
              let raw = null;
              try { raw = localStorage.getItem(key); } catch {}
              if (raw == null) continue;
              const current = JSON.parse(raw);
              const next = migrate(current, { id: def.id, key, from: target - 1, to: target });
              if (next !== undefined) localStorage.setItem(key, JSON.stringify(next));
            }
          }
          migrated = previousVersion > 0 || Object.keys(before).length > 0;
        } catch (err) {
          error = String(err?.message || err);
          fallback = true;
          for (const key of def.keys) {
            const raw = before[key];
            try { if (raw == null) localStorage.removeItem(key); else localStorage.setItem(key, raw); } catch {}
          }
        }
      }

      const nextMeta = {
        schema: 'sakalux-settings-schema-v1', id: def.id, version: error ? previousVersion : Math.max(previousVersion, def.version),
        updatedAt: Date.now(), migrated, fallback, recovered: recovery.recovered, reset: recovery.reset,
        error: error || null
      };
      writeJson(metaKey, nextMeta);
      statuses.set(def.id, Object.freeze({ ...nextMeta }));
      return statuses.get(def.id);
    }

    function status(id) { return statuses.get(String(id)) || readJson(prefix + String(id), null); }
    function diagnostics() { return Object.freeze(Object.fromEntries([...statuses.entries()])); }
    function autoGuardCurrentScript() {
      const def = currentScriptSettingsDefinition();
      if (!def) return null;
      try { return register(def); }
      catch (err) {
        const failed = Object.freeze({ schema: 'sakalux-settings-schema-v1', id: def.id, version: 0, fallback: true, error: String(err?.message || err) });
        statuses.set(def.id, failed);
        return failed;
      }
    }

    return Object.freeze({ register, status, diagnostics, autoGuardCurrentScript, catalog: SETTINGS_CATALOG });
  })();

  const router = {
    key(loc = g.location) {
      if (!loc) return '';
      return `${loc.pathname || ''}${loc.search || ''}${loc.hash || ''}`;
    },
    epoch() { return routeEpoch; },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    check(loc = g.location) {
      const next = this.key(loc);
      if (next === routeKey) return false;
      const prev = routeKey;
      routeKey = next;
      routeEpoch++;
      try { routeAbortHook?.({ previous: prev, current: next, epoch: routeEpoch }); } catch (err) { console.error('[SakaLuXCore router abort]', err); }
      for (const fn of [...listeners]) {
        try { fn({ previous: prev, current: next, epoch: routeEpoch }); } catch (err) { console.error('[SakaLuXCore router]', err); }
      }
      return true;
    },
    bind() {
      if (routerBound || typeof g.addEventListener !== 'function') return false;
      const signal = () => this.check();
      g.addEventListener('hashchange', signal, { passive: true });
      g.addEventListener('popstate', signal, { passive: true });
      routerBound = true;
      return true;
    }
  };

  const dock = {
    ORDER: Object.freeze([
      'enhancer','bazaar','bazaar-smart-pricer','bounty-hunter','mission-rewards','market-intelligence',
      'elimination-assistant','company-intelligence','chat-intelligence','stock-manager-advisor','account-auditor'
    ]),
    dedupe(registrations = []) {
      return [...new Map(registrations.filter(Boolean).map(r => [r.id, r])).values()];
    },
    sort(registrations = []) {
      const order = this.ORDER;
      return this.dedupe(registrations).sort((a, b) => {
        const ai = order.indexOf(a.id), bi = order.indexOf(b.id);
        const ar = ai < 0 ? Number.MAX_SAFE_INTEGER : ai;
        const br = bi < 0 ? Number.MAX_SAFE_INTEGER : bi;
        return ar - br || String(a.name || a.id).localeCompare(String(b.name || b.id));
      });
    }
  };

  const api = (() => {
    const inflight = new Map();
    const responseCache = new Map();
    const queue = [];
    const routeControllers = new Set();
    const env = { pda: null, gm: null, fetch: null };
    const stats = {
      requests: 0,
      networkRequests: 0,
      cacheHits: 0,
      deduped: 0,
      retries: 0,
      failures: 0,
      aborted: 0,
      timeouts: 0,
      rateLimited: 0
    };
    let active = 0;
    let maxConcurrent = 4;
    let sequence = 0;

    function registerEnvironment(next = {}) {
      if (typeof next.pda === 'function') env.pda = next.pda;
      if (typeof next.gm === 'function') env.gm = next.gm;
      if (typeof next.fetch === 'function') env.fetch = next.fetch;
      if (typeof g.PDA_httpGet === 'function') env.pda = g.PDA_httpGet.bind(g);
      if (!env.fetch && typeof g.fetch === 'function') env.fetch = g.fetch.bind(g);
      return { pda: !!env.pda, gm: !!env.gm, fetch: !!env.fetch };
    }

    function makeError(message, code, extra = {}) {
      const err = new Error(message);
      err.code = code;
      Object.assign(err, extra);
      return err;
    }

    function sleep(ms) { return new Promise(resolve => setTimeout(resolve, Math.max(0, ms))); }

    function canonicalUrl(value) {
      const raw = String(value || '');
      try {
        const u = new URL(raw, g.location?.origin || 'https://www.torn.com');
        for (const key of ['ts', '_', 'cacheBust', 'cache_bust']) u.searchParams.delete(key);
        u.searchParams.sort();
        return u.toString();
      } catch { return raw; }
    }

    function requestKey(opts) {
      if (opts.key) return String(opts.key);
      return `${opts.method}|${canonicalUrl(opts.url)}|${opts.parse || 'text'}|${opts.credentials || ''}`;
    }

    function cacheRead(key) {
      const row = responseCache.get(key);
      if (!row) return null;
      if (row.expiresAt <= Date.now()) { responseCache.delete(key); return null; }
      return row.value;
    }

    function cacheWrite(key, value, ttl) {
      const ms = Math.max(0, Number(ttl) || 0);
      if (ms > 0) responseCache.set(key, { value, expiresAt: Date.now() + ms });
    }

    function enqueue(run, priority = 0) {
      return new Promise((resolve, reject) => {
        queue.push({ run, priority: Number(priority) || 0, sequence: sequence++, resolve, reject });
        queue.sort((a, b) => b.priority - a.priority || a.sequence - b.sequence);
        pump();
      });
    }

    function pump() {
      while (active < maxConcurrent && queue.length) {
        const job = queue.shift();
        active++;
        Promise.resolve().then(job.run).then(job.resolve, job.reject).finally(() => { active--; pump(); });
      }
    }

    function normalizePdaResponse(raw) {
      if (typeof raw === 'string') return { status: 200, text: raw };
      const status = Number(raw?.status || raw?.statusCode || 200) || 200;
      const value = raw?.responseText ?? raw?.body ?? raw?.data ?? raw;
      return { status, text: typeof value === 'string' ? value : JSON.stringify(value ?? null) };
    }

    function requestViaPda(opts) {
      return Promise.resolve(env.pda(opts.url, opts.headers || {})).then(normalizePdaResponse);
    }

    function requestViaGm(opts, controller) {
      return new Promise((resolve, reject) => {
        let settled = false;
        let handle = null;
        const finish = fn => value => { if (settled) return; settled = true; fn(value); };
        const onResolve = finish(resolve);
        const onReject = finish(reject);
        try {
          handle = env.gm({
            method: opts.method,
            url: opts.url,
            headers: opts.headers || {},
            data: opts.body == null ? undefined : opts.body,
            timeout: opts.timeout,
            onload: r => onResolve({ status: Number(r?.status || 200) || 200, text: String(r?.responseText ?? '') }),
            onerror: () => onReject(makeError('Network error', 'NETWORK')),
            ontimeout: () => onReject(makeError('Request timeout', 'TIMEOUT')),
            onabort: () => onReject(makeError('Request aborted', 'ABORTED'))
          });
        } catch (err) { onReject(err); return; }
        if (controller?.signal) {
          const abort = () => { try { handle?.abort?.(); } catch {} onReject(makeError('Request aborted', 'ABORTED')); };
          if (controller.signal.aborted) abort(); else controller.signal.addEventListener('abort', abort, { once: true });
        }
      });
    }

    async function requestViaFetch(opts, controller) {
      if (!env.fetch) throw makeError('No HTTP transport available', 'NO_TRANSPORT');
      let timeoutId = null;
      let timeoutController = controller;
      if (!timeoutController && typeof AbortController === 'function') timeoutController = new AbortController();
      if (opts.timeout > 0 && timeoutController) timeoutId = setTimeout(() => timeoutController.abort('timeout'), opts.timeout);
      try {
        const res = await env.fetch(opts.url, {
          method: opts.method,
          headers: opts.headers || {},
          body: opts.body == null ? undefined : opts.body,
          credentials: opts.credentials || 'omit',
          cache: opts.cacheMode || 'no-store',
          signal: timeoutController?.signal
        });
        return { status: Number(res?.status || 0), text: await res.text() };
      } catch (err) {
        if (timeoutController?.signal?.aborted) {
          const timedOut = timeoutController.signal.reason === 'timeout';
          throw makeError(timedOut ? 'Request timeout' : 'Request aborted', timedOut ? 'TIMEOUT' : 'ABORTED');
        }
        throw makeError(err?.message || 'Network error', 'NETWORK', { cause: err });
      } finally { if (timeoutId) clearTimeout(timeoutId); }
    }

    async function transport(opts, controller) {
      registerEnvironment(currentTransportEnvironment());
      if (opts.method === 'GET' && env.pda) return requestViaPda(opts);
      if (env.gm) return requestViaGm(opts, controller);
      return requestViaFetch(opts, controller);
    }

    function retryableStatus(status) { return status === 429 || status === 408 || status >= 500; }
    function retryableError(err) { return ['NETWORK', 'TIMEOUT'].includes(err?.code); }

    function tornError(data) {
      const raw = data?.error;
      if (!raw) return null;
      const message = String(raw?.error ?? raw?.message ?? raw ?? 'Torn API error');
      const apiCode = Number(raw?.code);
      const lower = message.toLowerCase();
      const isRateLimit = apiCode === 5 || /too many|rate.?limit|requests per/i.test(lower);
      const isInvalidKey = [2, 12, 13, 16].includes(apiCode) || /invalid.*key|key.*invalid|incorrect.*key/i.test(lower);
      return { message, apiCode: Number.isFinite(apiCode) ? apiCode : null, isRateLimit, isInvalidKey };
    }

    async function networkRequest(opts, startEpoch) {
      let attempt = 0;
      const retries = Math.max(0, Number(opts.retries) || 0);
      while (true) {
        if (opts.routeScoped && router.epoch() !== startEpoch) throw makeError('Stale route request', 'STALE_ROUTE');
        const controller = opts.routeScoped && typeof AbortController === 'function' ? new AbortController() : null;
        if (controller) routeControllers.add(controller);
        try {
          stats.networkRequests++;
          const result = await transport(opts, controller);
          if (opts.routeScoped && router.epoch() !== startEpoch) throw makeError('Stale route request', 'STALE_ROUTE');
          const status = Number(result?.status || 0);
          if (status >= 200 && status < 300) return String(result?.text ?? '');
          if (status === 429) stats.rateLimited++;
          if (attempt < retries && retryableStatus(status)) {
            stats.retries++;
            await sleep((Number(opts.retryBase) || 400) * (2 ** attempt));
            attempt++;
            continue;
          }
          throw makeError(`HTTP ${status || 0}`, 'HTTP', { status, retryable: retryableStatus(status) });
        } catch (err) {
          if (err?.code === 'ABORTED' || err?.code === 'STALE_ROUTE') { stats.aborted++; throw err; }
          if (err?.code === 'TIMEOUT') stats.timeouts++;
          if (attempt < retries && retryableError(err)) {
            stats.retries++;
            await sleep((Number(opts.retryBase) || 400) * (2 ** attempt));
            attempt++;
            continue;
          }
          throw err;
        } finally { if (controller) routeControllers.delete(controller); }
      }
    }

    function requestText(input = {}) {
      const opts = typeof input === 'string' ? { url: input } : { ...input };
      opts.url = String(opts.url || '');
      opts.method = String(opts.method || 'GET').toUpperCase();
      opts.timeout = Math.max(0, Number(opts.timeout ?? 15000));
      opts.retries = Math.max(0, Number(opts.retries ?? 2));
      opts.retryBase = Math.max(0, Number(opts.retryBase ?? 400));
      opts.parse = 'text';
      if (!opts.url) return Promise.reject(makeError('Request URL is required', 'INVALID_REQUEST'));

      stats.requests++;
      const key = requestKey(opts);
      const cacheable = opts.method === 'GET' && opts.body == null;
      if (cacheable && !opts.force) {
        const cached = cacheRead(key);
        if (cached != null) { stats.cacheHits++; return Promise.resolve(cached); }
      }
      if (cacheable && inflight.has(key)) { stats.deduped++; return inflight.get(key); }

      const startEpoch = router.epoch();
      const promise = enqueue(() => networkRequest(opts, startEpoch), opts.priority)
        .then(text => { if (cacheable) cacheWrite(key, text, opts.ttl); return text; })
        .catch(err => { stats.failures++; throw err; })
        .finally(() => { if (inflight.get(key) === promise) inflight.delete(key); });
      if (cacheable) inflight.set(key, promise);
      return promise;
    }

    async function requestJson(urlOrOptions, options = {}) {
      const opts = typeof urlOrOptions === 'string' ? { ...options, url: urlOrOptions } : { ...(urlOrOptions || {}) };
      const text = await requestText(opts);
      let data;
      try { data = text ? JSON.parse(text) : null; }
      catch (err) { throw makeError('Invalid JSON response', 'INVALID_JSON', { cause: err }); }
      if (opts.throwApiError) {
        const info = tornError(data);
        if (info) {
          if (info.isRateLimit) stats.rateLimited++;
          throw makeError(info.message, 'TORN_API_ERROR', info);
        }
      }
      return data;
    }

    function clearCache(match = null) {
      if (match == null) { const size = responseCache.size; responseCache.clear(); return size; }
      const needle = String(match);
      let removed = 0;
      for (const key of [...responseCache.keys()]) if (key.includes(needle)) { responseCache.delete(key); removed++; }
      return removed;
    }

    function cancelRouteScoped() {
      let count = 0;
      for (const controller of [...routeControllers]) { try { controller.abort('route-change'); count++; } catch {} }
      return count;
    }

    function configure(options = {}) {
      if (Number.isFinite(Number(options.maxConcurrent))) maxConcurrent = Math.max(1, Math.min(12, Math.floor(Number(options.maxConcurrent))));
      pump();
      return diagnostics();
    }

    function diagnostics() {
      return Object.freeze({
        ...stats,
        active,
        queued: queue.length,
        inflight: inflight.size,
        cacheEntries: responseCache.size,
        maxConcurrent,
        transports: { pda: !!env.pda, gm: !!env.gm, fetch: !!env.fetch }
      });
    }

    routeAbortHook = cancelRouteScoped;
    registerEnvironment(currentTransportEnvironment());
    return Object.freeze({ request: requestText, requestText, requestJson, clearCache, cancelRouteScoped, configure, diagnostics, registerEnvironment });
  })();

  const ui = {
    makeDraggable(element, options = {}) {
      if (!element || typeof window === 'undefined' || typeof element.addEventListener !== 'function') return null;
      if (element.dataset.slxDraggable === '1') return element._slxDragCleanup || null;
      const storageKey = String(options.storageKey || ('SLX_DRAG_POSITION_' + (element.id || 'BUTTON')));
      const padding = Math.max(0, Number(options.padding ?? 6));
      let drag = null;
      let suppressClick = false;
      let releaseClickTimer = 0;
      const viewport = () => ({
        width: Math.max(0, Number(window.visualViewport?.width || window.innerWidth || 0)),
        height: Math.max(0, Number(window.visualViewport?.height || window.innerHeight || 0))
      });
      const place = (x, y) => {
        const view = viewport();
        const width = Math.max(1, element.offsetWidth || 48);
        const height = Math.max(1, element.offsetHeight || 48);
        const left = Math.min(Math.max(padding, Number(x) || padding), Math.max(padding, view.width - width - padding));
        const top = Math.min(Math.max(padding, Number(y) || padding), Math.max(padding, view.height - height - padding));
        Object.assign(element.style, { left: left + 'px', top: top + 'px', right: 'auto', bottom: 'auto', touchAction: 'none', userSelect: 'none' });
        return { x: left, y: top };
      };
      try {
        const saved = JSON.parse(localStorage.getItem(storageKey) || 'null');
        if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) place(saved.x, saved.y);
      } catch {}
      const onPointerDown = event => {
        if (event.button != null && event.button !== 0) return;
        const rect = element.getBoundingClientRect();
        drag = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, offsetX: event.clientX - rect.left, offsetY: event.clientY - rect.top, moved: false };
        element.setPointerCapture?.(event.pointerId);
      };
      const onPointerMove = event => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        if (!drag.moved && Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5) return;
        drag.moved = true;
        event.preventDefault();
        place(event.clientX - drag.offsetX, event.clientY - drag.offsetY);
      };
      const onPointerUp = event => {
        if (!drag || event.pointerId !== drag.pointerId) return;
        element.releasePointerCapture?.(event.pointerId);
        if (drag.moved) {
          const rect = element.getBoundingClientRect();
          const position = place(rect.left, rect.top);
          try { localStorage.setItem(storageKey, JSON.stringify(position)); } catch {}
          suppressClick = true;
          clearTimeout(releaseClickTimer);
          releaseClickTimer = setTimeout(() => { suppressClick = false; }, 0);
        }
        drag = null;
      };
      const onClick = event => {
        if (!suppressClick) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      const onResize = () => {
        if (element.style.left && element.style.top) place(parseFloat(element.style.left), parseFloat(element.style.top));
      };
      element.dataset.slxDraggable = '1';
      element.addEventListener('pointerdown', onPointerDown);
      element.addEventListener('pointermove', onPointerMove);
      element.addEventListener('pointerup', onPointerUp);
      element.addEventListener('pointercancel', onPointerUp);
      element.addEventListener('click', onClick, true);
      window.addEventListener('resize', onResize);
      const cleanup = () => {
        clearTimeout(releaseClickTimer);
        element.removeEventListener('pointerdown', onPointerDown);
        element.removeEventListener('pointermove', onPointerMove);
        element.removeEventListener('pointerup', onPointerUp);
        element.removeEventListener('pointercancel', onPointerUp);
        element.removeEventListener('click', onClick, true);
        window.removeEventListener('resize', onResize);
        delete element.dataset.slxDraggable;
        delete element._slxDragCleanup;
      };
      element._slxDragCleanup = cleanup;
      return cleanup;
    },
    ensureDonationFooter(rootOrSelector, options = {}) {
      if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
      const root = typeof rootOrSelector === 'string' ? document.querySelector(rootOrSelector) : rootOrSelector;
      if (!root) return null;
      const moduleId = String(options.id || 'module').replace(/[^a-z0-9_-]/gi, '-').toLowerCase();
      const id = 'sakalux-inline-footer-' + moduleId;
      const existing = root.querySelector?.('#' + id) || document.getElementById(id);
      if (existing) { if (existing.parentElement !== root) root.appendChild(existing); return existing; }
      const profile = String(options.profile || 'https://www.torn.com/profiles.php?XID=2380374');
      const author = String(options.author || 'SakaLuX [2380374]');
      const showMoney = options.showMoney !== false;
      const showItems = options.showItems !== false;
      const moneyLabel = String(options.moneyLabel || '💸 SEND MONEY');
      const itemsLabel = String(options.itemsLabel || '🎁 SEND ITEMS');
      const inlineLayout = options.layout === 'inline';
      if (!document.getElementById('sakalux-shared-donation-footer-style')) {
        const style = document.createElement('style');
        style.id = 'sakalux-shared-donation-footer-style';
        style.textContent = `.slx-shared-donation{display:block!important;flex:0 0 50px!important;width:100%!important;height:50px!important;min-height:50px!important;margin:0!important;padding:0!important;box-sizing:border-box!important;overflow:hidden!important;border-top:1px solid rgba(255,255,255,.08)!important;background:#080d13!important;font-family:Inter,Arial,sans-serif!important}.slx-shared-donation *{box-sizing:border-box!important}.slx-shared-donation-actions{display:grid!important;grid-template-columns:1fr 1fr!important;gap:7px!important;height:28px!important;padding:4px 10px!important}.slx-shared-donation button{display:block!important;width:100%!important;height:20px!important;min-height:20px!important;margin:0!important;padding:0 4px!important;border:1px solid #2d3d50!important;border-radius:8px!important;background:#151f2a!important;color:#c5d2df!important;font:900 8px/1.2 Inter,Arial,sans-serif!important;letter-spacing:.04em!important;white-space:nowrap!important;box-shadow:none!important}.slx-shared-donation-made{height:22px!important;display:flex!important;align-items:center!important;justify-content:center!important;gap:3px!important;padding:0 6px!important;border-top:1px solid rgba(223,154,55,.52)!important;color:#df9a37!important;font:500 9px/20px Inter,Arial,sans-serif!important;white-space:nowrap!important}.slx-shared-donation-made a{color:#78aef2!important;font-weight:900!important;text-decoration:none!important}.slx-shared-donation.slx-shared-donation-inline{display:grid!important;grid-template-columns:minmax(0,1fr) auto!important;align-items:center!important;flex:0 0 29px!important;height:29px!important;min-height:29px!important}.slx-shared-donation-inline .slx-shared-donation-actions{height:29px!important;padding:4px 6px 4px 10px!important}.slx-shared-donation-inline .slx-shared-donation-made{height:29px!important;border-top:0!important;padding:0 10px 0 6px!important}`;
        (document.head || document.documentElement).appendChild(style);
      }
      const footer = document.createElement('div');
      footer.id = id;
      footer.className = 'slx-shared-donation' + (inlineLayout ? ' slx-shared-donation-inline' : '');
      const actions = document.createElement('div');
      actions.className = 'slx-shared-donation-actions';
      const actionDefinitions = [];
      if (showMoney) actionDefinitions.push(['money', moneyLabel]);
      if (showItems) actionDefinitions.push(['items', itemsLabel]);
      actions.style.gridTemplateColumns = `repeat(${Math.max(1, actionDefinitions.length)}, minmax(0, 1fr))`;
      for (const [actionName, actionLabel] of actionDefinitions) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.slxDonate = actionName;
        button.textContent = actionLabel;
        actions.appendChild(button);
      }
      const made = document.createElement('div');
      made.className = 'slx-shared-donation-made';
      made.appendChild(document.createTextNode('Made with ❤️ by '));
      const authorLink = document.createElement('a');
      authorLink.href = profile;
      authorLink.textContent = author;
      made.appendChild(authorLink);
      footer.append(actions, made);
      footer.addEventListener('click', event => {
        const action = event.target?.closest?.('[data-slx-donate]');
        const link = event.target?.closest?.('a');
        if (!action && !link) return;
        event.preventDefault();
        if (action && typeof options.onDonate === 'function') {
          try { options.onDonate(action.dataset.slxDonate, profile); return; } catch {}
        }
        if (typeof location !== 'undefined') location.href = profile;
      });
      root.appendChild(footer);
      return footer;
    },
    applyWorkspaceLayout(overlay, panel, options = {}) {
      if (!overlay || !panel || typeof window === 'undefined') return null;
      const top = Math.max(0, Number(options.top ?? 0));
      const bottom = Math.max(0, Number(options.bottom ?? 8));
      const side = Math.max(0, Number(options.side ?? 4));
      const maxWidth = Math.max(240, Number(options.maxWidth ?? 760));
      const radius = Math.max(0, Number(options.radius ?? 16));
      if (typeof document !== 'undefined' && !document.getElementById('sakalux-shared-workspace-layout-style')) {
        const style = document.createElement('style');
        style.id = 'sakalux-shared-workspace-layout-style';
        style.textContent = `[data-slx-workspace-layout="1"],[data-slx-workspace-layout="1"] *,[data-slx-workspace-panel="1"],[data-slx-workspace-panel="1"] *{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;filter:none!important}[data-slx-workspace-layout="1"]{background:transparent!important;background-image:none!important;box-shadow:none!important}`;
        (document.head || document.documentElement).appendChild(style);
      }
      overlay.dataset.slxWorkspaceLayout = '1';
      panel.dataset.slxWorkspacePanel = '1';
      const apply = () => {
        const vv = window.visualViewport;
        const width = Math.max(0, Number(vv?.width || window.innerWidth || 0));
        const height = Math.max(0, Number(vv?.height || window.innerHeight || 0));
        const offsetTop = Math.max(0, Number(vv?.offsetTop || 0));
        const offsetLeft = Math.max(0, Number(vv?.offsetLeft || 0));
        Object.assign(overlay.style, {
          position: 'fixed',
          inset: `0px 0px ${bottom}px 0px`,
          width: 'auto',
          height: 'auto',
          maxHeight: 'none',
          display: 'block',
          background: 'transparent',
          backdropFilter: 'none',
          WebkitBackdropFilter: 'none',
          boxShadow: 'none'
        });
        const usable = Math.max(240, height - top - bottom);
        const panelWidth = Math.min(maxWidth, Math.max(240, width - side * 2));
        Object.assign(panel.style, {
          position: 'fixed',
          top: (offsetTop + top) + 'px',
          bottom: 'auto',
          left: (offsetLeft + Math.max(side, (width - panelWidth) / 2)) + 'px',
          width: panelWidth + 'px',
          height: usable + 'px',
          maxHeight: usable + 'px',
          margin: '0',
          boxSizing: 'border-box',
          borderRadius: radius + 'px',
          overflow: 'hidden',
          boxShadow: 'none',
          backdropFilter: 'none',
          WebkitBackdropFilter: 'none'
        });
      };
      apply();
      const vv = window.visualViewport;
      vv?.addEventListener?.('resize', apply);
      vv?.addEventListener?.('scroll', apply);
      window.addEventListener?.('resize', apply);
      return () => {
        vv?.removeEventListener?.('resize', apply);
        vv?.removeEventListener?.('scroll', apply);
        window.removeEventListener?.('resize', apply);
        delete overlay.dataset.slxWorkspaceLayout;
        delete panel.dataset.slxWorkspacePanel;
      };
    },
    ensureSharedSkin() {
      if (typeof document === 'undefined' || typeof document.createElement !== 'function' || document.getElementById('sakalux-shared-hub-skin')) return;
      const st = document.createElement('style');
      st.id = 'sakalux-shared-hub-skin';
      st.textContent = `
:root{--slx-bg:#0b1118;--slx-card:#111a24;--slx-card2:#172331;--slx-border:#34465b;--slx-border-soft:rgba(255,255,255,.09);--slx-text:#edf3fa;--slx-muted:#93a4b7;--slx-blue:#4f8fe8;--slx-gold:#dfbd61;--slx-green:#55d98a;--slx-red:#ff6b78;--slx-shadow:0 16px 40px rgba(0,0,0,.46)}
body [id^="sakalux-"]:where(:not(#sakalux-hub-overlay, #sakalux-hub-panel, #sakalux-hub-overlay *, #sakalux-hub-panel *)) button,body [id^="slx-"] button,body [class^="sakalux-"] button,body [class*=" sakalux-"] button{border-radius:10px;box-shadow:inset 0 1px 0 rgba(255,255,255,.04);font-family:Inter,Arial,sans-serif;transition:border-color .15s ease,background .15s ease,transform .08s ease,opacity .15s ease}
body [id^="sakalux-"]:where(:not(#sakalux-hub-overlay, #sakalux-hub-panel, #sakalux-hub-overlay *, #sakalux-hub-panel *)) button:active,body [id^="slx-"] button:active{transform:scale(.985)}
body [id^="sakalux-"]:where(:not(#sakalux-hub-overlay, #sakalux-hub-panel, #sakalux-hub-overlay *, #sakalux-hub-panel *)) input,body [id^="sakalux-"]:where(:not(#sakalux-hub-overlay, #sakalux-hub-panel, #sakalux-hub-overlay *, #sakalux-hub-panel *)) select,body [id^="slx-"] input,body [id^="slx-"] select{border-radius:10px;border-color:#3a4d63;background:#151f2b;color:var(--slx-text);font-family:Inter,Arial,sans-serif}
body [id*="sakalux"]:where(:not(#sakalux-hub-overlay, #sakalux-hub-panel, #sakalux-hub-overlay *, #sakalux-hub-panel *))[id*="panel"],body [id*="sakalux"]:where(:not(#sakalux-hub-overlay, #sakalux-hub-panel, #sakalux-hub-overlay *, #sakalux-hub-panel *))[id*="modal"],body [id*="slx"][id*="panel"],body [id*="slx"][id*="modal"],body #slx-stock-inline{font-family:Inter,Arial,sans-serif;color:var(--slx-text);border-color:var(--slx-border);box-shadow:var(--slx-shadow)}
body [id^="sakalux-"]:where(:not(#sakalux-hub-overlay, #sakalux-hub-panel, #sakalux-hub-overlay *, #sakalux-hub-panel *)) .header,body [id^="sakalux-"]:where(:not(#sakalux-hub-overlay, #sakalux-hub-panel, #sakalux-hub-overlay *, #sakalux-hub-panel *)) .head,body [id^="slx-"] .header,body [id^="slx-"] .head{background:radial-gradient(circle at 12% -20%,rgba(79,143,232,.18),transparent 42%),linear-gradient(155deg,#18212d 0%,#101720 72%);border-color:var(--slx-border-soft)}
body [id^="sakalux-"]:where(:not(#sakalux-hub-overlay, #sakalux-hub-panel, #sakalux-hub-overlay *, #sakalux-hub-panel *)) .card,body [id^="slx-"] .card{border-color:var(--slx-border-soft);background:linear-gradient(180deg,rgba(19,28,39,.98),rgba(11,17,24,.98))}
@media(max-width:700px){body [id^="sakalux-"]:where(:not(#sakalux-hub-overlay, #sakalux-hub-panel, #sakalux-hub-overlay *, #sakalux-hub-panel *)) button,body [id^="slx-"] button{min-height:36px}body [id^="sakalux-"]:where(:not(#sakalux-hub-overlay, #sakalux-hub-panel, #sakalux-hub-overlay *, #sakalux-hub-panel *)) input,body [id^="sakalux-"]:where(:not(#sakalux-hub-overlay, #sakalux-hub-panel, #sakalux-hub-overlay *, #sakalux-hub-panel *)) select,body [id^="slx-"] input,body [id^="slx-"] select{min-height:36px}}
`;
      (document.head || document.documentElement).appendChild(st);
    }
  };

  const logger = {
    debug(...args) { if (storage.get('SakaLuX_DEBUG', false)) console.debug('[SakaLuX]', ...args); },
    warn(...args) { console.warn('[SakaLuX]', ...args); },
    error(...args) { console.error('[SakaLuX]', ...args); }
  };

  const core = Object.freeze({ version: CORE_VERSION, perf, hub, storage, settings, router, dock, api, ui, logger });

  g[NS] = core;
  g.SakaLuXPerf = perf;
  settings.autoGuardCurrentScript();
  routeKey = router.key();
  ui.ensureSharedSkin();
})();
/* SakaLuX Shared Core — END */
(() => {
  'use strict';
  // Register in a DOM bridge visible across userscript execution contexts.
  // Do this before the duplicate-instance guard: legacy live instances can still be detected.
  try {
    const ver='1.7.20',id='gym-optimizer';
    const html=document.documentElement;
    html?.setAttribute('data-sakalux-installed-'+id,ver);
    let node=document.getElementById('sakalux-module-bridge-'+id);
    if(!node){node=document.createElement('span');node.id='sakalux-module-bridge-'+id;node.hidden=true;(document.body||html)?.appendChild(node)}
    node.dataset.version=ver;
  }catch{}
  if (window.SakaLuXGymOptimizer) return;
  const KEY='slx_gym_optimizer_v1';
  const stats=['Strength','Speed','Defense','Dexterity'];
  const defaults={mode:'SakaLuX',weights:{Strength:0.8,Speed:1,Defense:0,Dexterity:1.25},values:{Strength:0,Speed:0,Defense:0,Dexterity:0},history:[],enabled:true};
  const presets={
    Balanced:[1,1,1,1],
    '3-stat (Defense dump)':[1,1,0,1],
    '3-stat (Dexterity dump)':[1,1,1,0],
    '2-stat (Str/Dex)':[1,0,0,1],
    '2-stat (Speed/Dex)':[0,1,0,1],
    // Strategy labels are adjustable starting templates, NOT purported StatForge equations.
    Baldr:[0.8,1,0,1],
    Hank:[1,1,1,0],
    SakaLuX:[0.8,1,0,1.25],
    Custom:[1,1,1,1]
  };
  let saved={};try{saved=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{}
  const legacy=saved.mode==='Aec3';
  const state={...defaults,...saved,mode:legacy?'SakaLuX':(saved.mode||defaults.mode),values:{...defaults.values,...saved.values},weights:legacy?{Strength:0.8,Speed:1,Defense:0,Dexterity:1.25}:{...defaults.weights,...saved.weights}};
  if(legacy)try{localStorage.setItem(KEY,JSON.stringify(state))}catch{}
  const save=()=>localStorage.setItem(KEY,JSON.stringify(state));
  const onGym=()=>/gym\.php/i.test(location.href)||/\bGym\b/i.test(document.title)&&/torn/i.test(location.host);
  const fmt=n=>Math.round(Number(n)||0).toLocaleString('en-US');
  const css=document.createElement('style');
  css.textContent='#slx-gym-toggle{position:fixed;right:10px;bottom:80px;z-index:2147483000;padding:9px 13px;background:#164d62;color:white;border:1px solid #59b9d5;border-radius:13px;font-weight:800}#slx-gym-panel{position:relative;z-index:1;width:100%;inset:auto;max-width:100%;margin:12px 0;background:#131923;color:#e8edf4;border:1px solid #52667a;border-radius:14px;display:flex;flex-direction:column;font:14px Arial,sans-serif;box-sizing:border-box;overflow:hidden}#slx-gym-panel[hidden],#slx-gym-toggle[hidden]{display:none!important}#slx-gym-panel .body{max-height:none!important}#slx-gym-panel .head button{display:none}#slx-gym-panel .head{display:flex;justify-content:space-between;padding:14px;background:#212c3b;font-weight:800}#slx-gym-panel .body{padding:12px;overflow:auto;flex:1}#slx-gym-panel input,#slx-gym-panel select{background:#0c1017;color:white;border:1px solid #52667a;border-radius:7px;padding:7px;max-width:100%;box-sizing:border-box}#slx-gym-panel button{background:#24566a;color:white;border:1px solid #557a8d;border-radius:8px;padding:8px;cursor:pointer}#slx-gym-panel .stat{display:grid;grid-template-columns:1fr 112px 64px;gap:6px;margin:7px 0;align-items:center}#slx-gym-panel .hint{font-size:12px;color:#aebdca;line-height:1.5}#slx-gym-panel .notice{padding:10px;background:#243544;border-radius:10px;margin:12px 0}';
  css.textContent += '#slx-gym-panel .slx-g-title{color:#888!important;font-size:12px!important;letter-spacing:2px!important;font-weight:bold!important;border-bottom:1px solid #333!important;padding:9px 0 5px!important;margin:8px 0!important}#slx-gym-panel{display:block!important;min-height:0!important;height:auto!important;overflow:visible!important;margin:8px 0 12px!important;border-radius:10px!important;background:#1b1b1b!important;border:1px solid #424242!important}#slx-gym-panel[hidden]{display:none!important}#slx-gym-panel .head{padding:8px 11px!important;font-size:13px!important;background:#303030!important;align-items:center}#slx-gym-panel .body{display:block!important;padding:10px!important;overflow:visible!important;flex:none!important}#slx-gym-panel .stat{grid-template-columns:minmax(65px,1fr) 90px 52px!important;gap:5px!important;margin:4px 0!important}#slx-gym-panel input,#slx-gym-panel select{padding:5px!important;font-size:13px!important;min-width:0!important}#slx-gym-panel .notice{margin:6px 0!important;padding:9px!important;border-left:3px solid #428cbe!important;background:#282828!important;font-size:13px!important}#slx-gym-panel .hint{font-size:11px!important;line-height:1.3!important}#slx-gym-panel .settings{display:none}#slx-gym-panel.expanded .settings{display:block}#slx-gym-panel .head button{display:inline-block!important;padding:4px 9px!important;font-size:12px!important}#slx-gym-panel .summary{font-size:12px;color:#c8d3dc;margin:5px 0}#slx-gym-panel .actions{display:flex;flex-wrap:wrap;gap:5px}#slx-gym-panel button{padding:6px!important;font-size:12px!important}';
  css.textContent += '#slx-gym-panel{font:13px Arial,sans-serif!important;background:#1b1b1b!important;color:#ddd!important;border:1px solid #383838!important;border-radius:6px!important;margin:10px 0!important;padding:8px 12px!important;box-shadow:none!important;position:relative!important;height:auto!important;max-height:none!important;z-index:1!important}#slx-gym-panel .head{background:transparent!important;color:#bbb!important;border-bottom:1px solid #383838!important;padding:8px 2px!important;letter-spacing:1px;font-size:13px!important}#slx-gym-panel .body{padding:4px!important;background:transparent!important;overflow:visible!important}#slx-gym-panel .notice{background:#262626!important;border:1px solid #383838!important;border-left:4px solid #4b96c3!important;color:#ddd!important;border-radius:6px!important;margin:8px 0!important;padding:12px 10px!important;font-size:13px!important}#slx-gym-panel .hint{color:#b1b1b1!important}#slx-gym-panel .settings{border-top:1px solid #393939!important;padding-top:8px}#slx-gym-panel .stat{margin:5px 0!important}#slx-gym-panel[hidden]{display:none!important}';
  css.textContent += '#slx-gym-panel{position:static!important;inset:auto!important;top:auto!important;left:auto!important;right:auto!important;bottom:auto!important;transform:none!important;float:none!important;clear:both!important;display:block!important;width:100%!important;max-width:100%!important;height:auto!important;min-height:0!important;overflow:visible!important;margin:12px 0!important;isolation:isolate!important}#slx-gym-panel[hidden]{display:none!important}';
  css.textContent += '#slx-gym-panel .slx-g-stat{margin:10px 1px!important}#slx-gym-panel .slx-g-statline{display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:13px!important}#slx-gym-panel .slx-g-track{height:9px;border-radius:8px;background:#343434;margin:5px 0;overflow:hidden}';
  css.textContent += '#slx-gym-panel{background:#1c1c1c!important;color:#ddd!important;border:1px solid #303030!important;border-radius:7px!important;padding:5px 9px!important;margin:8px 0 14px!important;font:12px Arial,sans-serif!important;line-height:1.25!important}#slx-gym-panel .head{background:transparent!important;border-bottom:1px solid #363636!important;padding:7px 3px!important;font-size:12px!important}#slx-gym-panel .body{padding:5px 3px!important}#slx-gym-panel .notice{padding:7px 9px!important;margin:5px 0 9px!important;border-radius:5px!important;font-size:12px!important}#slx-gym-panel .slx-g-title{padding:5px 0 3px!important;margin:6px 0!important;font-size:11px!important}#slx-gym-panel .slx-g-stat{margin:7px 1px!important}#slx-gym-panel .slx-g-statline{font-size:12px!important}#slx-gym-panel .slx-g-track{height:7px!important;margin:4px 0!important}#slx-gym-panel .hint{font-size:11px!important;line-height:1.25!important}#slx-gym-panel button,#slx-gym-panel select{font-size:12px!important;padding:4px 6px!important}';
  css.textContent += '#slx-gym-panel{padding:0!important;background:#171717!important;border:1px solid #343434!important;border-top:3px solid #67b9eb!important;border-radius:5px!important;color:#ccc!important;font:12px Arial,sans-serif!important;overflow:hidden!important}#slx-gym-panel>.head{display:none!important}#slx-gym-panel .body{padding:0!important}#slx-gym-panel .sf-top{display:flex;justify-content:space-between;align-items:center;padding:13px 17px 12px;background:#171717;font-size:17px;letter-spacing:2px;border-bottom:1px solid #050505}#slx-gym-panel .sf-top strong{color:#78bdf0}#slx-gym-panel .sf-top span{color:#888;font-size:10px;letter-spacing:1px}#slx-gym-panel .sf-tabs{display:flex;justify-content:space-around;gap:1px;border-bottom:1px solid #070707;background:#161616}#slx-gym-panel .sf-tabs button{background:transparent!important;border:0!important;color:#888!important;padding:8px 3px!important;font-weight:bold!important;letter-spacing:1px!important;font-size:10px!important;flex:1}#slx-gym-panel .sf-tabs button.active{color:#6db9e5!important;border-bottom:2px solid #67baff!important}#slx-gym-panel .sf-overview{display:flex;justify-content:space-between;padding:20px 16px 12px;gap:7px}#slx-gym-panel .sf-eyebrow,#slx-gym-panel .sf-section{color:#999;letter-spacing:2px;font-size:11px;font-weight:bold}#slx-gym-panel .sf-ratio{display:flex;gap:9px;align-items:center;margin-top:9px}#slx-gym-panel .sf-ratio>b{font-size:40px;color:#f2bc32}#slx-gym-panel .sf-ratio span{font-weight:bold}#slx-gym-panel .sf-ratio small{display:block;color:#999}#slx-gym-panel .sf-total{font-size:28px;font-weight:bold;color:#78bafb;margin:6px 0}#slx-gym-panel .sf-gain{font-size:10px;letter-spacing:1px;color:#49cc83;font-weight:bold}#slx-gym-panel .sf-section{border-top:1px solid #323232;margin:9px 17px;padding-top:9px}#slx-gym-panel .sf-card{background:#242424;border:1px solid #3a3a3a;border-left:4px solid #5fb8ee;margin:6px 17px 14px;padding:12px 15px;border-radius:5px;line-height:1.4;color:#aaa;font-weight:600}#slx-gym-panel .sf-main{font-size:19px;font-weight:900;margin-bottom:3px}#slx-gym-panel .sf-purple{color:#b58dd8}#slx-gym-panel .sf-gold{color:#e9c247;margin-top:5px}#slx-gym-panel .sf-cap{display:flex;justify-content:space-between;margin:8px 0;font-size:13px}#slx-gym-panel .sf-card p{font-size:11px;color:#999;font-weight:400;margin-top:10px}#slx-gym-panel .sf-stat{margin:9px 17px 13px}#slx-gym-panel .sf-statline{display:flex;align-items:baseline;gap:7px;font-weight:800;font-size:14px}#slx-gym-panel .sf-statline small{font-size:10px;color:#aaa}#slx-gym-panel .sf-statline b{margin-left:auto;font-size:12px}#slx-gym-panel .sf-track{height:9px;border-radius:10px;background:#303030;margin:6px 0;overflow:hidden}#slx-gym-panel .sf-track>div{height:100%;border-radius:9px}#slx-gym-panel .sf-statmessage{font-size:11px;color:#aaa}#slx-gym-panel .sf-settings{padding:8px 16px 17px}#slx-gym-panel .sf-edit{display:grid;grid-template-columns:1fr 100px 58px;gap:5px;margin:7px 0;align-items:center}#slx-gym-panel .sf-edit input{min-width:0}#slx-gym-panel select{max-width:70%}';
  css.textContent += '#slx-gym-panel .sf-hrow{display:grid;grid-template-columns:1.1fr repeat(4,1fr) 1fr;gap:3px;text-align:center;align-items:center;padding:9px 1px;border-bottom:1px solid #303030;font-size:11px;font-weight:800}#slx-gym-panel .sf-history{margin:12px 15px;overflow-x:auto}#slx-gym-panel .sf-hrow small{display:block;color:#43cc84;font-size:10px}#slx-gym-panel .sf-hhead{color:#9a9a9a;font-size:9px;letter-spacing:0}#slx-gym-panel .sf-history-actions{display:flex;flex-direction:column;margin:12px 16px;gap:8px}#slx-gym-panel .sf-export{padding:5px 16px 20px}#slx-gym-panel .sf-export pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#242424;border:1px solid #3b3b3b;padding:12px;font:11px/1.5 monospace;color:#c7c7c7}#slx-gym-panel .sf-export button{width:100%;border:0!important;letter-spacing:1px!important}#slx-gym-panel .sf-info{padding:4px 4px 16px}#slx-gym-panel .sf-info p{padding:0 16px;line-height:1.6;font-weight:600;font-size:13px}#slx-gym-panel .sf-three{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:12px 16px}#slx-gym-panel .sf-three div{background:#242424;border:1px solid #414141;padding:9px 2px;text-align:center;font-size:9px;color:#aaa}#slx-gym-panel .sf-three strong{display:block;font-size:22px;color:#e5ba54}';
  css.textContent += '#slx-gym-panel{max-height:none!important;overflow:visible!important;touch-action:pan-y!important}#slx-gym-panel .body{height:auto!important;max-height:none!important;overflow:visible!important;touch-action:pan-y!important}#slx-gym-panel .sf-card{padding:8px 10px!important;margin:5px 12px 9px!important}#slx-gym-panel .sf-overview{padding:11px 12px 5px!important}#slx-gym-panel .sf-section{margin:5px 12px!important;padding-top:5px!important}#slx-gym-panel .sf-stat{margin:6px 12px 9px!important}#slx-gym-panel .sf-top{padding:8px 12px!important}#slx-gym-panel .sf-tabs button{padding:6px 2px!important}#slx-gym-panel .sf-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:7px}#slx-gym-panel .sf-feedback{font-size:11px;color:#b7c9d3}';
  css.textContent += '#slx-gym-panel .sf-estimate{font-size:11px;color:#b0bbc3;margin-top:7px}#slx-gym-panel .sf-actions button{font-size:11px!important}';

  css.textContent += '#slx-gym-panel .slx-order-row .slx-dump-value{color:#ec6873!important;font-weight:900}#slx-gym-panel .slx-order-row strong{display:block;min-width:0}#slx-gym-panel .slx-multiplier-grid label{color:#909090!important}#slx-gym-panel .slx-multiplier-grid label span{font-weight:900}#slx-gym-panel .slx-stat-bonuses{padding:6px 3px;display:flex;flex-direction:column;gap:6px}#slx-gym-panel .slx-bonus-line{font-size:14px;font-weight:800;display:flex;align-items:center;gap:4px}#slx-gym-panel .slx-bonus-line small{font-size:10px;font-weight:500;color:#949da4;margin-left:auto}#slx-gym-panel .slx-perk-list details{padding:5px 0}#slx-gym-panel .slx-perk-list summary{cursor:pointer;font-size:11px}';
  css.textContent += '#slx-gym-panel .slx-settings-panel{padding:5px 6px 18px;background:#171717;color:#dedede}#slx-gym-panel .slx-settings-panel .sf-section{letter-spacing:2px;color:#888;font-weight:800;font-size:12px;margin:16px 0 8px}#slx-gym-panel .slx-choice-list{display:flex;flex-direction:column;gap:1px;margin-bottom:14px}#slx-gym-panel .slx-choice-list button{background:transparent!important;border:0!important;border-radius:4px;color:#c2c2c2;font-weight:800;letter-spacing:1px;padding:7px 4px;text-align:center}#slx-gym-panel .slx-choice-list button.slx-selected{color:#61b6ed!important;background:#202d37!important}#slx-gym-panel .slx-settings-help{color:#a1a1a1;font-size:12px;line-height:1.4;margin:4px 0 10px}#slx-gym-panel .slx-order-list{display:flex;flex-direction:column;gap:5px}#slx-gym-panel .slx-order-row{display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:center;background:#252525;padding:10px 11px;border-radius:5px;font-size:12px}#slx-gym-panel .slx-order-row>span{color:#888;font-weight:800}#slx-gym-panel .slx-order-row>b{color:#bcbcbc}#slx-gym-panel .slx-multiplier-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:10px 0}#slx-gym-panel .slx-multiplier-grid label{font-weight:800;font-size:11px;line-height:1.4}#slx-gym-panel .slx-multiplier-grid input{width:100%;display:block;margin-top:6px;background:#292929;color:#e6e6e6;border:1px solid #4e4e4e;padding:9px}#slx-gym-panel #slx-save-custom{width:100%;background:transparent;border:0;font-weight:800;letter-spacing:1px}#slx-gym-panel .slx-settings-actions{display:flex;flex-wrap:wrap;gap:7px}#slx-gym-panel .slx-perk-list{color:#a3cbb9;font-size:12px}#slx-gym-panel .slx-light{background:#f3f4f5!important;color:#242424!important}#slx-gym-panel .slx-light .slx-order-row{background:#e3e6e9!important}#slx-gym-panel .slx-light .slx-choice-list button{color:#484848!important}#slx-gym-panel .slx-light .slx-settings-help{color:#444!important}';

  css.textContent += '#slx-gym-panel .slx-settings-panel{padding:2px 5px 10px!important}#slx-gym-panel .slx-settings-panel .sf-section{margin:9px 0 5px!important;padding:6px 0 4px!important;font-size:11px!important;letter-spacing:1.4px!important}#slx-gym-panel .slx-choice-list{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px!important;margin:2px 0 8px!important}#slx-gym-panel .slx-choice-list button{font-size:11px!important;letter-spacing:.3px!important;padding:7px 3px!important;background:#222!important;border:1px solid #343434!important;line-height:1.15!important}#slx-gym-panel .slx-choice-list button.slx-selected{background:#233745!important;border-color:#3c7697!important}#slx-gym-panel .slx-order-list{gap:3px!important}#slx-gym-panel .slx-order-row{padding:7px 8px!important;font-size:11px!important;grid-template-columns:minmax(95px,1fr) minmax(75px,1fr) auto!important}#slx-gym-panel .slx-multiplier-grid{gap:7px!important;margin:6px 0!important}#slx-gym-panel .slx-multiplier-grid input{padding:6px 7px!important;margin-top:3px!important}#slx-gym-panel .slx-settings-help{font-size:11px!important;line-height:1.35!important;margin:2px 0 6px!important}#slx-gym-panel .slx-settings-actions{display:grid!important;grid-template-columns:1fr 1fr;gap:4px!important}#slx-gym-panel .slx-settings-actions button{padding:8px 5px!important;font-size:11px!important}#slx-gym-panel #slx-gym-create-key{background:#27556b!important;border-color:#357c99!important;grid-column:1/-1;font-weight:800!important}#slx-gym-panel .slx-stat-bonuses{gap:3px!important}';

  css.textContent += '#slx-gym-panel .slx-multiplier-grid label{font-weight:800!important;min-width:0;overflow-wrap:anywhere}#slx-gym-panel .slx-settings-actions{grid-template-columns:repeat(2,minmax(0,1fr))!important}#slx-gym-panel #slx-gym-create-key{grid-column:auto!important;font-size:10px!important;padding:7px 2px!important}';
  css.textContent += '#slx-gym-panel .slx-choice-ratio,#slx-gym-panel .slx-choice-high,#slx-gym-panel .slx-choice-dump{display:grid!important;grid-template-columns:repeat(var(--slx-choice-count),minmax(0,1fr))!important;gap:3px!important}#slx-gym-panel .slx-choice-ratio button,#slx-gym-panel .slx-choice-high button,#slx-gym-panel .slx-choice-dump button{font-size:10px!important;min-width:0!important;padding:8px 1px!important;letter-spacing:0!important;white-space:nowrap!important;overflow:hidden!important;text-overflow:clip!important}#slx-gym-panel .slx-order-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(75px,auto)!important}#slx-gym-panel .slx-order-row .slx-order-stat{display:block!important;text-align:center!important;justify-self:stretch!important;min-width:0!important}#slx-gym-panel .slx-order-row>b{text-align:right!important}#slx-gym-panel .slx-perk-status-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin:6px 0 10px}#slx-gym-panel .slx-perk-source{padding:6px 3px;text-align:center;background:#252525;border-radius:5px;min-width:0}#slx-gym-panel .slx-perk-source span{display:block;color:#aaa;font-size:10px}#slx-gym-panel .slx-perk-source b{display:block;font-size:10px;margin-top:3px}#slx-gym-panel .slx-perk-present{color:#42d68c}#slx-gym-panel .slx-perk-empty{color:#c0c3c7}#slx-gym-panel .slx-perk-unknown{color:#e2a75d}#slx-gym-panel .slx-perk-coverage{font-size:11px;color:#9db9c7;margin-top:8px}';

  css.textContent += '#slx-gym-panel .slx-next-action{display:block!important;margin:12px 0 9px!important}#slx-gym-panel #slx-gym-next-action{display:block!important;width:100%!important;min-height:52px!important;padding:12px 9px!important;border-radius:12px!important;background:linear-gradient(145deg,#fff1a8 0%,#dab64b 24%,#916018 56%,#d9ad35 85%,#fff0a2 100%)!important;border:1px solid #fff0aa!important;box-shadow:0 0 0 1px #68450d,inset 0 1px 1px #fff0bd,0 5px 18px rgba(179,125,25,.35)!important;color:#261908!important;font-size:13px!important;font-weight:900!important;letter-spacing:.8px!important;text-shadow:0 1px rgba(255,255,240,.5)!important}#slx-gym-panel #slx-gym-next-action:disabled{filter:grayscale(.75)!important;opacity:.58!important;box-shadow:none!important}';

  css.textContent += '#slx-gym-panel .slx-auto-history{margin:4px 2px 8px!important;overflow-x:auto!important}#slx-gym-panel .slx-auto-history .sf-hrow{display:grid!important;grid-template-columns:.88fr 1fr 1fr 1fr 1fr .9fr!important;gap:2px!important;padding:10px 2px!important;align-items:start!important;text-align:center!important;border-bottom:1px solid #2d3136!important}#slx-gym-panel .slx-auto-history .sf-hhead{font-size:9px!important;padding:7px 2px!important;letter-spacing:0!important}#slx-gym-panel .slx-auto-history .sf-hhead b{font-size:9px!important;overflow:hidden!important}#slx-gym-panel .slx-hdate{color:#c4c6ca;font-size:11px;font-weight:800;padding-top:2px;white-space:nowrap}#slx-gym-panel .slx-hstat{font-size:14px;font-weight:900;line-height:1.15;text-align:center!important;white-space:nowrap!important}#slx-gym-panel .slx-htotal{color:#76bafa!important}#slx-gym-panel .slx-hgain{display:block!important;color:#47d48b!important;font-size:11px!important;font-weight:900!important;line-height:1.4!important}#slx-gym-panel .slx-history-footer{font-size:10px;text-align:center;color:#7f9b89;padding:6px 0 7px}#slx-gym-panel .slx-history-empty{font-size:12px;color:#a7b0bc;padding:12px 7px;line-height:1.4}#slx-gym-panel .sf-history-actions{margin:4px 4px 8px!important}#slx-gym-panel #slx-gym-clear{width:100%;background:linear-gradient(180deg,#843646,#4a202c)!important;border:1px solid #995069!important;border-radius:6px!important;letter-spacing:1px!important}';

  css.textContent += '#slx-gym-panel .slx-ratio-cap{display:grid!important;grid-template-columns:1fr auto!important;column-gap:7px!important;row-gap:1px!important;padding:9px 0!important;border-bottom:1px solid #30353b!important}#slx-gym-panel .slx-ratio-cap strong{grid-column:1/-1;font-size:11px!important;letter-spacing:.5px!important}#slx-gym-panel .slx-cap-need{color:#f5c75e!important}#slx-gym-panel .slx-cap-ok{color:#44d18c!important}#slx-gym-panel .slx-cap-dump{color:#ed768c!important}#slx-gym-panel .slx-special-gym-note{padding:9px!important;border-left:3px solid #d9ac46!important;background:#25231a!important;margin:10px 0 2px!important;line-height:1.45!important}';

  css.textContent += '#slx-gym-panel .slx-special-select{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;margin-bottom:10px}#slx-gym-panel .slx-special-select button{font-size:10px!important;min-height:35px!important;padding:6px 3px!important;background:#22272d!important;border:1px solid #3c4550!important;border-radius:6px!important;line-height:1.15!important;color:#d1d4da!important}#slx-gym-panel .slx-special-select button.active{background:#3d321b!important;color:#ffe29d!important;border-color:#d1a345!important;font-weight:900!important}';

  (document.head||document.documentElement).append(css);
  const toggle=document.createElement('button');toggle.id='slx-gym-toggle';toggle.textContent='GYM  [ENERGY] ';
  const panel=document.createElement('section');panel.id='slx-gym-panel';panel.hidden=true;
  panel.innerHTML='<div class="head"><span>SAKALUX GYM  -  v1.3.0</span><button data-settings>Settings v</button></div><div class="body"></div>';
  (document.body||document.documentElement).append(panel);
  toggle.hidden=true;
  const body=panel.querySelector('.body');
  const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  // Reading exact personal stats from arbitrary page text is ambiguous; manual values are authoritative.
  const target=()=>{
    const weights=stats.map(s=>Math.max(0,Number(state.weights[s])||0));
    const active=weights.map((w,i)=>w?i:-1).filter(x=>x>=0);
    if(!active.length)return null;
    const mean=Math.max(...active.map(i=>state.values[stats[i]]/weights[i]),1);
    const gaps=active.map(i=>({stat:stats[i],gap:Math.max(0,Math.ceil(mean*weights[i]-state.values[stats[i]]))}));
    gaps.sort((a,b)=>b.gap-a.gap);return gaps[0];
  };
  const GYM_LAST_VERIFIED_KEY='sakalux_gym_last_confirmed_v1';
  function knownGymName(text){
    const t=String(text||'').replace(/\s+/g,' ').trim().toLowerCase();
    return gymTable.find(g=>g[0].toLowerCase()===t)?.[0]||null;
  }
  function gymBannerName(){
    // Torn's visible "GYM NAME / You have N/M energy" banner is authoritative.
    // Parse the banner as a unit; do not depend on its internal span nesting.
    const energy=/You have\s*[\d,.]+\s*\/\s*[\d,.]+\s*energy/i;
    const matches=[];
    for(const el of document.querySelectorAll('div,section,header,article')){
      if(panel.contains(el))continue;
      const raw=String(el.innerText||el.textContent||'').replace(/\s+/g,' ').trim();
      if(raw.length>240||!energy.test(raw))continue;
      const names=gymTable.map(g=>g[0]).filter(n=>raw.toLowerCase().includes(n.toLowerCase()));
      if(names.length===1)matches.push({name:names[0],size:raw.length});
    }
    if(!matches.length)return null;
    matches.sort((a,b)=>a.size-b.size);
    // The smallest native element containing both labels is the active banner.
    return matches[0].name;
  }
  function selectedGymIconName(){
    // A selected icon often contains a gym emblem, not text: use only explicit
    // selected/active DOM state, with a full gym name from trusted title/alt.
    const active=[...document.querySelectorAll('[aria-selected="true"],[aria-current="true"],[data-selected="true"],[class*="selected"],[class*="active"]')]
      .filter(el=>!panel.contains(el));
    const names=new Set();
    for(const el of active){
      if(el.closest('#slx-gym-panel'))continue;
      const full=knownGymName(el.getAttribute('title')||el.getAttribute('aria-label')||el.getAttribute('data-gym-name')||el.textContent);
      if(full)names.add(full);
      for(const img of el.querySelectorAll('img[alt],img[title]')){
        const n=knownGymName(img.alt||img.title);
        if(n)names.add(n);
      }
    }
    return names.size===1?[...names][0]:null;
  }
  // Persist only a verified ACTIVE gym name. This is not an unlock list.
  // Any newly observed native selection takes precedence over the cache.
  const GYM_ACTIVE_CACHE_KEY='sakalux_gym_active_confirmed_v2';
  let activeGymProof=null;
  function readGymProof(){
    if(activeGymProof?.name)return activeGymProof;
    try{
      const saved=JSON.parse(localStorage.getItem(GYM_ACTIVE_CACHE_KEY)||'null');
      const name=knownGymName(saved?.name);
      if(name&&Number.isFinite(saved.at)&&Date.now()-saved.at<24*60*60*1000){
        activeGymProof={name,at:saved.at,fromStorage:true};
        return activeGymProof;
      }
    }catch{}
    return null;
  }
  // Evidence-led local progression ledger. Standard gyms are sequential: once
  // a later standard gym is positively active, previous standard stages are
  // remembered as reached, but paid membership / selectable controls are not
  // inferred. Never persist a locked icon as owned.
  const GYM_PROGRESS_CACHE_KEY='sakalux_gym_standard_progress_v1';
  function readGymProgress(){
    try{
      const data=JSON.parse(localStorage.getItem(GYM_PROGRESS_CACHE_KEY)||'null');
      if(!data||!Number.isInteger(data.highestIndex))return {highestIndex:-1,confirmed:[],explicitUnlocked:[]};
      return {highestIndex:Math.max(-1,Math.min(gymTable.length-1,data.highestIndex)),
        confirmed:Array.isArray(data.confirmed)?data.confirmed.filter(n=>!!knownGymName(n)):[],
        explicitUnlocked:Array.isArray(data.explicitUnlocked)?data.explicitUnlocked.filter(n=>!!knownGymName(n)):[]};
    }catch{return {highestIndex:-1,confirmed:[],explicitUnlocked:[]}}
  }
  function recordGymProgress(name){
    const index=gymTable.findIndex(g=>g[0]===name);
    if(index<0)return;
    const data=readGymProgress();
    const highestIndex=Math.max(data.highestIndex,index);
    const confirmed=[...new Set([...data.confirmed,name])];
    if(data.highestIndex===highestIndex&&data.confirmed.includes(name))return;
    try{localStorage.setItem(GYM_PROGRESS_CACHE_KEY,JSON.stringify({highestIndex,confirmed,explicitUnlocked:data.explicitUnlocked,at:Date.now()}))}catch{}
  }
  function recordExplicitGymUnlock(name){
    if(!knownGymName(name))return;
    const data=readGymProgress();
    if(data.explicitUnlocked.includes(name))return;
    data.explicitUnlocked.push(name);
    try{localStorage.setItem(GYM_PROGRESS_CACHE_KEY,JSON.stringify({...data,at:Date.now()}))}catch{}
  }
  function gymProgressSummary(){
    const data=readGymProgress();
    return {name:data.highestIndex>=0?gymTable[data.highestIndex][0]:null,
      count:Math.max(0,data.highestIndex+1),confirmed:data.confirmed,explicitUnlocked:data.explicitUnlocked};
  }

  function confirmedGym(){
    if(!onGym())return null;
    const title=gymBannerName();
    if(!title)return null; // Fail closed on ambiguous or missing native evidence.
    const previous=activeGymProof;
    activeGymProof={name:title,at:Date.now(),fromStorage:false};
    recordGymProgress(title);
    if(!previous||previous.name!==title||Date.now()-previous.at>60000){
      try{localStorage.setItem(GYM_ACTIVE_CACHE_KEY,JSON.stringify(activeGymProof))}catch{}
    }
    return title;
  }
  const statColors={Strength:'#ff8754',Speed:'#37c9d9',Defense:'#ab86ec',Dexterity:'#38cb78'};
  const statNumber=s=>Number(String(s).replace(/,/g,''))||0;
  function nativeStats(){
    const found={};
    // Extract values from each stat's own native training tile, rather than
    // searching arbitrary ancestors that may contain multiple stats or panels.
    for(const name of stats){
      const tile=nativeStatTile(name);
      const text=tile ? String(tile.innerText||tile.textContent||'').replace(/\s+/g,' ').trim() : '';
      const match=text.match(new RegExp('^'+name+'\\s*[:\\-]?\\s*([\\d,]+(?:\\.\\d+)?)(?=\\s|$)','i'));
      if(match){
        const value=statNumber(match[1]);
        if(Number.isFinite(value)&&value>0)found[name]=value;
      }
    }
    // Read-only fallback: exact visible native stat heading, independent of Train.
    if(onGym() && stats.some(n=>!found[n])){
      const labels=document.querySelectorAll('h2,h3,h4,span,div,strong,label');
      for(const el of labels){
        if(panel.contains(el)||el.closest('[id^="slx-"],[id^="sakalux-"]')||!el.getClientRects().length)continue;
        const label=String(el.innerText||el.textContent||'').trim();
        const name=stats.find(n=>!found[n]&&label.toLowerCase()===n.toLowerCase());
        if(!name)continue;
        for(let node=el.parentElement,depth=0;node&&depth<3;node=node.parentElement,depth++){
          if(node.contains(panel)||!node.getClientRects().length)break;
          const text=String(node.innerText||node.textContent||'').trim().replace(/\s+/g,' ');
          if(stats.some(n=>n!==name&&new RegExp('\\b'+n+'\\b','i').test(text)))break;
          const m=text.match(new RegExp('^'+name+'\\s*[:\\-]?\\s+((?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?)(?=\\s|$)','i'));
          if(m&&!/^\s*(?:%|energy|e\b|per\b)/i.test(text.slice(m[0].length))){
            const value=statNumber(m[1]);
            if(Number.isFinite(value)&&value>0)found[name]=value;
            break;
          }
        }
      }
    }
    return found;
  }
  function verifiedPlannerStats(live){
    const api={};
    if(gymApi.data && Date.now()-(gymApi.statsAt||0)<60000){
      for(const name of stats){
        const value=Number(gymApi.data[name.toLowerCase()]);
        if(Number.isFinite(value)&&value>0)api[name]=value;
      }
    }
    return {...api,...live};
  }
  function plannerStats(live){return {...state.values,...verifiedPlannerStats(live)};}
  function verifiedNextAction(live,gym){
    const actual=verifiedPlannerStats(live);
    if(!stats.every(n=>Number(actual[n])>0))return {label:'WAIT FOR VERIFIED STATS',disabled:true};
    return gymNextAction(recommendedTraining(actual)?.stat,gym);
  }
  function nativeTrainButtons(root){
    return [...root.querySelectorAll('button,input[type="button"],input[type="submit"],[role="button"],a,[class*="train" i]')].filter(b=>{
      if(panel.contains(b)||!b.getClientRects().length)return false;
      const labels=[b.innerText,b.textContent,b.value,b.getAttribute('aria-label'),b.getAttribute('title')];
      return labels.some(t=>/^train$/i.test(String(t||'').trim()));
    }).filter((b,_,all)=>!all.some(c=>c!==b&&b.contains(c)&&c.matches('button,input,[role="button"],a')));
  }
  function nativeStatTile(name){
    if(!onGym())return null;
    const matches=new Set();
    for(const button of nativeTrainButtons(document)){
      for(let node=button.parentElement,depth=0;node&&depth<9;depth++,node=node.parentElement){
        if(node.contains(panel)||node===document.body)break;
        const text=String(node.innerText||node.textContent||'').trim().replace(/\s+/g,' ');
        if(stats.some(other=>other!==name&&new RegExp('\\b'+other+'\\b','i').test(text)))break;
        const heading=[...node.querySelectorAll('span,div,strong,label,h2,h3,h4,b')].some(el=>new RegExp('^'+name+'(?:\\s*[:\\-]?\\s*[\\d,.]+)?$','i').test(String(el.innerText||el.textContent||'').trim()));
        if((heading||new RegExp('^'+name+'\\s*[\\d,.]+','i').test(text))&&/\d+\s*energy\s*per\s*train/i.test(text)&&nativeTrainButtons(node).length===1){matches.add(node);break;}
      }
    }
    return matches.size===1?[...matches][0]:null;
  }
  // Read the energy cost only from the native card belonging to this stat.
  // TornPDA can render the heading, cost and TRAIN button in sibling wrappers.
  function nativeGymEnergyCost(stat,tile){
    if(!tile)return null;
    const pattern=/(\d{1,3})\s*(?:energy|e)\s*(?:per|\/)\s*(?:train|training|rep(?:etition)?)/i;
    let node=tile;
    for(let depth=0;node&&depth<5;depth++,node=node.parentElement){
      if(node.contains(panel))break;
      const raw=String(node.innerText||node.textContent||'').replace(/\s+/g,' ').trim();
      // Avoid reading another stat's cost from a multi-card container.
      if(stats.some(other=>other!==stat&&new RegExp('\\b'+other+'\\s+[\\d,.]+','i').test(raw)))break;
      const match=raw.match(pattern);
      if(match){
        const cost=Number(match[1]);
        if(Number.isFinite(cost)&&cost>0&&cost<=150)return cost;
      }
    }
    return null;
  }
  function nativeRepetitionControl(stat){
    const tile=nativeStatTile(stat);
    if(!tile)return {tile:null,value:null,input:null,display:null};
    const input=tile.querySelector('input[type="number"],input[inputmode="numeric"],input[type="text"]');
    if(input&&!input.disabled&&!input.readOnly)
      return {tile,value:Number(input.value),input,display:null};
    // New TornPDA Gym uses a [-] NUMBER [+] selector, not a text input.
    const numerics=[...tile.querySelectorAll('span,div,button,[role="spinbutton"]')]
      .filter(el=>!el.closest('#slx-gym-panel')&&el.children.length<=1&&/^\d{1,3}$/.test((el.innerText||el.textContent||'').trim()));
    for(const el of numerics){
      const n=Number((el.innerText||el.textContent||'').trim());
      const parent=el.parentElement;
      if(!parent||n<0||n>999)continue;
      const siblings=[...parent.children].filter(ch=>ch!==el);
      const controls=siblings.filter(ch=>ch.matches?.('button,[role="button"]')||
        !!ch.querySelector?.('button,[role="button"]')||
        /left|right|minus|plus|arrow|increment|decrement/i.test(String(ch.className||'')+' '+String(ch.getAttribute?.('aria-label')||'')));
      if(controls.length>=2)return {tile,value:n,input:null,display:el};
    }
    return {tile,value:null,input:null,display:null};
  }
  function setNativeReps(stat,reps){
    const tile=nativeStatTile(stat);
    if(!tile)return false;
    const input=tile.querySelector('input[type="number"],input[inputmode="numeric"],input[type="text"]');
    if(!input||input.disabled||input.readOnly)return false;
    const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;
    if(!setter)return false;
    setter.call(input,String(Math.max(1,Math.min(999,Math.floor(reps)))));
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
    input.focus();
    return true;
  }
  function unlockedGymButton(name){
    const all=[...document.querySelectorAll('button,[role="button"]')].filter(b=>!panel.contains(b));
    return all.find(b=>{
      const label=(b.innerText||b.getAttribute('aria-label')||'').trim();
      if(!label.toLowerCase().includes(name.toLowerCase()))return false;
      const outer=(b.className||'')+' '+(b.parentElement?.className||'');
      const disabled=b.disabled||b.getAttribute('aria-disabled')==='true'||/locked|disabled|unavailable|purchase/i.test(outer);
      // Require affirmative unlock data; lack of a lock CSS class is not proof.
      const affirmative=b.dataset.unlocked==='true'||b.getAttribute('data-unlocked')==='true'||b.getAttribute('aria-label')?.toLowerCase().includes('unlocked');
      return Boolean(affirmative&&!disabled);
    })||null;
  }

  // Torn Wiki standard gym values (dots) and approximate energy for the NEXT gym.
  // Membership/unlock is never inferred from this list.
  const gymTable=[
    ['Premier Fitness',5,[2,2,2,2],200],['Average Joes',5,[2.4,2.4,2.8,2.4],500],
    ["Woody's Workout",5,[2.8,3.2,3,2.8],1000],['Beach Bods',5,[3.2,3.2,3.2,0],2000],
    ['Silver Gym',5,[3.4,3.6,3.4,3.2],2750],['Pour Femme',5,[3.4,3.6,3.6,3.8],3000],
    ['Davies Den',5,[3.7,0,3.7,3.7],3500],['Global Gym',5,[4,4,4,4],4000],
    ['Knuckle Heads',10,[4.8,4.4,4,4.2],6000],['Pioneer Fitness',10,[4.4,4.5,4.8,4.4],7000],
    ['Anabolic Anomalies',10,[5,4.5,5.2,4.5],8000],['Core',10,[5,5.2,5,5],11000],
    ['Racing Fitness',10,[5,5.4,4.8,5.2],12420],['Complete Cardio',10,[5.5,5.8,5.5,5.2],18000],
    ['Legs, Bums and Tums',10,[0,5.6,5.6,5.8],18100],['Deep Burn',10,[6,6,6,6],24140],
    ['Apollo Gym',10,[6,6.2,6.4,6.2],31260],['Gun Shop',10,[6.6,6.4,6.2,6.2],36610],
    ['Force Training',10,[6.4,6.6,6.4,6.8],46640],["Cha Cha's",10,[6.4,6.4,6.8,7],56520],
    ['Atlas',10,[7,6.4,6.4,6.6],67775],['Last Round',10,[6.8,6.6,7,6.6],84535],
    ['The Edge',10,[6.8,7,7,6.8],106305],["George's",10,[7.3,7.3,7.3,7.3],null]
  ];
  // A deliberately conservative detector: a displayed title is not proof of unlock.
  // The currently active gym is known usable; any other gym must be explicitly marked unlocked/owned
  // by Torn's own DOM before actions are permitted.
  function gymAvailability(){
    const activeName=confirmedGym(),progress=readGymProgress();
    const choices=new Map();
    // Previous standard gyms are recorded as reached for recommendations only.
    for(let i=0;i<=progress.highestIndex;i++){
      const name=gymTable[i][0];
      choices.set(name.toLowerCase(),{name,active:name===activeName,button:null,
        evidence:progress.confirmed.includes(name)?'previously active':'sequential progression',
        switchVerified:false});
    }
    for(const name of progress.explicitUnlocked){
      if(!choices.has(name.toLowerCase()))
        choices.set(name.toLowerCase(),{name,active:false,button:null,evidence:'saved explicit unlock',switchVerified:false});
    }
    if(activeName)choices.set(activeName.toLowerCase(),
      {name:activeName,active:true,button:null,evidence:'active native banner',switchVerified:true});
    const candidates=[...document.querySelectorAll('button,[role="button"],a')].filter(el=>!panel.contains(el));
    for(const el of candidates){
      const label=(el.textContent||el.getAttribute('aria-label')||'').trim().replace(/\s+/g,' ');
      const g=gymTable.find(g=>label.toLowerCase()===g[0].toLowerCase());
      if(!g)continue;
      const explicit=el.getAttribute('data-unlocked')==='true'||el.dataset?.unlocked==='true'
        ||el.getAttribute('aria-label')?.toLowerCase().includes('unlocked');
      const locked=el.disabled||el.getAttribute('aria-disabled')==='true'
        ||el.getAttribute('data-locked')==='true'
        ||/locked|disabled|unavailable|purchase/i.test(String(el.className||''));
      if(!explicit||locked)continue;
      recordExplicitGymUnlock(g[0]);
      const prior=choices.get(g[0].toLowerCase());
      choices.set(g[0].toLowerCase(),{name:g[0],active:g[0]===activeName,
        button:g[0]===activeName?null:el,evidence:'Torn explicit unlocked',
        switchVerified:true,...(prior?.active?{active:true,button:null}:{})});
    }
    return choices;
  }
  function bestAvailable(stat){
    const ix=stats.indexOf(stat);if(ix<0)return null;
    const owned=gymAvailability();
    return gymTable.filter(g=>g[2][ix]>0&&owned.has(g[0].toLowerCase()))
      .map(g=>({name:g[0],dot:g[2][ix],energy:g[1],...owned.get(g[0].toLowerCase())}))
      .sort((a,b)=>b.dot-a.dot)[0]||null;
  }
  function gymProgressPercent(nextName){
    if(!nextName)return null;
    const selectors='[class*="gym"],[data-testid*="gym"],[aria-label*="gym" i]';
    for(const node of document.querySelectorAll(selectors)){
      if(panel.contains(node))continue;
      // Only accept percent from an explicitly locked gym entry, not HUD XP.
      const locked=node.querySelector?.('[class*="lock"],[data-locked="true"],[aria-label*="locked" i]')||(/locked|lock/i.test(String(node.className||''))?node:null);
      if(!locked)continue;
      const text=String(node.textContent||'').trim();
      const matched=text.match(/\b(\d{1,3}(?:\.\d+)?)\s*%/);
      if(!matched)continue;
      const value=Number(matched[1]);
      if(!Number.isFinite(value)||value<0||value>100)continue;
      // Matching only against the named next gym is robust; icon-only locked
      // entries are not sufficient proof of which stage the 3% belongs to.
      const label=[node.getAttribute('aria-label'),node.getAttribute('title'),node.getAttribute('data-gym-name'),node.textContent].filter(Boolean).join(' ');
      if(label.toLowerCase().includes(nextName.toLowerCase()))
        return {value,source:'Torn locked '+nextName+' gym tile'};
    }
    return null;
  }
  function nextGymEstimate(){
    const current=confirmedGym(),idx=gymTable.findIndex(g=>g[0].toLowerCase()===String(current||'').toLowerCase());
    if(idx<0)return {text:'Current gym not verified. Select a gym in Torn to identify the next standard gym.'};
    if(idx>=gymTable.length-1)return {text:'George is the final standard gym: no further standard-gym unlock.'};
    const next=gymTable[idx+1],energy=gymTable[idx][3],progress=gymProgressPercent(next[0]),xp=gymCalc.xp();
    if(xp&&xp.remaining>=0)
      return {name:next[0],remaining:xp.remaining,source:'API',text:'Next: '+next[0]+' - '+fmt(xp.remaining)+' gym E remaining ('+xp.source+').'};
    if(Number.isFinite(energy)&&energy>0&&progress){
      const remaining=Math.max(0,Math.ceil(energy*(1-progress.value/100)));
      return {name:next[0],remaining,energy,source:'estimated',text:'Next: '+next[0]+' - approx. '+fmt(remaining)+' gym E remaining; '+progress.value.toFixed(1)+'% Gym progress. Stage total ~'+fmt(energy)+' E. Estimate only.'};
    }
    return {name:next[0],energy,source:'stage-only',text:'Next: '+next[0]+(energy?' - ~'+fmt(energy)+' gym E estimated for this whole stage. Remaining E requires verified Gym progress.':' - remaining energy unavailable.')};
  }
  function clickNativeTrain(stat){
    const tile=nativeStatTile(stat);
    if(!tile)return false;
    const train=nativeTrainButtons(tile).find(b=>!b.disabled&&b.getAttribute('aria-disabled')!=='true');
    if(!train)return false;
    train.click();return true;
  }

  // Perks are displayed only when returned by Torn API. An unknown stacking rule is
  // never silently converted into a claimed exact training bonus.
  let gymApi={status:'Not checked',data:null,at:0};
  const GYM_KEY_STORAGE='sakalux_gym_api_key_v1';
  const HUB_KEY_STORAGE='SakaLuX_HUB_TORN_API_KEY';
  const validGymKey=key=>/^[a-zA-Z0-9]{16}$/.test(key);
  // Explicit Gym key wins; removing it restores the Hub default immediately.
  function resolveGymApiKey(){
    try{
      const local=String(localStorage.getItem(GYM_KEY_STORAGE)||'').trim();
      if(validGymKey(local))return {key:local,source:'LOCAL'};
    }catch{}
    try{
      const h=window.SakaLuXScriptHub;
      const shared=typeof h?.getApiKey==='function'?String(h.getApiKey()||'').trim():'';
      if(validGymKey(shared))return {key:shared,source:'HUB'};
    }catch{}
    try{
      // Same storage name as the Hub; accessible even if Hub hasn't initialized.
      const shared=String(localStorage.getItem(HUB_KEY_STORAGE)||'').trim();
      if(validGymKey(shared))return {key:shared,source:'HUB'};
    }catch{}
    return {key:'',source:'NONE'};
  }
  function hubApiKey(){return resolveGymApiKey().key}
  function gymKeyLabel(){
    const resolved=resolveGymApiKey();
    return resolved.key?'API key source: '+resolved.source+' (configured; validation pending)':'API key source: NONE';
  }
  function savePersonalKey(key){
    const clean=String(key||'').trim();
    if(clean&&!/^[a-zA-Z0-9]{16}$/.test(clean))return false;
    try{
      if(clean)localStorage.setItem(GYM_KEY_STORAGE,clean);
      else localStorage.removeItem(GYM_KEY_STORAGE);
      return true;
    }catch{return false}
  }
  function registerGym(){
    try{
      const version='1.7.20',id='gym-optimizer';
      window.__SakaLuXInstalledVersions=window.__SakaLuXInstalledVersions||{};
      window.__SakaLuXInstalledVersions[id]=version;
      document.documentElement?.setAttribute('data-sakalux-installed-'+id,version);
      let bridge=document.getElementById('sakalux-module-bridge-'+id);
      if(!bridge){bridge=document.createElement('span');bridge.id='sakalux-module-bridge-'+id;bridge.hidden=true;(document.body||document.documentElement).appendChild(bridge)}
      bridge.dataset.version=version;
    }catch{}
  }
  function apiRequest(url){
    return new Promise((resolve,reject)=>{
      if(typeof GM_xmlhttpRequest==='function'){
        GM_xmlhttpRequest({method:'GET',url,timeout:12000,onload:r=>{try{resolve(JSON.parse(r.responseText))}catch(e){reject(e)}},onerror:()=>reject(new Error('Network error')),ontimeout:()=>reject(new Error('Timeout'))});
      } else fetch(url).then(r=>r.json()).then(resolve,reject);
    });
  }
  // Torn v1 returns separate *_perks arrays at the response root. Torn v2
  // returns categorized arrays under "perks". Both formats are supported.
  const GYM_PERK_CATEGORIES=['faction','education','property','company','job','book','merit','stock','enhancer'];
  function gymPerkCategoryData(){
    const from=[gymApi.perkData,gymApi.data].filter(Boolean);
    const result=new Map();
    const seen=new Set();
    for(const c of GYM_PERK_CATEGORIES)result.set(c,{present:false,entries:[]});
    for(const data of from){
      const roots=[data,data?.perks].filter(x=>x&&typeof x==='object');
      for(const root of roots)for(const [key,entries] of Object.entries(root)){
        if(!Array.isArray(entries))continue;
        const name=key.replace(/_perks$/,'').toLowerCase();
        if(!result.has(name))continue;
        const record=result.get(name);record.present=true;
        for(const entry of entries){
          const line=typeof entry==='string'?entry:String(entry?.description||entry?.name||entry?.text||'').trim();
          if(!line)continue;
          const identity=name+'|'+line;
          if(seen.has(identity))continue;
          seen.add(identity);record.entries.push(line);
        }
      }
    }
    return result;
  }
  function perkGroups(){
    return [...gymPerkCategoryData()].map(([group,info])=>({group,entries:info.entries.filter(t=>/gym|train|steadfast|stat gain/i.test(t))})).filter(x=>x.entries.length);
  }
  function gymPerkEffects(stat){
    const output=[];
    for(const {group,entries} of perkGroups())for(const line of entries){
      const lower=line.toLowerCase();
      if(!/(?:gym|training|train|steadfast)/.test(lower)||!/(?:gain|bonus|increase|steadfast)/.test(lower))continue;
      const statRefs=['strength','speed','defense','dexterity'].filter(n=>new RegExp('\\b'+n+'\\b','i').test(line));
      if(statRefs.length&&!statRefs.includes(stat.toLowerCase()))continue;
      const percentages=[...line.matchAll(/([+-]?\d+(?:\.\d+)?)\s*%/g)];
      if(!percentages.length){output.push({group,text:line,value:null});continue}
      const pct=Number(percentages[0][1]);
      if(!Number.isFinite(pct)||pct < -99 || pct > 200){output.push({group,text:line,value:null});continue}
      output.push({group,text:line,value:pct});
    }
    return output;
  }
  let gymApiRefreshPending=false;
  async function refreshGymApi(){
    if(gymApiRefreshPending)return;
    const {key,source}=resolveGymApiKey();
    if(!key){gymApi.status='No Hub or personal API key available';render();return}
    gymApiRefreshPending=true;
    gymApi.status='Loading';render();
    try{
      // A dedicated perks request works with legacy Torn API field layouts
      // and prevents other selections from hiding or overwriting perk data.
      const perks=await apiRequest('https://api.torn.com/user/?selections=perks&key='+encodeURIComponent(key));
      if(perks?.error)throw Error('Torn perks: '+(perks.error.error||'API error'));
      if(!perks||typeof perks!=='object')throw Error('Empty perks response');
      gymApi.perkData=perks;
      gymApi.at=Date.now();
      const categoryInfo=gymPerkCategoryData();
      const seen=[...categoryInfo].filter(([,info])=>info.present).length;
      gymApi.status='Updated via '+source+': '+seen+'/9 perk categories available';
      try{
        const data=await apiRequest('https://api.torn.com/user/?selections=bars,gym,battlestats&key='+encodeURIComponent(key));
        if(data&&!data.error){gymApi.data=data;gymApi.statsAt=Date.now();}
      }catch(e){} // Optional secondary context must not hide valid perk results.
    }catch(e){
      gymApi.status='Unavailable ('+source+'): '+String(e.message||e).replace(key,'[key]').slice(0,100);
    }
    gymApiRefreshPending=false;
    render();
  }
  function gymGainPercent(stat){
    const perks=gymPerkEffects(stat),known=perks.filter(x=>Number.isFinite(x.value));
    const factor=known.reduce((v,x)=>v*(1+x.value/100),1);
    return {known:known.length,unknown:perks.length-known.length,value:Math.round((factor-1)*10000)/100,perks};
  }
  function gymEnergy(){
    const d=gymApi.data||{},current=d.energy||d.bars?.energy;
    return Number(current?.current??current?.amount??d?.energy?.current);
  }
  function reliableGymEnergy(){
    // Read Torn's *live* Gym banner first. This is the source visible as:
    // "You have 15/150 energy" directly under "Legs, Bums and Tums".
    // It remains readable while the viewport is scrolled to the script panel.
    const rx=/You have\s*(\d{1,4})\s*\/\s*(\d{1,4})\s*energy/i;
    const gymNames=gymTable.map(g=>g[0].toLowerCase());
    const matches=[];
    for(const el of document.querySelectorAll('div,span,p,strong,[class*="gym" i]')){
      if(panel.contains(el)||el.children.length>5)continue;
      const content=String(el.innerText||el.textContent||'').replace(/\s+/g,' ').trim();
      if(content.length>350)continue;
      const m=content.match(rx);
      if(!m)continue;
      const value=Number(m[1]),max=Number(m[2]);
      if(!Number.isFinite(value)||!Number.isFinite(max)||max<1||value<0||value>max)continue;
      // Prefer the smallest native banner that contains a recognizable gym name.
      let context=el;
      for(let i=0;context&&i<3;i++,context=context.parentElement){
        if(panel.contains(context))break;
        const text=String(context.innerText||context.textContent||'').slice(0,400).toLowerCase();
        if(gymNames.some(n=>text.includes(n))){
          matches.push({value,max,source:'Torn Gym banner',size:content.length});
          break;
        }
      }
    }
    if(matches.length){matches.sort((x,y)=>x.size-y.size);return matches[0]}
    // The HUD also exposes an energy bar in many TornPDA layouts.
    for(const node of document.querySelectorAll('[aria-label*="energy" i],[title*="energy" i],[data-testid*="energy" i],[class*="energyBar"],[class*="energy-bar"]')){
      if(panel.contains(node))continue;
      const text=[node.getAttribute('aria-label'),node.getAttribute('title'),node.textContent].filter(Boolean).join(' ');
      const match=text.match(/(?:energy\s*:?\s*)?(\d{1,4})\s*\/\s*(\d{2,4})/i);
      if(match&&Number(match[2])>=Number(match[1]))return {value:Number(match[1]),max:Number(match[2]),source:'Torn HUD'};
    }
    // API is a last resort and can be stale between regen and training.
    const val=gymApi.data?.bars?.energy?.current??gymApi.data?.energy?.current??gymApi.data?.energy?.amount;
    const updated=gymApi.at;
    if(val!==undefined&&val!==null&&val!==''&&Number.isFinite(Number(val))&&Number(val)>=0
       &&updated&&Date.now()-updated<30000)
      return {value:Number(val),source:'recent Torn API'};
    return null;
  }
  function safeReps(stat){
    const energy=gymEnergy();
    // An exact limit cannot be inferred from a displayed ratio alone because
    // special-gym criteria vary. Conservatively avoid automatic cap extrapolation.
    const tile=nativeStatTile(stat);
    const input=tile?.querySelector('input[type="number"],input[inputmode="numeric"],input[type="text"]');
    const cost=Number(tile?.getAttribute('data-energy-cost'));
    if(!Number.isFinite(energy)||energy<1||!Number.isFinite(cost)||cost<=0)return null;
    return Math.max(0,Math.min(999,Math.floor(energy/cost)));
  }
  function specialGymSafety(actual){
    const high=Number(actual.Dexterity)||0;
    const secondary=Math.max(Number(actual.Strength)||0,Number(actual.Speed)||0);
    if(!high||!secondary)return 'Ratio safety not verified  -  missing stats';
    const ratio=high/secondary;
    return 'DEX / highest secondary = '+ratio.toFixed(3)+'x. Gym eligibility must still be checked in Torn.';
  }

  const gymCalc={
    num(v){const n=Number(v);return Number.isFinite(n)?n:null},
    // Changes to gym XP are derived only from exposed fields; API shapes vary across v1/v2.
    xp(){
      const g=gymApi.data?.gym||{};
      const progress=g.progress||g.experience||g.gym_experience||{};
      const direct=this.num(g.energy_remaining??g.energy_to_next??progress.energy_remaining);
      if(direct!==null&&direct>=0)return {remaining:direct,source:'API energy remaining'};
      const total=this.num(progress.required??progress.next_required??g.next_required);
      const current=this.num(progress.current??progress.value??g.gym_experience_current);
      if(total!==null&&current!==null&&total>=current)return {remaining:total-current,source:'API gym experience'};
      return null;
    },
    modifiers(stat){return gymPerkEffects(stat)},
    gain(stat,rep=1){
      const st=Number(gymApi.data?.[stat.toLowerCase()]??state.values[stat]);
      const happiness=Number(gymApi.data?.happy?.current??gymApi.data?.bars?.happy?.current);
      const gym=confirmedGym();const row=gymTable.find(g=>g[0].toLowerCase()===String(gym||'').toLowerCase());
      if(!row||!Number.isFinite(st)||st<=0||!Number.isFinite(happiness)||happiness<0)return null;
      const idx=stats.indexOf(stat),dots=row[2][idx];if(!dots)return null;
      const effects=this.modifiers(stat);
      if(effects.some(x=>x.value===null))return {estimate:null,reason:'Unparsed gym perk: '+effects.find(x=>x.value===null).text};
      // Wiki approximation, not an exact real-world guarantee.
      const multi=effects.reduce((a,x)=>a*(1+x.value/100),1);
      const H=happiness+250;
      const one=(3.480061091e-7*Math.log(H)+3.091619094e-6)*st+6.82775184551527e-5*H-0.0301431777;
      const estimate=Math.max(0,multi*dots*row[1]*one*rep);
      return {estimate,multi,dots,effects,happiness};
    },
    headroom(actual){
      const dex=Number(actual.Dexterity);
      const second=Math.max(Number(actual.Strength),Number(actual.Speed),Number(actual.Defense));
      if(!Number.isFinite(dex)||!Number.isFinite(second)||dex<=0)return null;
      const threshold=dex/1.25;
      return {maxSecondary:Math.floor(threshold),remaining:Math.max(0,Math.floor(threshold-second)),eligible:dex>=1.25*second};
    }
  };

  // Settings UI follows the mobile StatForge-style hierarchy while retaining SakaLuX mechanics.
  const ratioOrder=()=>{const high=stats.includes(state.highStat)?state.highStat:'Dexterity';const dump=stats.includes(state.dumpStat)&&state.dumpStat!==high?state.dumpStat:'Defense';return [high,...stats.filter(n=>n!==high&&n!==dump).sort((a,b)=>(Number(state.weights[b])||0)-(Number(state.weights[a])||0)),dump]};
  const ratioTemplates={Baldr:[1,.8,.6,.6],Hank:[1,.8,.8,0],SakaLuX:[1,.8,.5,0]};
  function applySelectedRatio(){
    const order=ratioOrder();const multipliers=ratioTemplates[state.mode];
    if(multipliers)order.forEach((n,i)=>{state.weights[n]=multipliers[i]});
    save();render();
  }
  function settingsMarkup(actual){
    const mode=state.mode||'SakaLuX',order=ratioOrder(),selected=(a,b)=>a===b?' slx-selected':'';
    const color=statColors, weights=order.map(n=>Number(state.weights[n])||0);
    const section=(name)=>'<div class="sf-section">'+name+'</div>';
    const abbreviate={Strength:'STR',Speed:'SPD',Defense:'DEF',Dexterity:'DEX',SakaLuX:'SAKALUX'};
    const choices=(items,attr,active)=>'<div class="slx-choice-list slx-choice-'+attr+'" style="--slx-choice-count:'+items.length+'">'+items.map(v=>'<button type="button" data-'+attr+'="'+v+'" title="'+(attr==='dump'?'Dump ':'')+v+'" class="'+selected(v,active)+'">'+(abbreviate[v]||v.toUpperCase())+'</button>').join('')+'</div>';
    let html=section('ACTIVE RATIO')+choices(['Baldr','Hank','SakaLuX','Custom'],'ratio',mode);
    html+=section('YOUR HIGHEST STAT')+choices(stats,'high',order[0]);
    html+=section('DUMP STAT')+choices(stats.filter(n=>n!==order[0]),'dump',order[3]);
    html+=section('CURRENT STAT ORDER FOR '+escape(mode.toUpperCase())+' RATIO');
    html+='<p class="slx-settings-help">The multiplier shows the target fraction relative to your highest stat. These are planning targets, not confirmed gym unlocks.</p>';
    html+='<div class="slx-order-list">'+order.map((n,i)=>'<div class="slx-order-row"><span>'+(i===0?'1ST - HIGHEST':i===3?'4TH - DUMP/LOWEST':i===1?'2ND':'3RD')+'</span><strong class="slx-order-stat" style="color:'+color[n]+'">'+n+'</strong><b>'+((weights[i]===0)?'<span class="slx-dump-value">dump (x0)</span>':'x'+weights[i].toFixed(2))+'</b></div>').join('')+'</div>';
    html+=section('DISPLAY')+choices(['Dark','Light'],'display',state.display||'Dark');
    html+=section('RATIO MULTIPLIERS')+'<p class="slx-settings-help">Relative training targets for the current stat order. Save as Custom to preserve your own values.</p>';
    html+='<div class="slx-multiplier-grid">'+order.map((n,i)=>'<label style="color:'+color[n]+'!important">'+(i===0?'1ST':i===1?'2ND':i===2?'3RD':'4TH / DUMP')+' - '+n.toUpperCase()+'<input type="number" step="0.05" min="0" '+(i===0?'readonly ':'')+'data-slx-multi="'+n+'" value="'+(i===0?'1.00':weights[i].toString())+'"></label>').join('')+'</div><button type="button" id="slx-save-custom">SAVE AS CUSTOM RATIO</button>';
    html+=section('GYM GAIN MULTIPLIERS (STEADFAST + PERKS)')+'<p class="slx-settings-help">Values below come from known Torn API gym-gain perks, including Steadfast, education and other modifiers when provided. Unknown bonuses are never assumed.</p>';
    html+='<div class="slx-stat-bonuses">'+stats.map(n=>{
      const result=gymGainPercent(n);
      const value=result.known?(result.value>=0?'+':'')+result.value+'%':'--';
      const status=result.known?(result.unknown?'partial':'API verified'):'not verified';
      return '<div class="slx-bonus-line" style="color:'+statColors[n]+'"><span>'+n+':</span> <b>'+value+'</b><small>'+status+'</small></div>';
    }).join('')+'</div>';
    const allPerks=gymPerkCategoryData(),groups=perkGroups();
    const checked=[...allPerks].filter(([,d])=>d.present).length,active=[...allPerks].filter(([,d])=>d.entries.length).length;
    const direct=groups.reduce((sum,g)=>sum+g.entries.filter(x=>/gym|train|steadfast/i.test(x)).length,0);
    html+='<div class="slx-perk-coverage"><b>PERK SOURCES: '+checked+'/9 returned</b> | '+active+' with perks | '+direct+' gym-related entries</div>';
    html+='<div class="slx-perk-status-grid">'+[...allPerks].map(([category,d])=>'<div class="slx-perk-source"><span>'+escape(category.toUpperCase())+'</span><b class="'+(d.entries.length?'slx-perk-present':d.present?'slx-perk-empty':'slx-perk-unknown')+'">'+(d.entries.length?d.entries.length+' ACTIVE':d.present?'0 ACTIVE':'NOT RETURNED')+'</b></div>').join('')+'</div>';
    html+='<div class="slx-perk-list">'+(groups.length?'<details><summary>VIEW MATCHING GYM PERKS ('+direct+')</summary>'+groups.map(g=>'<p><b>'+escape(g.group)+'</b>: '+g.entries.map(escape).join('; ')+'</p>').join('')+'</details>':'<p>API: '+escape(gymApi.status)+'. No gym-related perks confirmed. If sources are missing, verify key access then REFRESH NOW.</p>')+'</div>';
    html+=section('SPECIAL-GYM ACCESS PROTECTION')+'<p class="slx-settings-help">'+escape(specialGymSafety(actual))+'</p>';
    html+=section('LAST UPDATED')+'<p class="slx-settings-help">'+(gymApi.at?escape(new Date(gymApi.at).toLocaleString()):'API data not yet refreshed')+'</p>';
    html+=section('API ACCESS')+'<p class="slx-settings-help">Uses the Hub key by default. Setting a local key overrides Hub until you clear it.</p><input id="slx-gym-private-key" type="password" autocomplete="off" placeholder="16-character Torn API key" maxlength="16"><div class="slx-torn-key-tos" style="overflow-x:auto;max-width:100%;margin:8px 0;padding:8px;border:1px solid #59657c;border-radius:8px;font-size:11px"><b>Torn API Terms of Service (ToS)</b><table style="border-collapse:collapse;text-align:left;min-width:600px;width:100%;font-size:11px"><thead><tr><th>Data Storage</th><th>Data Sharing</th><th>Purpose of Use</th><th>Key Storage &amp; Sharing</th><th>Key Access Level</th></tr></thead><tbody><tr><td>Local key and settings on this device; server retention not verified.</td><td>Torn API; SakaLuX license service when entitlement checks are used.</td><td>Script features using Torn data and optional license verification.</td><td>Local key may be reused from Hub. Requests can send it to Torn and the SakaLuX license endpoint; server storage policy needs verification.</td><td>Depends on selections granted when the Torn key was created; use the minimum necessary.</td></tr></tbody></table><small>Disclosure: SakaLuX server-side key retention has not yet been independently verified. Review before submitting a key.</small></div><div class="slx-settings-actions"><button id="slx-gym-save-key">SET API KEY</button><button id="slx-gym-create-key">CREATE KEY</button><button id="slx-gym-clear-key">CLEAR KEY</button><button id="slx-gym-api-refresh">REFRESH NOW</button></div><div id="slx-gym-key-message" role="status">'+escape(gymKeyLabel())+'</div>';
    return '<div class="slx-settings-panel'+((state.display||'Dark')==='Light'?' slx-light':'')+'">'+html+'</div>';
  }


  // A single explicit action at a time. Never auto-chain a native TRAIN click.
  // The controls are re-checked before each action to avoid stale gym state.
  function gymTrainInput(stat){return nativeRepetitionControl(stat).input}
  function gymNextAction(stat,verifiedActiveGym=null){
    if(!stat)return {step:'waiting',label:'WAITING FOR STATS',disabled:true};
    const activeGym=verifiedActiveGym||confirmedGym();
    if(!activeGym)return {step:'blocked',label:'CHECK ACTIVE GYM BANNER',disabled:true};
    if(gymTransitionPending&&activeGym.toLowerCase()===gymTransitionPending.toLowerCase())gymTransitionPending=null;
    if(gymTransitionPending)return {step:'blocked',label:'CONFIRM GYM SWITCH',disabled:true};
    const statIndex=stats.indexOf(stat);
    const activeEntry=gymTable.find(g=>g[0].toLowerCase()===activeGym.toLowerCase());
    const activeDots=activeEntry?.[2]?.[statIndex]??0;
    const available=gymAvailability();
    // Only propose gyms with strictly better dots than the *confirmed active* gym.
    // This protects against stale recommendation caches and prevents downgrades.
    const better=[...available.values()].map(g=>{
      const entry=gymTable.find(row=>row[0].toLowerCase()===g.name.toLowerCase());
      return {...g,dot:entry?.[2]?.[statIndex]??0};
    }).filter(g=>g.name.toLowerCase()!==activeGym.toLowerCase()&&g.dot>activeDots+0.0001)
      .sort((a,b)=>b.dot-a.dot);
    const best=better[0]||null;
    if(best){
      if(best.switchVerified&&best.button)return {step:'switch',label:'SWITCH GYM - '+best.name.toUpperCase(),disabled:false,stat,gym:best.name};
      return {step:'blocked',label:'SWITCH TO '+best.name.toUpperCase()+' IN TORN FIRST',disabled:true};
    }
    const energy=reliableGymEnergy();
    if(energy&&energy.value===0)return {step:'blocked',label:'NO ENERGY - WAIT FOR REGENERATION',disabled:true};
    const control=nativeRepetitionControl(stat);
    if(!control.tile)return {step:'blocked',label:'WAIT FOR NATIVE GYM CONTROLS',disabled:true};
    const cost=nativeGymEnergyCost(stat,control.tile);
    const active=confirmedGym();
    if(!active)return {step:'blocked',label:'CHECK ACTIVE GYM BANNER',disabled:true};
    if(!Number.isFinite(control.value)||control.value<1)
      return {step:'blocked',label:'CHECK NATIVE REPETITIONS',disabled:true};
    if(!energy)return {step:'blocked',label:'CHECK LIVE GYM ENERGY',disabled:true};
    if(!Number.isFinite(cost)||cost<=0)return {step:'blocked',label:'CHECK GYM ENERGY COST',disabled:true};
    const affordable=Math.floor(energy.value/cost);
    if(affordable!==null&&affordable<1)
      return {step:'blocked',label:'INSUFFICIENT ENERGY - NEED '+cost+' E',disabled:true};
    const train=nativeTrainButtons(control.tile).find(b=>!b.disabled&&b.getAttribute('aria-disabled')!=='true');
    if(!train)return {step:'blocked',label:'WAIT FOR NATIVE TRAIN',disabled:true};
    // Torn receives exactly one native TRAIN click. The user-selected count may
    // be 999, while only fewer repetitions are affordable; Torn validates and
    // caps/rejects the request server-side. Never synthesize 999 clicks.
    return {step:'train',label:'TRAIN '+stat.toUpperCase()+' - '+affordable+' AVAILABLE REP'+(affordable===1?'':'S'),
      disabled:false,stat,reps:control.value,affordable,cost,
      recommendedGym:best&&!best.active?best.name:null};
  }
  let gymTransitionPending=null;
  function onGymNextAction(){
    const current=nativeStats(),actual=verifiedPlannerStats(current);
    if(!stats.every(n=>actual[n]>0)){render();return;}
    const next=recommendedTraining(actual);
    if(!next){render();return}
    const action=gymNextAction(next.stat);
    const msg=body.querySelector('.sf-feedback');
    const report=(text)=>{if(msg)msg.textContent=text};
    if(action.disabled){report('Action unavailable: '+action.label);return}
    if(action.step==='reps'){
      if(!setNativeReps(next.stat,action.reps)){report('Could not set repetitions. Please use the native Torn control.');return}
      const input=gymTrainInput(next.stat);
      if(Number(nativeRepetitionControl(next.stat).value)!==action.reps){report('Native Torn did not accept '+action.reps+' repetitions; no training was performed.');return}
      render();return;
    }
    if(action.step==='manual-reps'){
      const native=nativeRepetitionControl(next.stat);
      native.display?.scrollIntoView?.({block:'center',behavior:'smooth'});
      report('Use the native Torn arrows to select '+action.reps+' repetitions. No training was performed.');
      return;
    }
    if(action.step==='switch'){
      const available=gymAvailability().get(action.gym.toLowerCase());
      if(!available?.button||available.active){report('Gym switch is not verified; no action executed.');return}
      gymTransitionPending=action.gym;
      activeGymProof=null;
      try{localStorage.removeItem(GYM_ACTIVE_CACHE_KEY)}catch{}
      available.button.click();
      report('Gym switch requested. Verify it is selected before training.');
      return;
    }
    if(action.step==='train'){
      if(!confirmedGym()){report('Wait for the gym to finish loading.');return}
      const liveReps=nativeRepetitionControl(next.stat);
      if(Number(liveReps.value)!==action.reps){report('Repetitions changed; refresh the action.');return}
      const cost=nativeGymEnergyCost(next.stat,liveReps.tile),available=reliableGymEnergy();
      if(!available||!Number.isFinite(cost)||cost<=0||available.value<cost){
        report('Training blocked: '+(available?'Energy '+available.value+' E, cost '+(cost??'unknown')+' E':'live Gym energy unreadable')+'. No training performed.');return;
      }
      // Allow a native selection such as 999 with 10 E. Torn owns the actual
      // transaction and will validate / cap / reject according to its rules.
      if(!clickNativeTrain(next.stat)){report('Native TRAIN is unavailable.');return}
      report('One native TRAIN click at '+available.value+' E ('+available.source+'). Check Torn result for the completed training.');
      return;
    }
  }


  // Automatic training history. Only take a snapshot when all four native Gym
  // stats are visible, stable across polls and monotonic relative to the last snapshot.
  // Never infer a training gain from manually configured target values.
  let pendingGymSnapshot=null;
  let gymHistoryStatus='Waiting for native Gym stats';
  const gymSnapshotValid=(values)=>stats.every(n=>Number.isFinite(values[n])&&values[n]>0);
  const gymSnapshotEqual=(a,b)=>stats.every(n=>Math.abs(Number(a?.[n])-Number(b?.[n]))<0.005);
  function setGymHistoryStatus(message){
    if(gymHistoryStatus===message)return;
    gymHistoryStatus=message;
    const label=panel.querySelector('#slx-gym-history-status');
    if(label)label.textContent=message;
  }
  function watchGymHistory(){
    if(!onGym()||!state.enabled){
      pendingGymSnapshot=null;
      setGymHistoryStatus(state.enabled?'Waiting for Gym page':'History monitoring disabled');
      return;
    }
    const live=nativeStats();
    if(!gymSnapshotValid(live)){
      pendingGymSnapshot=null;
      setGymHistoryStatus('Waiting for native stats: '+stats.filter(n=>!Number.isFinite(live[n])||live[n]<=0).join(', '));
      return;
    }
    const last=state.history?.[state.history.length-1]?.values;
    if(last&&gymSnapshotEqual(live,last)){
      pendingGymSnapshot=null;
      setGymHistoryStatus('Up to date; no new stat changes');
      return;
    }
    if(last&&stats.some(n=>live[n]+0.005<Number(last[n])||!Number.isFinite(Number(last[n])))){
      pendingGymSnapshot=null;
      const mismatches=stats.filter(n=>!Number.isFinite(Number(last[n]))||live[n]+0.005<Number(last[n]));
      setGymHistoryStatus('History paused - '+mismatches.map(n=>n+': live '+fmt(live[n])+' < saved '+fmt(last[n])).join('; ')+'. Existing data preserved.');
      return;
    }
    if(!pendingGymSnapshot||!gymSnapshotEqual(pendingGymSnapshot,live)){
      pendingGymSnapshot={...live};
      setGymHistoryStatus('Verifying stable native stats');
      return;
    }
    pendingGymSnapshot=null;
    state.history=Array.isArray(state.history)?state.history:[];
    state.history.push({at:new Date().toISOString(),values:{...live},source:'auto'});
    state.history=state.history.slice(-180);
    save();
    setGymHistoryStatus('Saved snapshot at '+new Date().toLocaleTimeString());
    if(['HISTORY','OVERVIEW'].includes(panel.dataset.tab||'OVERVIEW'))render();
  }

  // Actual Torn specialist gym requirements, independent of the user's planner ratio.
  const SPECIAL_GYMS=[
    {id:'Elites',stat:'Dexterity',kind:'single',prereq:"George's",price:100000000,dots:8},
    {id:'Total Rebound',stat:'Speed',kind:'single',prereq:"George's",price:100000000,dots:8},
    {id:'Gym 3000',stat:'Strength',kind:'single',prereq:"George's",price:100000000,dots:8},
    {id:'Mr. Isoyamas',stat:'Defense',kind:'single',prereq:"George's",price:100000000,dots:8},
    {id:'Balboas Gym',kind:'paired',favored:['Defense','Dexterity'],other:['Strength','Speed'],prereq:"Cha Cha's",price:50000000,dots:7.5},
    {id:'Frontline Fitness',kind:'paired',favored:['Strength','Speed'],other:['Defense','Dexterity'],prereq:"Cha Cha's",price:50000000,dots:7.5},
    {id:'The Sports Science Lab',kind:'special',prereq:'Last Round',price:500000000,dots:9}
  ];
  let selectedSpecialGym=SPECIAL_GYMS.some(g=>g.id===state.specialGym)?state.specialGym:'Elites';
  function specialistRequirement(gym,actual){
    const numbers=Object.fromEntries(stats.map(n=>[n,Number(actual[n])||0]));
    const valid=stats.every(n=>numbers[n]>0);
    const index=gymTable.findIndex(g=>g[0]===gym.prereq),activeGym=confirmedGym();
    const activeIndex=gymTable.findIndex(g=>g[0]===activeGym);
    const unlocked=gymAvailability().has(gym.prereq.toLowerCase())||activeIndex>=index&&index>=0;
    const pre='Required standard gym: '+gym.prereq+' - '+(unlocked?'PROGRESSION REACHED':'NOT VERIFIED / NOT YET REACHED');
    if(!valid)return {rows:stats.map(n=>({stat:n,value:numbers[n],label:'STAT NOT VERIFIED'})),status:'Waiting for all four stat values',pre,ready:false};
    if(gym.kind==='single'){
      const high=numbers[gym.stat],second=Math.max(...stats.filter(n=>n!==gym.stat).map(n=>numbers[n]));
      const required=Math.ceil((1.25*second)*100)/100; // keep fractional values for accurate display
      const gain=Math.max(0,required-high);
      const allowed=high/1.25;
      return {rows:stats.map(n=>({stat:n,value:numbers[n],label:n===gym.stat?(gain>0?'NEED +'+fmt(Math.ceil(gain)):'RATIO MET'):(numbers[n]>allowed?'SECONDARY TOO HIGH':'WITHIN LIMIT'),limit:n===gym.stat?required:allowed})),
        status:gym.stat+' must be >= 1.25 x second-highest stat. '+(gain>0?'Train '+gym.stat+' approximately +'+fmt(Math.ceil(gain))+' if the other stats stay unchanged.':'Stat ratio currently met.'),
        ready:gain<=0,pre};
    }
    if(gym.kind==='paired'){
      const favored=gym.favored.reduce((a,n)=>a+numbers[n],0),others=gym.other.reduce((a,n)=>a+numbers[n],0);
      const target=1.25*others,gain=Math.max(0,Math.ceil(target-favored));
      return {rows:stats.map(n=>({stat:n,value:numbers[n],label:gym.favored.includes(n)?(gain?'PAIR NEEDS +'+fmt(gain):'PAIR RATIO MET'):'OPPOSING PAIR'})),
        status:gym.favored.join(' + ')+' must be >= 1.25 x ('+gym.other.join(' + ')+'). '+(gain?'Train a combined +'+fmt(gain)+' in the favored pair if the opposing pair stays unchanged.':'Stat ratio met.'),
        ready:gain===0,pre};
    }
    return {rows:stats.map(n=>({stat:n,value:numbers[n],label:'NO STAT RATIO'})),
      status:'No stat ratio requirement. Xanax and Ecstasy taken in total must be <= 150; not verified by this panel.',
      ready:false,pre};
  }

  // Prioritize the selected single-stat specialist unlock over ratio balancing.
  function specialistTrainPriority(actual){
    const gym=SPECIAL_GYMS.find(g=>g.id===selectedSpecialGym);
    if(!gym||gym.kind!=='single')return null;
    const favored=Number(actual[gym.stat]);
    const secondary=Math.max(...stats.filter(n=>n!==gym.stat).map(n=>Number(actual[n])));
    if(!Number.isFinite(favored)||!Number.isFinite(secondary)||favored<=0||secondary<=0)return null;
    const needed=Math.max(0,Math.ceil(secondary*1.25-favored));
    return needed>0?{stat:gym.stat,gap:needed,target:Math.ceil(secondary*1.25),specialist:true}:null;
  }
  function recommendedTraining(actual){
    const special=specialistTrainPriority(actual);
    if(special)return special;
    const active=stats.filter(n=>Number(state.weights[n])>0&&Number(actual[n])>0);
    if(active.length<2)return null;
    const baseline=Math.max(...active.map(n=>Number(actual[n])/Number(state.weights[n])));
    return active.map(n=>({stat:n,gap:Math.max(0,Math.ceil(baseline*state.weights[n])-actual[n])}))
      .filter(x=>x.gap>0).sort((a,b)=>b.gap-a.gap)[0]||null;
  }
  function render(){
    const live=nativeStats(),actual=plannerStats(live);
    const active=stats.filter(n=>Number(state.weights[n])>0 && Number(actual[n])>0);
    const baseline=active.length?Math.max(...active.map(n=>actual[n]/state.weights[n])):0;
    const targets=Object.fromEntries(stats.map(n=>[n,Number(state.weights[n])>0?Math.ceil(baseline*state.weights[n]):0]));
    const gaps=active.map(n=>({stat:n,gap:Math.max(0,targets[n]-actual[n])})).sort((a,b)=>b.gap-a.gap);
    const next=recommendedTraining(actual);
    const planGym=next?bestAvailable(next.stat):null,estimate=nextGymEstimate();
    const gym=confirmedGym(),total=stats.reduce((sum,n)=>sum+(Number(actual[n])||0),0);
    const complete=stats.every(n=>Number(actual[n])>0);
    const pct=active.length?Math.round(100*active.reduce((sum,n)=>sum+Math.min(1,(actual[n]||0)/(targets[n]||1)),0)/active.length):0;
    const snapshots=state.history||[];
    const previousTrain=snapshots[snapshots.length-2]?.values||null;
    const latestTrain=snapshots[snapshots.length-1]?.values||null;
    const gain=previousTrain&&latestTrain?Math.max(0,Math.round(stats.reduce((sum,n)=>sum+(Number(latestTrain[n])-Number(previousTrain[n])),0))):null;
    const tab=panel.dataset.tab||'OVERVIEW';
    const esc=escape;
    const tabs=['OVERVIEW','HISTORY','EXPORT','SETTINGS','INFO'];
    const header='<div class="sf-top"><strong>SAKALUX GYM</strong><span>v1.7.20 · DEXTERITY HIGH</span></div><div class="sf-tabs">'+tabs.map(t=>'<button data-tab="'+t+'" class="'+(tab===t?'active':'')+'">'+t+'</button>').join('')+'</div>';
    const info='<div class="sf-overview"><div><div class="sf-eyebrow">RATIO HEALTH</div><div class="sf-ratio"><b>'+(!complete?' - ':pct>=98?'A':pct>=90?'B':pct>=80?'C':'D')+'</b><span>'+(!complete?'Awaiting stats':pct+'% toward targets')+'<small>SakaLuX Ratio</small></span></div></div><div style="text-align:right"><div class="sf-eyebrow">TOTAL BATTLE STATS</div><div class="sf-total">'+(total?fmt(total):' - ')+'</div><div class="sf-gain">'+(gain==null?'AWAITING NEXT TRAIN':'+'+fmt(gain)+' SINCE LAST TRAIN')+'</div></div></div>';
    const nextAction=verifiedNextAction(live,gym);
    const train='<div class="sf-section">TRAIN NEXT</div><div class="sf-card">'
      +(next?'<div class="sf-main" style="color:'+statColors[next.stat]+'">'+esc(next.stat)+'</div><div>Currently '+fmt(actual[next.stat])+' - Target '+fmt(next.target||targets[next.stat])+' - Need +'+fmt(next.gap)+'</div>':'<div class="sf-main">Waiting for stat values</div>')
      +'<div class="sf-actions slx-next-action"><button type="button" id="slx-gym-next-action"'+(nextAction.disabled?' disabled':'')+'>'+esc(nextAction.label)+'</button></div>'
      +'<div class="sf-gold">Best verified gym: '+(planGym?esc(planGym.name)+' ('+planGym.dot+' dots)':'not verified')+'</div>'
      +'<p class="sf-estimate">Standard gym progression remembered: '+esc(gymProgressSummary().name||'not yet verified')+' ('+gymProgressSummary().count+' standard stages reached). Previous gyms are suggestions; switch requires Torn confirmation.</p>'
      +'<p class="sf-estimate">'+(gym?'Active gym confirmed: '+esc(gym):'Gym selection is still loading or Torn displays conflicting gym indicators. Recheck the selected gym banner.')+'</p>'
      +(estimate?'<div class="sf-estimate">'+esc(estimate.text)+'</div>':'')
      +'<div class="sf-feedback" role="status"></div></div>';
    const planningHeadroom=gymCalc.headroom(actual);
    const chosenSpecial=SPECIAL_GYMS.find(g=>g.id===selectedSpecialGym)||SPECIAL_GYMS[0];
    const gymReq=specialistRequirement(chosenSpecial,actual);
    const headroom='<div class="sf-section">SPECIAL GYM - OFFICIAL REQUIREMENTS</div><div class="sf-card slx-special-card">'
      +'<div class="slx-special-select">'+SPECIAL_GYMS.map(g=>'<button data-special-gym="'+escape(g.id)+'" type="button" class="'+(g.id===chosenSpecial.id?'active':'')+'">'+escape(g.id)+'</button>').join('')+'</div>'
      +'<div class="sf-estimate"><b>'+escape(chosenSpecial.id)+'</b> - '+chosenSpecial.dots+' dots; membership $'+fmt(chosenSpecial.price)+'.</div>'
      +gymReq.rows.map(x=>'<div class="sf-cap slx-ratio-cap"><b style="color:'+statColors[x.stat]+'">'+x.stat+'</b>'
       +'<span>'+fmt(x.value)+(x.limit!=null?' / '+fmt(x.limit):'')+'</span>'
       +'<strong class="'+(/MET|WITHIN LIMIT/.test(x.label)?'slx-cap-ok':/NEED|TOO HIGH/.test(x.label)?'slx-cap-need':'slx-cap-dump')+'">'+escape(x.label)+'</strong></div>').join('')
      +'<div class="sf-estimate slx-special-gym-note"><b>REQUIRED RATIO:</b> '+escape(gymReq.status)+'</div>'
      +'<div class="sf-estimate slx-special-gym-note"><b>OTHER REQUIREMENTS:</b> '+escape(gymReq.pre)+'. Membership must also be purchased in Torn. This panel does not confirm unlock eligibility.</div></div>';
    const statView='<div class="sf-section">v STATS</div>'+stats.map((n,i)=>{
      const value=Number(actual[n])||0,t=targets[n],w=Number(state.weights[n])||0,progress=t?Math.min(100,100*value/t):0;
      const order=[...stats].sort((a,b)=>(Number(actual[b])||0)-(Number(actual[a])||0)).indexOf(n)+1;
      const message=w===0?'! Dump - minimize':!value?'Unknown - enter stats':value>=t?'OK - on target':'Need +'+fmt(t-value);
      return '<div class="sf-stat"><div class="sf-statline"><span style="color:'+statColors[n]+'">'+n+'</span><small>'+(w===0?'DUMP':order===1?'1ST':order===2?'2ND':order===3?'3RD':'4TH')+'</small><b>'+fmt(value)+(t?' / '+fmt(t):'')+'</b></div><div class="sf-track"><div style="width:'+progress+'%;background:'+statColors[n]+'"></div></div><div class="sf-statmessage">'+message+'</div></div>';
    }).join('');
    const groups=perkGroups(),head=gymCalc.headroom(actual),gainInfo=next?gymCalc.gain(next.stat):null;
    const perkPanel='<div class="sf-section">GYM PERKS & ENERGY</div><div class="sf-card"><button id="slx-gym-api-refresh">REFRESH API</button><div>API: '+escape(gymApi.status)+(gymApi.at?'  -  '+new Date(gymApi.at).toLocaleTimeString():'')+'</div><div>Energy: '+(Number.isFinite(gymEnergy())?fmt(gymEnergy()):'unavailable')+'</div><div>'+escape(specialGymSafety(actual))+'</div><div class="sf-perks">'+(groups.length?groups.map(g=>'<p><b>'+escape(g.group)+'</b>: '+g.entries.map(escape).join('  -  ')+'</p>').join(''):'No verified gym perks loaded')+'</div><div><b>NEXT GYM - ENERGY TO UNLOCK:</b> '+escape(estimate?.text||'Gym progress unavailable')+'</div><div><b>DEX 1.25 safety:</b> '+(head?'Secondary maximum '+fmt(head.maxSecondary)+' / remaining '+fmt(head.remaining):'Stats unavailable')+'</div><div><b>Estimated '+escape(next?.stat||'next')+' gain:</b> '+(gainInfo?.estimate!=null?gainInfo.estimate.toFixed(2)+' (x'+gainInfo.multi.toFixed(3)+', '+gainInfo.dots+' dots)':escape(gainInfo?.reason||'Needs current happiness, stats and known gym'))+'</div><small>Gain is a Wiki-formula estimate. Unknown or ambiguous perk effects block precise gain claims. Special gym membership must be verified separately.</small></div>';
    const settings=settingsMarkup(actual);
    const compact=n=>{const v=Number(n)||0;return v>=1e6?(v/1e6).toFixed(1)+'M':v>=1000?Math.round(v/1000)+'K':fmt(v)};
    const rows=snapshots.slice(-15).reverse();
    const history='<div class="sf-section">STAT HISTORY (LAST 15 SNAPSHOTS)</div>'
      +'<div class="sf-history slx-auto-history"><div class="sf-hrow sf-hhead"><b>DATE</b>'
      +stats.map(n=>'<b style="color:'+statColors[n]+'">'+n.toUpperCase()+'</b>').join('')+'<b>TBS</b></div>'
      +rows.map((x,i)=>{
        const before=rows[i+1]?.values||{},values=x.values||{};
        const sum=stats.reduce((a,n)=>a+(Number(values[n])||0),0);
        const old=stats.reduce((a,n)=>a+(Number(before[n])||0),0);
        const gain=(n)=>Number(values[n])-Number(before[n]);
        const small=(delta,valid)=>valid&&delta>0?'<small class="slx-hgain">+'+fmt(delta)+'</small>':'';
        return '<div class="sf-hrow"><b class="slx-hdate">'+escape(new Date(x.at).toLocaleDateString('en-US',{month:'short',day:'numeric'}))+'</b>'
          +stats.map(n=>'<div class="slx-hstat" style="color:'+statColors[n]+'">'+compact(values[n])+small(gain(n),before[n]!=null)+'</div>').join('')
          +'<div class="slx-hstat slx-htotal">'+compact(sum)+small(sum-old,rows[i+1]!=null)+'</div></div>';
      }).join('')
      +(rows.length?'':'<p class="slx-history-empty">Snapshots are saved automatically after verified stat changes. No manual saving needed.</p>')
      +'</div><div class="slx-history-footer">AUTO-SAVE ACTIVE - '+snapshots.length+' snapshots stored</div><div id="slx-gym-history-status" class="slx-history-footer" role="status">'+escape(gymHistoryStatus)+'</div><div class="sf-history-actions"><button id="slx-gym-clear">CLEAR HISTORY</button></div>';
    const summary='=== SakaLuX Gym Export ===\nDate: '+new Date().toLocaleString()+'\nRatio: '+state.mode+' | High: '+(state.highStat||'Dexterity')+'\nHealth: '+(complete?pct+'%':'unverified')+' | TBS: '+fmt(total)+'\n\nSTAT       CURRENT     TARGET      STATUS\n'+stats.map(n=>n.padEnd(11)+fmt(actual[n]).padEnd(12)+(targets[n]?fmt(targets[n]):'dump').padEnd(12)+(Number(state.weights[n])===0?'Minimize':(actual[n]>=targets[n]?'At target':'Below target'))).join('\n');
    const exporter='<div class="sf-section">EXPORT SNAPSHOT</div><div class="sf-export"><p>Copy a plain-text summary of your current ratio health and target stats.</p><button id="slx-gym-copy">COPY TO CLIPBOARD</button><pre>'+escape(summary)+'</pre><button id="slx-gym-export">EXPORT HISTORY CSV</button></div>';
    const about='<div class="sf-info"><div class="sf-section">WHY NOT JUST TRAIN ALL STATS EQUALLY?</div><p>Torn has specialist gyms that give significantly better gains than regular gyms, but they have stat ratio requirements to unlock and keep access. Baldr and Hank are two popular ways to structure stats for those gyms.</p><div class="sf-section">GYM DOTS - WHY THEY MATTER</div><p>Gym dots indicate relative training gains per energy. Higher dots generally mean more gains, but exact gains and eligibility vary by gym.</p><div class="sf-three"><div>GEORGES GYM<strong style="color:#e9b84c">~7.3</strong><small>10e / train<br>No specialist ratio</small></div><div>SPECIAL GYMS<strong style="color:#ef9a45">~7.5</strong><small>Often 25e / train<br>Ratio required</small></div><div>ELITE GYMS<strong style="color:#50d18d">~8.0</strong><small>Often 50e / train<br>Strict ratio rules</small></div></div><div class="sf-section">BALDRS RATIO - 1.25 : 1 : 0.75 : 0.75</div><p>A balanced specialist build. The leading stat is 1.25, secondary 1, and the two lower stats 0.75 each. This keeps the lower stats meaningful rather than dumping one completely.</p><p>Baldr-style builds can aim for specialist gym access while maintaining a more balanced combat profile. Actual unlocks must be checked in Torn.</p><p style="color:#55d991;border-left:4px solid #32c778;padding:10px;background:#123224">BEST FOR: Balanced offensive or defensive builds; fewer extreme weaknesses.</p><div class="sf-section">HANKS RATIO - 1.25 : 1 : 1 : ~0</div><p>An aggressive three-stat build with one dump stat kept very low. It emphasizes gains for three stats, but the dump can create a major combat weakness.</p><p style="color:#f0b46b;border-left:4px solid #d68b39;padding:10px;background:#332619">TRADE-OFF: Higher specialization at the cost of one neglected stat. Verify gym unlock rules before choosing.</p><div class="sf-section">SAKALUX - DEXTERITY HIGH</div><p><b style="color:#49d994">DEXTERITY:</b> primary dodge stat. <b style="color:#47d7eb">SPEED:</b> secondary accuracy stat. <b style="color:#f18a5a">STRENGTH:</b> supporting damage stat. <b style="color:#b18af1">DEFENSE:</b> dump stat. Your custom weights can be changed in Settings.</p><p>Ratios are training targets, not proof that a particular specialist gym is unlocked.</p><div class="sf-section">STATS EXPLAINED</div><p><b style="color:#f18a5a">STRENGTH - DAMAGE</b><br>Determines how much damage your successful hits can deal. It works together with weapon damage and other combat modifiers.</p><p><b style="color:#47d7eb">SPEED - ACCURACY</b><br>Helps your attacks connect against opponents with Dexterity. Speed alone does not determine damage.</p><p><b style="color:#b18af1">DEFENSE - DAMAGE REDUCTION</b><br>Helps reduce damage when an attack lands. Low Defense can leave you vulnerable if you fail to dodge.</p><p><b style="color:#49d994">DEXTERITY - DODGING</b><br>Helps you avoid incoming attacks against opponents Speed. A dodge-focused build can still be hit.</p><div class="sf-section">IMPORTANT NOTES</div><p>Gym dot values are approximate. Specialist eligibility depends on the games current requirements. The optimizer should not automatically assume a gym is unlocked or spend energy without your confirmation.</p></div>';
    body.innerHTML=header+(tab==='OVERVIEW'?info+train+headroom+perkPanel+statView:tab==='HISTORY'?history:tab==='EXPORT'?exporter:tab==='SETTINGS'?settings:about);
    body.querySelector('#slx-gym-next-action')?.addEventListener('click',onGymNextAction);
    body.querySelectorAll('[data-special-gym]').forEach(b=>b.addEventListener('click',()=>{selectedSpecialGym=b.dataset.specialGym;state.specialGym=selectedSpecialGym;save();render()}));
    body.querySelector('#slx-gym-api-refresh')?.addEventListener('click',refreshGymApi);
    body.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{panel.dataset.tab=b.dataset.tab;render();if(b.dataset.tab==='SETTINGS'&&gymApi.status==='Not checked'&&hubApiKey())refreshGymApi()});
    body.querySelector('#slx-gym-save-key')?.addEventListener('click',()=>{const val=body.querySelector('#slx-gym-private-key')?.value;const ok=savePersonalKey(val);const label=body.querySelector('#slx-gym-key-message');if(label)label.textContent=ok?'Personal API key saved locally':'Invalid key: expected 16 letters/numbers';if(ok)refreshGymApi()});
    body.querySelector('#slx-gym-create-key')?.addEventListener('click',()=>{
      try{sessionStorage.setItem('SakaLuX_GYM_KEY_SETUP_PENDING','1')}catch{}
      location.href='https://www.torn.com/preferences.php#tab=api?step=addNewKey&title=SakaLuX%20Gym%20Optimizer&user=perks,bars,gym,battlestats';
    });
    body.querySelector('#slx-gym-clear-key')?.addEventListener('click',()=>{savePersonalKey('');const label=body.querySelector('#slx-gym-key-message');if(label)label.textContent=gymKeyLabel();refreshGymApi()});

    body.querySelectorAll('[data-ratio]').forEach(b=>b.addEventListener('click',()=>{state.mode=b.dataset.ratio;applySelectedRatio()}));
    body.querySelectorAll('[data-high]').forEach(b=>b.addEventListener('click',()=>{state.highStat=b.dataset.high;if(state.dumpStat===state.highStat)state.dumpStat=stats.find(n=>n!==state.highStat);applySelectedRatio()}));
    body.querySelectorAll('[data-dump]').forEach(b=>b.addEventListener('click',()=>{state.dumpStat=b.dataset.dump;applySelectedRatio()}));
    body.querySelectorAll('[data-display]').forEach(b=>b.addEventListener('click',()=>{state.display=b.dataset.display;save();render()}));
    body.querySelector('#slx-save-custom')?.addEventListener('click',()=>{const ordered=ratioOrder();const values={};body.querySelectorAll('[data-slx-multi]').forEach(input=>values[input.dataset.slxMulti]=Math.max(0,Number(input.value)||0));const scale=Math.max(1,Number(state.values[ordered[0]])||1);ordered.forEach((n,i)=>{state.weights[n]=i===0?1:values[n]});state.mode='Custom';save();render()});

    body.querySelector('#slx-gym-mode')?.addEventListener('change',e=>{state.mode=e.target.value;stats.forEach((n,i)=>state.weights[n]=presets[state.mode][i]);save();render()});
    body.querySelector('#slx-gym-calc')?.addEventListener('click',()=>{
      body.querySelectorAll('[data-value]').forEach(el=>state.values[el.dataset.value]=Math.max(0,Number(el.value)||0));
      body.querySelectorAll('[data-weight]').forEach(el=>state.weights[el.dataset.weight]=Math.max(0,Number(el.value)||0));
      save();render();
    });

    body.querySelector('#slx-gym-clear')?.addEventListener('click',()=>{if(confirm('Clear local gym snapshots?')){state.history=[];pendingGymSnapshot=null;save();render()}});
    body.querySelector('#slx-gym-copy')?.addEventListener('click',()=>{if(navigator.clipboard?.writeText)navigator.clipboard.writeText(summary).catch(()=>{});else{const el=document.createElement('textarea');el.value=summary;document.body.appendChild(el);el.select();document.execCommand('copy');el.remove()}});
    body.querySelector('#slx-gym-export')?.addEventListener('click',()=>{
      const rows=[['date',...stats].join(','),...state.history.map(x=>[x.at,...stats.map(n=>Number(x.values[n])||0)].join(','))];
      const a=document.createElement('a'),u=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}));
      a.href=u;a.download='sakalux-gym-history.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1500);
    });
  }
  const open=()=>{render();mount();};
  const close=()=>{panel.hidden=true};
  toggle.onclick=open;panel.querySelector('[data-settings]').onclick=()=>{panel.classList.toggle('expanded');panel.querySelector('[data-settings]').textContent=panel.classList.contains('expanded')?'Close settings ^':'Settings v'};
  window.SakaLuXGymOptimizer={open,close,refresh:render,version:'1.7.20',getState:()=>({...state})};
  // Insert ONLY as a normal-flow sibling of Torn's actual training tile group.
  // Previous gym-root insertion overlapped the stat/HUD section on TornPDA.
  function trainingAnchor(){
    const trainButtons=[...document.querySelectorAll('button,input[type="button"],[role="button"]')]
      .filter(el=>!panel.contains(el) && /^(train)$/i.test((el.innerText||el.value||'').trim()));
    for(const btn of trainButtons){
      let node=btn.parentElement;
      for(let depth=0;node&&depth<8;depth++,node=node.parentElement){
        if(node===document.body || node===document.documentElement)break;
        if(node.contains(panel))break;
        const text=(node.innerText||'').slice(0,5000);
        const count=[...node.querySelectorAll('button,input[type="button"],[role="button"]')]
          .filter(b=>/^(train)$/i.test((b.innerText||b.value||'').trim())).length;
        if(count>=3 && count<=5 && /strength/i.test(text) && /dexterity/i.test(text) && node.parentElement){
          // Never mount inside a floating, fixed, or absolute wrapper.
          const parent=node.parentElement;
          if(parent===document.body||parent===document.documentElement) return null;
          return node;
        }
      }
    }
    return null;
  }
  let lastGymAnchorParent=null,anchorMissingSince=0;
  function mount(){
    if(!onGym()||!state.enabled){panel.hidden=true;return}
    const anchor=trainingAnchor();
    if(anchor){
      lastGymAnchorParent=anchor.parentElement;
      anchorMissingSince=0;
      if(panel.parentElement!==anchor.parentElement||panel.nextElementSibling!==anchor)
        anchor.parentElement.insertBefore(panel,anchor);
      panel.hidden=false;
      return;
    }
    // Torn replaces the training tiles during gym selection. Do not flash/hide
    // or move the panel on each asynchronous DOM update.
    if(!anchorMissingSince)anchorMissingSince=Date.now();
    const parent=lastGymAnchorParent;
    if(parent?.isConnected&&panel.isConnected){
      panel.hidden=false;return;
    }
    // Where native Gym controls have not mounted yet, find a stable gym heading.
    const headings=[...document.querySelectorAll('h1,h2,h3,[class*="gymHeader"],[class*="gymTitle"]')];
    const heading=headings.find(el=>!panel.contains(el)&&/^\s*Gym\s*$/i.test(el.textContent||''));
    if(heading?.parentElement&&heading.parentElement!==document.body){
      const container=heading.parentElement;
      if(panel.parentElement!==container)container.append(panel);
      panel.hidden=false;return;
    }
    // Don't render the control floating on other pages.
    panel.hidden=true;
  }
  registerGym();
  try {
    render();mount();
    document.documentElement?.setAttribute('data-sakalux-gym-boot','ready');
    document.getElementById('sakalux-module-bridge-gym-optimizer')?.setAttribute('data-stage','ready');
  } catch(error) {
    document.documentElement?.setAttribute('data-sakalux-gym-boot','error');
    document.getElementById('sakalux-module-bridge-gym-optimizer')?.setAttribute('data-stage','error');
    console.error('[SakaLuX Gym] Initial render failed:',error);
  }
  // TornPDA navigates without full reload. Move the inline widget when Gym's React root is replaced.
  function syncNextActionButton(){
    if((panel.dataset.tab||'OVERVIEW')!=='OVERVIEW')return;
    const button=body.querySelector('#slx-gym-next-action');
    if(!button)return;
    const live=nativeStats(),actual=plannerStats(live);
    const next=recommendedTraining(actual);
    const action=verifiedNextAction(live);
    if(button.textContent!==action.label)button.textContent=action.label;
    if(button.disabled!==Boolean(action.disabled))button.disabled=Boolean(action.disabled);
  }

  // One API refresh per Gym page entry, approximately 10 seconds after opening.
  // Route changes cancel pending timers; unrelated Torn pages never trigger Gym API calls.
  let gymAutoRefreshTimer=null;
  let gymAutoRefreshEntry=null;
  function scheduleGymAutoRefresh(){
    if(!onGym()){
      if(gymAutoRefreshTimer!==null)clearTimeout(gymAutoRefreshTimer);
      gymAutoRefreshTimer=null;gymAutoRefreshEntry=null;
      return;
    }
    const entry=location.pathname+location.search;
    if(gymAutoRefreshEntry===entry)return;
    if(gymAutoRefreshTimer!==null)clearTimeout(gymAutoRefreshTimer);
    gymAutoRefreshEntry=entry;
    gymAutoRefreshTimer=setTimeout(()=>{
      gymAutoRefreshTimer=null;
      if(onGym()&&gymAutoRefreshEntry===location.pathname+location.search)refreshGymApi();
    },10000);
  }
  scheduleGymAutoRefresh();
  let lastUrl=location.href;
  let previousGymUiName=null,lastStatSignature='',lastFallbackRefresh=0;
  setInterval(()=>{
    // Preserve the existing route state, but avoid repeated DOM work while TornPDA is backgrounded.
    if(document.hidden)return;
    if(location.href!==lastUrl){lastUrl=location.href;scheduleGymAutoRefresh();render()}
    else scheduleGymAutoRefresh();
    registerGym();mount();watchGymHistory();syncNextActionButton();
    if(onGym()&&state.enabled&&(panel.dataset.tab||'OVERVIEW')==='OVERVIEW'){
      const live=nativeStats(),signature=JSON.stringify([live,plannerStats(live),verifiedPlannerStats(live)]);
      if(stats.some(n=>!live[n])&&hubApiKey()&&Date.now()-lastFallbackRefresh>=45000&&Date.now()-(gymApi.statsAt||0)>=45000&&!gymApiRefreshPending){lastFallbackRefresh=Date.now();void refreshGymApi();}
      if(signature!==lastStatSignature){lastStatSignature=signature;render();}
    }else lastStatSignature='';
    const current=confirmedGym();
    if(current&&current!==previousGymUiName){
      previousGymUiName=current;
      if(gymTransitionPending&&gymTransitionPending.toLowerCase()===current.toLowerCase())gymTransitionPending=null;
      if((panel.dataset.tab||'OVERVIEW')==='OVERVIEW')render();
    }
  },1100);
})();