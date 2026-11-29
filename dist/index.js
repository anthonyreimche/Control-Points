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
		let r = n.slice(4 * t, 4 * t + 4);
		return !r.every(c) || r[3] === 0 ? null : r;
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
function k(e) {
	E().commitEdit(`${C}: ${e}`);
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
	S().getState().select(r === 0 ? -1 : Math.min(e, r - 1)), k("delete point");
}
function P() {
	E().setDynParams({
		...p([]),
		...g([])
	}), S().getState().select(-1), k("reset");
}
//#endregion
//#region src/Points.tsx
var ee = 4.5, te = 9, F = (e) => Math.min(Math.max(e, 0), 1);
function I(e, t, n) {
	let r = Math.max(n, 1);
	return Math.hypot((e.x - t.x) * n / r, (e.y - t.y) / r);
}
function L(e, t) {
	if (e !== "mask.delete") return !1;
	let n = S().getState().selected;
	return n < 0 || n >= D().length ? !1 : (t && N(n), !0);
}
var R = {
	overlay: z,
	zoomable: !0,
	onEscape: () => S().getState().setShowing(!1),
	onAction: (e) => L(e, !0),
	wants: (e) => L(e, !1)
};
function z(e) {
	let t = v.develop.useDevelopOverlay();
	v.stores.useDevelopStore((e) => e.paramBag);
	let n = v.stores.useDevelopStore((e) => e.photoId), r = S()((e) => e.selected), a = _.useRef(null), s = _.useRef(null), [c, l] = _.useState(null), u = () => {
		let e = s.current;
		e && (s.current = null, S().getState().setGesture(!1), e.label && k(e.label));
	};
	_.useEffect(() => u, [n]), _.useEffect(() => () => u(), []);
	let { toScreen: d, toImage: f, imageAspect: p } = t;
	if (!d || !f || !n) return null;
	let m = D(), h = (e) => {
		if (!a.current) return null;
		let t = v.develop.framePoint(a.current, e.clientX, e.clientY);
		return f(t.x, t.y);
	}, g = (e, t) => {
		e.preventDefault(), e.stopPropagation(), e.currentTarget.setPointerCapture(e.pointerId), s.current = {
			...t,
			pointerId: e.pointerId
		}, S().getState().setGesture(!0);
	}, y = (e) => {
		if (e.button !== 0) return;
		let t = h(e);
		if (!t || t.x < 0 || t.x > 1 || t.y < 0 || t.y > 1) return;
		let n = {
			...o,
			u: t.x,
			v: t.y
		};
		M(n) && g(e, {
			kind: "move",
			index: m.length,
			start: t,
			point: n,
			copy: !1,
			label: "add point"
		});
	}, b = (e) => (t) => {
		if (t.button !== 0) return;
		let n = h(t);
		n && (S().getState().select(e), g(t, {
			kind: "move",
			index: e,
			start: n,
			point: m[e],
			copy: t.altKey,
			label: null
		}));
	}, x = (e) => {
		if (e.button !== 0 || !m[r]) return;
		let t = h(e);
		t && g(e, {
			kind: "resize",
			index: r,
			start: t,
			point: m[r],
			copy: !1,
			label: null
		});
	}, C = (e) => {
		let t = s.current;
		if (!t || t.pointerId !== e.pointerId || e.buttons === 0) return;
		let n = h(e);
		if (!n || t.label === null && n.x === t.start.x && n.y === t.start.y) return;
		if (t.kind === "resize") {
			let e = {
				x: t.point.u,
				y: t.point.v
			}, r = (I(n, e, p) - I(t.start, e, p)) * 100, a = Math.round(Math.min(Math.max(t.point.size + r, i.size.min), i.size.max));
			j(t.index, { size: a }), t.label = "resize point";
			return;
		}
		if (t.copy && t.label === null) {
			if (!M({ ...t.point })) return;
			t.index = D().length - 1, t.label = "duplicate point";
		}
		let r = F(t.point.u + n.x - t.start.x), a = F(t.point.v + n.y - t.start.y);
		j(t.index, {
			u: r,
			v: a
		}), t.label ??= "move point";
	}, w = (e) => {
		let t = s.current;
		t && t.pointerId === e.pointerId && (e.currentTarget.hasPointerCapture(e.pointerId) && e.currentTarget.releasePointerCapture(e.pointerId), u());
	}, T = {
		onPointerMove: C,
		onPointerUp: w,
		onPointerCancel: w,
		onLostPointerCapture: w
	}, E = (e) => ({
		onPointerEnter: () => l(e),
		onPointerLeave: () => l((t) => t === e ? null : t)
	}), O = m[r], A = O ? d(O.u, O.v) : null, N = Math.max(p, 1), P = O ? d(O.u + O.size / 100 * N / p, O.v) : null, L = A && P ? Math.hypot(P.x - A.x, P.y - A.y) : 0, R = s.current?.kind === "resize" || c === "ring";
	return /* @__PURE__ */ _.createElement("div", {
		ref: a,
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
		onPointerDown: y,
		...T
	}), /* @__PURE__ */ _.createElement("svg", {
		width: "100%",
		height: "100%",
		style: {
			position: "absolute",
			inset: 0,
			overflow: "visible",
			pointerEvents: "none"
		}
	}, A && /* @__PURE__ */ _.createElement("g", null, /* @__PURE__ */ _.createElement("circle", {
		cx: A.x,
		cy: A.y,
		r: L,
		fill: "none",
		stroke: "rgba(0,0,0,0.7)",
		strokeWidth: R ? 4 : 3
	}), /* @__PURE__ */ _.createElement("circle", {
		cx: A.x,
		cy: A.y,
		r: L,
		fill: "none",
		stroke: "rgba(255,255,255,0.85)",
		strokeWidth: R ? 2 : 1
	}), /* @__PURE__ */ _.createElement("circle", {
		"data-cp-ring": "",
		cx: A.x,
		cy: A.y,
		r: L,
		fill: "none",
		stroke: "transparent",
		strokeWidth: 12,
		pointerEvents: "stroke",
		style: {
			cursor: v.cursors.resolve("crop-resize-ew"),
			touchAction: "none"
		},
		onPointerDown: x,
		...T,
		...E("ring")
	}, /* @__PURE__ */ _.createElement("title", null, "Drag to change how far the point reaches"))), m.map((e, t) => {
		let n = d(e.u, e.v), i = t === r || c === `p${t}`;
		return /* @__PURE__ */ _.createElement("g", { key: t }, /* @__PURE__ */ _.createElement("circle", {
			cx: n.x,
			cy: n.y,
			r: 6,
			fill: "rgba(0,0,0,0.75)"
		}), /* @__PURE__ */ _.createElement("circle", {
			cx: n.x,
			cy: n.y,
			r: ee,
			fill: i ? "#fff" : "rgba(255,255,255,0.6)"
		}), /* @__PURE__ */ _.createElement("circle", {
			"data-cp-point": t,
			cx: n.x,
			cy: n.y,
			r: te,
			fill: "transparent",
			pointerEvents: "all",
			style: {
				cursor: v.cursors.resolve("crop-move"),
				touchAction: "none"
			},
			onPointerDown: b(t),
			...T,
			...E(`p${t}`)
		}, /* @__PURE__ */ _.createElement("title", null, "Drag to move the point, Alt-drag to copy it")));
	})));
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
function re() {
	let { Slider: e } = v.components, { Button: t, Row: n, Stack: s } = v.ui;
	v.stores.useDevelopStore((e) => e.paramBag);
	let c = S()((e) => e.selected), l = S()((e) => e.showing), u = v.develop.useCanvasToolHeld(), d = D(), f = d[c];
	_.useEffect(() => (S().getState().panelShown(!0), () => S().getState().panelShown(!1)), []);
	let p = () => v.develop.setCanvasTool(R);
	return /* @__PURE__ */ _.createElement(s, {
		gap: 6,
		style: { padding: 8 }
	}, d.length > 0 && /* @__PURE__ */ _.createElement(n, {
		gap: 4,
		style: { flexWrap: "wrap" }
	}, d.map((e, n) => /* @__PURE__ */ _.createElement(t, {
		key: n,
		size: "sm",
		active: n === c,
		"aria-label": `Point ${n + 1}`,
		title: "Select this point and show the points on the photo",
		onClick: () => {
			S().getState().select(n), p();
		}
	}, n + 1))), /* @__PURE__ */ _.createElement(n, { gap: 4 }, /* @__PURE__ */ _.createElement(t, {
		size: "sm",
		active: u,
		title: u ? "Stop editing points on the photo (Esc)" : "Click the photo to add a point, up to 16; drag a point to move it, its ring to size it",
		onClick: () => u ? v.develop.setCanvasTool(null) : p()
	}, u ? "Done" : "Add Points"), /* @__PURE__ */ _.createElement(t, {
		size: "sm",
		active: l && f !== void 0,
		disabled: !f,
		title: "Show what the selected point changes, as white over black",
		onClick: () => S().getState().setShowing(!l)
	}, "Show"), /* @__PURE__ */ _.createElement(t, {
		size: "sm",
		disabled: !f,
		title: "Delete the selected point (Delete)",
		onClick: () => N(c)
	}, "Delete")), f && r.map((t) => {
		let n = i[t];
		return /* @__PURE__ */ _.createElement("div", {
			key: t,
			title: ne[t]
		}, /* @__PURE__ */ _.createElement(e, {
			label: a[t],
			value: f ? f[t] : o[t],
			min: n.min,
			max: n.max,
			step: n.step,
			defaultValue: o[t],
			onChange: (e) => j(S().getState().selected, { [t]: Math.min(Math.max(e, n.min), n.max) }),
			onCommit: () => k(a[t].toLowerCase())
		}));
	}));
}
//#endregion
//#region src/model.ts
var ie = [
	.2126,
	.7152,
	.0722
], ae = .4, oe = .04, se = .5, B = .18, V = (e) => Math.sign(e) * Math.abs(e) ** (1 / 3);
function ce(e) {
	let t = V(.4122214708 * e[0] + .5363325363 * e[1] + .0514459929 * e[2]), n = V(.2119034982 * e[0] + .6806995451 * e[1] + .1073969566 * e[2]), r = V(.0883024619 * e[0] + .2817188376 * e[1] + .6299787005 * e[2]);
	return [
		.2104542553 * t + .793617785 * n - .0040720468 * r,
		1.9779984951 * t - 2.428592205 * n + .4505937099 * r,
		.0259040371 * t + .7827717662 * n - .808675766 * r
	];
}
//#endregion
//#region src/refs.ts
var le = 1024, H = 2, U = 1e-9;
function W(e, t, n) {
	let { width: r, height: i, data: a } = e, o = Math.min(r - 1, Math.max(0, Math.floor(t * r))), s = Math.min(i - 1, Math.max(0, Math.floor(n * i))), c = [
		0,
		0,
		0
	], l = 0;
	for (let e = Math.max(0, s - H); e <= Math.min(i - 1, s + H); e++) for (let t = Math.max(0, o - H); t <= Math.min(r - 1, o + H); t++) {
		let n = 4 * (e * r + t);
		c[0] += a[n], c[1] += a[n + 1], c[2] += a[n + 2], l++;
	}
	let [u, d, f] = ce([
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
function ue(e, t, n) {
	return e.flatMap((e, r) => n || t[r]?.[3] !== m(e.u, e.v) ? [r] : []);
}
var de = (e, t) => e !== null && t !== null && e.every((e, n) => Math.abs(e - t[n]) <= U), G = () => v.stores.useDevelopStore.getState();
function fe() {
	let e = null, t = null, n = /* @__PURE__ */ new Map(), r = 0, i = (t, n) => e !== null && e.photoId === t && e.inputKey === n && e.frame.finalSource !== !1;
	async function a(n, r) {
		if (i(n, r)) return e;
		if (t?.photoId === n && t.key === r) return t.promise;
		let a = (async () => {
			let t = await v.develop.captureFloatFrame(G().params, {
				point: "mask",
				maxEdge: le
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
		let s = G().paramBag, c = f(s), l = h(s, c.length), u = ue(c, l, n.get(t) !== o.inputKey);
		n.set(t, o.inputKey);
		let d = [...l];
		for (let e of u) d[e] = W(o.frame, c[e].u, c[e].v);
		d.every((e, t) => e === l[t] || de(e, l[t])) || (G().setDynParams(g(d)), S().getState().gesture || G().commitEdit("Control Points: colours"));
	}
	let s = v.stores.useDevelopStore.subscribe((n, i) => {
		if (n.photoId !== i.photoId) {
			e = null, t = null, r++, o();
			return;
		}
		let a = n.history !== i.history || n.historyIndex !== i.historyIndex, s = n.sourceSize !== i.sourceSize && e?.frame.finalSource === !1;
		(a || s) && o();
	});
	return {
		sync: o,
		sampleNow: (t, n) => e && e.photoId === G().photoId ? W(e.frame, t, n) : null,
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
].map((n) => K(e[n * 3 + t]))).join(", ")})`, pe = [
	.4122214708,
	.5363325363,
	.0514459929,
	.2119034982,
	.6806995451,
	.1073969566,
	.0883024619,
	.2817188376,
	.6299787005
], me = [
	.2104542553,
	.793617785,
	-.0040720468,
	1.9779984951,
	-2.428592205,
	.4505937099,
	.0259040371,
	.7827717662,
	-.808675766
], J = `vec3(${ie.map(K).join(", ")})`, he = `
vec3 cpOklab(vec3 c) {
  mat3 toLms = ${q(pe)};
  mat3 toLab = ${q(me)};
  vec3 lms = toLms * c;
  lms = sign(lms) * pow(abs(lms), vec3(${K(1 / 3)}));
  return toLab * lms;
}
vec3 cpAdjust(vec3 c, vec4 cpAmt) {
  if (cpAmt.w != 0.0) {
    float t = cpAmt.w / 100.0 * ${K(se)};
    float y0 = dot(c, ${J});
    c *= vec3(exp2(t), 1.0, exp2(-t));
    float y1 = dot(c, ${J});
    if (y1 != 0.0) c *= y0 / y1;
  }
  if (cpAmt.y != 0.0) {
    float y = dot(c, ${J});
    if (y > 0.0) c *= ${K(B)} * pow(y / ${K(B)}, exp2(cpAmt.y / 200.0)) / y;
  }
  if (cpAmt.z != 0.0) {
    float y = dot(c, ${J});
    c = y + (c - y) * (1.0 + cpAmt.z / 100.0);
  }
  if (cpAmt.x != 0.0) c *= exp2(cpAmt.x / 100.0 * ${K(2)});
  return c;
}
`, ge = `if (count > 0.0) {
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
    float cpTol = ${K(oe)} * exp2(cpPlace.w / ${K(20)});
    float cpW = (1.0 - smoothstep(${K(ae)}, 1.0, length(cpD))) * exp(-dot(cpDiff, cpDiff) / (cpTol * cpTol));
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
}`, Y = {
	...p([]),
	...g([])
}, X = (e) => Y[s[e]];
function _e() {
	return {
		id: t,
		name: "Control Points",
		phase: "scene-linear",
		priority: 1,
		glsl: ge,
		helpers: he,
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
				default: X("place"),
				label: "Place"
			},
			{
				key: "adjust",
				glslType: "vec4",
				length: 16,
				default: X("adjust"),
				label: "Adjustments"
			},
			{
				key: "refs",
				glslType: "vec4",
				length: 16,
				default: X("refs"),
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
var Z = null, Q = null, $ = [];
function ve(e) {
	y(e), x(), Z = e, e.registerProcessingStage(_e()), e.registerPanel({
		id: n,
		title: "Control Points",
		component: re,
		defaultDock: {
			module: "develop",
			direction: "right",
			width: 268
		},
		modules: ["develop"],
		onReset: P,
		ownsBag: [`${t}.`]
	}), Q = fe(), T(Q), Q.sync();
	let r = null, i = () => {
		let { selected: t, showing: n } = S().getState(), i = f(e.stores.useDevelopStore.getState().paramBag).length, a = n && t >= 0 && t < i ? t : null;
		a !== r && (r = a, e.develop.setViewValues(a === null ? null : { [s.show]: a }));
	};
	$ = [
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
function ye() {
	let e = Z;
	if (e) {
		Z = null;
		try {
			for (let e of $) e();
			$ = [], Q?.stop(), Q = null, T(null), e.develop.setViewValues(null), e.develop.setCanvasTool(null), e.unregisterProcessingStage(t);
		} catch (e) {
			console.warn("[control-points] deactivate failed:", e);
		}
	}
}
//#endregion
export { e as EXT_ID, n as PANEL_ID, ve as activate, ye as deactivate };

//# sourceMappingURL=index.js.map