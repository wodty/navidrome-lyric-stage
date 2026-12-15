"use strict";

// ==UserScript==
// @name         Navidrome Lyric Stage
// @namespace    https://dsh.local/navidrome
// @version      1.0.0
// @description  从 Navidrome 当前歌曲内嵌标签读取歌词，显示多行舞台歌词、当前行居中、封面背景与控制面板
// @author       dsh-agent
// @match        https://yy.520329.xyz:25846/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  var CFG = {
    debug: false,
    pollMs: 250,
    windowSize: 7,
    timeOffset: 0,
    headBytes: 512 * 1024,
    fetchTimeoutMs: 12000
  };

  var SETTINGS_KEY = 'nls-settings';
  var DEFAULT_UI = {
    left: null,
    top: null,
    fontSize: 22,
    currentScale: 1.22,
    width: 980,
    lineCount: 7,
    bottom: 92,
    lineGap: 10,
    color: '#ffffff',
    currentColor: '#ffffff',
    opacity: 1,
    nearOpacity: 0.62,
    farOpacity: 0.24,
    maskFade: 18,
    maxHeightVh: 72,
    autoFill: true,
    topGap: 56,
    sideGap: 28,
    bottomGap: 108,
    textWidthPct: 92,
    currentOffset: 0,
    showCover: true,
    coverBlur: 18,
    coverDark: 0.68,
    coverSize: 1.18,
    coverOpacity: 0.46,
    showPanel: true,
    showLyrics: true
  };

  var UI = Object.assign({}, DEFAULT_UI);
  try {
    var saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    if (saved && typeof saved === 'object') {
      for (var sk in DEFAULT_UI) {
        if (Object.prototype.hasOwnProperty.call(saved, sk)) UI[sk] = saved[sk];
      }
    }
  } catch (e) {}

  function saveUI() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(UI)); } catch (e) {}
  }

var LOG = '[nls]';
  function log() {
    if (!CFG.debug) return;
    var args = Array.prototype.slice.call(arguments);
    console.log.apply(console, [LOG].concat(args));
  }

  var STYLE_ID = 'nls-style';
  var OVERLAY_ID = 'nls-overlay';

  function injectStyle() {
    var style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      document.head.appendChild(style);
    }
    var fade = Math.max(0, Math.min(45, Number(UI.maskFade) || 0));
    var dark = Math.max(0, Math.min(0.95, Number(UI.coverDark) || 0));
    var currentScale = Math.max(1, Math.min(1.8, Number(UI.currentScale) || 1.22));
    var textW = Math.max(30, Math.min(100, Number(UI.textWidthPct) || 100));
    var css = [
      '.' + OVERLAY_ID + ' {',
      '  position: fixed;',
      '  inset: 0;',
      '  left: 0;',
      '  top: 0;',
      '  right: 0;',
      '  bottom: 0;',
      '  width: 100vw;',
      '  height: 100vh;',
      '  max-height: none;',
      '  min-height: 0;',
      '  overflow: hidden;',
      '  text-align: center;',
      '  pointer-events: none;',
      '  z-index: 2147483000;',
      '  font-family: "PingFang SC", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;',
      '  -webkit-font-smoothing: antialiased;',
      '  text-rendering: optimizeLegibility;',
      '  opacity: ' + UI.opacity + ';',
      '  isolation: isolate;',
      '}',
      '.' + OVERLAY_ID + '.nv-mode-window {',
      '  background: rgba(0,0,0,.12);',
      '  border-radius: 18px;',
      '  box-shadow: inset 0 0 0 1px rgba(255,255,255,.08), 0 10px 36px rgba(0,0,0,.35);',
      '}',
      '.' + OVERLAY_ID + '::before {',
      '  content: "";',
      '  position: absolute;',
      '  inset: 0;',
      '  background-image: ' + (UI.showCover && UI.coverUrl ? 'url("' + UI.coverUrl.replace(/"/g, '%22') + '")' : 'none') + ';',
      '  background-size: cover;',
      '  background-position: center;',
      '  background-repeat: no-repeat;',
      '  transform: ' + (UI.showCover ? 'scale(' + UI.coverSize + ')' : 'none') + ';',
      '  filter: ' + (UI.showCover ? 'blur(' + UI.coverBlur + 'px) brightness(' + (1 - dark) + ')' : 'none') + ';',
      '  opacity: ' + (UI.showCover ? UI.coverOpacity : 0) + ';',
      '  z-index: -2;',
      '  pointer-events: none;',
      '}',
      '.' + OVERLAY_ID + '::after {',
      '  content: "";',
      '  position: absolute;',
      '  inset: 0;',
      '  background: linear-gradient(to bottom, rgba(0,0,0,' + dark + ') 0%, rgba(0,0,0,' + (dark * 0.55) + ') 50%, rgba(0,0,0,' + dark + ') 100%);',
      '  opacity: ' + (UI.showCover ? 1 : 0.7) + ';',
      '  z-index: -1;',
      '  pointer-events: none;',
      '}',
      '.' + OVERLAY_ID + ' .nv-inner {',
      '  --nv-step: 46px;',
      '  --nv-current-scale: ' + currentScale + ';',
      '  position: absolute;',
      '  left: 50%;',
      '  top: ' + UI.topGap + 'px;',
      '  bottom: ' + UI.bottomGap + 'px;',
      '  transform: translateX(-50%) translateY(' + (Number(UI.currentOffset) || 0) + 'px);',
      '  width: min(' + UI.width + 'px, calc(100vw - ' + UI.sideGap * 2 + 'px), ' + textW + 'vw);',
      '  padding: 12px ' + (UI.sideGap + 14) + 'px;',
      '  box-sizing: border-box;',
      '  display: block;',
      '  min-height: 0;',
      '  max-height: none;',
      '  overflow: hidden;',
      '  border-radius: 0;',
      '  transition: transform .45s cubic-bezier(.22,.61,.36,1);',
      '  will-change: transform;',
      '  mask-image: linear-gradient(to bottom, transparent 0%, #000 ' + fade + '%, #000 ' + (100 - fade) + '%, transparent 100%);',
      '  -webkit-mask-image: linear-gradient(to bottom, transparent 0%, #000 ' + fade + '%, #000 ' + (100 - fade) + '%, transparent 100%);',
      '}',
      '.' + OVERLAY_ID + ' .nv-line {',
      '  --nv-y: 0px;',
      '  --nv-scale: .93;',
      '  position: absolute;',
      '  left: 0;',
      '  right: 0;',
      '  top: 50%;',
      '  padding: 4px 14px;',
      '  font-size: ' + UI.fontSize + 'px;',
      '  line-height: 1.62;',
      '  color: ' + UI.color + ';',
      '  opacity: .25;',
      '  filter: blur(.45px);',
      '  transform: translateY(calc(-50% + var(--nv-y))) scale(var(--nv-scale));',
      '  transform-origin: center center;',
      '  transition: opacity .32s ease, filter .32s ease, color .32s ease, transform .42s cubic-bezier(.22,.61,.36,1);',
      '  white-space: pre-wrap;',
      '  word-break: break-word;',
      '  text-shadow: 0 2px 12px rgba(0,0,0,.72), 0 0 2px rgba(0,0,0,.45);',
      '}',
      '.' + OVERLAY_ID + ' .nv-line.is-current {',
      '  --nv-scale: var(--nv-current-scale);',
      '  --nv-y: 0px;',
      '  opacity: 1;',
      '  color: ' + UI.currentColor + ';',
      '  filter: blur(0);',
      '  font-weight: 700;',
      '  text-shadow: 0 0 26px rgba(255,255,255,.32), 0 5px 18px rgba(0,0,0,.82);',
      '}',
      '.' + OVERLAY_ID + ' .nv-line.is-near {',
      '  --nv-scale: 1.02;',
      '  opacity: ' + UI.nearOpacity + ';',
      '  filter: blur(.18px);',
      '}',
      '.' + OVERLAY_ID + ' .nv-line.is-far {',
      '  --nv-scale: .9;',
      '  opacity: ' + UI.farOpacity + ';',
      '  filter: blur(.7px);',
      '}',
      '.' + OVERLAY_ID + ' .nv-line.is-empty {',
      '  opacity: 0;',
      '  filter: none;',
      '  pointer-events: none;',
      '}',
      '#nls-toolbar {',
      '  position: fixed;',
      '  pointer-events: auto;',
      '  right: 18px;',
      '  bottom: 18px;',
      '  z-index: 2147483001;',
      '  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif;',
      '}',
      '#nls-toolbar .nv-btn {',
      '  pointer-events: auto;',
      '  width: 42px;',
      '  height: 42px;',
      '  border-radius: 50%;',
      '  border: 1px solid rgba(255,255,255,.28);',
      '  background: rgba(18,18,18,.82);',
      '  color: #fff;',
      '  font-size: 20px;',
      '  cursor: pointer;',
      '  box-shadow: 0 6px 22px rgba(0,0,0,.45);',
      '  user-select: none;',
      '}',
      '#nls-panel {',
      '  position: fixed;',
      '  right: 18px;',
      '  bottom: 70px;',
      '  z-index: 2147483001;',
      '  width: 292px;',
      '  max-height: 82vh;',
      '  overflow: auto;',
      '  padding: 12px 14px;',
      '  border-radius: 14px;',
      '  border: 1px solid rgba(255,255,255,.16);',
      '  background: rgba(16,16,16,.94);',
      '  color: #eee;',
      '  box-shadow: 0 10px 36px rgba(0,0,0,.55);',
      '  font-size: 12px;',
      '  letter-spacing: .2px;',
      '  backdrop-filter: blur(12px);',
      '  pointer-events: auto;',
      '}',
      '#nls-panel h3 { margin: 0 0 8px; font-size: 14px; color: #fff; }',
      '#nls-panel .nv-row { display: flex; align-items: center; gap: 8px; margin: 8px 0; }',
      '#nls-panel .nv-row label { min-width: 72px; color: #ddd; }',
      '#nls-panel input[type=range] { flex: 1; min-width: 110px; }',
      '#nls-panel input[type=color] { width: 42px; height: 26px; border: none; background: transparent; }',
      '#nls-panel .nv-val { min-width: 42px; text-align: right; color: #aaa; }',
      '#nls-panel .nv-actions { display: flex; gap: 8px; margin-top: 10px; }',
      '#nls-panel button {',
      '  border: 1px solid rgba(255,255,255,.18);',
      '  background: rgba(255,255,255,.08);',
      '  color: #fff;',
      '  border-radius: 8px;',
      '  padding: 6px 10px;',
      '  cursor: pointer;',
      '}',
      '#nls-panel .nv-tip { color: #999; line-height: 1.5; margin-top: 8px; }'
    ].join('\n');
    style.textContent = css;
  }

var overlay = null;
  var inner = null;

  function ensureOverlay() {
    injectStyle();
    if (!overlay || !document.body.contains(overlay)) {
      overlay = document.createElement('div');
      overlay.id = OVERLAY_ID;
      overlay.className = OVERLAY_ID;
      inner = document.createElement('div');
      inner.className = 'nv-inner';
      overlay.appendChild(inner);
      document.body.appendChild(overlay);
    }
    overlay.style.pointerEvents = 'none';
    overlay.style.cursor = '';
    overlay.removeAttribute('title');
    return overlay;
  }

function applyPosition() {
    if (!overlay) return;
    var box = overlay.querySelector('.nv-inner');
    var winW = window.innerWidth;
    var winH = window.innerHeight;

    if (UI.autoFill) {
      overlay.classList.remove('nv-mode-window');
      delete UI.left;
      delete UI.top;
      overlay.style.inset = '0';
      overlay.style.left = '0';
      overlay.style.top = '0';
      overlay.style.right = '0';
      overlay.style.bottom = '0';
      overlay.style.width = '100vw';
      overlay.style.height = '100vh';
      overlay.style.maxHeight = 'none';
      overlay.style.transform = 'none';
      if (box) {
        box.style.position = 'absolute';
        box.style.left = '50%';
        box.style.top = UI.topGap + 'px';
        box.style.right = 'auto';
        box.style.bottom = UI.bottomGap + 'px';
        box.style.width = 'min(' + UI.width + 'px, calc(100vw - ' + UI.sideGap * 2 + 'px), ' + Number(UI.textWidthPct || 100) + 'vw)';
        box.style.height = 'auto';
        box.style.maxHeight = 'calc(100vh - ' + UI.topGap + 'px - ' + UI.bottomGap + 'px)';
        box.style.transform = 'translateX(-50%) translateY(' + (Number(UI.currentOffset) || 0) + 'px)';
      }
      return;
    }

    overlay.classList.add('nv-mode-window');
    var bottom = Math.max(0, Math.min(Number(UI.bottom) || 0, Math.max(0, winH - 60)));
    var w = Math.max(320, Math.min(Number(UI.width) || 980, winW - 24));
    var h = Math.max(120, Math.min(Math.round((Number(UI.maxHeightVh) || 72) / 100 * winH), Math.max(120, winH - bottom - 24)));
    overlay.style.inset = 'auto';
    overlay.style.left = '50%';
    overlay.style.top = 'auto';
    overlay.style.right = 'auto';
    overlay.style.bottom = bottom + 'px';
    overlay.style.width = w + 'px';
    overlay.style.height = h + 'px';
    overlay.style.maxHeight = h + 'px';
    overlay.style.transform = 'translateX(-50%)';

    if (box) {
      box.style.position = 'absolute';
      box.style.left = '0';
      box.style.top = '0';
      box.style.right = '0';
      box.style.bottom = '0';
      box.style.width = '100%';
      box.style.height = '100%';
      box.style.maxHeight = 'none';
      box.style.transform = 'translateY(' + (Number(UI.currentOffset) || 0) + 'px)';
    }
  }

function hideOverlay() {
    if (overlay) overlay.style.display = 'none';
  }

  function applyLyricsVisibility() {
    if (!overlay || !UI.showLyrics) {
      hideOverlay();
      return;
    }
    overlay.style.display = '';
    lastRenderKey = '';
  }

  var lastRenderKey = '';
  var lastRenderLinesKey = '';

  function renderKeyFor(lines) {
    return lines.length + '|' + (lines[0] && lines[0].text || '') + '|' + (lines[lines.length - 1] && lines[lines.length - 1].text || '');
  }

  function render(lines, idx, immediate) {
    if (!lines || !lines.length) {
      hideOverlay();
      return;
    }
    if (!UI.showLyrics) {
      hideOverlay();
      return;
    }
    ensureOverlay();
    applyPosition();
    overlay.style.display = '';

    idx = Math.max(0, Math.min(idx, lines.length - 1));
    var linesKey = renderKeyFor(lines);
    var count = Math.max(1, Math.min(Number(UI.lineCount) || 7, lines.length));
    var half = Math.floor(count / 2);
    var stepCss = Math.max(28, Number(UI.fontSize) * 1.62 + Number(UI.lineGap));
    inner.style.setProperty('--nv-step', stepCss + 'px');

    var renderKey = linesKey + '|' + idx + '|' + UI.lineCount + '|' + UI.fontSize + '|' + UI.lineGap + '|' + UI.currentScale;
    var needRebuild = (renderKey !== lastRenderKey) || (linesKey !== lastRenderLinesKey);
    if (needRebuild) {
      inner.innerHTML = '';
      for (var slot = 0; slot < count; slot++) {
        var i = idx + slot - half;
        var line = document.createElement('div');
        line.className = 'nv-line';
        line.dataset.slot = String(slot);
        line.style.setProperty('--nv-y', ((slot - half) * stepCss) + 'px');

        if (i < 0 || i >= lines.length) {
          line.classList.add('is-empty');
          line.innerHTML = '&nbsp;';
          inner.appendChild(line);
          continue;
        }

        var dist = Math.abs(i - idx);
        if (i === idx) line.classList.add('is-current');
        else if (dist <= 1) line.classList.add('is-near');
        else line.classList.add('is-far');
        line.textContent = lines[i].text;
        inner.appendChild(line);
      }
      lastRenderKey = renderKey;
      lastRenderLinesKey = linesKey;
    } else {
      var oldCurrent = inner.querySelector('.is-current');
      if (oldCurrent) oldCurrent.className = 'nv-line';
      var curSlot = inner.children[half];
      if (curSlot) {
        curSlot.className = 'nv-line is-current';
        curSlot.style.setProperty('--nv-y', '0px');
        if (curSlot.classList.contains('is-empty')) {
          curSlot.textContent = lines[idx] && lines[idx].text || '';
        }
      }
    }

    if (!UI.autoFill) inner.style.transform = 'translateY(' + (Number(UI.currentOffset) || 0) + 'px)';
    if (immediate) {
      inner.style.transition = 'none';
      requestAnimationFrame(function () { inner.style.transition = ''; });
    }
  }

function findAudio() {
    var list = Array.prototype.slice.call(document.querySelectorAll('audio'));
    for (var i = 0; i < list.length; i++) {
      if (list[i].currentSrc || list[i].src) return list[i];
    }
    return list[0] || null;
  }

  function latin1(bytes, off, len) {
    var s = '';
    for (var i = 0; i < len; i++) s += String.fromCharCode(bytes[off + i] || 0);
    return s;
  }

  function u16be(b, o) {
    return ((b[o] << 8) | b[o + 1]) >>> 0;
  }

  function u32be(b, o) {
    return (((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0);
  }

  function u32le(b, o) {
    return (((b[o]) | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0);
  }

  function u24be(b, o) {
    return ((b[o] << 16) | (b[o + 1] << 8) | b[o + 2]) >>> 0;
  }

  function synchsafe(b, o) {
    return (((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f)) >>> 0;
  }

  function decodeId3(data, enc) {
    if (!data || !data.length) return '';
    if (enc === 0) return new TextDecoder('iso-8859-1').decode(data);
    if (enc === 3) return new TextDecoder('utf-8').decode(data);
    if (enc === 1) {
      if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data.subarray(2));
      if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be').decode(data.subarray(2));
      return new TextDecoder('utf-16le').decode(data);
    }
    if (enc === 2) return new TextDecoder('utf-16be').decode(data);
    return new TextDecoder('utf-8').decode(data);
  }

  function termSize(enc) {
    return (enc === 1 || enc === 2) ? 2 : 1;
  }

  function readTerminated(data, pos, enc) {
    var step = termSize(enc);
    var i = pos;
    if (step === 1) {
      while (i < data.length && data[i] !== 0) i++;
    } else {
      while (i + 1 < data.length && !(data[i] === 0 && data[i + 1] === 0)) i += 2;
    }
    var raw = data.subarray(pos, Math.min(i, data.length));
    return {
      text: decodeId3(raw, enc),
      next: Math.min(data.length, i + step)
    };
  }

  function cleanLine(s) {
    return String(s || '')
      .replace(/^\uFEFF/, '')
      .replace(/\u0000/g, '')
      .replace(/^\s+|\s+$/g, '')
      .replace(/[\r\n]+/g, ' ');
  }

  function parseLrc(raw) {
    var text = String(raw || '').replace(/\r/g, '');
    if (!text) return null;

    var offsetMatch = text.match(/\[offset:([+-]?\d+)\]/i);
    var offsetSec = offsetMatch ? Number(offsetMatch[1]) / 1000 : 0;
    var tagRe = /\[(\d{1,4}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g;
    var out = [];

    var lines = text.split('\n');
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var tags = line.match(tagRe);
      if (!tags || !tags.length) continue;
      var rest = line.replace(tagRe, '');
      var lyric = cleanLine(rest) || '♪';
      for (var j = 0; j < tags.length; j++) {
        var m = /^\[(\d{1,4}):(\d{1,2}(?:[.:]\d{1,3})?)\]$/.exec(tags[j]);
        if (!m) continue;
        var sec = Number(m[1]) * 60 + Number(m[2].replace(':', '.'));
        out.push({ t: Math.max(0, sec + offsetSec), text: lyric });
      }
    }

    if (!out.length) return null;
    out.sort(function (a, b) { return a.t - b.t; });
    var dedup = [];
    for (var k = 0; k < out.length; k++) {
      var prev = dedup[dedup.length - 1];
      if (prev && Math.abs(prev.t - out[k].t) < 0.001 && prev.text === out[k].text) continue;
      dedup.push(out[k]);
    }
    return dedup;
  }

  function parsePlain(raw, source) {
    var text = String(raw || '').replace(/\r/g, '').replace(/^\uFEFF/, '');
    var arr = [];
    var lines = text.split('\n');
    for (var i = 0; i < lines.length; i++) {
      var s = cleanLine(lines[i]);
      if (!s) continue;
      if (s.length > 300) continue;
      if (/^\[(?:ar|ti|al|by|offset|length|re|ve):/i.test(s)) continue;
      if (/^(lyrics|unsyncedlyrics)\s*=/i.test(s)) continue;
      arr.push({ t: 0, text: s });
    }
    if (arr.length < 2) return null;
    return { lines: arr, timed: false, source: source };
  }

  function parseLyricsText(raw, source) {
    var timed = parseLrc(raw);
    if (timed && timed.length) return { lines: timed, timed: true, source: source };
    return parsePlain(raw, source);
  }

  function parseSyltFrame(data) {
    if (!data || data.length < 6) return null;
    var enc = data[0];
    var format = data[4];
    var desc = readTerminated(data, 6, enc);
    var pos = desc.next;
    var out = [];

    while (pos + 4 <= data.length) {
      var item = readTerminated(data, pos, enc);
      if (item.next <= pos) break;
      var ts = u32be(data, item.next);
      var sec;
      if (format === 1) sec = ts / 30;
      else sec = ts / 1000;
      var text = cleanLine(item.text);
      if (text) out.push({ t: Math.max(0, sec), text: text });
      pos = item.next + 4;
    }

    if (!out.length) return null;
    out.sort(function (a, b) { return a.t - b.t; });
    return { lines: out, timed: true, source: 'ID3 SYLT' };
  }

  function parseId3(bytes) {
    if (bytes.length < 10 || latin1(bytes, 0, 3) !== 'ID3') return null;
    var ver = bytes[3];
    if (ver !== 2 && ver !== 3 && ver !== 4) return null;

    var size = synchsafe(bytes, 6);
    var end = Math.min(bytes.length, 10 + size);
    var off = 10;
    var fallback = null;
    var best = null;

    while (off + 6 <= end) {
      if (bytes[off] === 0) break;
      var id;
      var frameSize;
      var dataStart;
      var next;

      if (ver === 2) {
        id = latin1(bytes, off, 3);
        frameSize = u24be(bytes, off + 3);
        dataStart = off + 6;
        next = dataStart + frameSize;
      } else {
        id = latin1(bytes, off, 4);
        frameSize = (ver === 4) ? synchsafe(bytes, off + 4) : u32be(bytes, off + 4);
        dataStart = off + 10;
        next = dataStart + frameSize;
      }

      if (!frameSize || next > end + 10 || next <= off) break;
      var data = bytes.subarray(dataStart, Math.min(next, end));

      if (id === 'SYLT') {
        var sylt = parseSyltFrame(data);
        if (sylt) return sylt;
      } else if (id === 'USLT' || id === 'ULT') {
        if (data.length > 4) {
          var enc = data[0];
          var desc = readTerminated(data, 4, enc);
          var raw = decodeId3(data.subarray(desc.next), enc);
          var parsed = parseLyricsText(raw, 'ID3 USLT');
          if (parsed) fallback = parsed;
        }
      } else if (id === 'TXXX' || id === 'TXX') {
        if (data.length > 1) {
          var e2 = data[0];
          var d2 = readTerminated(data, 1, e2);
          if (/lyric/i.test(d2.text)) {
            var raw2 = decodeId3(data.subarray(d2.next), e2);
            var p2 = parseLyricsText(raw2, 'ID3 TXXX');
            if (p2) fallback = p2;
          }
        }
      }

      off = next;
    }

    best = fallback;
    return best;
  }

  function parseVorbisComment(bytes) {
    if (!bytes || bytes.length < 8) return null;
    var pos = 0;
    var vendorLen = u32le(bytes, pos);
    pos += 4;
    if (vendorLen > bytes.length) return null;
    pos += vendorLen;
    if (pos + 4 > bytes.length) return null;

    var count = u32le(bytes, pos);
    pos += 4;
    if (count > 10000) return null;

    var plain = null;
    for (var i = 0; i < count && pos + 4 <= bytes.length; i++) {
      var len = u32le(bytes, pos);
      pos += 4;
      if (len > bytes.length - pos) break;
      var item = new TextDecoder('utf-8').decode(bytes.subarray(pos, pos + len));
      pos += len;
      var eq = item.indexOf('=');
      if (eq <= 0) continue;
      var key = item.substring(0, eq);
      var value = item.substring(eq + 1);
      if (/^(lyrics|unsyncedlyrics|lyric)$/i.test(key)) {
        var timed = parseLyricsText(value, 'Vorbis ' + key);
        if (timed && timed.timed) return timed;
        if (timed) plain = timed;
      }
    }
    return plain;
  }

  function parseFlac(bytes) {
    if (bytes.length < 4 || latin1(bytes, 0, 4) !== 'fLaC') return null;
    var off = 4;
    while (off + 4 <= bytes.length) {
      var h = bytes[off];
      var type = h & 0x7f;
      var len = u24be(bytes, off + 1);
      var body = off + 4;
      if (type === 4) {
        var parsed = parseVorbisComment(bytes.subarray(body, Math.min(bytes.length, body + len)));
        if (parsed) return parsed;
      }
      off = body + len;
      if (h & 0x80) break;
    }
    return null;
  }

  function findBytes(bytes, pattern, from, to) {
    if (!to || to > bytes.length) to = bytes.length;
    for (var i = from; i + pattern.length <= to; i++) {
      var ok = true;
      for (var j = 0; j < pattern.length; j++) {
        if (bytes[i + j] !== pattern[j]) { ok = false; break; }
      }
      if (ok) return i;
    }
    return -1;
  }

  function findAllBytes(bytes, pattern, from, to, limit) {
    var out = [];
    var pos = from;
    while (out.length < limit) {
      var p = findBytes(bytes, pattern, pos, to);
      if (p < 0) break;
      out.push(p);
      pos = p + pattern.length;
    }
    return out;
  }

  function parseMp4(bytes) {
    var positions = findAllBytes(bytes, [0xa9, 0x6c, 0x79, 0x72], 0, Math.min(bytes.length, CFG.headBytes), 20);
    var dataPat = [0x64, 0x61, 0x74, 0x61];
    var utf8 = new TextDecoder('utf-8');

    for (var i = 0; i < positions.length; i++) {
      var p = positions[i];
      var dp = findBytes(bytes, dataPat, p + 4, Math.min(bytes.length, p + 120));
      if (dp < 4) continue;
      var atomSize = u32be(bytes, dp - 4);
      if (atomSize < 16 || atomSize > 50000) continue;
      var start = dp + 16;
      var end = Math.min(bytes.length, (dp - 4) + atomSize);
      if (end <= start) continue;
      var raw = utf8.decode(bytes.subarray(start, end));
      var parsed = parseLyricsText(raw, 'MP4 ©lyr');
      if (parsed) return parsed;
    }
    return null;
  }

  function parseGeneralText(bytes) {
    var encodings = ['utf-8', 'iso-8859-1'];
    for (var i = 0; i < encodings.length; i++) {
      var text = new TextDecoder(encodings[i]).decode(bytes);
      var re = /(?:UNSYNCEDLYRICS|UNSYNCED_LYRICS|LYRICS|LYRIC)\s*=\s*([\s\S]{2,12000}?)(?:\u0000|$)/gi;
      var m;
      while ((m = re.exec(text)) !== null) {
        var parsed = parseLyricsText(m[1], 'text ' + encodings[i]);
        if (parsed) return parsed;
      }
    }
    return null;
  }

  function parseEmbedded(bytes) {
    return parseId3(bytes) || parseFlac(bytes) || parseMp4(bytes) || parseGeneralText(bytes);
  }

  async function fetchHead(urlObj) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, CFG.fetchTimeoutMs);
    try {
      var res = await fetch(urlObj.toString(), {
        headers: { Range: 'bytes=0-' + (CFG.headBytes - 1) },
        credentials: 'same-origin',
        signal: ctrl.signal
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);

      if (!res.body || !res.body.getReader) {
        var ab = await res.arrayBuffer();
        return new Uint8Array(ab, 0, Math.min(ab.byteLength, CFG.headBytes));
      }

      var reader = res.body.getReader();
      var chunks = [];
      var total = 0;
      while (total < CFG.headBytes) {
        var r = await reader.read();
        if (r.done) break;
        if (r.value && r.value.length) {
          chunks.push(r.value);
          total += r.value.length;
        }
      }
      try { await reader.cancel(); } catch (e) {}

      var out = new Uint8Array(total);
      var off = 0;
      for (var i = 0; i < chunks.length; i++) {
        out.set(chunks[i], off);
        off += chunks[i].length;
      }
      return out;
    } finally {
      clearTimeout(timer);
    }
  }

  function songIdFromUrl(u) {
    var q = u.searchParams;
    return q.get('id') || q.get('mediaId') || q.get('songId') || q.get('song') || '';
  }

  function lyricKeyFromSrc(src) {
    try {
      var u = new URL(src, location.href);
      var id = songIdFromUrl(u);
      if (id) return 'song:' + id;
      return 'src:' + u.pathname + u.search.replace(/([?&]s=|&s=|&t=|&transcodeParams=)[^&]*/gi, '$1***');
    } catch (e) {
      return 'src:' + src;
    }
  }

  function coverUrlFromSrc(src) {
    try {
      var u = new URL(src, location.href);
      var q = u.searchParams;
      var id = q.get('mediaId') || q.get('id') || q.get('songId') || songIdFromUrl(u);
      if (!id) return '';
      var base = u.pathname.replace(/\/rest\/.*$/, '');
      var c = new URL(location.href);
      c.pathname = base + '/rest/getCoverArt';
      c.search = '';
      ['u', 't', 's', 'v', 'c'].forEach(function (k) {
        var val = q.get(k);
        if (val) c.searchParams.set(k, val);
      });
      if (!c.searchParams.get('v')) c.searchParams.set('v', q.get('v') || '1.16.1');
      if (!c.searchParams.get('c')) c.searchParams.set('c', q.get('c') || 'NavidromeUI');
      c.searchParams.set('id', id);
      c.searchParams.set('size', '1200');
      return c.toString();
    } catch (e) {
      return '';
    }
  }

  var lastCoverKey = '';
  function applyCover(src) {
    var url = UI.showCover ? coverUrlFromSrc(src) : '';
    if (url === lastCoverKey) return;
    lastCoverKey = url;
    UI.coverUrl = url;
    injectStyle();
    if (CFG.debug) log('封面地址:', url);
  }

var audioForFetch = null;

  function makeCandidates(audio, src) {
    if (!src) return [];
    var u;
    try { u = new URL(src, location.href); } catch (e) { return []; }
    var out = [];

    var sameOrigin = u.protocol === location.protocol && u.host === location.host;
    var id = songIdFromUrl(u);

    if (sameOrigin && id) {
      var d = new URL(u.toString());
      var base = u.pathname.replace(/\/rest\/.*$/, '');
      var last = u.pathname.split('/').pop() || '';
      var suffix = /\.view$/i.test(last) ? '.view' : '';
      d.pathname = base + '/rest/download' + suffix;
      d.searchParams.set('id', id);
      d.searchParams.delete('maxBitRate');
      d.searchParams.delete('format');
      d.searchParams.delete('timeOffset');
      d.searchParams.delete('size');
      d.searchParams.delete('estimateContentLength');
      if (!d.searchParams.get('v')) d.searchParams.set('v', '1.16.1');
      if (!d.searchParams.get('c')) d.searchParams.set('c', 'navidrome-folia');
      out.push({ label: 'download 原文件', url: d });
    }

    out.push({ label: '当前音频流', url: u });
    return out;
  }

  var lyricCache = new Map();
  var loadingKeys = new Set();
  var reportedKeys = new Set();
  var warnedNoAudio = false;
  var warnedNoSrc = false;

  async function loadLyrics(key, src) {
    if (!src || !key || loadingKeys.has(key) || lyricCache.has(key)) return;
    loadingKeys.add(key);
    log('开始读取内嵌歌词:', key);

    var candidates = makeCandidates(audioForFetch, src);
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      try {
        var bytes = await fetchHead(c.url);
        var parsed = parseEmbedded(bytes);
        if (parsed && parsed.lines && parsed.lines.length) {
          parsed.headBytes = bytes.length;
          lyricCache.set(key, parsed);
          log('解析成功:', c.label, parsed.source, 'lines=' + parsed.lines.length, 'timed=' + parsed.timed, 'head=' + bytes.length);
          loadingKeys.delete(key);
          return;
        }
        log('未发现内嵌歌词:', c.label, 'head=' + bytes.length);
      } catch (e) {
        log('读取失败:', c.label, String(e && e.message || e));
      }
    }

    lyricCache.set(key, null);
    log('没有解析到歌词。可能原因：歌曲标签不含标准歌词、Navidrome 转码剥掉标签、Range 请求被禁用，或格式暂不支持。');
    loadingKeys.delete(key);
  }

function indexAt(data, time) {
    if (!data || !data.lines || !data.lines.length) return 0;
    if (!data.timed) return 0;
    var t = time + CFG.timeOffset;
    var lo = 0;
    var hi = data.lines.length - 1;
    var ans = 0;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (data.lines[mid].t <= t) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return ans;
  }

  async function tick() {
    if (document.hidden) return;

    var audio = findAudio();
    if (!audio) {
      if (!warnedNoAudio) {
        warnedNoAudio = true;
        log('未找到 <audio> 元素，等待播放器加载。');
      }
      return;
    }

    var src = audio.currentSrc || audio.src || '';
    if (!src) {
      if (!warnedNoSrc) {
        warnedNoSrc = true;
        log('audio 元素还没有 src，等待播放。');
      }
      return;
    }

    var key = lyricKeyFromSrc(src);
    applyCover(src);
    audioForFetch = audio;
    if (!lyricCache.has(key)) loadLyrics(key, src);

    var data = lyricCache.get(key);
    if (!data) {
      hideOverlay();
      return;
    }

    var idx = indexAt(data, audio.currentTime || 0);
    if (!reportedKeys.has(key)) {
      reportedKeys.add(key);
      log('开始显示:', key, '当前行:', data.lines[idx] && data.lines[idx].text);
    }
    render(data.lines, idx);
  }

  var panel = null;
  function addRange(parent, key, label, min, max, step, onChange) {
    var row = document.createElement('div');
    row.className = 'nv-row';
    var lab = document.createElement('label');
    lab.textContent = label;
    var input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(UI[key]);
    var val = document.createElement('span');
    val.className = 'nv-val';
    val.textContent = String(UI[key]);
    input.addEventListener('input', function () {
      UI[key] = Number(input.value);
      val.textContent = String(UI[key]);
      if (onChange) onChange();
      saveUI();
    });
    row.appendChild(lab);
    row.appendChild(input);
    row.appendChild(val);
    parent.appendChild(row);
    return row;
  }

  function addColor(parent, key, label, onChange) {
    var row = document.createElement('div');
    row.className = 'nv-row';
    var lab = document.createElement('label');
    lab.textContent = label;
    var input = document.createElement('input');
    input.type = 'color';
    input.value = UI[key];
    input.addEventListener('input', function () {
      UI[key] = input.value;
      if (onChange) onChange();
      saveUI();
    });
    row.appendChild(lab);
    row.appendChild(input);
    parent.appendChild(row);
    return row;
  }

  function applyPanelVisibility() {
    if (!panel) return;
    panel.style.display = UI.showPanel ? '' : 'none';
  }

  function refreshUI() {
    injectStyle();
    applyPosition();
    applyPanelVisibility();
    if (panel && panel.__nvModeRows) {
      var fillMode = !!UI.autoFill;
      panel.__nvModeRows.fill.forEach(function (row) {
        if (!row) return;
        row.style.opacity = fillMode ? '1' : '0.38';
        row.style.pointerEvents = fillMode ? '' : 'none';
        row.querySelectorAll('input').forEach(function (el) { el.disabled = !fillMode; });
      });
      panel.__nvModeRows.manual.forEach(function (row) {
        if (!row) return;
        row.style.opacity = fillMode ? '0.38' : '1';
        row.style.pointerEvents = fillMode ? 'none' : '';
        row.querySelectorAll('input').forEach(function (el) { el.disabled = fillMode; });
      });
    }
    lastRenderKey = '';
  }

  function installPanel() {
    injectStyle();
    var oldToolbar = document.getElementById('nls-toolbar');
    if (oldToolbar && oldToolbar.parentNode) oldToolbar.parentNode.removeChild(oldToolbar);
    var oldPanel = document.getElementById('nls-panel');
    if (oldPanel && oldPanel.parentNode) oldPanel.parentNode.removeChild(oldPanel);
    panel = null;

    var toolbar = document.createElement('div');
    toolbar.id = 'nls-toolbar';
    var btn = document.createElement('button');
    btn.id = 'nls-main-btn';
    btn.className = 'nv-btn';
    btn.type = 'button';
    btn.textContent = '词';
    btn.title = '歌词舞台设置';
    toolbar.appendChild(btn);
    document.body.appendChild(toolbar);

    panel = document.createElement('div');
    panel.id = 'nls-panel';
    panel.innerHTML = [
      '<h3>歌词舞台设置</h3>',
      '<div class="nv-tip">铺满页面 = 背景全屏；留白/文字宽控制歌词区。改动自动保存。</div>'
    ].join('');
    panel.__nvModeRows = { fill: [], manual: [] };
    document.body.appendChild(panel);

    addRange(panel, 'fontSize', '字号', 12, 42, 1, refreshUI);
    addRange(panel, 'currentScale', '当前行', 1, 1.8, 0.01, refreshUI);
    addRange(panel, 'lineCount', '显示行数', 3, 21, 1, refreshUI);
    panel.__nvModeRows.manual.push(addRange(panel, 'width', '宽度', 420, 1400, 20, refreshUI));
    panel.__nvModeRows.manual.push(addRange(panel, 'bottom', '底部距离', 0, 500, 4, applyPosition));
    addRange(panel, 'lineGap', '行间距', 0, 24, 1, refreshUI);
    addRange(panel, 'opacity', '整体透明', 0.3, 1, 0.01, refreshUI);
    addRange(panel, 'nearOpacity', '邻近透明', 0, 1, 0.01, refreshUI);
    addRange(panel, 'farOpacity', '远处透明', 0, 1, 0.01, refreshUI);
    addRange(panel, 'maskFade', '边缘淡化', 0, 45, 1, refreshUI);
    panel.__nvModeRows.fill.push(addRange(panel, 'topGap', '顶部留白', 0, 300, 2, refreshUI));
    panel.__nvModeRows.fill.push(addRange(panel, 'sideGap', '左右留白', 0, 160, 2, refreshUI));
    panel.__nvModeRows.fill.push(addRange(panel, 'bottomGap', '底部留白', 40, 400, 2, refreshUI));
    panel.__nvModeRows.fill.push(addRange(panel, 'textWidthPct', '文字宽%', 30, 100, 1, refreshUI));
    panel.__nvModeRows.manual.push(addRange(panel, 'maxHeightVh', '遮罩高度', 30, 140, 1, refreshUI));
    addRange(panel, 'currentOffset', '当前行偏移', -180, 180, 2, refreshUI);
    addRange(panel, 'coverBlur', '封面模糊', 0, 40, 1, refreshUI);
    addRange(panel, 'coverDark', '封面暗度', 0, 0.95, 0.01, refreshUI);
    addRange(panel, 'coverSize', '封面缩放', 1, 2, 0.01, refreshUI);
    addRange(panel, 'coverOpacity', '封面透明', 0, 1, 0.01, refreshUI);
    addColor(panel, 'color', '普通颜色', refreshUI);
    addColor(panel, 'currentColor', '当前颜色', refreshUI);

    var autoRow = document.createElement('div');
    autoRow.className = 'nv-row';
    var autoLab = document.createElement('label');
    autoLab.textContent = '铺满页面';
    var autoCheckbox = document.createElement('input');
    autoCheckbox.type = 'checkbox';
    autoCheckbox.checked = !!UI.autoFill;
    autoCheckbox.addEventListener('change', function () {
      UI.autoFill = autoCheckbox.checked;
      if (!UI.autoFill) {
        UI.bottomGap = 96;
        UI.topGap = 40;
      }
      refreshUI();
      saveUI();
    });
    autoRow.appendChild(autoLab);
    autoRow.appendChild(autoCheckbox);
    panel.appendChild(autoRow);

    var coverRow = document.createElement('div');
    coverRow.className = 'nv-row';
    var coverLab = document.createElement('label');
    coverLab.textContent = '封面底图';
    var coverCheckbox = document.createElement('input');
    coverCheckbox.type = 'checkbox';
    coverCheckbox.checked = !!UI.showCover;
    coverCheckbox.addEventListener('change', function () {
      UI.showCover = coverCheckbox.checked;
      refreshUI();
      saveUI();
    });
    coverRow.appendChild(coverLab);
    coverRow.appendChild(coverCheckbox);
    panel.appendChild(coverRow);

    var actions = document.createElement('div');
    actions.className = 'nv-actions';
    var reset = document.createElement('button');
    reset.type = 'button';
    reset.textContent = '恢复默认';
    reset.addEventListener('click', function () {
      UI = Object.assign({}, DEFAULT_UI);
      saveUI();
      panel.remove();
      panel = null;
      installPanel();
      refreshUI();
    });
    var showToggle = document.createElement('button');
    showToggle.type = 'button';
    showToggle.textContent = UI.showLyrics ? '关闭歌词' : '开启歌词';
    showToggle.addEventListener('click', function () {
      UI.showLyrics = !UI.showLyrics;
      showToggle.textContent = UI.showLyrics ? '关闭歌词' : '开启歌词';
      applyLyricsVisibility();
      saveUI();
    });
    actions.appendChild(reset);
    actions.appendChild(showToggle);
    panel.appendChild(actions);

    refreshUI();

    btn.addEventListener('click', function () {
      UI.showPanel = !UI.showPanel;
      saveUI();
      applyPanelVisibility();
    });
    applyPanelVisibility();
  }

  window.addEventListener('resize', function () { injectStyle(); applyPosition(); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) tick();
  });

  installPanel();
  log('脚本已启动：Navidrome Lyric Stage 1.0.0');
  log('解析范围：ID3 USLT/SYLT/TXXX、FLAC Vorbis LYRICS、M4A ©lyr、Ogg/普通文本 LYRICS');
  setInterval(tick, CFG.pollMs);
  setTimeout(tick, 300);
})();
