/**
 * @license
 * Copyright 2019 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */
const N = globalThis, F = N.ShadowRoot && (N.ShadyCSS === void 0 || N.ShadyCSS.nativeShadow) && "adoptedStyleSheets" in Document.prototype && "replace" in CSSStyleSheet.prototype, Z = Symbol(), nt = /* @__PURE__ */ new WeakMap();
let ft = class {
  constructor(t, e, i) {
    if (this._$cssResult$ = !0, i !== Z) throw Error("CSSResult is not constructable. Use `unsafeCSS` or `css` instead.");
    this.cssText = t, this.t = e;
  }
  get styleSheet() {
    let t = this.o;
    const e = this.t;
    if (F && t === void 0) {
      const i = e !== void 0 && e.length === 1;
      i && (t = nt.get(e)), t === void 0 && ((this.o = t = new CSSStyleSheet()).replaceSync(this.cssText), i && nt.set(e, t));
    }
    return t;
  }
  toString() {
    return this.cssText;
  }
};
const xt = (s) => new ft(typeof s == "string" ? s : s + "", void 0, Z), St = (s, ...t) => {
  const e = s.length === 1 ? s[0] : t.reduce((i, n, o) => i + ((r) => {
    if (r._$cssResult$ === !0) return r.cssText;
    if (typeof r == "number") return r;
    throw Error("Value passed to 'css' function must be a 'css' function result: " + r + ". Use 'unsafeCSS' to pass non-literal values, but take care to ensure page security.");
  })(n) + s[o + 1], s[0]);
  return new ft(e, s, Z);
}, Ct = (s, t) => {
  if (F) s.adoptedStyleSheets = t.map((e) => e instanceof CSSStyleSheet ? e : e.styleSheet);
  else for (const e of t) {
    const i = document.createElement("style"), n = N.litNonce;
    n !== void 0 && i.setAttribute("nonce", n), i.textContent = e.cssText, s.appendChild(i);
  }
}, st = F ? (s) => s : (s) => s instanceof CSSStyleSheet ? ((t) => {
  let e = "";
  for (const i of t.cssRules) e += i.cssText;
  return xt(e);
})(s) : s;
/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */
const { is: Tt, defineProperty: Pt, getOwnPropertyDescriptor: Ot, getOwnPropertyNames: Mt, getOwnPropertySymbols: Ut, getPrototypeOf: kt } = Object, I = globalThis, ot = I.trustedTypes, Ht = ot ? ot.emptyScript : "", Rt = I.reactiveElementPolyfillSupport, P = (s, t) => s, L = { toAttribute(s, t) {
  switch (t) {
    case Boolean:
      s = s ? Ht : null;
      break;
    case Object:
    case Array:
      s = s == null ? s : JSON.stringify(s);
  }
  return s;
}, fromAttribute(s, t) {
  let e = s;
  switch (t) {
    case Boolean:
      e = s !== null;
      break;
    case Number:
      e = s === null ? null : Number(s);
      break;
    case Object:
    case Array:
      try {
        e = JSON.parse(s);
      } catch {
        e = null;
      }
  }
  return e;
} }, J = (s, t) => !Tt(s, t), rt = { attribute: !0, type: String, converter: L, reflect: !1, useDefault: !1, hasChanged: J };
Symbol.metadata ??= Symbol("metadata"), I.litPropertyMetadata ??= /* @__PURE__ */ new WeakMap();
let E = class extends HTMLElement {
  static addInitializer(t) {
    this._$Ei(), (this.l ??= []).push(t);
  }
  static get observedAttributes() {
    return this.finalize(), this._$Eh && [...this._$Eh.keys()];
  }
  static createProperty(t, e = rt) {
    if (e.state && (e.attribute = !1), this._$Ei(), this.prototype.hasOwnProperty(t) && ((e = Object.create(e)).wrapped = !0), this.elementProperties.set(t, e), !e.noAccessor) {
      const i = Symbol(), n = this.getPropertyDescriptor(t, i, e);
      n !== void 0 && Pt(this.prototype, t, n);
    }
  }
  static getPropertyDescriptor(t, e, i) {
    const { get: n, set: o } = Ot(this.prototype, t) ?? { get() {
      return this[e];
    }, set(r) {
      this[e] = r;
    } };
    return { get: n, set(r) {
      const c = n?.call(this);
      o?.call(this, r), this.requestUpdate(t, c, i);
    }, configurable: !0, enumerable: !0 };
  }
  static getPropertyOptions(t) {
    return this.elementProperties.get(t) ?? rt;
  }
  static _$Ei() {
    if (this.hasOwnProperty(P("elementProperties"))) return;
    const t = kt(this);
    t.finalize(), t.l !== void 0 && (this.l = [...t.l]), this.elementProperties = new Map(t.elementProperties);
  }
  static finalize() {
    if (this.hasOwnProperty(P("finalized"))) return;
    if (this.finalized = !0, this._$Ei(), this.hasOwnProperty(P("properties"))) {
      const e = this.properties, i = [...Mt(e), ...Ut(e)];
      for (const n of i) this.createProperty(n, e[n]);
    }
    const t = this[Symbol.metadata];
    if (t !== null) {
      const e = litPropertyMetadata.get(t);
      if (e !== void 0) for (const [i, n] of e) this.elementProperties.set(i, n);
    }
    this._$Eh = /* @__PURE__ */ new Map();
    for (const [e, i] of this.elementProperties) {
      const n = this._$Eu(e, i);
      n !== void 0 && this._$Eh.set(n, e);
    }
    this.elementStyles = this.finalizeStyles(this.styles);
  }
  static finalizeStyles(t) {
    const e = [];
    if (Array.isArray(t)) {
      const i = new Set(t.flat(1 / 0).reverse());
      for (const n of i) e.unshift(st(n));
    } else t !== void 0 && e.push(st(t));
    return e;
  }
  static _$Eu(t, e) {
    const i = e.attribute;
    return i === !1 ? void 0 : typeof i == "string" ? i : typeof t == "string" ? t.toLowerCase() : void 0;
  }
  constructor() {
    super(), this._$Ep = void 0, this.isUpdatePending = !1, this.hasUpdated = !1, this._$Em = null, this._$Ev();
  }
  _$Ev() {
    this._$ES = new Promise((t) => this.enableUpdating = t), this._$AL = /* @__PURE__ */ new Map(), this._$E_(), this.requestUpdate(), this.constructor.l?.forEach((t) => t(this));
  }
  addController(t) {
    (this._$EO ??= /* @__PURE__ */ new Set()).add(t), this.renderRoot !== void 0 && this.isConnected && t.hostConnected?.();
  }
  removeController(t) {
    this._$EO?.delete(t);
  }
  _$E_() {
    const t = /* @__PURE__ */ new Map(), e = this.constructor.elementProperties;
    for (const i of e.keys()) this.hasOwnProperty(i) && (t.set(i, this[i]), delete this[i]);
    t.size > 0 && (this._$Ep = t);
  }
  createRenderRoot() {
    const t = this.shadowRoot ?? this.attachShadow(this.constructor.shadowRootOptions);
    return Ct(t, this.constructor.elementStyles), t;
  }
  connectedCallback() {
    this.renderRoot ??= this.createRenderRoot(), this.enableUpdating(!0), this._$EO?.forEach((t) => t.hostConnected?.());
  }
  enableUpdating(t) {
  }
  disconnectedCallback() {
    this._$EO?.forEach((t) => t.hostDisconnected?.());
  }
  attributeChangedCallback(t, e, i) {
    this._$AK(t, i);
  }
  _$ET(t, e) {
    const i = this.constructor.elementProperties.get(t), n = this.constructor._$Eu(t, i);
    if (n !== void 0 && i.reflect === !0) {
      const o = (i.converter?.toAttribute !== void 0 ? i.converter : L).toAttribute(e, i.type);
      this._$Em = t, o == null ? this.removeAttribute(n) : this.setAttribute(n, o), this._$Em = null;
    }
  }
  _$AK(t, e) {
    const i = this.constructor, n = i._$Eh.get(t);
    if (n !== void 0 && this._$Em !== n) {
      const o = i.getPropertyOptions(n), r = typeof o.converter == "function" ? { fromAttribute: o.converter } : o.converter?.fromAttribute !== void 0 ? o.converter : L;
      this._$Em = n;
      const c = r.fromAttribute(e, o.type);
      this[n] = c ?? this._$Ej?.get(n) ?? c, this._$Em = null;
    }
  }
  requestUpdate(t, e, i, n = !1, o) {
    if (t !== void 0) {
      const r = this.constructor;
      if (n === !1 && (o = this[t]), i ??= r.getPropertyOptions(t), !((i.hasChanged ?? J)(o, e) || i.useDefault && i.reflect && o === this._$Ej?.get(t) && !this.hasAttribute(r._$Eu(t, i)))) return;
      this.C(t, e, i);
    }
    this.isUpdatePending === !1 && (this._$ES = this._$EP());
  }
  C(t, e, { useDefault: i, reflect: n, wrapped: o }, r) {
    i && !(this._$Ej ??= /* @__PURE__ */ new Map()).has(t) && (this._$Ej.set(t, r ?? e ?? this[t]), o !== !0 || r !== void 0) || (this._$AL.has(t) || (this.hasUpdated || i || (e = void 0), this._$AL.set(t, e)), n === !0 && this._$Em !== t && (this._$Eq ??= /* @__PURE__ */ new Set()).add(t));
  }
  async _$EP() {
    this.isUpdatePending = !0;
    try {
      await this._$ES;
    } catch (e) {
      Promise.reject(e);
    }
    const t = this.scheduleUpdate();
    return t != null && await t, !this.isUpdatePending;
  }
  scheduleUpdate() {
    return this.performUpdate();
  }
  performUpdate() {
    if (!this.isUpdatePending) return;
    if (!this.hasUpdated) {
      if (this.renderRoot ??= this.createRenderRoot(), this._$Ep) {
        for (const [n, o] of this._$Ep) this[n] = o;
        this._$Ep = void 0;
      }
      const i = this.constructor.elementProperties;
      if (i.size > 0) for (const [n, o] of i) {
        const { wrapped: r } = o, c = this[n];
        r !== !0 || this._$AL.has(n) || c === void 0 || this.C(n, void 0, o, c);
      }
    }
    let t = !1;
    const e = this._$AL;
    try {
      t = this.shouldUpdate(e), t ? (this.willUpdate(e), this._$EO?.forEach((i) => i.hostUpdate?.()), this.update(e)) : this._$EM();
    } catch (i) {
      throw t = !1, this._$EM(), i;
    }
    t && this._$AE(e);
  }
  willUpdate(t) {
  }
  _$AE(t) {
    this._$EO?.forEach((e) => e.hostUpdated?.()), this.hasUpdated || (this.hasUpdated = !0, this.firstUpdated(t)), this.updated(t);
  }
  _$EM() {
    this._$AL = /* @__PURE__ */ new Map(), this.isUpdatePending = !1;
  }
  get updateComplete() {
    return this.getUpdateComplete();
  }
  getUpdateComplete() {
    return this._$ES;
  }
  shouldUpdate(t) {
    return !0;
  }
  update(t) {
    this._$Eq &&= this._$Eq.forEach((e) => this._$ET(e, this[e])), this._$EM();
  }
  updated(t) {
  }
  firstUpdated(t) {
  }
};
E.elementStyles = [], E.shadowRootOptions = { mode: "open" }, E[P("elementProperties")] = /* @__PURE__ */ new Map(), E[P("finalized")] = /* @__PURE__ */ new Map(), Rt?.({ ReactiveElement: E }), (I.reactiveElementVersions ??= []).push("2.1.2");
/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */
const G = globalThis, at = (s) => s, z = G.trustedTypes, ct = z ? z.createPolicy("lit-html", { createHTML: (s) => s }) : void 0, mt = "$lit$", g = `lit$${Math.random().toFixed(9).slice(2)}$`, $t = "?" + g, Nt = `<${$t}>`, A = document, M = () => A.createComment(""), U = (s) => s === null || typeof s != "object" && typeof s != "function", X = Array.isArray, Dt = (s) => X(s) || typeof s?.[Symbol.iterator] == "function", W = `[ 	
\f\r]`, T = /<(?:(!--|\/[^a-zA-Z])|(\/?[a-zA-Z][^>\s]*)|(\/?$))/g, lt = /-->/g, ht = />/g, y = RegExp(`>|${W}(?:([^\\s"'>=/]+)(${W}*=${W}*(?:[^ 	
\f\r"'\`<>=]|("|')|))|$)`, "g"), dt = /'/g, ut = /"/g, gt = /^(?:script|style|textarea|title)$/i, Lt = (s) => (t, ...e) => ({ _$litType$: s, strings: t, values: e }), m = Lt(1), x = Symbol.for("lit-noChange"), h = Symbol.for("lit-nothing"), pt = /* @__PURE__ */ new WeakMap(), b = A.createTreeWalker(A, 129);
function vt(s, t) {
  if (!X(s) || !s.hasOwnProperty("raw")) throw Error("invalid template strings array");
  return ct !== void 0 ? ct.createHTML(t) : t;
}
const zt = (s, t) => {
  const e = s.length - 1, i = [];
  let n, o = t === 2 ? "<svg>" : t === 3 ? "<math>" : "", r = T;
  for (let c = 0; c < e; c++) {
    const a = s[c];
    let d, u, l = -1, p = 0;
    for (; p < a.length && (r.lastIndex = p, u = r.exec(a), u !== null); ) p = r.lastIndex, r === T ? u[1] === "!--" ? r = lt : u[1] !== void 0 ? r = ht : u[2] !== void 0 ? (gt.test(u[2]) && (n = RegExp("</" + u[2], "g")), r = y) : u[3] !== void 0 && (r = y) : r === y ? u[0] === ">" ? (r = n ?? T, l = -1) : u[1] === void 0 ? l = -2 : (l = r.lastIndex - u[2].length, d = u[1], r = u[3] === void 0 ? y : u[3] === '"' ? ut : dt) : r === ut || r === dt ? r = y : r === lt || r === ht ? r = T : (r = y, n = void 0);
    const f = r === y && s[c + 1].startsWith("/>") ? " " : "";
    o += r === T ? a + Nt : l >= 0 ? (i.push(d), a.slice(0, l) + mt + a.slice(l) + g + f) : a + g + (l === -2 ? c : f);
  }
  return [vt(s, o + (s[e] || "<?>") + (t === 2 ? "</svg>" : t === 3 ? "</math>" : "")), i];
};
class k {
  constructor({ strings: t, _$litType$: e }, i) {
    let n;
    this.parts = [];
    let o = 0, r = 0;
    const c = t.length - 1, a = this.parts, [d, u] = zt(t, e);
    if (this.el = k.createElement(d, i), b.currentNode = this.el.content, e === 2 || e === 3) {
      const l = this.el.content.firstChild;
      l.replaceWith(...l.childNodes);
    }
    for (; (n = b.nextNode()) !== null && a.length < c; ) {
      if (n.nodeType === 1) {
        if (n.hasAttributes()) for (const l of n.getAttributeNames()) if (l.endsWith(mt)) {
          const p = u[r++], f = n.getAttribute(l).split(g), $ = /([.?@])?(.*)/.exec(p);
          a.push({ type: 1, index: o, name: $[2], strings: f, ctor: $[1] === "." ? Bt : $[1] === "?" ? It : $[1] === "@" ? qt : q }), n.removeAttribute(l);
        } else l.startsWith(g) && (a.push({ type: 6, index: o }), n.removeAttribute(l));
        if (gt.test(n.tagName)) {
          const l = n.textContent.split(g), p = l.length - 1;
          if (p > 0) {
            n.textContent = z ? z.emptyScript : "";
            for (let f = 0; f < p; f++) n.append(l[f], M()), b.nextNode(), a.push({ type: 2, index: ++o });
            n.append(l[p], M());
          }
        }
      } else if (n.nodeType === 8) if (n.data === $t) a.push({ type: 2, index: o });
      else {
        let l = -1;
        for (; (l = n.data.indexOf(g, l + 1)) !== -1; ) a.push({ type: 7, index: o }), l += g.length - 1;
      }
      o++;
    }
  }
  static createElement(t, e) {
    const i = A.createElement("template");
    return i.innerHTML = t, i;
  }
}
function S(s, t, e = s, i) {
  if (t === x) return t;
  let n = i !== void 0 ? e._$Co?.[i] : e._$Cl;
  const o = U(t) ? void 0 : t._$litDirective$;
  return n?.constructor !== o && (n?._$AO?.(!1), o === void 0 ? n = void 0 : (n = new o(s), n._$AT(s, e, i)), i !== void 0 ? (e._$Co ??= [])[i] = n : e._$Cl = n), n !== void 0 && (t = S(s, n._$AS(s, t.values), n, i)), t;
}
class jt {
  constructor(t, e) {
    this._$AV = [], this._$AN = void 0, this._$AD = t, this._$AM = e;
  }
  get parentNode() {
    return this._$AM.parentNode;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  u(t) {
    const { el: { content: e }, parts: i } = this._$AD, n = (t?.creationScope ?? A).importNode(e, !0);
    b.currentNode = n;
    let o = b.nextNode(), r = 0, c = 0, a = i[0];
    for (; a !== void 0; ) {
      if (r === a.index) {
        let d;
        a.type === 2 ? d = new H(o, o.nextSibling, this, t) : a.type === 1 ? d = new a.ctor(o, a.name, a.strings, this, t) : a.type === 6 && (d = new Vt(o, this, t)), this._$AV.push(d), a = i[++c];
      }
      r !== a?.index && (o = b.nextNode(), r++);
    }
    return b.currentNode = A, n;
  }
  p(t) {
    let e = 0;
    for (const i of this._$AV) i !== void 0 && (i.strings !== void 0 ? (i._$AI(t, i, e), e += i.strings.length - 2) : i._$AI(t[e])), e++;
  }
}
class H {
  get _$AU() {
    return this._$AM?._$AU ?? this._$Cv;
  }
  constructor(t, e, i, n) {
    this.type = 2, this._$AH = h, this._$AN = void 0, this._$AA = t, this._$AB = e, this._$AM = i, this.options = n, this._$Cv = n?.isConnected ?? !0;
  }
  get parentNode() {
    let t = this._$AA.parentNode;
    const e = this._$AM;
    return e !== void 0 && t?.nodeType === 11 && (t = e.parentNode), t;
  }
  get startNode() {
    return this._$AA;
  }
  get endNode() {
    return this._$AB;
  }
  _$AI(t, e = this) {
    t = S(this, t, e), U(t) ? t === h || t == null || t === "" ? (this._$AH !== h && this._$AR(), this._$AH = h) : t !== this._$AH && t !== x && this._(t) : t._$litType$ !== void 0 ? this.$(t) : t.nodeType !== void 0 ? this.T(t) : Dt(t) ? this.k(t) : this._(t);
  }
  O(t) {
    return this._$AA.parentNode.insertBefore(t, this._$AB);
  }
  T(t) {
    this._$AH !== t && (this._$AR(), this._$AH = this.O(t));
  }
  _(t) {
    this._$AH !== h && U(this._$AH) ? this._$AA.nextSibling.data = t : this.T(A.createTextNode(t)), this._$AH = t;
  }
  $(t) {
    const { values: e, _$litType$: i } = t, n = typeof i == "number" ? this._$AC(t) : (i.el === void 0 && (i.el = k.createElement(vt(i.h, i.h[0]), this.options)), i);
    if (this._$AH?._$AD === n) this._$AH.p(e);
    else {
      const o = new jt(n, this), r = o.u(this.options);
      o.p(e), this.T(r), this._$AH = o;
    }
  }
  _$AC(t) {
    let e = pt.get(t.strings);
    return e === void 0 && pt.set(t.strings, e = new k(t)), e;
  }
  k(t) {
    X(this._$AH) || (this._$AH = [], this._$AR());
    const e = this._$AH;
    let i, n = 0;
    for (const o of t) n === e.length ? e.push(i = new H(this.O(M()), this.O(M()), this, this.options)) : i = e[n], i._$AI(o), n++;
    n < e.length && (this._$AR(i && i._$AB.nextSibling, n), e.length = n);
  }
  _$AR(t = this._$AA.nextSibling, e) {
    for (this._$AP?.(!1, !0, e); t !== this._$AB; ) {
      const i = at(t).nextSibling;
      at(t).remove(), t = i;
    }
  }
  setConnected(t) {
    this._$AM === void 0 && (this._$Cv = t, this._$AP?.(t));
  }
}
class q {
  get tagName() {
    return this.element.tagName;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  constructor(t, e, i, n, o) {
    this.type = 1, this._$AH = h, this._$AN = void 0, this.element = t, this.name = e, this._$AM = n, this.options = o, i.length > 2 || i[0] !== "" || i[1] !== "" ? (this._$AH = Array(i.length - 1).fill(new String()), this.strings = i) : this._$AH = h;
  }
  _$AI(t, e = this, i, n) {
    const o = this.strings;
    let r = !1;
    if (o === void 0) t = S(this, t, e, 0), r = !U(t) || t !== this._$AH && t !== x, r && (this._$AH = t);
    else {
      const c = t;
      let a, d;
      for (t = o[0], a = 0; a < o.length - 1; a++) d = S(this, c[i + a], e, a), d === x && (d = this._$AH[a]), r ||= !U(d) || d !== this._$AH[a], d === h ? t = h : t !== h && (t += (d ?? "") + o[a + 1]), this._$AH[a] = d;
    }
    r && !n && this.j(t);
  }
  j(t) {
    t === h ? this.element.removeAttribute(this.name) : this.element.setAttribute(this.name, t ?? "");
  }
}
class Bt extends q {
  constructor() {
    super(...arguments), this.type = 3;
  }
  j(t) {
    this.element[this.name] = t === h ? void 0 : t;
  }
}
class It extends q {
  constructor() {
    super(...arguments), this.type = 4;
  }
  j(t) {
    this.element.toggleAttribute(this.name, !!t && t !== h);
  }
}
class qt extends q {
  constructor(t, e, i, n, o) {
    super(t, e, i, n, o), this.type = 5;
  }
  _$AI(t, e = this) {
    if ((t = S(this, t, e, 0) ?? h) === x) return;
    const i = this._$AH, n = t === h && i !== h || t.capture !== i.capture || t.once !== i.once || t.passive !== i.passive, o = t !== h && (i === h || n);
    n && this.element.removeEventListener(this.name, this, i), o && this.element.addEventListener(this.name, this, t), this._$AH = t;
  }
  handleEvent(t) {
    typeof this._$AH == "function" ? this._$AH.call(this.options?.host ?? this.element, t) : this._$AH.handleEvent(t);
  }
}
class Vt {
  constructor(t, e, i) {
    this.element = t, this.type = 6, this._$AN = void 0, this._$AM = e, this.options = i;
  }
  get _$AU() {
    return this._$AM._$AU;
  }
  _$AI(t) {
    S(this, t);
  }
}
const Wt = G.litHtmlPolyfillSupport;
Wt?.(k, H), (G.litHtmlVersions ??= []).push("3.3.3");
const Kt = (s, t, e) => {
  const i = e?.renderBefore ?? t;
  let n = i._$litPart$;
  if (n === void 0) {
    const o = e?.renderBefore ?? null;
    i._$litPart$ = n = new H(t.insertBefore(M(), o), o, void 0, e ?? {});
  }
  return n._$AI(s), n;
};
/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */
const Q = globalThis;
class O extends E {
  constructor() {
    super(...arguments), this.renderOptions = { host: this }, this._$Do = void 0;
  }
  createRenderRoot() {
    const t = super.createRenderRoot();
    return this.renderOptions.renderBefore ??= t.firstChild, t;
  }
  update(t) {
    const e = this.render();
    this.hasUpdated || (this.renderOptions.isConnected = this.isConnected), super.update(t), this._$Do = Kt(e, this.renderRoot, this.renderOptions);
  }
  connectedCallback() {
    super.connectedCallback(), this._$Do?.setConnected(!0);
  }
  disconnectedCallback() {
    super.disconnectedCallback(), this._$Do?.setConnected(!1);
  }
  render() {
    return x;
  }
}
O._$litElement$ = !0, O.finalized = !0, Q.litElementHydrateSupport?.({ LitElement: O });
const Ft = Q.litElementPolyfillSupport;
Ft?.({ LitElement: O });
(Q.litElementVersions ??= []).push("4.2.2");
/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */
const Zt = { attribute: !0, type: String, converter: L, reflect: !1, hasChanged: J }, Jt = (s = Zt, t, e) => {
  const { kind: i, metadata: n } = e;
  let o = globalThis.litPropertyMetadata.get(n);
  if (o === void 0 && globalThis.litPropertyMetadata.set(n, o = /* @__PURE__ */ new Map()), i === "setter" && ((s = Object.create(s)).wrapped = !0), o.set(e.name, s), i === "accessor") {
    const { name: r } = e;
    return { set(c) {
      const a = t.get.call(this);
      t.set.call(this, c), this.requestUpdate(r, a, s, !0, c);
    }, init(c) {
      return c !== void 0 && this.C(r, void 0, s, c), c;
    } };
  }
  if (i === "setter") {
    const { name: r } = e;
    return function(c) {
      const a = this[r];
      t.call(this, c), this.requestUpdate(r, a, s, !0, c);
    };
  }
  throw Error("Unsupported decorator location: " + i);
};
function yt(s) {
  return (t, e) => typeof e == "object" ? Jt(s, t, e) : ((i, n, o) => {
    const r = n.hasOwnProperty(o);
    return n.constructor.createProperty(o, i), r ? Object.getOwnPropertyDescriptor(n, o) : void 0;
  })(s, t, e);
}
/**
 * @license
 * Copyright 2017 Google LLC
 * SPDX-License-Identifier: BSD-3-Clause
 */
function bt(s) {
  return yt({ ...s, state: !0, attribute: !1 });
}
const Gt = { card_name: "Appliance Cycle Tracker", card_description: "How long an appliance has been running and how long it still needs.", choose_entity: "Choose the Running sensor of an appliance cycle tracker", entity_not_found: "Entity not found: {entity}", running_for: "Running for {time}", since: "since {time}", left: "left", left_ready: "left · ready {time}", longer_than_usual: "longer than usual", usual_run: "usual run", last_run: "last run {duration}", last_run_ended: "last run {duration}, ended {time}", duration_minutes: "{minutes} min", duration_hours: "{hours} h {minutes} min", editor: { entity: "Appliance (Running sensor)", show_bar: "Progress bar", show_value: "Time left / usual run", show_start_time: "Start time", show_last_run: "Last run (when off)", compact: "Compact (hide the second line)" } };
var Xt = Object.defineProperty, Y = (s, t, e, i) => {
  for (var n = void 0, o = s.length - 1, r; o >= 0; o--)
    (r = s[o]) && (n = r(t, e, n) || n);
  return n && Xt(t, e, n), n;
};
const j = "appliance_cycle", Qt = 500, Yt = 250;
function At(s, t = "") {
  const e = {};
  for (const [i, n] of Object.entries(s))
    typeof n == "string" ? e[t + i] = n : Object.assign(e, At(n, `${t}${i}.`));
  return e;
}
const te = At(Gt);
let B, K, D;
function _t(s) {
  if (D?.language === s.language) return D.promise;
  const t = (s.loadBackendTranslation?.("card", j) ?? Promise.resolve(void 0)).then((e) => {
    K = e;
  }).catch(() => {
    K = void 0;
  });
  return D = { language: s.language, promise: t }, t;
}
function _(s, t = {}) {
  const e = `component.${j}.card.${s}`, i = K?.(e, t) || B?.localize?.(e, t);
  return i || (te[s] ?? s).replace(/\{(\w+)\}/g, (n, o) => String(t[o] ?? ""));
}
const ee = {
  name: ["ui.panel.lovelace.editor.card.generic.name", "Name"],
  icon: ["ui.panel.lovelace.editor.card.generic.icon", "Icon"],
  color: ["ui.panel.lovelace.editor.card.generic.color", "Color"],
  content: ["ui.panel.lovelace.editor.card.generic.content", "Content"],
  layout: ["ui.panel.lovelace.editor.edit_card.tab_layout", "Layout"],
  vertical: ["ui.panel.lovelace.editor.card.tile.content_layout_options.vertical", "Vertical"],
  interactions: ["ui.panel.lovelace.editor.card.generic.interactions", "Interactions"],
  tap_action: ["ui.panel.lovelace.editor.card.generic.tap_action", "Tap behavior"],
  hold_action: ["ui.panel.lovelace.editor.card.generic.hold_action", "Hold behavior"],
  double_tap_action: ["ui.panel.lovelace.editor.card.generic.double_tap_action", "Double tap behavior"]
};
function ie(s) {
  const t = ee[s];
  return t ? B?.localize?.(t[0]) || t[1] : _(`editor.${s}`);
}
const ne = /* @__PURE__ */ new Set([
  "primary",
  "accent",
  "red",
  "pink",
  "purple",
  "deep-purple",
  "indigo",
  "blue",
  "light-blue",
  "cyan",
  "teal",
  "green",
  "light-green",
  "lime",
  "yellow",
  "amber",
  "orange",
  "deep-orange",
  "brown",
  "light-grey",
  "grey",
  "dark-grey",
  "blue-grey",
  "black",
  "white",
  "disabled"
]);
function se(s) {
  if (!(!s || s === "state" || s === "none"))
    return ne.has(s) ? `var(--${s}-color)` : s;
}
function R(s) {
  const t = Math.max(0, Math.round(s / 60)), e = Math.floor(t / 60), i = t % 60;
  return e === 0 ? _("duration_minutes", { minutes: i }) : _("duration_hours", { hours: e, minutes: String(i).padStart(2, "0") });
}
function oe(s) {
  const t = Math.max(0, Math.floor(s)), e = Math.floor(t / 3600), i = Math.floor(t % 3600 / 60), n = String(t % 60).padStart(2, "0");
  return e > 0 ? `${e}:${String(i).padStart(2, "0")}:${n}` : `${i}:${n}`;
}
const tt = class tt extends O {
  constructor() {
    super(...arguments), this._now = Date.now(), this._held = !1;
  }
  static async getConfigForm() {
    const t = B ?? document.querySelector("home-assistant")?.hass;
    return t && await _t(t), {
      schema: [
        {
          name: "entity",
          required: !0,
          selector: { entity: { filter: { integration: j, domain: "binary_sensor" } } }
        },
        {
          type: "grid",
          name: "",
          schema: [
            { name: "name", selector: { text: {} } },
            { name: "icon", selector: { icon: {} } }
          ]
        },
        { name: "color", selector: { ui_color: { default_color: "state", include_state: !0 } } },
        {
          name: "content",
          type: "expandable",
          flatten: !0,
          icon: "mdi:text-short",
          schema: [
            {
              type: "grid",
              name: "",
              schema: [
                { name: "show_bar", default: !0, selector: { boolean: {} } },
                { name: "show_value", default: !0, selector: { boolean: {} } },
                { name: "show_start_time", default: !0, selector: { boolean: {} } },
                { name: "show_last_run", default: !0, selector: { boolean: {} } }
              ]
            }
          ]
        },
        {
          name: "layout",
          type: "expandable",
          flatten: !0,
          icon: "mdi:view-grid-outline",
          schema: [
            {
              type: "grid",
              name: "",
              schema: [
                { name: "vertical", default: !1, selector: { boolean: {} } },
                { name: "compact", default: !1, selector: { boolean: {} } }
              ]
            }
          ]
        },
        {
          name: "interactions",
          type: "expandable",
          flatten: !0,
          icon: "mdi:gesture-tap",
          schema: [
            { name: "tap_action", selector: { ui_action: { default_action: "more-info" } } },
            { name: "hold_action", selector: { ui_action: { default_action: "none" } } },
            { name: "double_tap_action", selector: { ui_action: { default_action: "none" } } }
          ]
        }
      ],
      computeLabel: (e) => ie(e.name)
    };
  }
  static getStubConfig(t) {
    return { entity: Object.keys(t.states).find(
      (i) => i.startsWith("binary_sensor.") && t.entities?.[i]?.platform === j
    ) ?? "" };
  }
  setConfig(t) {
    if (!t.entity) throw new Error(_("choose_entity"));
    this._config = t;
  }
  getCardSize() {
    return this._config?.vertical ? 2 : 1;
  }
  getGridOptions() {
    return this._config?.vertical ? { columns: 6, rows: 2, min_columns: 3, min_rows: 2 } : { columns: 12, rows: 1, min_columns: 6, min_rows: 1 };
  }
  willUpdate() {
    this.hass && (B = this.hass, D?.language !== this.hass.language && _t(this.hass).then(() => this.requestUpdate()));
  }
  connectedCallback() {
    super.connectedCallback(), this._clockTimer = window.setInterval(() => {
      this._stateObject?.state === "on" && (this._now = Date.now());
    }, 1e3);
  }
  disconnectedCallback() {
    super.disconnectedCallback(), window.clearInterval(this._clockTimer), window.clearTimeout(this._holdTimer), window.clearTimeout(this._doubleTapTimer);
  }
  get _stateObject() {
    return this._config && this.hass?.states[this._config.entity];
  }
  _time(t) {
    const e = this.hass?.locale?.language ?? this.hass?.language ?? "en", i = this.hass?.locale?.time_format, n = i === "12" ? !0 : i === "24" ? !1 : void 0;
    return new Date(t).toLocaleTimeString(e, { hour: "2-digit", minute: "2-digit", hour12: n });
  }
  // -- actions (HA runs them: more-info, toggle, navigate, perform-action, ...) --------
  _hasAction(t) {
    const e = this._config?.[t];
    return t === "tap_action" ? e?.action !== "none" : e !== void 0 && e.action !== "none";
  }
  _fireAction(t) {
    const e = this._config;
    this.dispatchEvent(
      new CustomEvent("hass-action", {
        detail: {
          config: {
            entity: e.entity,
            tap_action: e.tap_action ?? { action: "more-info" },
            hold_action: e.hold_action,
            double_tap_action: e.double_tap_action
          },
          action: t
        },
        bubbles: !0,
        composed: !0
      })
    );
  }
  _onPointerDown() {
    this._held = !1, this._hasAction("hold_action") && (this._holdTimer = window.setTimeout(() => {
      this._held = !0, this._fireAction("hold");
    }, Qt));
  }
  _onPointerEnd() {
    window.clearTimeout(this._holdTimer);
  }
  _onClick() {
    if (this._held) {
      this._held = !1;
      return;
    }
    if (!this._hasAction("double_tap_action")) {
      this._hasAction("tap_action") && this._fireAction("tap");
      return;
    }
    this._doubleTapTimer !== void 0 ? (window.clearTimeout(this._doubleTapTimer), this._doubleTapTimer = void 0, this._fireAction("double_tap")) : this._doubleTapTimer = window.setTimeout(() => {
      this._doubleTapTimer = void 0, this._hasAction("tap_action") && this._fireAction("tap");
    }, Yt);
  }
  _onKeyDown(t) {
    (t.key === "Enter" || t.key === " ") && this._hasAction("tap_action") && (t.preventDefault(), this._fireAction("tap"));
  }
  _onContextMenu(t) {
    this._hasAction("hold_action") && t.preventDefault();
  }
  // -- rendering ---------------------------------------------------------------------
  render() {
    const t = this._config;
    if (!t || !this.hass) return h;
    const e = this._stateObject;
    if (!e)
      return m`<ha-card><div class="warning">${_("entity_not_found", { entity: t.entity })}</div></ha-card>`;
    const i = e.attributes, n = t.name || i.friendly_name?.replace(/\s*Running$/i, "") || e.entity_id, o = e.state === "on" && !!i.started_at, r = (i.average_minutes ?? 0) * 60, c = t.icon || (o ? "mdi:timer-sand" : "mdi:timer-sand-complete"), a = t.show_value !== !1, d = t.vertical === !0;
    let u, l, p, f = !1, $ = 0;
    if (o) {
      const v = (this._now - Date.parse(i.started_at)) / 1e3, w = r - v;
      f = w < 0, $ = r > 0 ? Math.min(100, v / r * 100) : 100, u = m`<span class="clock">${_("running_for", { time: oe(v) })}</span>${t.show_start_time !== !1 ? ` · ${_("since", { time: this._time(i.started_at) })}` : h}`, f ? (l = `+${R(-w)}`, p = _("longer_than_usual")) : (l = R(w), p = t.show_start_time !== !1 ? _("left_ready", { time: this._time(i.estimated_end) }) : _("left"));
    } else {
      const v = t.show_last_run !== !1 && i.last_run_minutes != null ? R(i.last_run_minutes * 60) : null, w = this.hass.formatEntityState?.(e) ?? e.state, it = v ? i.last_run_ended_at ? _("last_run_ended", { duration: v, time: this._time(i.last_run_ended_at) }) : _("last_run", { duration: v }) : "";
      u = it ? `${w} · ${it}` : w, l = R(r), p = _("usual_run");
    }
    const et = se(t.color), V = this._hasAction("tap_action") || this._hasAction("hold_action") || this._hasAction("double_tap_action"), wt = [o ? "running" : "", f ? "over" : "", d ? "vertical" : "", V ? "interactive" : ""].filter(Boolean).join(" "), Et = t.compact ? h : d ? a ? m`<div class="secondary"><span class="inline-value">${l}</span> ${p}</div>` : m`<div class="secondary">${u}</div>` : m`<div class="secondary">${u}</div>`;
    return m`
      <ha-card
        class=${wt}
        style=${et ? `--config-color: ${et}` : ""}
        role=${V ? "button" : h}
        tabindex=${V ? "0" : h}
        @click=${this._onClick}
        @pointerdown=${this._onPointerDown}
        @pointerup=${this._onPointerEnd}
        @pointerleave=${this._onPointerEnd}
        @pointercancel=${this._onPointerEnd}
        @contextmenu=${this._onContextMenu}
        @keydown=${this._onKeyDown}
      >
        <div class="row">
          <div class="icon"><ha-icon .icon=${c}></ha-icon></div>
          <div class="info">
            <div class="name">${n}</div>
            ${Et}
          </div>
          ${a && !d ? m`<div class="big">
                <div class="value">${l}</div>
                ${t.compact ? h : m`<div class="label">${p}</div>`}
              </div>` : h}
        </div>
        ${o && t.show_bar !== !1 ? m`<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round($)}>
              <div class="fill" style="width:${$}%"></div>
            </div>` : h}
      </ha-card>
    `;
  }
};
tt.styles = St`
    ha-card {
      position: relative;
      padding: var(--appliance-cycle-padding, 10px);
      height: 100%;
      min-height: 56px;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      justify-content: center;
      --accent: var(
        --config-color,
        var(--appliance-cycle-accent,
        var(--state-binary_sensor-running-on-color, var(--primary-color)))
      );
      --idle: var(--appliance-cycle-idle-color, var(--state-inactive-color, var(--secondary-text-color)));
    }
    ha-card.over {
      --accent: var(--appliance-cycle-over-color, var(--warning-color, #ffa600));
    }
    .row {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .icon {
      flex: none;
      width: var(--appliance-cycle-icon-size, 36px);
      height: var(--appliance-cycle-icon-size, 36px);
      --mdc-icon-size: 24px;
      border-radius: var(--appliance-cycle-icon-radius, 50%);
      display: grid;
      place-items: center;
      /* Like HA's tile card: no bubble behind an icon that is not clickable. */
      color: var(--idle);
      background: var(--appliance-cycle-icon-background, transparent);
    }
    .running .icon {
      color: var(--accent);
    }
    .info {
      flex: 1;
      min-width: 0;
    }
    .name {
      font-weight: 500;
      font-size: 14px;
      line-height: 20px;
      letter-spacing: 0.1px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .secondary {
      color: var(--primary-text-color);
      font-size: 12px;
      line-height: 16px;
      letter-spacing: 0.4px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .clock {
      font-variant-numeric: tabular-nums;
    }
    .big {
      flex: none;
      text-align: right;
    }
    .value {
      font-size: var(--appliance-cycle-value-size, 16px);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      line-height: 20px;
    }
    .running .value {
      color: var(--accent);
    }
    .label {
      color: var(--secondary-text-color);
      font-size: 11px;
      line-height: 14px;
    }
    .bar {
      position: absolute;
      left: var(--appliance-cycle-padding, 10px);
      right: var(--appliance-cycle-padding, 10px);
      bottom: 4px;
      height: var(--appliance-cycle-bar-height, 3px);
      border-radius: var(--appliance-cycle-bar-radius, 2px);
      background: color-mix(in srgb, var(--accent) 15%, transparent);
      overflow: hidden;
    }
    .fill {
      height: 100%;
      border-radius: var(--appliance-cycle-bar-radius, 2px);
      background: var(--accent);
      transition: width 1s linear;
    }
    ha-card.interactive {
      cursor: pointer;
    }
    ha-card:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: -2px;
    }
    .vertical .row {
      flex-direction: column;
      text-align: center;
      gap: 6px;
    }
    .vertical .info {
      width: 100%;
    }
    .inline-value {
      font-weight: 500;
      font-variant-numeric: tabular-nums;
      color: var(--primary-text-color);
    }
    .running .inline-value {
      color: var(--accent);
    }
    .warning {
      color: var(--error-color);
    }
    @media (prefers-reduced-motion: reduce) {
      .fill { transition: none; }
    }
  `;
let C = tt;
Y([
  yt({ attribute: !1 })
], C.prototype, "hass");
Y([
  bt()
], C.prototype, "_config");
Y([
  bt()
], C.prototype, "_now");
customElements.get("appliance-cycle-card") || (customElements.define("appliance-cycle-card", C), window.customCards = window.customCards || [], window.customCards.push({
  type: "appliance-cycle-card",
  // Getters: read when the card picker opens, by then the translations may have loaded.
  get name() {
    return _("card_name");
  },
  get description() {
    return _("card_description");
  },
  preview: !0
}));
export {
  se as cssColor,
  oe as formatClock,
  R as formatDuration,
  _ as translate
};
