  var activeWebGLContexts = 0;
  var reducedMotionSim = false;
  var lowGpuSim = false;
  var prismSpeed = 0.6;
  var rafId = 0;
  var prismAvailable = false;

  function setFallbackVisible(visible) {
    var canvas = document.getElementById('kw-prism-canvas');
    var fallback = document.getElementById('kw-prism-fallback');
    if (canvas && fallback) {
      canvas.hidden = visible;
      fallback.hidden = !visible;
      activeWebGLContexts = visible ? 0 : 1;
      postTelemetry();
    }
  }

  function updatePrismMode() {
    if (!prismCanvas) return;
    var useFallback = lowGpuSim || !prismAvailable;
    setFallbackVisible(useFallback);
    if (!useFallback && !rafId) renderFrame();
    updateProxyRect();
  }

  function applySpatialSimulation(msg) {
    reducedMotionSim = Boolean(msg.reducedMotion);
    lowGpuSim = Boolean(msg.lowGpu);
    document.documentElement.setAttribute('data-low-gpu', lowGpuSim ? 'true' : 'false');
    updatePrismMode();
  }

  function syncProxyElement(el) {
    if (!el) return;
    var rect = el.getBoundingClientRect();
    el.setAttribute(
      'data-3d-projected-rect',
      JSON.stringify([
        Number(rect.left.toFixed(2)),
        Number(rect.top.toFixed(2)),
        Number(rect.width.toFixed(2)),
        Number(rect.height.toFixed(2))
      ])
    );
  }

  function updateProxyRect() {
    syncProxyElement(document.getElementById('kw-prism-stage-proxy'));
    syncProxyElement(document.getElementById('kw-prism-proxy'));
  }

  // 单 Canvas WebGL 真实八面体棱镜绘制、隐藏停绘、reduced-motion 静帧与失联 300ms 降级
  var prismCanvas = document.getElementById('kw-prism-canvas');
  if (prismCanvas) {
    var stage = document.getElementById('kw-prism-stage');
    if (stage && stage.dataset.rotationSpeed) {
      prismSpeed = Number(stage.dataset.rotationSpeed) || 0.6;
    }
    var gl = null;
    try {
      gl = prismCanvas.getContext('webgl2', { antialias: true, alpha: false }) ||
        prismCanvas.getContext('webgl', { antialias: true, alpha: false });
    } catch (_) {
      gl = null;
    }
    if (gl) {
      prismCanvas.addEventListener('webglcontextlost', function (ev) {
        ev.preventDefault();
        prismAvailable = false;
        updatePrismMode();
      });

      var vsSrc = [
        'attribute vec3 aPos;',
        'attribute vec3 aCol;',
        'uniform float uAngle;',
        'varying vec3 vCol;',
        'void main() {',
        '  float c = cos(uAngle);',
        '  float s = sin(uAngle);',
        '  vec3 p = vec3(aPos.x * c - aPos.z * s, aPos.y, aPos.x * s + aPos.z * c);',
        '  float tilt = 0.35;',
        '  float ct = cos(tilt); float st = sin(tilt);',
        '  vec3 r = vec3(p.x, p.y * ct - p.z * st, p.y * st + p.z * ct);',
        '  float depth = 2.4 - r.z * 0.55;',
        '  gl_Position = vec4(r.x / depth * 1.45, r.y / depth * 1.65, r.z * 0.2, 1.0);',
        '  vCol = aCol * (0.78 + 0.22 * (r.z + 1.0));',
        '}'
      ].join('\n');
      var fsSrc = [
        'precision mediump float;',
        'varying vec3 vCol;',
        'void main() { gl_FragColor = vec4(vCol, 1.0); }'
      ].join('\n');

      var compileShader = function (type, source) {
        var sh = gl.createShader(type);
        if (!sh) return null;
        gl.shaderSource(sh, source);
        gl.compileShader(sh);
        return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
      };
      var vs = compileShader(gl.VERTEX_SHADER, vsSrc);
      var fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
      var program = null;
      var vbo = null;
      var uAngleLoc = null;
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
            gl.useProgram(program);
            uAngleLoc = gl.getUniformLocation(program, 'uAngle');
            var top = [0, 0.92, 0], bot = [0, -0.92, 0];
            var ring = [[0.78, 0, 0], [0, 0, 0.78], [-0.78, 0, 0], [0, 0, -0.78]];
            var palette = [
              [0.23, 0.51, 0.96], [0.38, 0.65, 0.98], [0.16, 0.36, 0.78], [0.52, 0.75, 0.99],
              [0.14, 0.28, 0.62], [0.29, 0.48, 0.88], [0.19, 0.34, 0.72], [0.42, 0.62, 0.94]
            ];
            var verts = [];
            for (var i = 0; i < 4; i++) {
              var a = ring[i], b = ring[(i + 1) % 4];
              var cTop = palette[i], cBot = palette[i + 4];
              verts.push(top[0], top[1], top[2], cTop[0], cTop[1], cTop[2], a[0], a[1], a[2], cTop[0], cTop[1], cTop[2], b[0], b[1], b[2], cTop[0], cTop[1], cTop[2]);
              verts.push(bot[0], bot[1], bot[2], cBot[0], cBot[1], cBot[2], b[0], b[1], b[2], cBot[0], cBot[1], cBot[2], a[0], a[1], a[2], cBot[0], cBot[1], cBot[2]);
            }
            vbo = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
            var aPos = gl.getAttribLocation(program, 'aPos');
            var aCol = gl.getAttribLocation(program, 'aCol');
            gl.enableVertexAttribArray(aPos);
            gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 24, 0);
            gl.enableVertexAttribArray(aCol);
            gl.vertexAttribPointer(aCol, 3, gl.FLOAT, false, 24, 12);
            gl.enable(gl.DEPTH_TEST);
          }
        }
      }

      var phase = 0.45;
      var renderFrame = function () {
        if (gl.isContextLost()) {
          rafId = 0;
          return;
        }
        var mql = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var effectiveSpeed = (reducedMotionSim || mql) ? 0 : prismSpeed;
        var rect = prismCanvas.getBoundingClientRect();
        var visibleNow = !document.hidden && !lowGpuSim && !prismCanvas.hidden && prismCanvas.isConnected && rect.width > 0 && rect.height > 0;
        if (visibleNow) {
          phase += effectiveSpeed * 0.015;
          gl.viewport(0, 0, prismCanvas.width, prismCanvas.height);
          gl.clearColor(0.05, 0.07, 0.12, 1.0);
          gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
          if (program && vbo) {
            gl.useProgram(program);
            if (uAngleLoc) gl.uniform1f(uAngleLoc, phase);
            gl.drawArrays(gl.TRIANGLES, 0, 24);
          }
          updateProxyRect();
        }
        if (effectiveSpeed > 0 && !lowGpuSim && !prismCanvas.hidden) {
          rafId = requestAnimationFrame(renderFrame);
        } else {
          rafId = 0;
        }
      };
      prismAvailable = Boolean(program && vbo);
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden && prismAvailable && !lowGpuSim && !rafId) {
          renderFrame();
        }
      });
    }
    updatePrismMode();
  }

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


  // 滚动单调进度更新
  function updateScrollChapters() {
    var doc = document.documentElement;
    var maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    var p = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    document.querySelectorAll('[data-scroll-chapter]').forEach(function (el) {
      el.setAttribute('data-scroll-progress', p.toFixed(3));
    });
    updateProxyRect();
    postTelemetry();
  }
  window.addEventListener('scroll', updateScrollChapters, { passive: true });
  window.addEventListener('resize', updateProxyRect);

  var jumpBtn = document.getElementById('kw-jump-prism');
  if (jumpBtn) {
    jumpBtn.addEventListener('click', function () {
      var stageEl = document.getElementById('kw-prism-stage');
      if (stageEl) stageEl.scrollIntoView({ behavior: reducedMotionSim ? 'auto' : 'smooth' });
    });
  }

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
