//#region src/params.ts
var e = "control-points", t = `${e}.points`, n = `${e}.panel`, r = [
	"size",
	"range",
	"brightness",
	"contrast",
	"saturation",
	"warmth"
], i = {
	size: {
		min: 1,
		max: 100,
		step: 1
	},
	range: {
		min: 0,
		max: 100,
		step: 1
	},
	brightness: {
		min: -100,
		max: 100,
		step: 1
	},
	contrast: {
		min: -100,
		max: 100,
		step: 1
	},
	saturation: {
		min: -100,
		max: 100,
		step: 1
	},
	warmth: {
		min: -100,
		max: 100,
		step: 1
	}
}, a = {
	size: "Size",
	range: "Range",
	brightness: "Brightness",
	contrast: "Contrast",
	saturation: "Saturation",
	warmth: "Warmth"
}, o = {
	u: .5,
	v: .5,
	size: 20,
	range: 50,
	brightness: 0,
	contrast: 0,
	saturation: 0,
	warmth: 0
}, s = {
	count: `${t}.count`,
	place: `${t}.place`,
	adjust: `${t}.adjust`,
	refs: `${t}.refs`,
	show: `${t}.show`
}, c = (e) => typeof e == "number" && Number.isFinite(e), l = (e, t, n) => Math.min(Math.max(e, t), n);
function u(e) {
	return Array.isArray(e) && e.length >= 64 ? e : null;
}
function d(e) {
	let t = e[s.count];
	return c(t) ? l(Math.floor(t), 0, 16) : 0;
}
function f(e) {
	let t = d(e), n = u(e[s.place]), r = u(e[s.adjust]);
	if (t === 0 || !n || !r) return [];
	let a = (e, t, n, r, i) => {
		let a = e[t];
		return c(a) ? l(a, r, i) : n;
	}, f = (e, t, n) => a(e, t, o[n], i[n].min, i[n].max);
	return Array.from({ length: t }, (e, t) => {
		let i = 4 * t;
		return {
			u: a(n, i, o.u, 0, 1),
			v: a(n, i + 1, o.v, 0, 1),
			size: f(n, i + 2, "size"),
			range: f(n, i + 3, "range"),
			brightness: f(r, i, "brightness"),
			contrast: f(r, i + 1, "contrast"),
			saturation: f(r, i + 2, "saturation"),
			warmth: f(r, i + 3, "warmth")
		};
	});
}
function p(e) {
	let t = e.slice(0, 16), n = Array(64).fill(0), r = Array(64).fill(0);
	return t.forEach((e, t) => {
		n.splice(4 * t, 4, e.u, e.v, e.size, e.range), r.splice(4 * t, 4, e.brightness, e.contrast, e.saturation, e.warmth);
	}), {
		[s.count]: t.length,
		[s.place]: n,
		[s.adjust]: r
	};
}
var m = (e, t) => 1 + Math.round(e * 1e4) * 1e5 + Math.round(t * 1e4);
function h(e, t) {
	let n = u(e[s.refs]);
	return Array.from({ length: Math.min(t, 16) }, (e, t) => {
		if (!n) return null;
		let [r, i, a, o] = n.slice(4 * t, 4 * t + 4);
		return !c(r) || !c(i) || !c(a) || !c(o) || o === 0 ? null : [
			r,
			i,
			a,
			o
		];
	});
}
function g(e) {
	let t = Array(64).fill(0);
	return e.slice(0, 16).forEach((e, n) => {
		e && t.splice(4 * n, 4, ...e);
	}), { [s.refs]: t };
}
//#endregion
//#region src/rt.ts
var _, v;
function y(e) {
	v = e, _ = e.react;
}
//#endregion
//#region src/store.ts
var b = null;
function x() {
	b = v.stores.create()((e) => ({
		panels: 0,
		selected: -1,
		showing: !1,
		gesture: !1,
		select: (t) => e({ selected: t }),
		setShowing: (t) => e({ showing: t }),
		setGesture: (t) => e({ gesture: t }),
		panelShown: (t) => e((e) => {
			let n = Math.max(0, e.panels + (t ? 1 : -1));
			return n === 0 ? {
				panels: n,
				showing: !1
			} : { panels: n };
		})
	}));
}
function S() {
	if (!b) throw Error("Control Points' store is used before activate()");
	return b;
}
//#endregion
//#region src/edit.ts
var C = "Control Points", w = null;
function T(e) {
	w = e;
}
var E = () => v.stores.useDevelopStore.getState();
function D() {
	return f(E().paramBag);
}
function O(e, t) {
	let n = E().paramBag, r = f(n), i = h(n, r.length), a = e.slice(0, 16), o = a.map((e, n) => {
		let a = t[n] ?? -1, o = a >= 0 ? r[a] : void 0;
		return o && o.u === e.u && o.v === e.v ? i[a] ?? null : w?.sampleNow(e.u, e.v) ?? null;
	});
	E().setDynParams({
		...p(a),
		...g(o)
	});
}
function k(e, t) {
	E().commitEdit(`${C}: ${e}`, { detail: t });
}
var A = (e) => Array.from({ length: e }, (e, t) => t);
function j(e, t) {
	let n = D();
	n[e] && (n[e] = {
		...n[e],
		...t
	}, O(n, A(n.length)));
}
function M(e) {
	let t = D();
	return t.length >= 16 ? !1 : (O([...t, e], [...A(t.length), -1]), S().getState().select(t.length), !0);
}
function N(e) {
	let t = D();
	if (!t[e]) return;
	let n = A(t.length).filter((t) => t !== e);
	O(n.map((e) => t[e]), n);
	let r = t.length - 1;
	S().getState().select(r === 0 ? -1 : Math.min(e, r - 1)), k("delete point", `Point ${e + 1}`);
}
function P() {
	let e = D().length;
	E().setDynParams({
		...p([]),
		...g([])
	}), S().getState().select(-1), k("reset", `${e} ${e === 1 ? "point" : "points"} removed`);
}
//#endregion
//#region src/Points.tsx
var F = (e) => Math.min(Math.max(e, 0), 1);
function I(e, t, n) {
	let r = Math.max(n, 1);
	return Math.hypot((e.x - t.x) * n / r, (e.y - t.y) / r);
}
function L(e, t) {
	if (e !== "mask.delete") return !1;
	let n = S().getState().selected;
	return n < 0 || n >= D().length ? !1 : (t && N(n), !0);
}
var ee = {
	overlay: te,
	zoomable: !0,
	onEscape: () => S().getState().setShowing(!1),
	onAction: (e) => L(e, !0),
	wants: (e) => L(e, !1)
};
function te() {
	let e = v.develop.useDevelopOverlay();
	v.stores.useDevelopStore((e) => e.paramBag);
	let t = v.stores.useDevelopStore((e) => e.photoId), n = S()((e) => e.selected);
	S()((e) => e.gesture);
	let r = _.useRef(null), a = _.useRef(null), s = () => {
		let e = a.current;
		e && (a.current = null, S().getState().setGesture(!1), e.label && k(e.label, `Point ${S().getState().selected + 1}`));
	};
	_.useEffect(() => s, [t]), _.useEffect(() => () => s(), []);
	let { toScreen: c, toImage: l, imageAspect: u } = e;
	if (!c || !l || !t) return null;
	let d = D(), f = (e) => {
		if (!r.current) return null;
		let t = v.develop.framePoint(r.current, e.clientX, e.clientY);
		return l(t.x, t.y);
	}, p = (e, t) => {
		e.preventDefault(), e.stopPropagation(), e.currentTarget.setPointerCapture(e.pointerId), a.current = {
			...t,
			pointerId: e.pointerId
		}, S().getState().setGesture(!0);
	}, m = (e) => {
		if (e.button !== 0) return;
		let t = f(e);
		if (!t || t.x < 0 || t.x > 1 || t.y < 0 || t.y > 1) return;
		let n = {
			...o,
			u: t.x,
			v: t.y
		};
		M(n) && p(e, {
			kind: "move",
			index: d.length,
			start: t,
			point: n,
			copy: !1,
			label: "add point"
		});
	}, h = (e) => (t) => {
		if (t.button !== 0) return;
		let n = f(t);
		n && (S().getState().select(e), p(t, {
			kind: "move",
			index: e,
			start: n,
			point: d[e],
			copy: t.altKey,
			label: null
		}));
	}, g = (e) => {
		if (e.button !== 0 || !d[n]) return;
		let t = f(e);
		t && p(e, {
			kind: "resize",
			index: n,
			start: t,
			point: d[n],
			copy: !1,
			label: null
		});
	}, y = (e) => {
		let t = a.current;
		if (!t || t.pointerId !== e.pointerId || e.buttons === 0) return;
		let n = f(e);
		if (!n || t.label === null && n.x === t.start.x && n.y === t.start.y) return;
		if (t.kind === "resize") {
			let e = {
				x: t.point.u,
				y: t.point.v
			}, r = (I(n, e, u) - I(t.start, e, u)) * 100, a = Math.round(Math.min(Math.max(t.point.size + r, i.size.min), i.size.max));
			j(t.index, { size: a }), t.label = "resize point";
			return;
		}
		if (t.copy && t.label === null) {
			if (!M({ ...t.point })) return;
			t.index = D().length - 1, t.label = "duplicate point";
		}
		let r = F(t.point.u + n.x - t.start.x), o = F(t.point.v + n.y - t.start.y);
		j(t.index, {
			u: r,
			v: o
		}), t.label ??= "move point";
	}, b = (e) => {
		let t = a.current;
		t && t.pointerId === e.pointerId && (e.currentTarget.hasPointerCapture(e.pointerId) && e.currentTarget.releasePointerCapture(e.pointerId), s());
	}, x = {
		onPointerMove: y,
		onPointerUp: b,
		onPointerCancel: b,
		onLostPointerCapture: b
	}, C = d[n], w = C ? c(C.u, C.v) : null, T = Math.max(u, 1), E = C ? c(C.u + C.size / 100 * T / u, C.v) : null, O = w && E ? Math.hypot(E.x - w.x, E.y - w.y) : 0, A = a.current, { HandleDot: N, HandleRing: P } = v.develop, L = v.i18n.useT();
	return /* @__PURE__ */ _.createElement("div", {
		ref: r,
		style: {
			position: "absolute",
			inset: 0,
			overflow: "hidden"
		}
	}, /* @__PURE__ */ _.createElement("div", {
		"data-cp-surface": "",
		style: {
			position: "absolute",
			inset: 0,
			cursor: v.cursors.resolve("crosshair"),
			touchAction: "none"
		},
		onPointerDown: m,
		...x
	}), /* @__PURE__ */ _.createElement("svg", {
		width: "100%",
		height: "100%",
		style: {
			position: "absolute",
			inset: 0,
			overflow: "visible",
			pointerEvents: "none"
		}
	}, w && /* @__PURE__ */ _.createElement(P, {
		"data-cp-ring": "",
		at: w,
		radius: O,
		hot: A?.kind === "resize",
		title: L("Drag to change how far the point reaches"),
		onPointerDown: g,
		...x
	}), d.map((e, t) => /* @__PURE__ */ _.createElement(N, {
		key: t,
		"data-cp-point": t,
		at: c(e.u, e.v),
		selected: t === n,
		hot: A?.kind === "move" && A.index === t,
		title: L("Drag to move the point, Alt-drag to copy it"),
		onPointerDown: h(t),
		...x
	}))));
}
//#endregion
//#region src/Panel.tsx
var ne = {
	size: "How far the point reaches, in percent of the photo's long edge. Drag its ring on the photo to change it there",
	range: "How different a colour and tone may be from the point's and still change: low keeps to the point's own colour, high takes in everything inside the ring",
	brightness: "Lightens or darkens, up to two stops",
	contrast: "Spreads the tones apart about mid grey, or draws them together",
	saturation: "Strengthens or weakens the colour; -100 is grey",
	warmth: "Shifts the colour towards yellow-red or towards blue"
};
function R() {
	let { Slider: e } = v.components, { Button: t, Row: n, Stack: s } = v.ui;
	v.stores.useDevelopStore((e) => e.paramBag);
	let c = S()((e) => e.selected), l = S()((e) => e.showing), u = v.develop.useCanvasToolHeld(), d = D(), f = d[c], p = v.i18n.useT();
	_.useEffect(() => (S().getState().panelShown(!0), () => S().getState().panelShown(!1)), []);
	let m = () => v.develop.setCanvasTool(ee);
	return /* @__PURE__ */ _.createElement(s, {
		gap: 6,
		style: { padding: 12 }
	}, d.length > 0 && /* @__PURE__ */ _.createElement(n, {
		gap: 4,
		wrap: !0
	}, d.map((e, n) => /* @__PURE__ */ _.createElement(t, {
		key: n,
		size: "sm",
		active: n === c,
		"aria-label": p("Point {number}", { number: n + 1 }),
		title: p("Select this point and show the points on the photo"),
		onClick: () => {
			S().getState().select(n), m();
		}
	}, n + 1))), /* @__PURE__ */ _.createElement(n, { gap: 4 }, /* @__PURE__ */ _.createElement(t, {
		size: "sm",
		active: u,
		title: u ? p("Stop editing points on the photo (Esc)") : p("Click the photo to add a point, up to {max}; drag a point to move it, its ring to size it", { max: 16 }),
		onClick: () => u ? v.develop.setCanvasTool(null) : m()
	}, p(u ? "Done" : "Add Points")), /* @__PURE__ */ _.createElement(t, {
		size: "sm",
		active: l && f !== void 0,
		disabled: !f,
		title: p("Show what the selected point changes, as white over black"),
		onClick: () => S().getState().setShowing(!l)
	}, p("Show")), /* @__PURE__ */ _.createElement(t, {
		size: "sm",
		disabled: !f,
		title: p("Delete the selected point (Delete)"),
		onClick: () => N(c)
	}, p("Delete"))), f && /* @__PURE__ */ _.createElement(s, { gap: 2 }, r.map((t) => {
		let n = i[t];
		return /* @__PURE__ */ _.createElement(e, {
			key: t,
			label: p(a[t]),
			title: p(ne[t]),
			value: f ? f[t] : o[t],
			min: n.min,
			max: n.max,
			step: n.step,
			defaultValue: o[t],
			onChange: (e) => j(S().getState().selected, { [t]: Math.min(Math.max(Math.round(e / n.step) * n.step, n.min), n.max) }),
			onCommit: () => {
				let e = S().getState().selected;
				k(a[t].toLowerCase(), `Point ${e + 1} · ${a[t]} ${D()[e]?.[t] ?? o[t]}`);
			}
		});
	})));
}
//#endregion
//#region src/model.ts
var re = [
	.2126,
	.7152,
	.0722
], ie = .4, ae = .04, oe = .5, z = .18, B = (e) => Math.sign(e) * Math.abs(e) ** (1 / 3);
function se(e) {
	let t = B(.4122214708 * e[0] + .5363325363 * e[1] + .0514459929 * e[2]), n = B(.2119034982 * e[0] + .6806995451 * e[1] + .1073969566 * e[2]), r = B(.0883024619 * e[0] + .2817188376 * e[1] + .6299787005 * e[2]);
	return [
		.2104542553 * t + .793617785 * n - .0040720468 * r,
		1.9779984951 * t - 2.428592205 * n + .4505937099 * r,
		.0259040371 * t + .7827717662 * n - .808675766 * r
	];
}
//#endregion
//#region src/refs.ts
var ce = 1024, V = 2, H = 1e-9;
function U(e, t, n) {
	let { width: r, height: i, data: a } = e, o = Math.min(r - 1, Math.max(0, Math.floor(t * r))), s = Math.min(i - 1, Math.max(0, Math.floor(n * i))), c = [
		0,
		0,
		0
	], l = 0;
	for (let e = Math.max(0, s - V); e <= Math.min(i - 1, s + V); e++) for (let t = Math.max(0, o - V); t <= Math.min(r - 1, o + V); t++) {
		let n = 4 * (e * r + t);
		c[0] += a[n], c[1] += a[n + 1], c[2] += a[n + 2], l++;
	}
	let [u, d, f] = se([
		c[0] / l,
		c[1] / l,
		c[2] / l
	]);
	return [
		u,
		d,
		f,
		m(t, n)
	];
}
function W(e, t, n) {
	return e.flatMap((e, r) => n || t[r]?.[3] !== m(e.u, e.v) ? [r] : []);
}
var le = (e, t) => e !== null && t !== null && e.every((e, n) => Math.abs(e - t[n]) <= H), G = () => v.stores.useDevelopStore.getState();
function ue() {
	let e = null, t = null, n = /* @__PURE__ */ new Map(), r = 0, i = (t, n) => e !== null && e.photoId === t && e.inputKey === n && e.frame.finalSource !== !1;
	async function a(n, r) {
		if (i(n, r)) return e;
		if (t?.photoId === n && t.key === r) return t.promise;
		let a = (async () => {
			let t = await v.develop.captureFloatFrame(G().params, {
				point: "mask",
				maxEdge: ce
			});
			return !t || G().photoId !== n ? null : (e = {
				photoId: n,
				inputKey: t.inputKey ?? r,
				frame: t
			}, e);
		})().finally(() => {
			t?.promise === a && (t = null);
		});
		return t = {
			photoId: n,
			key: r,
			promise: a
		}, a;
	}
	async function o() {
		let e = ++r, t = G().photoId;
		if (!t || f(G().paramBag).length === 0) return;
		let i = await v.develop.maskInputKey() ?? "";
		if (e !== r || G().photoId !== t) return;
		let o = await a(t, i);
		if (!o || e !== r || G().photoId !== t) return;
		let s = G().paramBag, c = f(s), l = h(s, c.length), u = W(c, l, n.get(t) !== o.inputKey);
		n.set(t, o.inputKey);
		let d = [...l];
		for (let e of u) d[e] = U(o.frame, c[e].u, c[e].v);
		d.every((e, t) => e === l[t] || le(e, l[t])) || (G().setDynParams(g(d)), S().getState().gesture || G().commitEdit("Control Points: colours"));
	}
	let s = v.stores.useDevelopStore.subscribe((n, i) => {
		if (n.photoId !== i.photoId) {
			e = null, t = null, r++, o();
			return;
		}
		let a = n.history !== i.history || n.historyIndex !== i.historyIndex, s = e !== null && e.photoId === n.photoId && e.frame.finalSource !== !1, c = n.sourceSize !== i.sourceSize && !s;
		c && (t = null), (a || c) && o();
	});
	return {
		sync: o,
		sampleNow: (t, n) => e && e.photoId === G().photoId ? U(e.frame, t, n) : null,
		stop: () => {
			s(), e = null, t = null, r++;
		}
	};
}
//#endregion
//#region src/glsl.ts
var K = (e) => {
	let t = e.toFixed(10).replace(/0+$/, "");
	return t.endsWith(".") ? `${t}0` : t;
}, q = (e) => `mat3(${[
	0,
	1,
	2
].flatMap((t) => [
	0,
	1,
	2
].map((n) => K(e[n * 3 + t]))).join(", ")})`, de = [
	.4122214708,
	.5363325363,
	.0514459929,
	.2119034982,
	.6806995451,
	.1073969566,
	.0883024619,
	.2817188376,
	.6299787005
], fe = [
	.2104542553,
	.793617785,
	-.0040720468,
	1.9779984951,
	-2.428592205,
	.4505937099,
	.0259040371,
	.7827717662,
	-.808675766
], J = `vec3(${re.map(K).join(", ")})`, pe = `
vec3 cpOklab(vec3 c) {
  mat3 toLms = ${q(de)};
  mat3 toLab = ${q(fe)};
  vec3 lms = toLms * c;
  lms = sign(lms) * pow(abs(lms), vec3(${K(1 / 3)}));
  return toLab * lms;
}
vec3 cpAdjust(vec3 c, vec4 cpAmt) {
  if (cpAmt.w != 0.0) {
    float t = cpAmt.w / 100.0 * ${K(oe)};
    float y0 = dot(c, ${J});
    c *= vec3(exp2(t), 1.0, exp2(-t));
    float y1 = dot(c, ${J});
    if (y1 != 0.0) c *= y0 / y1;
  }
  if (cpAmt.y != 0.0) {
    float y = dot(c, ${J});
    if (y > 0.0) c *= ${K(z)} * pow(y / ${K(z)}, exp2(cpAmt.y / 200.0)) / y;
  }
  if (cpAmt.z != 0.0) {
    float y = dot(c, ${J});
    c = y + (c - y) * (1.0 + cpAmt.z / 100.0);
  }
  if (cpAmt.x != 0.0) c *= exp2(cpAmt.x / 100.0 * ${K(2)});
  return c;
}
`, me = `if (count > 0.0) {
  vec3 cpLab = cpOklab(lin);
  vec2 cpScale = vec2(uImageAspect, 1.0) / max(uImageAspect, 1.0);
  float cpTotal = 0.0;
  float cpShown = 0.0;
  vec4 cpSum = vec4(0.0);
  for (int i = 0; i < 16; i++) {
    if (float(i) >= count) break;
    vec4 cpRef = refs[i];
    if (cpRef.w == 0.0) continue;
    vec4 cpPlace = place[i];
    vec2 cpD = (srcUv - cpPlace.xy) * cpScale / (cpPlace.z / 100.0);
    vec3 cpDiff = cpLab - cpRef.xyz;
    cpDiff.yz *= ${K(2)};
    float cpTol = ${K(ae)} * exp2(cpPlace.w / ${K(20)});
    float cpW = (1.0 - smoothstep(${K(ie)}, 1.0, length(cpD))) * exp(-dot(cpDiff, cpDiff) / (cpTol * cpTol));
    cpTotal += cpW;
    cpSum += cpW * adjust[i];
    if (float(i) == show) cpShown = cpW;
  }
  float cpNorm = max(cpTotal, 1.0);
  if (show >= 0.0) {
    lin = vec3(cpShown / cpNorm);
  } else if (cpTotal > 0.0) {
    lin = cpAdjust(lin, cpSum / cpNorm);
  }
}`, he = {
	...p([]),
	...g([])
}, Y = (e) => he[s[e]];
function ge() {
	return {
		id: t,
		name: "Control Points",
		phase: "scene-linear",
		priority: 1,
		glsl: me,
		helpers: pe,
		uniforms: [
			{
				key: "count",
				glslType: "float",
				default: 0,
				range: {
					min: 0,
					max: 16
				},
				label: "Points"
			},
			{
				key: "place",
				glslType: "vec4",
				length: 16,
				default: Y("place"),
				label: "Place"
			},
			{
				key: "adjust",
				glslType: "vec4",
				length: 16,
				default: Y("adjust"),
				label: "Adjustments"
			},
			{
				key: "refs",
				glslType: "vec4",
				length: 16,
				default: Y("refs"),
				label: "Colours",
				computed: !0
			},
			{
				key: "show",
				glslType: "float",
				default: -1,
				label: "Show"
			}
		],
		dormantWhen: { count: 0 }
	};
}
//#endregion
//#region src/index.tsx
var X = null, Z = null, Q = [];
function $(e) {
	y(e), x(), X = e, e.registerProcessingStage(ge()), e.registerPanel({
		id: n,
		title: "Control Points",
		component: R,
		defaultDock: {
			module: "develop",
			direction: "right",
			width: 268
		},
		modules: ["develop"],
		onReset: P,
		ownsBag: [`${t}.`]
	}), Z = ue(), T(Z), Z.sync();
	let r = null, i = () => {
		let { selected: t, showing: n } = S().getState(), i = f(e.stores.useDevelopStore.getState().paramBag).length, a = n && t >= 0 && t < i ? t : null;
		a !== r && (r = a, e.develop.setViewValues(a === null ? null : { [s.show]: a }));
	};
	Q = [
		S().subscribe(i),
		e.stores.useDevelopStore.subscribe(i),
		S().subscribe((t, n) => {
			t.panels === 0 && n.panels > 0 && e.develop.setCanvasTool(null);
		}),
		e.stores.useDevelopStore.subscribe((e, t) => {
			e.photoId !== t.photoId && S().getState().select(-1);
		})
	];
}
function _e() {
	let e = X;
	if (e) {
		X = null;
		try {
			for (let e of Q) e();
			Q = [], Z?.stop(), Z = null, T(null), e.develop.setViewValues(null), e.develop.setCanvasTool(null), e.unregisterProcessingStage(t);
		} catch (e) {
			console.warn("[control-points] deactivate failed:", e);
		}
	}
}
//#endregion
export { e as EXT_ID, n as PANEL_ID, $ as activate, _e as deactivate };

//# sourceMappingURL=index.js.map