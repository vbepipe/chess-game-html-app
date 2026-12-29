/*
  Small helpers that every other file of the page uses: the page elements, text, browser storage, messages.
*/

/* $: the element with this id. esc: text made safe to put into HTML; every name or text that comes from a file or a person goes through it. */
const $ = id => document.getElementById(id);
const esc = s =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/* Resolves after so many milliseconds. */
const wait = ms => new Promise(r => setTimeout(r, ms));

/* What this browser remembers between visits, under keys that start with "understudy.". Never throws: some browsers and hosts block storage. */
const store = {
  get(k) {
    try {
      return JSON.parse(localStorage.getItem('understudy.' + k));
    } catch (e) {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('understudy.' + k, JSON.stringify(v));
      return true;
    } catch (e) {
      return false;
    }
  }
};

/* First letter in capitals. */
const capitalise = s => s[0].toUpperCase() + s.slice(1);

/* A time stamp as hours and minutes. */
const clock = t => {
  const d = new Date(t);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
};

/* Puts something on top of the board: the result card. An empty text clears it. */
const cover = html => {
  $('overlay').innerHTML = html;
};

/* Puts new contents into a panel, but only if they changed, and without losing a keyboard user's place in it. */
function fill(el, html) {
  if (el.filled === html) return false;
  const a = document.activeElement;
  const inside = a && a !== el && el.contains(a);
  const d = inside && Object.entries(a.dataset)[0];
  const key = !inside ? '' : a.id ? '#' + a.id : d ? `[data-${d[0]}="${d[1]}"]` : '';
  el.innerHTML = el.filled = html;
  const n = key && el.querySelector(key);
  if (n) n.focus({ preventScroll: true });
  return true;
}

/* Shows a message in a panel. kind: "ok", "bad" or nothing. */
function note(id, text, kind) {
  const n = $(id);
  n.innerHTML = text ? `<p class="msg ${kind || ''}">${esc(text)}</p>` : '';
}

/* Shows a question with two buttons, and calls fn if the answer is yes. */
function ask(id, text, yes, fn) {
  const n = $(id);
  n.innerHTML = `<div class="msg"><p>${esc(text)}</p><div class="row" style="margin-top:8px"><button class="btn" data-y>${esc(yes)}</button><button class="btn" data-n>Cancel</button></div></div>`;
  n.querySelector('[data-y]').onclick = () => {
    n.innerHTML = '';
    fn();
  };
  n.querySelector('[data-n]').onclick = () => {
    n.innerHTML = '';
  };
}

let toastT = 0; // timer that hides the message again

/* A short message at the bottom of the window. Screen readers hear it through #say. */
function toast(t) {
  const e = $('toast');
  e.textContent = $('say').textContent = t;
  e.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => {
    e.hidden = true;
  }, 5200);
}
