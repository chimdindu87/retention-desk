/* Minimal renderer for the Retention Desk template.
   Supports {{path}} holes in text and attributes, <sc-for list as>, <sc-if value>,
   on* event attributes, and a small keyed-by-position DOM patch. No dependencies. */
(function () {
  'use strict';
  var VOID = { area:1, base:1, br:1, col:1, embed:1, hr:1, img:1, input:1, link:1, meta:1, param:1, source:1, track:1, wbr:1 };
  var SVGNS = 'http://www.w3.org/2000/svg';
  var PROPS = { value:1, checked:1, selected:1, disabled:1 };
  var EVT = { onClick:'click', onChange:'change', onInput:'input', onKeyDown:'keydown' };
  var decoder = document.createElement('textarea');
  function decode(s) { if (s.indexOf('&') < 0) return s; decoder.innerHTML = s; return decoder.value; }

  // ---------- parse ----------
  function parse(src) {
    var root = { tag:'#root', attrs:[], children:[] }, stack = [root], i = 0, n = src.length;
    function top() { return stack[stack.length - 1]; }
    while (i < n) {
      if (src.startsWith('<!--', i)) { var e = src.indexOf('-->', i); i = e < 0 ? n : e + 3; continue; }
      if (src[i] === '<' && src[i + 1] === '/') {
        var e2 = src.indexOf('>', i); var name = src.slice(i + 2, e2).trim();
        for (var k = stack.length - 1; k > 0; k--) { if (stack[k].tag === name) { stack.length = k; break; } }
        i = e2 + 1; continue;
      }
      if (src[i] === '<' && /[A-Za-z]/.test(src[i + 1] || '')) {
        var j = i + 1; while (j < n && /[^\s/>]/.test(src[j])) j++;
        var tag = src.slice(i + 1, j), attrs = [];
        while (j < n) {
          while (/\s/.test(src[j])) j++;
          if (src[j] === '>' || (src[j] === '/' && src[j + 1] === '>')) break;
          var a0 = j; while (j < n && /[^\s=/>]/.test(src[j])) j++;
          var an = src.slice(a0, j), av = '';
          while (/\s/.test(src[j])) j++;
          if (src[j] === '=') {
            j++; while (/\s/.test(src[j])) j++;
            var q = src[j];
            if (q === '"' || q === "'") { var qe = src.indexOf(q, j + 1); av = src.slice(j + 1, qe); j = qe + 1; }
            else { var v0 = j; while (j < n && /[^\s>]/.test(src[j])) j++; av = src.slice(v0, j); }
          } else av = null;
          if (an) attrs.push([an, av]);
        }
        var selfClose = src[j] === '/'; i = src.indexOf('>', j) + 1;
        var node = { tag: tag, attrs: attrs, children: [] };
        top().children.push(node);
        if (!selfClose && !VOID[tag.toLowerCase()]) stack.push(node);
        continue;
      }
      var t = src.indexOf('<', i); if (t < 0) t = n;
      var text = src.slice(i, t); i = t;
      if (text) top().children.push(text);
    }
    return compile(root);
  }

  // split "a {{x}} b" into parts; returns {static:true,v} or parts
  function holes(s) {
    var re = /\{\{\s*([^}]+?)\s*\}\}/g, out = [], last = 0, m;
    while ((m = re.exec(s))) { if (m.index > last) out.push(decode(s.slice(last, m.index))); out.push({ p: m[1].split('.') }); last = re.lastIndex; }
    if (last < s.length) out.push(decode(s.slice(last)));
    return out;
  }
  function compile(node) {
    if (typeof node === 'string') {
      if (!/\S/.test(node) && node.indexOf('\n') >= 0) return null; // drop pure layout whitespace
      return { text: holes(node) };
    }
    var c = { tag: node.tag, attrs: [], children: [] };
    node.attrs.forEach(function (a) {
      if (a[0].indexOf('hint-placeholder') === 0) return;
      c.attrs.push([a[0], a[1] == null ? null : holes(a[1])]);
    });
    node.children.forEach(function (ch) { var x = compile(ch); if (x) c.children.push(x); });
    return c;
  }

  // ---------- evaluate ----------
  function look(scope, path) {
    var v;
    for (var s = scope; s; s = s.parent) { if (Object.prototype.hasOwnProperty.call(s.vars, path[0])) { v = s.vars[path[0]]; break; } }
    for (var k = 1; k < path.length && v != null; k++) v = v[path[k]];
    return v;
  }
  function val(parts, scope) {
    if (parts.length === 1 && typeof parts[0] !== 'string') return look(scope, parts[0].p);
    var s = '';
    for (var k = 0; k < parts.length; k++) { var p = parts[k]; if (typeof p === 'string') s += p; else { var v = look(scope, p.p); s += v == null ? '' : v; } }
    return s;
  }
  function attrOf(c, name) { for (var k = 0; k < c.attrs.length; k++) if (c.attrs[k][0] === name) return c.attrs[k][1]; return null; }

  function build(c, scope, svg, out) {
    if (c.text) { out.push(String(val(c.text, scope))); return; }
    if (c.tag === 'sc-if') { if (val(attrOf(c, 'value'), scope)) kids(c, scope, svg, out); return; }
    if (c.tag === 'sc-for') {
      var list = val(attrOf(c, 'list'), scope) || [], as = val(attrOf(c, 'as'), scope) || 'item';
      for (var k = 0; k < list.length; k++) { var v = {}; v[as] = list[k]; kids(c, { vars: v, parent: scope }, svg, out); }
      return;
    }
    if (c.tag === '#root') { kids(c, scope, svg, out); return; }
    var isSvg = svg || c.tag === 'svg';
    var vn = { tag: c.tag, svg: isSvg, attrs: {}, props: {}, events: {}, children: [] };
    c.attrs.forEach(function (a) {
      var name = a[0], v = a[1] == null ? '' : val(a[1], scope);
      if (EVT[name]) { if (typeof v === 'function') vn.events[EVT[name]] = v; return; }
      if (PROPS[name] && (c.tag === 'input' || c.tag === 'option' || c.tag === 'select' || c.tag === 'textarea' || c.tag === 'button')) { vn.props[name] = v; if (name === 'value') vn.attrs.value = v == null ? '' : String(v); return; }
      if (v === false || v == null) return;
      vn.attrs[name] = v === true ? (name.indexOf('aria-') === 0 ? 'true' : '') : String(v);
    });
    kids(c, scope, isSvg, vn.children);
    out.push(vn);
  }
  function kids(c, scope, svg, out) { for (var k = 0; k < c.children.length; k++) build(c.children[k], scope, svg, out); }

  // ---------- patch ----------
  function create(v) {
    if (typeof v === 'string') return document.createTextNode(v);
    var el = v.svg ? document.createElementNS(SVGNS, v.tag) : document.createElement(v.tag);
    el.__h = {};
    update(el, { attrs: {}, props: {}, events: {} }, v);
    v.children.forEach(function (ch) { el.appendChild(create(ch)); });
    applyProps(el, v);
    return el;
  }
  function applyProps(el, v) {
    for (var p in v.props) {
      var x = v.props[p];
      if (p === 'value') { var s = x == null ? '' : String(x); if (el.value !== s) el.value = s; }
      else el[p] = !!x;
    }
  }
  function update(el, o, v) {
    var k;
    for (k in o.attrs) if (!(k in v.attrs)) el.removeAttribute(k);
    for (k in v.attrs) if (o.attrs[k] !== v.attrs[k]) el.setAttribute(k, v.attrs[k]);
    for (k in v.events) {
      if (!el.__h[k]) { el.addEventListener(k, function (ev) { var f = el.__h[ev.type]; if (f) f(ev); }); }
      el.__h[k] = v.events[k];
    }
    for (k in el.__h) if (!(k in v.events)) el.__h[k] = null;
  }
  function patch(parent, oldKids, newKids) {
    var nodes = parent.childNodes;
    for (var k = 0; k < newKids.length; k++) {
      var nv = newKids[k], ov = oldKids[k], node = nodes[k];
      if (ov === undefined || node === undefined) { parent.appendChild(create(nv)); continue; }
      var sameKind = (typeof nv === 'string') ? typeof ov === 'string' : (typeof ov !== 'string' && ov.tag === nv.tag && ov.svg === nv.svg);
      if (!sameKind) { parent.replaceChild(create(nv), node); continue; }
      if (typeof nv === 'string') { if (nv !== ov) node.nodeValue = nv; continue; }
      update(node, ov, nv);
      patch(node, ov.children, nv.children);
      applyProps(node, nv);
    }
    while (nodes.length > newKids.length) parent.removeChild(parent.lastChild);
  }

  // ---------- component base ----------
  function DCLogic(props) { this.props = props || {}; this.state = {}; }
  DCLogic.prototype.setState = function (u) {
    var n = typeof u === 'function' ? u(this.state) : u;
    this.state = Object.assign({}, this.state, n);
    this.__schedule && this.__schedule();
  };
  DCLogic.prototype.forceUpdate = function () { this.__schedule && this.__schedule(); };

  function mount(Comp, templateSrc, host, props) {
    var tpl = parse(templateSrc), inst = new Comp(props || {}), old = [], queued = false;
    function render() {
      queued = false;
      var vals = inst.renderVals(), out = [];
      build(tpl, { vars: vals, parent: null }, false, out);
      patch(host, old, out); old = out;
    }
    inst.__schedule = function () { if (!queued) { queued = true; Promise.resolve().then(render); } };
    render();
    if (inst.componentDidMount) inst.componentDidMount();
    return inst;
  }

  window.DCLogic = DCLogic;
  window.RD = { mount: mount };
})();
