/* =====================================================================
 * butterfly-extra.js
 * 时钟 + 天气卡片 & 花哨视觉特效（参考 astro-butterfly）
 * - 无外部依赖，纯原生 JS
 * - 兼容 PJAX：每次渲染都重新挂载卡片逻辑，特效层只初始化一次
 * ===================================================================== */
(function () {
  'use strict';

  var CFG = window.__BUTTERFLY_EXTRA__ || {};
  var cwCfg = CFG.clockWeather || {};
  var wCfg = cwCfg.weather || {};
  var funCfg = CFG.fun || {};

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var motionOff = funCfg.reducedMotion !== false && reduceMotion;

  var $ = function (sel, root) { return (root || document).querySelector(sel); };

  /* ===================================================================
   * 一、时钟（三段式：日期+天气 / 时间 / 元信息）
   * 秒数对齐整秒刷新，不漂移
   * =================================================================== */
  var clockTimer = null;
  var WEEK_EN = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  var pad = function (n) { return String(n).padStart(2, '0'); };
  function renderClock() {
    var el = $('#card-clock');
    if (!el) return;
    var use24 = (cwCfg.clock && cwCfg.clock.format) !== '12';
    var showSec = cwCfg.clock && cwCfg.clock.showSeconds !== false;
    var now = new Date();
    var h = now.getHours();
    var hm = pad(use24 ? h : (h % 12 || 12)) + ':' + pad(now.getMinutes());
    var sec = ':' + pad(now.getSeconds());

    var hmEl = $('#clock-hm'), secEl = $('#clock-sec');
    if (hmEl) hmEl.textContent = hm;
    if (secEl) secEl.textContent = showSec ? sec : '';

    var ampmEl = $('#clock-ampm');
    if (ampmEl) ampmEl.textContent = use24 ? '' : (h < 12 ? 'AM' : 'PM');

    if (cwCfg.clock && cwCfg.clock.showDate !== false) {
      var dateEl = $('#clock-date');
      if (dateEl) dateEl.textContent = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) + ' ' + WEEK_EN[now.getDay()];
    }
    // 对齐到下一个整秒再刷新，避免累积漂移
    clockTimer = setTimeout(renderClock, 1000 - (Date.now() % 1000) + 5);
  }
  function initClock() {
    if (clockTimer) clearTimeout(clockTimer);
    renderClock();
  }

  /* ===================================================================
   * 二、天气
   * 优先和风天气（填了 key），否则 Open-Meteo（免 key，开箱即用）
   * =================================================================== */
  // [文字, FA6 图标类, 颜色] —— 图标与配色同参考项目 weatherIcon()
  var WMO = {
    0: ['晴', 'fa-sun', '#fdbc2c'], 1: ['少云', 'fa-cloud-sun', '#fe6976'], 2: ['多云', 'fa-cloud-sun', '#fe7f5b'], 3: ['阴', 'fa-cloud', '#6b8cdb'],
    45: ['雾', 'fa-smog', '#97acba'], 48: ['雾凇', 'fa-smog', '#97acba'],
    51: ['小毛雨', 'fa-cloud-rain', '#49b1f5'], 53: ['毛雨', 'fa-cloud-rain', '#49b1f5'], 55: ['大毛雨', 'fa-cloud-rain', '#49b1f5'],
    56: ['冻毛雨', 'fa-cloud-rain', '#49b1f5'], 57: ['冻毛雨', 'fa-cloud-rain', '#49b1f5'],
    61: ['小雨', 'fa-cloud-rain', '#49b1f5'], 63: ['中雨', 'fa-cloud-rain', '#49b1f5'], 65: ['大雨', 'fa-cloud-rain', '#49b1f5'],
    66: ['冻雨', 'fa-cloud-rain', '#49b1f5'], 67: ['冻雨', 'fa-cloud-rain', '#49b1f5'],
    71: ['小雪', 'fa-snowflake', '#8fb6d8'], 73: ['中雪', 'fa-snowflake', '#8fb6d8'], 75: ['大雪', 'fa-snowflake', '#8fb6d8'], 77: ['雪粒', 'fa-snowflake', '#8fb6d8'],
    80: ['阵雨', 'fa-cloud-rain', '#49b1f5'], 81: ['阵雨', 'fa-cloud-rain', '#49b1f5'], 82: ['强阵雨', 'fa-cloud-showers-heavy', '#3b9ae1'],
    85: ['阵雪', 'fa-snowflake', '#8fb6d8'], 86: ['阵雪', 'fa-snowflake', '#8fb6d8'],
    95: ['雷阵雨', 'fa-cloud-bolt', '#f5b82e'], 96: ['雷暴伴冰雹', 'fa-cloud-bolt', '#f5b82e'], 99: ['强雷暴伴冰雹', 'fa-cloud-bolt', '#f5b82e']
  };

  function weatherCacheKey() {
    return 'bf-weather-' + (wCfg.fixedLocation ? 'fixed' : 'auto');
  }
  function readCache() {
    try {
      var raw = localStorage.getItem(weatherCacheKey());
      if (!raw) return null;
      var data = JSON.parse(raw);
      var ttl = (wCfg.cacheMinutes || 30) * 60 * 1000;
      if (Date.now() - data.t < ttl) return data.d;
    } catch (e) {}
    return null;
  }
  function writeCache(d) {
    try { localStorage.setItem(weatherCacheKey(), JSON.stringify({ t: Date.now(), d: d })); } catch (e) {}
  }

  function setWeatherText(o) {
    var icon = $('#wx-icon');
    var text = $('#wx-text');
    var tempEl = $('#wx-temp');
    var tempVal = $('#wx-temp-value');
    var cityChip = $('#wx-city');
    var humChip = $('#wx-humidity');
    var windChip = $('#wx-wind');

    // 图标：FontAwesome 类名 + 原版配色
    if (icon) {
      icon.className = 'clock-icon wx-icon fa-solid ' + (o.iconClass || 'fa-cloud');
      icon.style.color = o.iconColor || '#97acba';
    }
    if (text) text.textContent = o.text || '天气未知';
    if (tempVal) tempVal.textContent = o.temp != null ? o.temp : '--';
    if (tempEl) tempEl.hidden = false;

    if (cityChip) {
      cityChip.querySelector('span').textContent = o.city || '未知地区';
      cityChip.title = o.city || '';
    }
    if (humChip) {
      if (o.humidity != null) {
        humChip.querySelector('span').textContent = o.humidity + '%';
        humChip.hidden = false;
      } else { humChip.hidden = true; }
    }
    if (windChip) {
      if (o.windDir) {
        windChip.querySelector('span').textContent = o.windDir;
        windChip.title = o.windDir + (o.windScale ? ' ' + o.windScale + '级' : '');
        windChip.hidden = false;
      } else { windChip.hidden = true; }
    }
  }

  function toF(c) { return Math.round(c * 9 / 5 + 32); }

  function fetchOpenMeteo(lat, lon) {
    var unit = wCfg.unit === 'F' ? 'fahrenheit' : 'celsius';
    var url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1';
    return fetch(url).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.current) throw new Error('no data');
      var c = d.current;
      var w = WMO[c.weather_code] || ['未知', 'cloud', '#97acba'];
      var temp = Math.round(c.temperature_2m);
      var deg = c.wind_direction_10m;
      var dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
      var dir = dirs[Math.round(deg / 45) % 8] + '风';
      var scale = Math.round(c.wind_speed_10m / 3.6 * 10) / 10; // m/s 近似
      return {
        text: w[0], iconClass: w[1], iconColor: w[2], temp: temp,
        humidity: c.relative_humidity_2m,
        windDir: dir, windScale: scale >= 0.1 ? (Math.round(scale)) : ''
      };
    });
  }

  function fetchQweather(lat, lon) {
    var host = wCfg.qweatherHost || 'api.qweather.com';
    var key = wCfg.qweatherKey;
    var geoHost = wCfg.geoHost || 'geoapi.qweather.com';
    // 反查城市名
    return fetch('https://' + geoHost + '/v2/city/lookup?location=' + lon + ',' + lat + '&key=' + key)
      .then(function (r) { return r.json(); })
      .then(function (g) {
        var city = (g.location && g.location[0] && g.location[0].name) || '';
        return fetch('https://' + host + '/v7/weather/now?location=' + lon + ',' + lat + '&key=' + key)
          .then(function (r) { return r.json(); })
          .then(function (d) {
            if (!d || !d.now) throw new Error('no data');
            var n = d.now;
            var code = Number(n.icon);
            var ik = 'fa-cloud', ic = '#97acba';
            if (code === 100 || code === 900) { ik = 'fa-sun'; ic = '#fdbc2c'; }
            else if (code === 150) { ik = 'fa-moon'; ic = '#f5c451'; }
            else if (code >= 101 && code <= 103) { ik = 'fa-cloud-sun'; ic = code === 101 ? '#fe6976' : '#fe7f5b'; }
            else if (code >= 151 && code <= 153) { ik = 'fa-cloud-moon'; ic = '#8b9cf7'; }
            else if (code === 104 || (code >= 800 && code <= 807)) { ik = 'fa-cloud'; ic = '#6b8cdb'; }
            else if (code >= 302 && code <= 304) { ik = 'fa-cloud-bolt'; ic = '#f5b82e'; }
            else if ([307, 308, 310, 311, 312, 316, 317, 318].indexOf(code) >= 0) { ik = 'fa-cloud-showers-heavy'; ic = '#3b9ae1'; }
            else if (code >= 300 && code < 400) { ik = 'fa-cloud-rain'; ic = '#49b1f5'; }
            else if ((code >= 400 && code < 500) || code === 901) { ik = 'fa-snowflake'; ic = '#8fb6d8'; }
            else if (code >= 500 && code < 600) { ik = 'fa-smog'; ic = '#97acba'; }
            return {
              city: city, text: n.text, iconClass: ik, iconColor: ic, temp: Math.round(n.temp),
              humidity: n.humidity, windDir: n.windDir, windScale: n.windScale
            };
          });
      });
  }

  // 地名格式：中国大陆显示城市名；海外显示「国家·城市」，与参考项目一致
  function placeLabel(country, city) {
    if (!country) return city || '';
    if (/中国|China/i.test(country)) return city || country;
    return city && city !== country ? country + '·' + city : country;
  }
  function ipLocate() {
    var mode = wCfg.ipLookup || 'ipwho';
    if (mode === 'ipapi') {
      return fetch('https://ip-api.com/json/?lang=zh-CN').then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && d.status === 'success') return { lat: d.lat, lon: d.lon, city: placeLabel(d.country, d.city) };
          throw new Error('ipapi fail');
        });
    }
    return fetch('https://ipwho.is/?lang=zh').then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.success) return { lat: d.latitude, lon: d.longitude, city: placeLabel(d.country, d.city) };
        throw new Error('ipwho fail');
      });
  }

  function initWeather() {
    if (!wCfg.enable || !$('#card-clock')) return;
    var cached = readCache();
    if (cached) { setWeatherText(cached); return; }

    var locPromise;
    if (wCfg.fixedLocation) {
      locPromise = Promise.resolve({ lat: parseFloat(wCfg.fallbackLat) || 30.27, lon: parseFloat(wCfg.fallbackLon) || 120.16, city: wCfg.fallbackCity });
    } else {
      locPromise = ipLocate().catch(function () {
        return { lat: parseFloat(wCfg.fallbackLat) || 30.27, lon: parseFloat(wCfg.fallbackLon) || 120.16, city: wCfg.fallbackCity };
      });
    }

    locPromise.then(function (loc) {
      var useQ = (wCfg.provider === 'qweather' || (wCfg.provider === 'auto' && wCfg.qweatherKey)) && wCfg.qweatherKey;
      var p = useQ ? fetchQweather(loc.lat, loc.lon) : fetchOpenMeteo(loc.lat, loc.lon);
      return p.then(function (data) {
        if (!data.city) data.city = loc.city || '';
        setWeatherText(data);
        writeCache(data);
      });
    }).catch(function (e) {
      setWeatherText({ text: '天气暂不可用', iconClass: 'fa-cloud', iconColor: '#97acba', city: '', temp: '--' });
      console.warn('[butterfly-extra] weather error:', e);
    });
  }

  /* ===================================================================
   * 三、花哨特效
   * =================================================================== */
  var fxInit = false;

  function initProgressBar() {
    if (funCfg.progressBar === false) return;
    if ($('#fun-progress')) return;
    var bar = document.createElement('div');
    bar.id = 'fun-progress';
    document.body.appendChild(bar);
    function update() {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      var pct = max > 0 ? (h.scrollTop / max) * 100 : 0;
      bar.style.width = pct + '%';
    }
    window.addEventListener('scroll', update, { passive: true });
    update();
  }

  function initCursorGlow() {
    if (funCfg.cursorGlow === false || motionOff) return;
    if ($('#fun-cursor-glow')) return;
    var glow = document.createElement('div');
    glow.id = 'fun-cursor-glow';
    document.body.appendChild(glow);
    var tx = 0, ty = 0, cx = 0, cy = 0, shown = false;
    // pointer 事件同时覆盖鼠标与触摸：手机手指滑动也能带光环
    function pointTo(e) {
      tx = e.clientX; ty = e.clientY;
      if (!shown) { cx = tx; cy = ty; glow.style.opacity = '1'; shown = true; }
    }
    document.addEventListener('pointermove', pointTo, { passive: true });
    document.addEventListener('pointerdown', pointTo, { passive: true });
    // 触摸滚动会触发 pointercancel，此时不立刻隐藏；用 touchend + 短延时淡出
    var touchHideTimer = null;
    document.addEventListener('touchend', function () {
      clearTimeout(touchHideTimer);
      touchHideTimer = setTimeout(function () { glow.style.opacity = '0'; shown = false; }, 450);
    }, { passive: true });
    document.addEventListener('touchstart', function () {
      clearTimeout(touchHideTimer);
    }, { passive: true });
    (function loop() {
      cx += (tx - cx) * 0.18;
      cy += (ty - cy) * 0.18;
      glow.style.transform = 'translate(' + cx + 'px,' + cy + 'px)';
      requestAnimationFrame(loop);
    })();
    document.addEventListener('mouseleave', function () { glow.style.opacity = '0'; });
    document.addEventListener('mouseenter', function () { glow.style.opacity = '1'; });
  }

  /* ---- 蝴蝶飞舞画布 ---- */
  function initButterflies() {
    if (funCfg.butterflies === false || motionOff) return;
    if ($('#fun-butterfly-canvas')) return;
    var canvas = document.createElement('canvas');
    canvas.id = 'fun-butterfly-canvas';
    document.body.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    var W, H, dpr = Math.min(window.devicePixelRatio || 1, 2);

    function resize() {
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener('resize', resize);
    resize();

    var count = Math.max(3, Math.min(funCfg.butterflyCount || 7, 14));
    var hues = [335, 275, 210, 25, 160];
    var butterflies = [];
    for (var i = 0; i < count; i++) {
      butterflies.push({
        x: Math.random() * W, y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.4,
        size: 7 + Math.random() * 7,
        phase: Math.random() * Math.PI * 2,
        flap: 0.12 + Math.random() * 0.08,
        hue: hues[i % hues.length],
        alpha: 0.35 + Math.random() * 0.3
      });
    }
    var mouse = { x: -999, y: -999 };
    document.addEventListener('mousemove', function (e) { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });

    function drawButterfly(b, t) {
      var flap = Math.abs(Math.sin(t * b.flap + b.phase));
      var wingW = b.size * (0.35 + flap * 0.65);
      var wingH = b.size * 1.1;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2);
      ctx.globalAlpha = b.alpha;
      // 左翅
      ctx.fillStyle = 'hsl(' + b.hue + ',80%,68%)';
      ctx.beginPath();
      ctx.ellipse(-wingW * 0.5, -wingH * 0.25, wingW * 0.55, wingH * 0.5, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(-wingW * 0.45, wingH * 0.35, wingW * 0.42, wingH * 0.35, 0.5, 0, Math.PI * 2);
      ctx.fill();
      // 右翅
      ctx.fillStyle = 'hsl(' + ((b.hue + 30) % 360) + ',85%,72%)';
      ctx.beginPath();
      ctx.ellipse(wingW * 0.5, -wingH * 0.25, wingW * 0.55, wingH * 0.5, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(wingW * 0.45, wingH * 0.35, wingW * 0.42, wingH * 0.35, -0.5, 0, Math.PI * 2);
      ctx.fill();
      // 身体
      ctx.fillStyle = 'rgba(40,30,50,.7)';
      ctx.beginPath();
      ctx.ellipse(0, 0, b.size * 0.1, b.size * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    var t = 0;
    (function loop() {
      ctx.clearRect(0, 0, W, H);
      t += 1;
      for (var i = 0; i < butterflies.length; i++) {
        var b = butterflies[i];
        // 靠近鼠标时轻微逃离
        var dx = b.x - mouse.x, dy = b.y - mouse.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 90 && dist > 0) {
          b.vx += (dx / dist) * 0.06;
          b.vy += (dy / dist) * 0.06;
        }
        // 游走 + 阻尼
        b.vx += (Math.random() - 0.5) * 0.04;
        b.vy += (Math.random() - 0.5) * 0.04;
        b.vx *= 0.98; b.vy *= 0.98;
        var sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
        var minSp = 0.35;
        if (sp < minSp) { b.vx += (Math.random() - 0.5) * 0.1; b.vy += (Math.random() - 0.5) * 0.1; }
        b.x += b.vx; b.y += b.vy;
        // 边界回绕
        if (b.x < -30) b.x = W + 30; if (b.x > W + 30) b.x = -30;
        if (b.y < -30) b.y = H + 30; if (b.y > H + 30) b.y = -30;
        drawButterfly(b, t);
      }
      requestAnimationFrame(loop);
    })();
  }

  /* ---- 点击粒子（花瓣 / 星光）---- */
  function initClickParticles() {
    if (funCfg.clickParticles === false || motionOff) return;
    if ($('#fun-particle-canvas')) return;
    var canvas = document.createElement('canvas');
    canvas.id = 'fun-particle-canvas';
    document.body.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    var W, H, dpr = Math.min(window.devicePixelRatio || 1, 2);
    function resize() {
      W = window.innerWidth; H = window.innerHeight;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener('resize', resize);
    resize();
    var parts = [];
    var colors = ['#ff7ab8', '#8a6cff', '#6a8cff', '#ffd66a', '#7be0ad'];
    document.addEventListener('click', function (e) {
      // 避免在按钮/链接上点击时过度干扰
      var tag = e.target && e.target.tagName;
      if (tag === 'A' || tag === 'BUTTON') return;
      var n = 14;
      for (var i = 0; i < n; i++) {
        var a = (Math.PI * 2 * i) / n + Math.random() * 0.4;
        var sp = 2 + Math.random() * 4;
        parts.push({
          x: e.clientX, y: e.clientY,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
          life: 1, decay: 0.012 + Math.random() * 0.012,
          size: 3 + Math.random() * 4,
          color: colors[Math.floor(Math.random() * colors.length)],
          rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.3
        });
      }
    });
    (function loop() {
      ctx.clearRect(0, 0, W, H);
      for (var i = parts.length - 1; i >= 0; i--) {
        var p = parts[i];
        p.vy += 0.12; // 重力
        p.x += p.vx; p.y += p.vy;
        p.rot += p.vr;
        p.life -= p.decay;
        if (p.life <= 0) { parts.splice(i, 1); continue; }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        // 花瓣形
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      requestAnimationFrame(loop);
    })();
  }

  /* ---- 打字火花（PowerMode）---- */
  function initTypeSparks() {
    if (funCfg.typeSparks === false || motionOff) return;
    var colors = ['#ff7ab8', '#8a6cff', '#6a8cff', '#ffd66a', '#7be0ad', '#ff9f6a'];
    var chars = ['✦', '✧', '★', '·', '✿'];
    function isEditable(target) {
      return !!(target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable));
    }
    function emitSparks(target) {
      var rect = target.getBoundingClientRect();
      var caretX, caretY;
      if (target.selectionStart != null && target.setSelectionRange) {
        // 近似：用输入长度估算光标位置
        var cs = window.getComputedStyle(target);
        var fontSize = parseFloat(cs.fontSize) || 14;
        caretX = rect.left + 10 + (target.selectionStart || 0) * fontSize * 0.6;
        caretY = rect.top + rect.height / 2;
      } else {
        caretX = rect.left + 10; caretY = rect.top + rect.height / 2;
      }
      var n = 5;
      for (var i = 0; i < n; i++) {
        var spark = document.createElement('span');
        spark.className = 'fun-spark';
        spark.textContent = chars[Math.floor(Math.random() * chars.length)];
        spark.style.color = colors[Math.floor(Math.random() * colors.length)];
        spark.style.left = caretX + 'px';
        spark.style.top = caretY + 'px';
        spark.style.setProperty('--dx', ((Math.random() - 0.5) * 80) + 'px');
        spark.style.setProperty('--dy', (-20 - Math.random() * 60) + 'px');
        spark.style.setProperty('--rot', ((Math.random() - 0.5) * 180) + 'deg');
        document.body.appendChild(spark);
        setTimeout(function (node) { return function () { node.remove(); }; }(spark), 850);
      }
    }
    // 桌面：普通字符按键；输入法合成中的按键交给 compositionend 处理，避免重复
    document.addEventListener('keydown', function (e) {
      var target = e.target;
      if (!isEditable(target)) return;
      if (e.key === 'Backspace' || e.key === 'Enter') return;
      if (e.isComposing || e.keyCode === 229 || e.key === 'Process') return;
      if (e.key && e.key.length === 1) emitSparks(target);
    });
    // 手机/中文输入法：候选词上屏时触发
    document.addEventListener('compositionend', function (e) {
      if (isEditable(e.target)) emitSparks(e.target);
    });
  }

  function initFun() {
    if (funCfg.enable === false || fxInit) return;
    fxInit = true;
    initProgressBar();
    initCursorGlow();
    initButterflies();
    initClickParticles();
    initTypeSparks();
  }

  /* ===================================================================
   * 启动 & PJAX 兼容
   * =================================================================== */
  function mount() {
    initClock();
    initWeather();
    initFun();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }

  // PJAX 换页后重新挂载时钟/天气（卡片 DOM 被重建）
  window.addEventListener('pjax:complete', function () {
    setTimeout(function () { initClock(); initWeather(); }, 50);
  });
  // 部分 PJAX 实现用 pjax:success
  window.addEventListener('pjax:success', function () {
    setTimeout(function () { initClock(); initWeather(); }, 50);
  });
})();
