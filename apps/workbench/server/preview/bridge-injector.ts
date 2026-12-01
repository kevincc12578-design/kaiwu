import { KAIWU_PROTOCOL_VERSION } from '@kaiwu/core-contracts';
import { SPATIAL_NAVIGATION_JS, SPATIAL_RUNTIME_JS } from './spatial-renderer.js';

const SHELL_INTERACTION_JS = `
  // Pro Workbench 真实交互：命令面板 + 焦点归还
  var cmdTrigger = document.getElementById('kw-cmd-trigger');
  var cmdDialog = document.getElementById('kw-cmd-dialog');
  var cmdClose = document.getElementById('kw-cmd-close');
  var cmdInput = document.getElementById('kw-cmd-input');
  function closeCmd() {
    if (!cmdDialog) return;
    cmdDialog.hidden = true;
    cmdDialog.setAttribute('data-state', 'closed');
    cmdDialog.setAttribute('data-fsm-state', 'closed');
    if (cmdTrigger) {
      cmdTrigger.setAttribute('aria-expanded', 'false');
      cmdTrigger.focus();
    }
  }
  if (cmdTrigger && cmdDialog) {
    cmdTrigger.addEventListener('click', function () {
      cmdDialog.hidden = false;
      cmdDialog.setAttribute('data-state', 'open');
      cmdDialog.setAttribute('data-fsm-state', 'open');
      cmdTrigger.setAttribute('aria-expanded', 'true');
      if (cmdInput) cmdInput.focus();
    });
    if (cmdClose) cmdClose.addEventListener('click', closeCmd);
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape' && !cmdDialog.hidden) {
        closeCmd();
      }
    });
  }

  // 数据表过滤
  var tableFilter = document.getElementById('kw-table-filter');
  var tableBody = document.getElementById('kw-table-body');
  if (tableFilter && tableBody) {
    tableFilter.addEventListener('input', function () {
      var q = String(tableFilter.value || '').trim().toLowerCase();
      var rows = Array.from(tableBody.querySelectorAll('tr'));
      var visibleCount = 0;
      rows.forEach(function (row) {
        var key = String(row.getAttribute('data-row-key') || '').toLowerCase();
        var show = q.length === 0 || key.includes(q);
        row.hidden = !show;
        if (show) visibleCount += 1;
      });
      var panel = findEuElement('eu-pro-data-panel');
      if (panel) {
        var nextState = q.length === 0 ? 'all' : (visibleCount > 0 ? 'filtered' : 'empty');
        panel.setAttribute('data-state', nextState);
        panel.setAttribute('data-fsm-state', nextState);
      }
    });
  }

  // 异步工单表单校验
  var asyncForm = document.getElementById('kw-async-form');
  var formFeedback = document.getElementById('kw-form-feedback');
  var titleInput = document.getElementById('kw-ticket-title');
  if (asyncForm && formFeedback && titleInput) {
    asyncForm.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var val = String(titleInput.value || '').trim();
      asyncForm.setAttribute('data-state', 'validating');
      asyncForm.setAttribute('data-fsm-state', 'validating');
      formFeedback.textContent = '状态：validating';
      setTimeout(function () {
        if (val.length < 4) {
          asyncForm.setAttribute('data-state', 'invalid');
          asyncForm.setAttribute('data-fsm-state', 'invalid');
          formFeedback.textContent = '状态：invalid（标题需不少于 4 个字符）';
          titleInput.focus();
        } else {
          asyncForm.setAttribute('data-state', 'submitted');
          asyncForm.setAttribute('data-fsm-state', 'submitted');
          formFeedback.textContent = '状态：submitted（已提交本地校验）';
        }
      }, 60);
    });
  }

  // 单组件 Playground 局部参数控件实时绑定（严格作用域隔离，不修改全局/body 样式）
  var compDemo = document.getElementById('kw-comp-demo');
  document.querySelectorAll('[data-kaiwu-param]').forEach(function (ctrl) {
    var syncParam = function () {
      var key = ctrl.getAttribute('data-kaiwu-param');
      if (!key) return;
      var value = ctrl.type === 'checkbox' ? String(Boolean(ctrl.checked)) : String(ctrl.value);
      var out = Array.from(document.querySelectorAll('[data-param-val]')).find(function (node) {
        return node.getAttribute('data-param-val') === key;
      });
      if (out) out.textContent = value;
      if (compDemo && ctrl.type === 'range') {
        var min = Number(ctrl.min || 0);
        var max = Number(ctrl.max || 100);
        var ratio = max > min ? (Number(ctrl.value) - min) / (max - min) : 0.5;
        var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        compDemo.style.borderColor = ratio > 0.65 ? 'var(--kw-accent)' : 'var(--kw-border)';
        if (!reduced && !reducedMotionSim) {
          compDemo.style.transform = 'perspective(800px) rotateX(' + ((ratio - 0.5) * 8).toFixed(2) + 'deg)';
        }
      }
    };
    ctrl.addEventListener('input', syncParam);
    ctrl.addEventListener('change', syncParam);
  });

  // 导轨邻近缩放（监听整个 eu-pro-nav-rail 区域，确保指针在导轨任意位置均可调制相邻导航项并在移出时复位）
  var proxRail = document.getElementById('kw-prox-rail');
  var navRailEl = findEuElement('eu-pro-nav-rail') || proxRail;
  if (proxRail && navRailEl) {
    var navBtns = Array.from(proxRail.querySelectorAll('.rail-item'));
    var applyProximity = function (clientY) {
      if (reducedMotionSim) return;
      navBtns.forEach(function (btn, idx) {
        var r = btn.getBoundingClientRect();
        var dy = clientY - (r.top + r.height / 2);
        var dist = Math.abs(dy);
        var falloff = Math.max(0.25, 1 - dist / 420);
        var scale = 1 + (0.04 + falloff * 0.1) * (1 - idx * 0.05);
        btn.style.transform = 'scale(' + scale.toFixed(3) + ')';
      });
    };
    navRailEl.addEventListener('mouseenter', function (ev) { applyProximity(ev.clientY); });
    navRailEl.addEventListener('mousemove', function (ev) { applyProximity(ev.clientY); });
    navRailEl.addEventListener('mouseleave', function () {
      navBtns.forEach(function (btn) { btn.style.transform = ''; });
    });
  }

  // 磁吸文件夹键盘与点击切换（同时覆盖 Pro 工作台与单组件 Playground）
  var folderEl = findEuElement('eu-pro-folder-shelf') || document.getElementById('kw-comp-folder');
  if (folderEl) {
    var toggleFolder = function () {
      var pressed = folderEl.getAttribute('aria-pressed') === 'true';
      folderEl.setAttribute('aria-pressed', pressed ? 'false' : 'true');
    };
    folderEl.addEventListener('click', toggleFolder);
    folderEl.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        toggleFolder();
      }
    });
  }

  // 单组件 Playground 专属微交互：命令过滤、弹性开关、3D 圆柱轮播
  var compCmdFilter = document.getElementById('kw-comp-cmd-filter');
  var compCmdList = document.getElementById('kw-comp-cmd-list');
  if (compCmdFilter && compCmdList) {
    compCmdFilter.addEventListener('input', function () {
      var q = String(compCmdFilter.value || '').trim().toLowerCase();
      compCmdList.querySelectorAll('.comp-cmd-row').forEach(function (btn) {
        var hay = String(btn.getAttribute('data-cmd') || btn.textContent || '').toLowerCase();
        btn.hidden = q.length > 0 && !hay.includes(q);
      });
    });
  }
  var kineticToggle = document.getElementById('kw-kinetic-toggle');
  if (kineticToggle) {
    kineticToggle.addEventListener('click', function () {
      var checked = kineticToggle.getAttribute('aria-checked') === 'true';
      kineticToggle.setAttribute('aria-checked', checked ? 'false' : 'true');
      kineticToggle.textContent = '弹性开关：' + (checked ? '关' : '开');
    });
  }
  var cylRing = document.getElementById('kw-cyl-ring');
  var cylPrev = document.getElementById('kw-cyl-prev');
  var cylNext = document.getElementById('kw-cyl-next');
  var cylIdx = 0;
  if (cylRing) {
    var rotateCyl = function (delta) {
      cylIdx += delta;
      cylRing.style.transform = 'rotateY(' + (cylIdx * -90) + 'deg)';
    };
    if (cylPrev) cylPrev.addEventListener('click', function () { rotateCyl(-1); });
    if (cylNext) cylNext.addEventListener('click', function () { rotateCyl(1); });
  }

  // Halo 旋钮键盘交互
  var dial = document.getElementById('kw-halo-dial');
  var knob = document.getElementById('kw-halo-knob');
  var dialVal = document.getElementById('kw-dial-val');
  if (dial && knob && dialVal) {
    dial.addEventListener('keydown', function (ev) {
      var cur = Number(dial.getAttribute('aria-valuenow') || '0');
      if (ev.key === 'ArrowUp' || ev.key === 'ArrowRight') cur = Math.min(12, cur + 1);
      else if (ev.key === 'ArrowDown' || ev.key === 'ArrowLeft') cur = Math.max(-12, cur - 1);
      else return;
      ev.preventDefault();
      dial.setAttribute('aria-valuenow', String(cur));
      knob.style.transform = 'rotate(' + (cur * 10) + 'deg)';
      dialVal.textContent = (cur > 0 ? '+' + cur : String(cur)) + ' dB';
    });
  }

`;

const PARAM_CONTROL_JS = `
  function applyParams(euId, params) {
    var el = findEuElement(euId);
    if (el) {
      Object.entries(params).forEach(function (entry) {
        var key = entry[0];
        var val = entry[1];
        if (key === 'railExpandedPx') el.style.setProperty('--kw-rail-width', val + 'px');
        if (key === 'flapTilt') el.style.setProperty('--kw-flap-tilt', val + 'deg');
        if (key === 'sheetLift') el.style.setProperty('--kw-sheet-lift', val + 'px');
        if (key === 'density') el.setAttribute('data-density', String(val));
        if (key === 'blurPx') el.style.setProperty('--kw-cmd-blur', val + 'px');
        if (key === 'hoverLift') el.style.setProperty('--kw-hover-lift', val + 'px');
        if (key === 'rotateX') el.style.setProperty('--kw-rotate-x', val + 'deg');
        if (key === 'columns') el.style.setProperty('--kw-bento-cols', String(val));
        if (key === 'gapPx') el.style.setProperty('--kw-bento-gap', val + 'px');
        if (key === 'auraIntensity') el.style.setProperty('--kw-aura', String(val));
        if (key === 'rotationSpeed') {
          prismSpeed = Number(val) || 0;
          var sp = document.getElementById('kw-prism-speed');
          if (sp) sp.textContent = prismSpeed.toFixed(1) + ' rad/s';
        }
        if (key === 'metalness' || key === 'roughness') {
          el.dataset[key] = String(val);
          var st = document.getElementById('kw-prism-stats');
          if (st) {
            st.textContent = '1 Context · Metal ' + Number(el.dataset.metalness || 0.65).toFixed(2) + ' · Rough ' + Number(el.dataset.roughness || 0.25).toFixed(2);
          }
        }
        if (key === 'gainDb' && dial && knob && dialVal) {
          var g = Number(val);
          dial.setAttribute('aria-valuenow', String(g));
          knob.style.transform = 'rotate(' + (g * 10) + 'deg)';
          dialVal.textContent = (g > 0 ? '+' + g : String(g)) + ' dB';
        }
        if (key === 'showShortcuts') {
          document.querySelectorAll('.comp-kbd').forEach(function (kEl) { kEl.hidden = !Boolean(val); });
        }
        if (key === 'compact') {
          document.querySelectorAll('.metric-card').forEach(function (cEl) { cEl.classList.toggle('is-compact', Boolean(val)); });
        }
        if (key === 'radiusPx' && compDemo) {
          compDemo.style.setProperty('--kw-cyl-r', Math.min(130, Math.max(70, Math.round(Number(val) * 0.45))) + 'px');
        }
        if (key === 'activeIndex' && cylRing) {
          cylIdx = Number(val) || 0;
          cylRing.style.transform = 'rotateY(' + (cylIdx * -90) + 'deg)';
        }
      });
    }
    // 同步单组件舞台的参数胶囊、输入控件与专属演示容器
    var compFolder = document.getElementById('kw-comp-folder');
    var compDeck = document.getElementById('kw-comp-deck');
    var compBento = document.getElementById('kw-comp-bento');
    Object.entries(params).forEach(function (entry) {
      var key = entry[0];
      var val = entry[1];
      if (compFolder && key === 'flapTilt') compFolder.style.setProperty('--kw-flap-tilt', val + 'deg');
      if (compFolder && key === 'sheetLift') compFolder.style.setProperty('--kw-sheet-lift', val + 'px');
      if (compDeck && key === 'hoverLift') compDeck.style.setProperty('--kw-hover-lift', val + 'px');
      if (compDeck && key === 'rotateX') compDeck.style.setProperty('--kw-rotate-x', val + 'deg');
      if (compBento && key === 'columns') compBento.style.setProperty('--kw-bento-cols', String(val));
      if (compBento && key === 'gapPx') compBento.style.setProperty('--kw-bento-gap', val + 'px');
      if (compDemo && key === 'railExpandedPx') compDemo.style.setProperty('--kw-mini-rail', Math.min(180, Math.max(64, Math.round(Number(val) * 0.7))) + 'px');
      if (compDemo && key === 'blurPx') compDemo.style.setProperty('--kw-cmd-blur', val + 'px');
      if (compDemo && key === 'auraIntensity') compDemo.style.setProperty('--kw-aura', String(val));
      var valEl = Array.from(document.querySelectorAll('[data-param-val]')).find(function (node) {
        return node.getAttribute('data-param-val') === key;
      });
      if (valEl) valEl.textContent = String(val);
      var ctrlEl = Array.from(document.querySelectorAll('[data-kaiwu-param]')).find(function (node) {
        return node.getAttribute('data-kaiwu-param') === key;
      });
      if (ctrlEl) {
        if (ctrlEl.type === 'checkbox') ctrlEl.checked = Boolean(val);
        else ctrlEl.value = String(val);
      }
    });
  }
`;

const TEMPLATE_TELEMETRY_JS = `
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
`;

const FULL_SIMULATION_JS = `
        reducedMotionSim = Boolean(msg.reducedMotion);
        lowGpuSim = Boolean(msg.lowGpu);
        setFallbackVisible(lowGpuSim);
        updateProxyRect();
`;

const TEMPLATE_SIMULATION_JS = `
        document.documentElement.setAttribute('data-low-gpu', msg.lowGpu ? 'true' : 'false');
        setTimeout(postTelemetry, 30);
`;

interface SandboxBridgeOptions {
  controlOrigin: string;
  revision: string;
  mode: 'full' | 'template';
}

function scriptLiteral(value: string): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c');
}

export function buildSandboxBridgeScript({ controlOrigin, revision, mode }: SandboxBridgeOptions): string {
  const full = mode === 'full';
  return `<script>
(function () {
  var CONTROL_ORIGIN = ${scriptLiteral(controlOrigin)};
  var CURRENT_REV = ${scriptLiteral(revision)};
  var PROTO = ${scriptLiteral(KAIWU_PROTOCOL_VERSION)};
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
      activeWebGLContexts: ${full ? 'activeWebGLContexts' : 'readActiveWebGLContexts()'},
      scrollProgress: Number(progress.toFixed(3))
    });
  }
${full ? SPATIAL_RUNTIME_JS + SHELL_INTERACTION_JS + SPATIAL_NAVIGATION_JS + PARAM_CONTROL_JS : TEMPLATE_TELEMETRY_JS}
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
          ${full ? '' : "found.scrollIntoView({ behavior: 'auto', block: 'center' });"}
        }
      } else if (msg.type === 'SET_SIMULATION') {
        if (msg.theme === 'light' || msg.theme === 'dark') {
          document.documentElement.setAttribute('data-theme', msg.theme);
        }
        document.documentElement.setAttribute('data-reduced-motion', msg.reducedMotion ? 'true' : 'false');
        ${full ? FULL_SIMULATION_JS : TEMPLATE_SIMULATION_JS}
      }${full ? ` else if (msg.type === 'SET_PARAMS' && msg.euId && msg.params) {
        applyParams(msg.euId, msg.params);
      }` : ''}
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
})();
</script>`;
}
