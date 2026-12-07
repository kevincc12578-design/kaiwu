  var channelPort = null;
  var handshakeConfirmed = false;

  function findEuElement(euId) {
    if (!euId) return null;
    return Array.from(document.querySelectorAll('[data-eu-id]')).find(function (el) {
      return el.getAttribute('data-eu-id') === euId;
    }) || null;
  }

  function postTelemetry() {
    if (!channelPort) return;
    var doc = document.documentElement;
    var maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    var progress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    channelPort.postMessage({
      proto: PROTO,
      rev: CURRENT_REV,
      type: 'RUNTIME_TELEMETRY',
      activeWebGLContexts: __ACTIVE_CONTEXTS__,
      scrollProgress: Number(progress.toFixed(3))
    });
  }
/* KAIWU_RUNTIME */
  // 点击任意 data-eu-id 通知父工作台
  document.addEventListener('click', function (ev) {
    var target = ev.target;
    if (!target || typeof target.closest !== 'function') return;
    var euEl = target.closest('[data-eu-id]');
    if (!euEl || !channelPort) return;
    var euId = euEl.getAttribute('data-eu-id');
    if (euId) {
      channelPort.postMessage({
        proto: PROTO,
        rev: CURRENT_REV,
        type: 'SELECT_EU',
        euId: euId
      });
    }
  });

  function acceptRevision(data) {
    if (typeof data.rev === 'string' && data.rev.length > 0) CURRENT_REV = data.rev;
  }

  function bindChannelPort(port, sendAckOnPort) {
    if (channelPort) {
      try { channelPort.close(); } catch (_) {}
    }
    channelPort = port;
    channelPort.onmessage = function (ev) {
      var msg = ev.data;
      if (!msg || typeof msg !== 'object' || msg.proto !== PROTO) return;
      if (msg.type === 'HANDSHAKE_INIT') {
        acceptRevision(msg);
        handshakeConfirmed = true;
        postTelemetry();
        return;
      }
      if (msg.type === 'HIGHLIGHT_EU') {
        document.querySelectorAll('[data-kw-highlighted="true"]').forEach(function (n) {
          n.removeAttribute('data-kw-highlighted');
        });
        var found = findEuElement(msg.euId);
        if (found) {
          found.setAttribute('data-kw-highlighted', 'true');
          /* KAIWU_SCROLL_HIGHLIGHT */
        }
      } else if (msg.type === 'SET_SIMULATION') {
        if (msg.theme === 'light' || msg.theme === 'dark') {
          document.documentElement.setAttribute('data-theme', msg.theme);
        }
        document.documentElement.setAttribute('data-reduced-motion', msg.reducedMotion ? 'true' : 'false');
        /* KAIWU_SIMULATION */
      }/* KAIWU_PARAMS */
    };
    if (sendAckOnPort) {
      handshakeConfirmed = true;
      port.postMessage({ proto: PROTO, rev: CURRENT_REV, type: 'HANDSHAKE_ACK' });
      postTelemetry();
    }
  }

  window.addEventListener('message', function (event) {
    if (event.origin !== CONTROL_ORIGIN) return;
    var data = event.data;
    if (!data || typeof data !== 'object' || data.proto !== PROTO || data.type !== 'HANDSHAKE_INIT') return;
    var port = event.ports && event.ports[0];
    if (!port) return;
    acceptRevision(data);
    bindChannelPort(port, true);
  });

  // 在无 allow-same-origin 的严格沙箱 iframe 中，window.origin 为不透明源 "null"；
  // 此时由预览端向精确 CONTROL_ORIGIN 的父窗口移交 MessageChannel port2，避免父->子 targetOrigin 冲突且绝不使用 "*"。
  function initiateSandboxHandshake(attempt) {
    if (handshakeConfirmed || !window.parent || window.parent === window) return;
    if (window.origin !== 'null') return;
    try {
      var ch = new MessageChannel();
      bindChannelPort(ch.port1, false);
      window.parent.postMessage(
        {
          proto: PROTO,
          rev: CURRENT_REV,
          type: 'HANDSHAKE_ACK'
        },
        CONTROL_ORIGIN,
        [ch.port2]
      );
    } catch (_) {
      return;
    }
    if (attempt < 5) {
      setTimeout(function () {
        if (!handshakeConfirmed) {
          initiateSandboxHandshake(attempt + 1);
        }
      }, 90);
    }
  }

  if (window.origin === 'null' && window.parent && window.parent !== window) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () {
        initiateSandboxHandshake(1);
      });
    } else {
      initiateSandboxHandshake(1);
    }
  }
