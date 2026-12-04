(function() {
	var N = Uint8Array, q = Uint16Array, _r = Int32Array, dr = new N([
		0,
		0,
		0,
		0,
		0,
		0,
		0,
		0,
		1,
		1,
		1,
		1,
		2,
		2,
		2,
		2,
		3,
		3,
		3,
		3,
		4,
		4,
		4,
		4,
		5,
		5,
		5,
		5,
		0,
		0,
		0,
		0
	]), Ar = new N([
		0,
		0,
		0,
		0,
		1,
		1,
		2,
		2,
		3,
		3,
		4,
		4,
		5,
		5,
		6,
		6,
		7,
		7,
		8,
		8,
		9,
		9,
		10,
		10,
		11,
		11,
		12,
		12,
		13,
		13,
		0,
		0
	]), Cr = new N([
		16,
		17,
		18,
		0,
		8,
		7,
		9,
		6,
		10,
		5,
		11,
		4,
		12,
		3,
		13,
		2,
		14,
		1,
		15
	]), Rr = function(r, e) {
		for (var t = new q(31), n = 0; n < 31; ++n) t[n] = e += 1 << r[n - 1];
		for (var a = new _r(t[30]), n = 1; n < 30; ++n) for (var o = t[n]; o < t[n + 1]; ++o) a[o] = o - t[n] << 5 | n;
		return {
			b: t,
			r: a
		};
	}, Ur = Rr(dr, 2), Lr = Ur.b, Br = Ur.r;
	Lr[28] = 258, Br[258] = 28;
	for (var Dr = Rr(Ar, 0), le = Dr.b, Jr = Dr.r, Or = new q(32768), $ = 0; $ < 32768; ++$) {
		var tr = ($ & 43690) >> 1 | ($ & 21845) << 1;
		tr = (tr & 52428) >> 2 | (tr & 13107) << 2, tr = (tr & 61680) >> 4 | (tr & 3855) << 4, Or[$] = ((tr & 65280) >> 8 | (tr & 255) << 8) >> 1;
	}
	for (var Q = (function(r, e, t) {
		for (var n = r.length, a = 0, o = new q(e); a < n; ++a) r[a] && ++o[r[a] - 1];
		var v = new q(e);
		for (a = 1; a < e; ++a) v[a] = v[a - 1] + o[a - 1] << 1;
		var h;
		if (t) {
			h = new q(1 << e);
			var p = 15 - e;
			for (a = 0; a < n; ++a) if (r[a]) for (var g = a << 4 | r[a], i = e - r[a], c = v[r[a] - 1]++ << i, w = c | (1 << i) - 1; c <= w; ++c) h[Or[c] >> p] = g;
		} else for (h = new q(n), a = 0; a < n; ++a) r[a] && (h[a] = Or[v[r[a] - 1]++] >> 15 - r[a]);
		return h;
	}), nr = new N(288), $ = 0; $ < 144; ++$) nr[$] = 8;
	for (var $ = 144; $ < 256; ++$) nr[$] = 9;
	for (var $ = 256; $ < 280; ++$) nr[$] = 7;
	for (var $ = 280; $ < 288; ++$) nr[$] = 8;
	for (var lr = new N(32), $ = 0; $ < 32; ++$) lr[$] = 5;
	var he = Q(nr, 9, 0), ce = Q(nr, 9, 1), ue = Q(lr, 5, 0), ve = Q(lr, 5, 1), Ir = function(r) {
		for (var e = r[0], t = 1; t < r.length; ++t) r[t] > e && (e = r[t]);
		return e;
	}, Y = function(r, e, t) {
		var n = e / 8 | 0;
		return (r[n] | r[n + 1] << 8) >> (e & 7) & t;
	}, Pr = function(r, e) {
		var t = e / 8 | 0;
		return (r[t] | r[t + 1] << 8 | r[t + 2] << 16) >> (e & 7);
	}, br = function(r) {
		return (r + 7) / 8 | 0;
	}, hr = function(r, e, t) {
		return (e == null || e < 0) && (e = 0), (t == null || t > r.length) && (t = r.length), new N(r.subarray(e, t));
	}, ge = [
		"unexpected EOF",
		"invalid block type",
		"invalid length/literal",
		"invalid distance",
		"stream finished",
		"no stream handler",
		,
		"no callback",
		"invalid UTF-8 data",
		"extra field too long",
		"date not in range 1980-2099",
		"filename too long",
		"stream finishing",
		"invalid zip data"
	], H = function(r, e, t) {
		var n = new Error(e || ge[r]);
		if (n.code = r, Error.captureStackTrace && Error.captureStackTrace(n, H), !t) throw n;
		return n;
	}, ye = function(r, e, t, n) {
		var a = r.length, o = n ? n.length : 0;
		if (!a || e.f && !e.l) return t || new N(0);
		var v = !t, h = v || e.i != 2, p = e.i;
		v && (t = new N(a * 3));
		var g = function(wr) {
			var or = t.length;
			if (wr > or) {
				var fr = new N(Math.max(or * 2, wr));
				fr.set(t), t = fr;
			}
		}, i = e.f || 0, c = e.p || 0, w = e.b || 0, B = e.l, I = e.d, S = e.m, M = e.n, T = a * 8;
		do {
			if (!B) {
				i = Y(r, c, 1);
				var L = Y(r, c + 1, 3);
				if (c += 3, L) if (L == 1) B = ce, I = ve, S = 9, M = 5;
				else if (L == 2) {
					var j = Y(r, c, 31) + 257, P = Y(r, c + 10, 15) + 4, s = j + Y(r, c + 5, 31) + 1;
					c += 14;
					for (var f = new N(s), m = new N(19), u = 0; u < P; ++u) m[Cr[u]] = Y(r, c + u * 3, 7);
					c += P * 3;
					for (var d = Ir(m), y = (1 << d) - 1, z = Q(m, d, 1), u = 0; u < s;) {
						var l = z[Y(r, c, y)];
						c += l & 15;
						var x = l >> 4;
						if (x < 16) f[u++] = x;
						else {
							var A = 0, _ = 0;
							for (x == 16 ? (_ = 3 + Y(r, c, 3), c += 2, A = f[u - 1]) : x == 17 ? (_ = 3 + Y(r, c, 7), c += 3) : x == 18 && (_ = 11 + Y(r, c, 127), c += 7); _--;) f[u++] = A;
						}
					}
					var k = f.subarray(0, j), b = f.subarray(j);
					S = Ir(k), M = Ir(b), B = Q(k, S, 1), I = Q(b, M, 1);
				} else H(1);
				else {
					var x = br(c) + 4, F = r[x - 4] | r[x - 3] << 8, O = x + F;
					if (O > a) {
						p && H(0);
						break;
					}
					h && g(w + F), t.set(r.subarray(x, O), w), e.b = w += F, e.p = c = O * 8, e.f = i;
					continue;
				}
				if (c > T) {
					p && H(0);
					break;
				}
			}
			h && g(w + 131072);
			for (var V = (1 << S) - 1, C = (1 << M) - 1, D = c;; D = c) {
				var A = B[Pr(r, c) & V], R = A >> 4;
				if (c += A & 15, c > T) {
					p && H(0);
					break;
				}
				if (A || H(2), R < 256) t[w++] = R;
				else if (R == 256) {
					D = c, B = null;
					break;
				} else {
					var U = R - 254;
					if (R > 264) {
						var u = R - 257, E = dr[u];
						U = Y(r, c, (1 << E) - 1) + Lr[u], c += E;
					}
					var K = I[Pr(r, c) & C], X = K >> 4;
					K || H(3), c += K & 15;
					var b = le[X];
					if (X > 3) {
						var E = Ar[X];
						b += Pr(r, c) & (1 << E) - 1, c += E;
					}
					if (c > T) {
						p && H(0);
						break;
					}
					h && g(w + 131072);
					var sr = w + U;
					if (w < b) {
						var mr = o - b, zr = Math.min(b, sr);
						for (mr + w < 0 && H(3); w < zr; ++w) t[w] = n[mr + w];
					}
					for (; w < sr; ++w) t[w] = t[w - b];
				}
			}
			e.l = B, e.p = D, e.b = w, e.f = i, B && (i = 1, e.m = S, e.d = I, e.n = M);
		} while (!i);
		return w != t.length && v ? hr(t, 0, w) : t.subarray(0, w);
	}, er = function(r, e, t) {
		t <<= e & 7;
		var n = e / 8 | 0;
		r[n] |= t, r[n + 1] |= t >> 8;
	}, cr = function(r, e, t) {
		t <<= e & 7;
		var n = e / 8 | 0;
		r[n] |= t, r[n + 1] |= t >> 8, r[n + 2] |= t >> 16;
	}, kr = function(r, e) {
		for (var t = [], n = 0; n < r.length; ++n) r[n] && t.push({
			s: n,
			f: r[n]
		});
		var a = t.length, o = t.slice();
		if (!a) return {
			t: Kr,
			l: 0
		};
		if (a == 1) {
			var v = new N(t[0].s + 1);
			return v[t[0].s] = 1, {
				t: v,
				l: 1
			};
		}
		t.sort(function(O, j) {
			return O.f - j.f;
		}), t.push({
			s: -1,
			f: 25001
		});
		var h = t[0], p = t[1], g = 0, i = 1, c = 2;
		for (t[0] = {
			s: -1,
			f: h.f + p.f,
			l: h,
			r: p
		}; i != a - 1;) h = t[t[g].f < t[c].f ? g++ : c++], p = t[g != i && t[g].f < t[c].f ? g++ : c++], t[i++] = {
			s: -1,
			f: h.f + p.f,
			l: h,
			r: p
		};
		for (var w = o[0].s, n = 1; n < a; ++n) o[n].s > w && (w = o[n].s);
		var B = new q(w + 1), I = Er(t[i - 1], B, 0);
		if (I > e) {
			var n = 0, S = 0, M = I - e, T = 1 << M;
			for (o.sort(function(j, P) {
				return B[P.s] - B[j.s] || j.f - P.f;
			}); n < a; ++n) {
				var L = o[n].s;
				if (B[L] > e) S += T - (1 << I - B[L]), B[L] = e;
				else break;
			}
			for (S >>= M; S > 0;) {
				var x = o[n].s;
				B[x] < e ? S -= 1 << e - B[x]++ - 1 : ++n;
			}
			for (; n >= 0 && S; --n) {
				var F = o[n].s;
				B[F] == e && (--B[F], ++S);
			}
			I = e;
		}
		return {
			t: new N(B),
			l: I
		};
	}, Er = function(r, e, t) {
		return r.s == -1 ? Math.max(Er(r.l, e, t + 1), Er(r.r, e, t + 1)) : e[r.s] = t;
	}, Wr = function(r) {
		for (var e = r.length; e && !r[--e];);
		for (var t = new q(++e), n = 0, a = r[0], o = 1, v = function(p) {
			t[n++] = p;
		}, h = 1; h <= e; ++h) if (r[h] == a && h != e) ++o;
		else {
			if (!a && o > 2) {
				for (; o > 138; o -= 138) v(32754);
				o > 2 && (v(o > 10 ? o - 11 << 5 | 28690 : o - 3 << 5 | 12305), o = 0);
			} else if (o > 3) {
				for (v(a), --o; o > 6; o -= 6) v(8304);
				o > 2 && (v(o - 3 << 5 | 8208), o = 0);
			}
			for (; o--;) v(a);
			o = 1, a = r[h];
		}
		return {
			c: t.subarray(0, n),
			n: e
		};
	}, ur = function(r, e) {
		for (var t = 0, n = 0; n < e.length; ++n) t += r[n] * e[n];
		return t;
	}, Hr = function(r, e, t) {
		var n = t.length, a = br(e + 2);
		r[a] = n & 255, r[a + 1] = n >> 8, r[a + 2] = r[a] ^ 255, r[a + 3] = r[a + 1] ^ 255;
		for (var o = 0; o < n; ++o) r[a + o + 4] = t[o];
		return (a + 4 + n) * 8;
	}, Vr = function(r, e, t, n, a, o, v, h, p, g, i) {
		er(e, i++, t), ++a[256];
		for (var c = kr(a, 15), w = c.t, B = c.l, I = kr(o, 15), S = I.t, M = I.l, T = Wr(w), L = T.c, x = T.n, F = Wr(S), O = F.c, j = F.n, P = new q(19), s = 0; s < L.length; ++s) ++P[L[s] & 31];
		for (var s = 0; s < O.length; ++s) ++P[O[s] & 31];
		for (var f = kr(P, 7), m = f.t, u = f.l, d = 19; d > 4 && !m[Cr[d - 1]]; --d);
		var y = g + 5 << 3, z = ur(a, nr) + ur(o, lr) + v, l = ur(a, w) + ur(o, S) + v + 14 + 3 * d + ur(P, m) + 2 * P[16] + 3 * P[17] + 7 * P[18];
		if (p >= 0 && y <= z && y <= l) return Hr(e, i, r.subarray(p, p + g));
		var A, _, k, b;
		if (er(e, i, 1 + (l < z)), i += 2, l < z) {
			A = Q(w, B, 0), _ = w, k = Q(S, M, 0), b = S;
			var V = Q(m, u, 0);
			er(e, i, x - 257), er(e, i + 5, j - 1), er(e, i + 10, d - 4), i += 14;
			for (var s = 0; s < d; ++s) er(e, i + 3 * s, m[Cr[s]]);
			i += 3 * d;
			for (var C = [L, O], D = 0; D < 2; ++D) for (var R = C[D], s = 0; s < R.length; ++s) {
				var U = R[s] & 31;
				er(e, i, V[U]), i += m[U], U > 15 && (er(e, i, R[s] >> 5 & 127), i += R[s] >> 12);
			}
		} else A = he, _ = nr, k = ue, b = lr;
		for (var s = 0; s < h; ++s) {
			var E = n[s];
			if (E > 255) {
				var U = E >> 18 & 31;
				cr(e, i, A[U + 257]), i += _[U + 257], U > 7 && (er(e, i, E >> 23 & 31), i += dr[U]);
				var K = E & 31;
				cr(e, i, k[K]), i += b[K], K > 3 && (cr(e, i, E >> 5 & 8191), i += Ar[K]);
			} else cr(e, i, A[E]), i += _[E];
		}
		return cr(e, i, A[256]), i + _[256];
	}, pe = new _r([
		65540,
		131080,
		131088,
		131104,
		262176,
		1048704,
		1048832,
		2114560,
		2117632
	]), Kr = new N(0), me = function(r, e, t, n, a, o) {
		var v = o.z || r.length, h = new N(n + v + 5 * (1 + Math.ceil(v / 7e3)) + a), p = h.subarray(n, h.length - a), g = o.l, i = (o.r || 0) & 7;
		if (e) {
			i && (p[0] = o.r >> 3);
			for (var c = pe[e - 1], w = c >> 13, B = c & 8191, I = (1 << t) - 1, S = o.p || new q(32768), M = o.h || new q(I + 1), T = Math.ceil(t / 3), L = 2 * T, x = function(fr) {
				return (r[fr] ^ r[fr + 1] << T ^ r[fr + 2] << L) & I;
			}, F = new _r(25e3), O = new q(288), j = new q(32), P = 0, s = 0, f = o.i || 0, m = 0, u = o.w || 0, d = 0; f + 2 < v; ++f) {
				var y = x(f), z = f & 32767, l = M[y];
				if (S[z] = l, M[y] = z, u <= f) {
					var A = v - f;
					if ((P > 7e3 || m > 24576) && (A > 423 || !g)) {
						i = Vr(r, p, 0, F, O, j, s, m, d, f - d, i), m = P = s = 0, d = f;
						for (var _ = 0; _ < 286; ++_) O[_] = 0;
						for (var _ = 0; _ < 30; ++_) j[_] = 0;
					}
					var k = 2, b = 0, V = B, C = z - l & 32767;
					if (A > 2 && y == x(f - C)) for (var D = Math.min(w, A) - 1, R = Math.min(32767, f), U = Math.min(258, A); C <= R && --V && z != l;) {
						if (r[f + k] == r[f + k - C]) {
							for (var E = 0; E < U && r[f + E] == r[f + E - C]; ++E);
							if (E > k) {
								if (k = E, b = C, E > D) break;
								for (var K = Math.min(C, E - 2), X = 0, _ = 0; _ < K; ++_) {
									var sr = f - C + _ & 32767, mr = sr - S[sr] & 32767;
									mr > X && (X = mr, l = sr);
								}
							}
						}
						z = l, l = S[z], C += z - l & 32767;
					}
					if (b) {
						F[m++] = 268435456 | Br[k] << 18 | Jr[b];
						var zr = Br[k] & 31, wr = Jr[b] & 31;
						s += dr[zr] + Ar[wr], ++O[257 + zr], ++j[wr], u = f + k, ++P;
					} else F[m++] = r[f], ++O[r[f]];
				}
			}
			for (f = Math.max(f, u); f < v; ++f) F[m++] = r[f], ++O[r[f]];
			i = Vr(r, p, g, F, O, j, s, m, d, f - d, i), g || (o.r = i & 7 | p[i / 8 | 0] << 3, i -= 7, o.h = M, o.p = S, o.i = f, o.w = u);
		} else {
			for (var f = o.w || 0; f < v + g; f += 65535) {
				var or = f + 65535;
				or >= v && (p[i / 8 | 0] = g, or = v), i = Hr(p, i + 1, r.subarray(f, or));
			}
			o.i = v;
		}
		return hr(h, 0, n + br(i) + a);
	}, we = (function() {
		for (var r = /* @__PURE__ */ new Int32Array(256), e = 0; e < 256; ++e) {
			for (var t = e, n = 9; --n;) t = (t & 1 && -306674912) ^ t >>> 1;
			r[e] = t;
		}
		return r;
	})(), de = function() {
		var r = -1;
		return {
			p: function(e) {
				for (var t = r, n = 0; n < e.length; ++n) t = we[t & 255 ^ e[n]] ^ t >>> 8;
				r = t;
			},
			d: function() {
				return ~r;
			}
		};
	}, Ae = function(r, e, t, n, a) {
		if (!a && (a = { l: 1 }, e.dictionary)) {
			var o = e.dictionary.subarray(-32768), v = new N(o.length + r.length);
			v.set(o), v.set(r, o.length), r = v, a.w = o.length;
		}
		return me(r, e.level == null ? 6 : e.level, e.mem == null ? a.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(r.length))) * 1.5) : 20 : 12 + e.mem, t, n, a);
	}, qr = function(r, e) {
		var t = {};
		for (var n in r) t[n] = r[n];
		for (var n in e) t[n] = e[n];
		return t;
	}, Z = function(r, e) {
		return r[e] | r[e + 1] << 8;
	}, G = function(r, e) {
		return (r[e] | r[e + 1] << 8 | r[e + 2] << 16 | r[e + 3] << 24) >>> 0;
	}, $r = function(r, e) {
		return G(r, e) + G(r, e + 4) * 4294967296;
	}, J = function(r, e, t) {
		for (; t; ++e) r[e] = t, t >>>= 8;
	};
	function Se(r, e) {
		return Ae(r, e || {}, 0, 0);
	}
	function ze(r, e) {
		return ye(r, { i: 2 }, e && e.out, e && e.dictionary);
	}
	var Yr = function(r, e, t, n) {
		for (var a in r) {
			var o = r[a], v = e + a, h = n;
			Array.isArray(o) && (h = qr(n, o[1]), o = o[0]), o instanceof N ? t[v] = [o, h] : (t[v += "/"] = [new N(0), h], Yr(o, v, t, n));
		}
	}, Gr = typeof TextEncoder < "u" && new TextEncoder(), Mr = typeof TextDecoder < "u" && new TextDecoder();
	try {
		Mr.decode(Kr, { stream: !0 });
	} catch {}
	var Ce = function(r) {
		for (var e = "", t = 0;;) {
			var n = r[t++], a = (n > 127) + (n > 223) + (n > 239);
			if (t + a > r.length) return {
				s: e,
				r: hr(r, t - 1)
			};
			a ? a == 3 ? (n = ((n & 15) << 18 | (r[t++] & 63) << 12 | (r[t++] & 63) << 6 | r[t++] & 63) - 65536, e += String.fromCharCode(55296 | n >> 10, 56320 | n & 1023)) : a & 1 ? e += String.fromCharCode((n & 31) << 6 | r[t++] & 63) : e += String.fromCharCode((n & 15) << 12 | (r[t++] & 63) << 6 | r[t++] & 63) : e += String.fromCharCode(n);
		}
	};
	function Sr(r, e) {
		if (e) {
			for (var t = new N(r.length), n = 0; n < r.length; ++n) t[n] = r.charCodeAt(n);
			return t;
		}
		if (Gr) return Gr.encode(r);
		for (var a = r.length, o = new N(r.length + (r.length >> 1)), v = 0, h = function(i) {
			o[v++] = i;
		}, n = 0; n < a; ++n) {
			if (v + 5 > o.length) {
				var p = new N(v + 8 + (a - n << 1));
				p.set(o), o = p;
			}
			var g = r.charCodeAt(n);
			g < 128 || e ? h(g) : g < 2048 ? (h(192 | g >> 6), h(128 | g & 63)) : g > 55295 && g < 57344 ? (g = 65536 + (g & 1047552) | r.charCodeAt(++n) & 1023, h(240 | g >> 18), h(128 | g >> 12 & 63), h(128 | g >> 6 & 63), h(128 | g & 63)) : (h(224 | g >> 12), h(128 | g >> 6 & 63), h(128 | g & 63));
		}
		return hr(o, 0, v);
	}
	function Xr(r, e) {
		if (e) {
			for (var t = "", n = 0; n < r.length; n += 16384) t += String.fromCharCode.apply(null, r.subarray(n, n + 16384));
			return t;
		} else {
			if (Mr) return Mr.decode(r);
			var a = Ce(r), o = a.s, t = a.r;
			return t.length && H(8), o;
		}
	}
	var Be = function(r, e) {
		return e + 30 + Z(r, e + 26) + Z(r, e + 28);
	}, Oe = function(r, e, t) {
		var n = Z(r, e + 28), a = Xr(r.subarray(e + 46, e + 46 + n), !(Z(r, e + 8) & 2048)), o = e + 46 + n, v = G(r, e + 20), h = t && v == 4294967295 ? Ie(r, o) : [
			v,
			G(r, e + 24),
			G(r, e + 42)
		], p = h[0], g = h[1], i = h[2];
		return [
			Z(r, e + 10),
			p,
			g,
			a,
			o + Z(r, e + 30) + Z(r, e + 32),
			i
		];
	}, Ie = function(r, e) {
		for (; Z(r, e) != 1; e += 4 + Z(r, e + 2));
		return [
			$r(r, e + 12),
			$r(r, e + 4),
			$r(r, e + 20)
		];
	}, xr = function(r) {
		var e = 0;
		if (r) for (var t in r) {
			var n = r[t].length;
			n > 65535 && H(9), e += n + 4;
		}
		return e;
	}, Qr = function(r, e, t, n, a, o, v, h) {
		var p = n.length, g = t.extra, i = h && h.length, c = xr(g);
		J(r, e, v != null ? 33639248 : 67324752), e += 4, v != null && (r[e++] = 20, r[e++] = t.os), r[e] = 20, e += 2, r[e++] = t.flag << 1 | (o < 0 && 8), r[e++] = a && 8, r[e++] = t.compression & 255, r[e++] = t.compression >> 8;
		var w = new Date(t.mtime == null ? Date.now() : t.mtime), B = w.getFullYear() - 1980;
		if ((B < 0 || B > 119) && H(10), J(r, e, B << 25 | w.getMonth() + 1 << 21 | w.getDate() << 16 | w.getHours() << 11 | w.getMinutes() << 5 | w.getSeconds() >> 1), e += 4, o != -1 && (J(r, e, t.crc), J(r, e + 4, o < 0 ? -o - 2 : o), J(r, e + 8, t.size)), J(r, e + 12, p), J(r, e + 14, c), e += 16, v != null && (J(r, e, i), J(r, e + 6, t.attrs), J(r, e + 10, v), e += 14), r.set(n, e), e += p, c) for (var I in g) {
			var S = g[I], M = S.length;
			J(r, e, +I), J(r, e + 2, M), r.set(S, e + 4), e += 4 + M;
		}
		return i && (r.set(h, e), e += i), e;
	}, Pe = function(r, e, t, n, a) {
		J(r, e, 101010256), J(r, e + 8, t), J(r, e + 10, t), J(r, e + 12, n), J(r, e + 16, a);
	};
	function be(r, e) {
		e || (e = {});
		var t = {}, n = [];
		Yr(r, "", t, e);
		var a = 0, o = 0;
		for (var v in t) {
			var h = t[v], p = h[0], g = h[1], i = g.level == 0 ? 0 : 8, c = Sr(v), w = c.length, B = g.comment, I = B && Sr(B), S = I && I.length, M = xr(g.extra);
			w > 65535 && H(11);
			var T = i ? Se(p, g) : p, L = T.length, x = de();
			x.p(p), n.push(qr(g, {
				size: p.length,
				crc: x.d(),
				c: T,
				f: c,
				m: I,
				u: w != v.length || I && B.length != S,
				o: a,
				compression: i
			})), a += 30 + w + M + L, o += 76 + 2 * (w + M) + (S || 0) + L;
		}
		for (var F = new N(o + 22), O = a, j = o - a, P = 0; P < n.length; ++P) {
			var c = n[P];
			Qr(F, c.o, c, c.f, c.u, c.c.length);
			var s = 30 + c.f.length + xr(c.extra);
			F.set(c.c, c.o + s), Qr(F, a, c, c.f, c.u, c.c.length, c.o, c.m), a += 16 + s + (c.m ? c.m.length : 0);
		}
		return Pe(F, a, n.length, j, O), F;
	}
	function ke(r, e) {
		for (var t = {}, n = r.length - 22; G(r, n) != 101010256; --n) (!n || r.length - n > 65558) && H(13);
		var a = Z(r, n + 8);
		if (!a) return {};
		var o = G(r, n + 16), v = o == 4294967295 || a == 65535;
		if (v) {
			var h = G(r, n - 12);
			v = G(r, h) == 101075792, v && (a = G(r, h + 32), o = G(r, h + 48));
		}
		for (var p = e && e.filter, g = 0; g < a; ++g) {
			var i = Oe(r, o, v), c = i[0], w = i[1], B = i[2], I = i[3], S = i[4], M = i[5], T = Be(r, M);
			o = S, (!p || p({
				name: I,
				size: w,
				originalSize: B,
				compression: c
			})) && (c ? c == 8 ? t[I] = ze(r.subarray(T, T + w), { out: new N(B) }) : H(14, "unknown compression type " + c) : t[I] = hr(r, T, T + w));
		}
		return t;
	}
	var Ee = Object.create, Zr = Object.defineProperty, $e = Object.getOwnPropertyDescriptor, Me = Object.getOwnPropertyNames, xe = Object.getPrototypeOf, Fe = Object.prototype.hasOwnProperty, Fr = (r, e) => () => {
		try {
			return e || r((e = { exports: {} }).exports, e), e.exports;
		} catch (t) {
			throw e = 0, t;
		}
	}, Ne = (r, e, t, n) => {
		if (e && typeof e == "object" || typeof e == "function") for (let a of Me(e)) !Fe.call(r, a) && a !== t && Zr(r, a, {
			get: () => e[a],
			enumerable: !(n = $e(e, a)) || n.enumerable
		});
		return r;
	}, Te = (r, e, t) => (t = r != null ? Ee(xe(r)) : {}, Ne(e || !r || !r.__esModule ? Zr(t, "default", {
		value: r,
		enumerable: !0
	}) : t, r)), je = Fr(() => {}), Re = Fr(() => {}), Nr = Te(Fr((r, e) => {
		(function() {
			"use strict";
			var t = "input is invalid type", n = typeof window == "object", a = n ? window : {};
			a.JS_SHA256_NO_WINDOW && (n = !1);
			var o = !n && typeof self == "object", v = !a.JS_SHA256_NO_NODE_JS && !1;
			v ? a = globalThis : o && (a = self);
			var h = !a.JS_SHA256_NO_COMMON_JS && typeof e == "object" && e.exports, p = typeof define == "function" && define.amd, g = !a.JS_SHA256_NO_ARRAY_BUFFER && typeof ArrayBuffer < "u", i = "0123456789abcdef".split(""), c = [
				-2147483648,
				8388608,
				32768,
				128
			], w = [
				24,
				16,
				8,
				0
			], B = [
				1116352408,
				1899447441,
				3049323471,
				3921009573,
				961987163,
				1508970993,
				2453635748,
				2870763221,
				3624381080,
				310598401,
				607225278,
				1426881987,
				1925078388,
				2162078206,
				2614888103,
				3248222580,
				3835390401,
				4022224774,
				264347078,
				604807628,
				770255983,
				1249150122,
				1555081692,
				1996064986,
				2554220882,
				2821834349,
				2952996808,
				3210313671,
				3336571891,
				3584528711,
				113926993,
				338241895,
				666307205,
				773529912,
				1294757372,
				1396182291,
				1695183700,
				1986661051,
				2177026350,
				2456956037,
				2730485921,
				2820302411,
				3259730800,
				3345764771,
				3516065817,
				3600352804,
				4094571909,
				275423344,
				430227734,
				506948616,
				659060556,
				883997877,
				958139571,
				1322822218,
				1537002063,
				1747873779,
				1955562222,
				2024104815,
				2227730452,
				2361852424,
				2428436474,
				2756734187,
				3204031479,
				3329325298
			], I = [
				"hex",
				"array",
				"digest",
				"arrayBuffer"
			], S = [];
			(a.JS_SHA256_NO_NODE_JS || !Array.isArray) && (Array.isArray = function(s) {
				return Object.prototype.toString.call(s) === "[object Array]";
			}), g && (a.JS_SHA256_NO_ARRAY_BUFFER_IS_VIEW || !ArrayBuffer.isView) && (ArrayBuffer.isView = function(s) {
				return typeof s == "object" && s.buffer && s.buffer.constructor === ArrayBuffer;
			});
			var M = function(s, f) {
				return function(m) {
					return new O(f, !0).update(m)[s]();
				};
			}, T = function(s) {
				var f = M("hex", s);
				v && (f = L(f, s)), f.create = function() {
					return new O(s);
				}, f.update = function(d) {
					return f.create().update(d);
				};
				for (var m = 0; m < I.length; ++m) {
					var u = I[m];
					f[u] = M(u, s);
				}
				return f;
			}, L = function(s, f) {
				var m = je(), u = Re().Buffer, d = f ? "sha224" : "sha256", y;
				u.from && !a.JS_SHA256_NO_BUFFER_FROM ? y = u.from : y = function(l) {
					return new u(l);
				};
				var z = function(l) {
					if (typeof l == "string") return m.createHash(d).update(l, "utf8").digest("hex");
					if (l == null) throw new Error(t);
					return l.constructor === ArrayBuffer && (l = new Uint8Array(l)), Array.isArray(l) || ArrayBuffer.isView(l) || l.constructor === u ? m.createHash(d).update(y(l)).digest("hex") : s(l);
				};
				return z;
			}, x = function(s, f) {
				return function(m, u) {
					return new j(m, f, !0).update(u)[s]();
				};
			}, F = function(s) {
				var f = x("hex", s);
				f.create = function(d) {
					return new j(d, s);
				}, f.update = function(d, y) {
					return f.create(d).update(y);
				};
				for (var m = 0; m < I.length; ++m) {
					var u = I[m];
					f[u] = x(u, s);
				}
				return f;
			};
			function O(s, f) {
				f ? (S[0] = S[16] = S[1] = S[2] = S[3] = S[4] = S[5] = S[6] = S[7] = S[8] = S[9] = S[10] = S[11] = S[12] = S[13] = S[14] = S[15] = 0, this.blocks = S) : this.blocks = [
					0,
					0,
					0,
					0,
					0,
					0,
					0,
					0,
					0,
					0,
					0,
					0,
					0,
					0,
					0,
					0,
					0
				], s ? (this.h0 = 3238371032, this.h1 = 914150663, this.h2 = 812702999, this.h3 = 4144912697, this.h4 = 4290775857, this.h5 = 1750603025, this.h6 = 1694076839, this.h7 = 3204075428) : (this.h0 = 1779033703, this.h1 = 3144134277, this.h2 = 1013904242, this.h3 = 2773480762, this.h4 = 1359893119, this.h5 = 2600822924, this.h6 = 528734635, this.h7 = 1541459225), this.block = this.start = this.bytes = this.hBytes = 0, this.finalized = this.hashed = !1, this.first = !0, this.is224 = s;
			}
			O.prototype.update = function(s) {
				if (!this.finalized) {
					var f, m = typeof s;
					if (m !== "string") {
						if (m === "object") {
							if (s === null) throw new Error(t);
							if (g && s.constructor === ArrayBuffer) s = new Uint8Array(s);
							else if (!Array.isArray(s) && (!g || !ArrayBuffer.isView(s))) throw new Error(t);
						} else throw new Error(t);
						f = !0;
					}
					for (var u, d = 0, y, z = s.length, l = this.blocks; d < z;) {
						if (this.hashed && (this.hashed = !1, l[0] = this.block, this.block = l[16] = l[1] = l[2] = l[3] = l[4] = l[5] = l[6] = l[7] = l[8] = l[9] = l[10] = l[11] = l[12] = l[13] = l[14] = l[15] = 0), f) for (y = this.start; d < z && y < 64; ++d) l[y >>> 2] |= s[d] << w[y++ & 3];
						else for (y = this.start; d < z && y < 64; ++d) u = s.charCodeAt(d), u < 128 ? l[y >>> 2] |= u << w[y++ & 3] : u < 2048 ? (l[y >>> 2] |= (192 | u >>> 6) << w[y++ & 3], l[y >>> 2] |= (128 | u & 63) << w[y++ & 3]) : u < 55296 || u >= 57344 ? (l[y >>> 2] |= (224 | u >>> 12) << w[y++ & 3], l[y >>> 2] |= (128 | u >>> 6 & 63) << w[y++ & 3], l[y >>> 2] |= (128 | u & 63) << w[y++ & 3]) : (u = 65536 + ((u & 1023) << 10 | s.charCodeAt(++d) & 1023), l[y >>> 2] |= (240 | u >>> 18) << w[y++ & 3], l[y >>> 2] |= (128 | u >>> 12 & 63) << w[y++ & 3], l[y >>> 2] |= (128 | u >>> 6 & 63) << w[y++ & 3], l[y >>> 2] |= (128 | u & 63) << w[y++ & 3]);
						this.lastByteIndex = y, this.bytes += y - this.start, y >= 64 ? (this.block = l[16], this.start = y - 64, this.hash(), this.hashed = !0) : this.start = y;
					}
					return this.bytes > 4294967295 && (this.hBytes += this.bytes / 4294967296 << 0, this.bytes = this.bytes % 4294967296), this;
				}
			}, O.prototype.finalize = function() {
				if (!this.finalized) {
					this.finalized = !0;
					var s = this.blocks, f = this.lastByteIndex;
					s[16] = this.block, s[f >>> 2] |= c[f & 3], this.block = s[16], f >= 56 && (this.hashed || this.hash(), s[0] = this.block, s[16] = s[1] = s[2] = s[3] = s[4] = s[5] = s[6] = s[7] = s[8] = s[9] = s[10] = s[11] = s[12] = s[13] = s[14] = s[15] = 0), s[14] = this.hBytes << 3 | this.bytes >>> 29, s[15] = this.bytes << 3, this.hash();
				}
			}, O.prototype.hash = function() {
				var s = this.h0, f = this.h1, m = this.h2, u = this.h3, d = this.h4, y = this.h5, z = this.h6, l = this.h7, A = this.blocks, _, k, b, V, C, D, R, U, E, K, X;
				for (_ = 16; _ < 64; ++_) C = A[_ - 15], k = (C >>> 7 | C << 25) ^ (C >>> 18 | C << 14) ^ C >>> 3, C = A[_ - 2], b = (C >>> 17 | C << 15) ^ (C >>> 19 | C << 13) ^ C >>> 10, A[_] = A[_ - 16] + k + A[_ - 7] + b << 0;
				for (X = f & m, _ = 0; _ < 64; _ += 4) this.first ? (this.is224 ? (U = 300032, C = A[0] - 1413257819, l = C - 150054599 << 0, u = C + 24177077 << 0) : (U = 704751109, C = A[0] - 210244248, l = C - 1521486534 << 0, u = C + 143694565 << 0), this.first = !1) : (k = (s >>> 2 | s << 30) ^ (s >>> 13 | s << 19) ^ (s >>> 22 | s << 10), b = (d >>> 6 | d << 26) ^ (d >>> 11 | d << 21) ^ (d >>> 25 | d << 7), U = s & f, V = U ^ s & m ^ X, R = d & y ^ ~d & z, C = l + b + R + B[_] + A[_], D = k + V, l = u + C << 0, u = C + D << 0), k = (u >>> 2 | u << 30) ^ (u >>> 13 | u << 19) ^ (u >>> 22 | u << 10), b = (l >>> 6 | l << 26) ^ (l >>> 11 | l << 21) ^ (l >>> 25 | l << 7), E = u & s, V = E ^ u & f ^ U, R = l & d ^ ~l & y, C = z + b + R + B[_ + 1] + A[_ + 1], D = k + V, z = m + C << 0, m = C + D << 0, k = (m >>> 2 | m << 30) ^ (m >>> 13 | m << 19) ^ (m >>> 22 | m << 10), b = (z >>> 6 | z << 26) ^ (z >>> 11 | z << 21) ^ (z >>> 25 | z << 7), K = m & u, V = K ^ m & s ^ E, R = z & l ^ ~z & d, C = y + b + R + B[_ + 2] + A[_ + 2], D = k + V, y = f + C << 0, f = C + D << 0, k = (f >>> 2 | f << 30) ^ (f >>> 13 | f << 19) ^ (f >>> 22 | f << 10), b = (y >>> 6 | y << 26) ^ (y >>> 11 | y << 21) ^ (y >>> 25 | y << 7), X = f & m, V = X ^ f & u ^ K, R = y & z ^ ~y & l, C = d + b + R + B[_ + 3] + A[_ + 3], D = k + V, d = s + C << 0, s = C + D << 0, this.chromeBugWorkAround = !0;
				this.h0 = this.h0 + s << 0, this.h1 = this.h1 + f << 0, this.h2 = this.h2 + m << 0, this.h3 = this.h3 + u << 0, this.h4 = this.h4 + d << 0, this.h5 = this.h5 + y << 0, this.h6 = this.h6 + z << 0, this.h7 = this.h7 + l << 0;
			}, O.prototype.hex = function() {
				this.finalize();
				var s = this.h0, f = this.h1, m = this.h2, u = this.h3, d = this.h4, y = this.h5, z = this.h6, l = this.h7, A = i[s >>> 28 & 15] + i[s >>> 24 & 15] + i[s >>> 20 & 15] + i[s >>> 16 & 15] + i[s >>> 12 & 15] + i[s >>> 8 & 15] + i[s >>> 4 & 15] + i[s & 15] + i[f >>> 28 & 15] + i[f >>> 24 & 15] + i[f >>> 20 & 15] + i[f >>> 16 & 15] + i[f >>> 12 & 15] + i[f >>> 8 & 15] + i[f >>> 4 & 15] + i[f & 15] + i[m >>> 28 & 15] + i[m >>> 24 & 15] + i[m >>> 20 & 15] + i[m >>> 16 & 15] + i[m >>> 12 & 15] + i[m >>> 8 & 15] + i[m >>> 4 & 15] + i[m & 15] + i[u >>> 28 & 15] + i[u >>> 24 & 15] + i[u >>> 20 & 15] + i[u >>> 16 & 15] + i[u >>> 12 & 15] + i[u >>> 8 & 15] + i[u >>> 4 & 15] + i[u & 15] + i[d >>> 28 & 15] + i[d >>> 24 & 15] + i[d >>> 20 & 15] + i[d >>> 16 & 15] + i[d >>> 12 & 15] + i[d >>> 8 & 15] + i[d >>> 4 & 15] + i[d & 15] + i[y >>> 28 & 15] + i[y >>> 24 & 15] + i[y >>> 20 & 15] + i[y >>> 16 & 15] + i[y >>> 12 & 15] + i[y >>> 8 & 15] + i[y >>> 4 & 15] + i[y & 15] + i[z >>> 28 & 15] + i[z >>> 24 & 15] + i[z >>> 20 & 15] + i[z >>> 16 & 15] + i[z >>> 12 & 15] + i[z >>> 8 & 15] + i[z >>> 4 & 15] + i[z & 15];
				return this.is224 || (A += i[l >>> 28 & 15] + i[l >>> 24 & 15] + i[l >>> 20 & 15] + i[l >>> 16 & 15] + i[l >>> 12 & 15] + i[l >>> 8 & 15] + i[l >>> 4 & 15] + i[l & 15]), A;
			}, O.prototype.toString = O.prototype.hex, O.prototype.digest = function() {
				this.finalize();
				var s = this.h0, f = this.h1, m = this.h2, u = this.h3, d = this.h4, y = this.h5, z = this.h6, l = this.h7, A = [
					s >>> 24 & 255,
					s >>> 16 & 255,
					s >>> 8 & 255,
					s & 255,
					f >>> 24 & 255,
					f >>> 16 & 255,
					f >>> 8 & 255,
					f & 255,
					m >>> 24 & 255,
					m >>> 16 & 255,
					m >>> 8 & 255,
					m & 255,
					u >>> 24 & 255,
					u >>> 16 & 255,
					u >>> 8 & 255,
					u & 255,
					d >>> 24 & 255,
					d >>> 16 & 255,
					d >>> 8 & 255,
					d & 255,
					y >>> 24 & 255,
					y >>> 16 & 255,
					y >>> 8 & 255,
					y & 255,
					z >>> 24 & 255,
					z >>> 16 & 255,
					z >>> 8 & 255,
					z & 255
				];
				return this.is224 || A.push(l >>> 24 & 255, l >>> 16 & 255, l >>> 8 & 255, l & 255), A;
			}, O.prototype.array = O.prototype.digest, O.prototype.arrayBuffer = function() {
				this.finalize();
				var s = /* @__PURE__ */ new ArrayBuffer(this.is224 ? 28 : 32), f = new DataView(s);
				return f.setUint32(0, this.h0), f.setUint32(4, this.h1), f.setUint32(8, this.h2), f.setUint32(12, this.h3), f.setUint32(16, this.h4), f.setUint32(20, this.h5), f.setUint32(24, this.h6), this.is224 || f.setUint32(28, this.h7), s;
			};
			function j(s, f, m) {
				var u, d = typeof s;
				if (d === "string") {
					var y = [], z = s.length, l = 0, A;
					for (u = 0; u < z; ++u) A = s.charCodeAt(u), A < 128 ? y[l++] = A : A < 2048 ? (y[l++] = 192 | A >>> 6, y[l++] = 128 | A & 63) : A < 55296 || A >= 57344 ? (y[l++] = 224 | A >>> 12, y[l++] = 128 | A >>> 6 & 63, y[l++] = 128 | A & 63) : (A = 65536 + ((A & 1023) << 10 | s.charCodeAt(++u) & 1023), y[l++] = 240 | A >>> 18, y[l++] = 128 | A >>> 12 & 63, y[l++] = 128 | A >>> 6 & 63, y[l++] = 128 | A & 63);
					s = y;
				} else if (d === "object") {
					if (s === null) throw new Error(t);
					if (g && s.constructor === ArrayBuffer) s = new Uint8Array(s);
					else if (!Array.isArray(s) && (!g || !ArrayBuffer.isView(s))) throw new Error(t);
				} else throw new Error(t);
				s.length > 64 && (s = new O(f, !0).update(s).array());
				var _ = [], k = [];
				for (u = 0; u < 64; ++u) {
					var b = s[u] || 0;
					_[u] = 92 ^ b, k[u] = 54 ^ b;
				}
				O.call(this, f, m), this.update(k), this.oKeyPad = _, this.inner = !0, this.sharedMemory = m;
			}
			j.prototype = new O(), j.prototype.finalize = function() {
				if (O.prototype.finalize.call(this), this.inner) {
					this.inner = !1;
					var s = this.array();
					O.call(this, this.is224, this.sharedMemory), this.update(this.oKeyPad), this.update(s), O.prototype.finalize.call(this);
				}
			};
			var P = T();
			P.sha256 = P, P.sha224 = T(!0), P.sha256.hmac = F(), P.sha224.hmac = F(!0), h ? e.exports = P : (a.sha256 = P.sha256, a.sha224 = P.sha224, p && define(function() {
				return P;
			}));
		})();
	})(), 1).sha256;
	function re(r = "") {
		const e = String(r || ""), t = e.lastIndexOf("."), n = Math.max(e.lastIndexOf("/"), e.lastIndexOf("\\"));
		return t === -1 || t < n ? "" : e.slice(t).toLowerCase();
	}
	const vr = "local/", Ue = "session-local-source", Le = /* @__PURE__ */ new Map([
		[".png", "image/png"],
		[".jpg", "image/jpeg"],
		[".jpeg", "image/jpeg"],
		[".webp", "image/webp"],
		[".gif", "image/gif"]
	]);
	function ee(r = "") {
		return Le.get(re(r)) || "";
	}
	function De(r = "") {
		const e = ar(r);
		return !e.startsWith("local/") || e.includes("..") || !ee(e) || e.split("/").some((t) => !t || t === "." || /[\p{Cc}]/u.test(t)) ? "" : e;
	}
	function Je(r, e = "source") {
		return String(r || "").trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").replace(/\s+/g, " ").split("/").filter(Boolean).join("-").trim() || e;
	}
	function ar(r = "") {
		return String(r || "").trim().replace(/\\/g, "/").replace(/^\/+/, "");
	}
	function We(r = "") {
		return ar(r).split("/").filter(Boolean)[1] || "";
	}
	function He(r = "") {
		const e = ar(r).replace(/\/+$/, "");
		if (!e.startsWith("local/") || e.includes("..")) return "";
		const t = e.split("/").filter(Boolean);
		return t.length < 2 ? "" : t.length === 2 ? vr : `${vr}${t[1]}/`;
	}
	function Ve(r = "") {
		const e = ar(r), t = He(e);
		return !t || !e.startsWith(t) ? "" : e.slice(t.length);
	}
	function te(r = "", e = "source") {
		const t = ar(r).replace(/\/+$/, "");
		return t === "local" ? vr : t.startsWith("local/") && !t.includes("..") && t.split("/").filter(Boolean).length >= 2 ? `${t}/` : `${vr}${Je(e, "source")}/`;
	}
	function Ke(r = "") {
		const e = ar(r).replace(/^\/+|\/+$/g, "");
		return !e || e.includes("..") ? "" : e;
	}
	function qe(r = []) {
		const e = /* @__PURE__ */ new Set();
		return r.forEach((t) => {
			const n = String(t?.relativePath || "").split("/").filter(Boolean).slice(0, -1);
			n.forEach((a, o) => {
				e.add(n.slice(0, o + 1).join("/"));
			});
		}), Array.from(e).sort((t, n) => t.localeCompare(n, "zh-CN"));
	}
	function Ye(r = {}, e = "") {
		return Object.prototype.hasOwnProperty.call(r, "originalContent") ? r.originalContent === null ? null : typeof r.originalContent == "string" ? r.originalContent : e : e;
	}
	function Tr(r = {}) {
		if (!r || typeof r != "object") return null;
		const e = ar(r.path || r.publicPath || "");
		if (!e.startsWith("local/") || e.includes("..")) return null;
		const t = String(r.name || "").trim() || e.split("/").pop() || "file", n = {
			path: e,
			publicPath: e,
			relativePath: ar(r.relativePath || Ve(e) || t) || t,
			name: t,
			source: Ue,
			extension: re(e),
			rootPath: te(r.rootPath, We(e) || "source")
		};
		if (r.kind === "image") return !De(e) || r.mimeType !== ee(e) || !Number.isSafeInteger(r.sizeBytes) || r.sizeBytes < 1 || typeof r.blobId != "string" || !r.blobId ? null : {
			...n,
			kind: "image",
			mimeType: r.mimeType,
			sizeBytes: r.sizeBytes,
			blobId: r.blobId
		};
		const a = typeof r.content == "string" ? r.content : "";
		return {
			...n,
			sizeBytes: Math.max(0, Number(r.sizeBytes) || new TextEncoder().encode(a).length),
			content: a,
			originalContent: Ye(r, a),
			...typeof r.originalGroupHash == "string" ? { originalGroupHash: r.originalGroupHash } : {}
		};
	}
	function Ge({ sourceId: r, label: e, rootPath: t, importedAt: n, files: a, directories: o } = {}) {
		const v = String(e || "").trim() || "source", h = Array.isArray(a) ? a.map(Tr).filter((p) => p !== null) : [];
		return {
			sourceId: String(r || "").trim(),
			label: v,
			rootPath: te(t, v),
			importedAt: Number.isFinite(Number(n)) ? Number(n) : Date.now(),
			files: h,
			directories: Array.from(/* @__PURE__ */ new Set([...Array.isArray(o) ? o.map(Ke).filter(Boolean) : [], ...qe(h)])).sort((p, g) => p.localeCompare(g, "zh-CN"))
		};
	}
	function Xe(r = []) {
		return Array.isArray(r) ? r.map((e) => {
			if (!e || typeof e != "object") return null;
			const t = String(e.sourceId || "").trim();
			if (!t) return null;
			const n = Array.isArray(e.files) ? e.files.map(Tr).filter((a) => a !== null) : [];
			return Ge({
				sourceId: t,
				label: e.label,
				rootPath: e.rootPath,
				importedAt: e.importedAt,
				files: n,
				directories: e.directories
			});
		}).filter((e) => e !== null).filter((e) => e.files.length || e.directories.length || e.rootPath) : [];
	}
	function Qe(r = []) {
		const e = Xe(r), t = /* @__PURE__ */ new Set(), n = /* @__PURE__ */ new Set([vr]), a = /* @__PURE__ */ new Set(), o = /* @__PURE__ */ new Set(), v = [];
		return e.forEach((h) => {
			const p = String(h?.sourceId || "").trim(), g = String(h?.rootPath || "").trim();
			p ? a.has(p) ? v.push(`duplicate_source_id:${p}`) : a.add(p) : v.push("missing_source_id"), g ? o.has(g) ? v.push(`duplicate_root_path:${g}`) : (o.add(g), n.add(g)) : v.push("missing_root_path"), (Array.isArray(h?.directories) ? h.directories : []).forEach((i) => {
				const c = `${g}${String(i || "").replace(/\/+$/, "")}/`;
				n.add(c);
			}), (Array.isArray(h?.files) ? h.files : []).forEach((i) => {
				const c = String(i?.publicPath || i?.path || "").trim();
				if (!c) {
					v.push("missing_file_path");
					return;
				}
				if (t.has(c)) {
					v.push(`duplicate_file_path:${c}`);
					return;
				}
				t.add(c), c.startsWith(g) || v.push(`file_outside_root:${c}`);
				const w = String(i?.relativePath || "").trim();
				w && c.slice(g.length) !== w && v.push(`relative_path_mismatch:${c}`);
			});
		}), t.forEach((h) => {
			const p = h.split("/");
			let g = "";
			for (let i = 0; i < p.length - 1; i += 1) g = g ? `${g}${p[i]}/` : `${p[i]}/`, t.has(g.replace(/\/+$/, "")) && v.push(`file_directory_conflict:${g}`);
		}), n.forEach((h) => {
			const p = String(h || "").replace(/\/+$/, "");
			p && t.has(p) && v.push(`file_directory_conflict:${p}`);
		}), {
			ok: v.length === 0,
			errors: v
		};
	}
	function Ze(r = []) {
		return Qe(r);
	}
	Object.freeze({
		title: "编辑角色卡",
		open: "打开角色卡文件",
		save: "写回角色卡",
		saved: "已写回角色卡",
		assets: "角色卡图片",
		openCurrent: "编辑当前角色卡",
		openHint: "按名称编辑条目、正则和循环任务",
		checkRules: "查看规则",
		testRules: "让助手测试",
		testRequest: "请帮我测试当前文件涉及的变量玩法。有错误就修复并重新测试，告诉我结果。",
		variableFiles: {
			variables: "变量规则",
			"definition.json": "规则定义",
			functions: "计算函数",
			tools: "模型工具",
			scripts: "阶段脚本"
		},
		savedLater: "已写回点击时的内容，之后的编辑仍在工作区",
		noCard: "请先打开一张角色卡",
		changedCard: "当前角色卡已切换，请回到对应角色卡后写回",
		setAvatar: "更换角色卡封面",
		avatarSaved: (r) => `已更换「${r}」的封面`,
		avatarTarget: "请指定要更换封面的角色卡。",
		avatarUnsafeFileName: "这张角色卡的文件名无法安全更换封面。请在角色卡管理里重命名，名称里不要带「.png」，再试一次。",
		avatarImageMissing: "找不到这张工作区图片，请选一张仍在工作区里的图片。",
		avatarImageInvalid: "这张图片打不开，原封面未改动。请选另一张图片。",
		avatarSaveFailed: (r) => `酒馆没有接受这次换图（HTTP ${r}）。`,
		avatarUnconfirmed: "未能确认封面已换好，请先查看角色头像再决定是否重试。",
		avatarRefreshFailed: "请刷新页面查看新头像。",
		conflict: "酒馆里的版本和这份草稿记录的原版不同。这项未写回，草稿已保留。",
		missingOriginal: "酒馆里已有这一项，但工作区草稿没有可供比对的原版。这项未写回，草稿已保留。",
		overwriteSelection: "指定覆盖的文件必须包含在本次写回的文件中。",
		overwriteVariableFile: "变量规则按整包保存，不能按单个文件覆盖。草稿已保留。",
		designTitle: "角色卡设计方案",
		designReadFailed: "读取设计方案失败，请检查酒馆连接后重试。",
		designWriteFailed: "保存设计方案失败，请检查酒馆连接后重试。",
		designDeleteFailed: "删除设计方案失败，请检查酒馆连接后重试。",
		designMoveConflict: "新名称下已有另一份设计方案。请先在工作区保留两份内容、处理重名，再重试。",
		designDraftConflict: "设计方案在酒馆中有更新，工作区草稿已保留。请先另存需要保留的草稿，再重新读取设计方案进行合并。",
		designWorkspaceChanged: "读取期间工作区内容发生了变化，已保留你的编辑。请重新打开角色卡文件。",
		lifecyclePending: (r, e) => e ? `角色卡已改名，工作区与设计方案从「${r}」迁移到「${e}」尚未完成。` : `角色卡「${r}」已删除，工作区与设计方案清理尚未完成。`,
		lifecycleRetry: "点击此通知重试；重新打开对应角色卡文件也会重试。刷新后仍会继续处理。",
		lifecycleRestoreFailed: "未能恢复角色卡待完成的改名和删除。其他功能可继续使用，请点击此通知重试。",
		lifecycleRecordRetry: "恢复记录尚未保存。请保持页面打开，点击此通知重试。",
		missing: "工作区中没有这个文件",
		unsupported: "这个文件没有对应的角色卡写回位置",
		invalidObject: "设置需要是 JSON 对象",
		identity: "已有条目的 id 需要保留；新建条目请使用独立文件和新的 id。",
		invalidDocument: "条目文件需要以两行 --- 包住 JSON 设置（id、name、settings），后面是正文或脚本。",
		invalidIdentity: "世界书条目的 id 需要是非负整数；正则和循环任务的 id 需要是非空字符串。",
		documentSettings: "名称填写在 name，正文或脚本放在设置块后面；settings 只填写其他设置。",
		duplicateIdentity: "有多个工作区文件指向同一个条目，请先合并编辑内容。",
		unnamed: "未命名",
		body: "正文",
		settings: "设置",
		script: "执行脚本",
		replacement: "替换内容",
		source: "完整文件",
		assetInvalid: "角色卡图片的资料或原文件不一致，请重新选图。",
		damagedAsset: (r, e) => `第 ${r} 张图片${e ? `（${e}）` : ""}的资料损坏。原记录保留在角色卡中，可替换或移除。`,
		assetMissing: "找不到这个图片键的原图。",
		assetDraftNote: "草稿已更新，写回角色卡后生效",
		assetDraftUnchanged: "草稿内容未变；角色卡以写回结果为准",
		assetActions: {
			list: "查看角色卡图片",
			read: "预览角色卡图片",
			set: "设置角色卡图片草稿",
			remove: "移除角色卡图片草稿"
		},
		assetListIncomplete: "部分任务文件无法读取，请修复列出的文件后重新查看图片。",
		assetListSummary: (r, e) => `已读取 ${r} 个图片任务${e ? `，${e} 个任务文件无法读取` : ""}`,
		assetImageLabel: (r, e) => `${r} · ${e}`,
		assetDraftImageMissing: (r, e) => `图片键「${r}」的草稿原图缺失（${e}）。请重新选择图片并设置到这个键，再写回角色卡。`,
		assetOpenRequired: "请先打开当前角色卡的工作区。",
		assetTaskPath: "请指定当前角色卡 tasks/ 下的图片任务文件。",
		assetTaskRequired: "这个文件不是专用图片任务，请为图片指定新的任务文件。",
		assetKey: "图片键需以英文字母或数字开头，最多 80 字符；可用英文字母、数字、点、下划线和连字符。",
		folders: {
			cards: "角色卡",
			assets: "角色卡图片",
			world_book: "世界书",
			regex: "正则",
			tasks: "循环任务",
			message: "开场白"
		},
		fields: {
			"design.md": "设计方案",
			"card.json": "角色资料",
			"description.md": "角色描述",
			"personality.md": "性格",
			"scenario.md": "场景",
			"mes_example.md": "对话示例",
			"system_prompt.md": "系统提示",
			"post_history_instructions.md": "历史后提示",
			"creator_notes.md": "作者备注"
		},
		greeting: (r) => r === 0 ? "首条开场白" : `备选开场白 ${r}`,
		greetingGap: "新开场白请接在现有序号之后",
		unconfirmed: "未能确认写回结果，请重新读取酒馆中的内容",
		noFiles: "请指定要写回的文件",
		unsupportedSetting: "card.json 只编辑名称、标签、作者、版本和主世界书，正文与条目请编辑对应文件",
		help: "文件在工作区编辑，写回后才修改角色卡。",
		failed: "部分文件未写回",
		unchanged: "内容没有变化"
	});
	function rt(r) {
		return new Map(r.flatMap((e) => e.files.filter((t) => t.kind === "image").map((t) => [t.blobId, t])));
	}
	const gr = {
		title: "酒馆存档",
		upload: "将本地保存到酒馆",
		restore: "从酒馆同步到本地",
		uploadConfirm: "将这台设备的小白助手聊天记录和工作区保存到酒馆。如果已有存档，会替换那一份。这台设备的内容保留。",
		restoreConfirm: "用酒馆存档替换这台设备的小白助手聊天记录和工作区。这台设备独有的内容会被覆盖，酒馆存档保留。",
		save: "保存到酒馆",
		replace: "替换本地内容",
		cancel: "取消",
		close: "关闭",
		stopWaiting: "停止等待",
		saving: "正在保存到酒馆…",
		restoring: "正在读取酒馆存档…",
		applying: "正在替换本地内容…",
		uploaded: "已保存到酒馆",
		restored: "已从酒馆恢复",
		busy: "请等当前操作结束后再使用酒馆存档。",
		edit: "请先完成正在编辑的消息。",
		unsaved: "有工作区改动尚未保存，请先处理后再试。",
		invalid: "存档不完整或已损坏。",
		version: "此存档版本不受当前助手支持。",
		tooLarge: "此存档超过 256 MiB，无法在设备上安全处理。",
		unreadable: "设备未能读取存档数据。",
		missing: "这个酒馆账号还没有小白助手存档。",
		unknown: "上传中断，未能确认酒馆是否收到存档。请检查连接后再试。",
		http: (r) => `酒馆文件请求失败（${r}）。`
	}, ne = "littlewhitebox-assistant-backup", ae = 1, yr = "assistant.json", ir = "manifest.json", ie = (r) => `images/${r}`, rr = (r) => r !== null && typeof r == "object" && !Array.isArray(r), jr = (r) => Array.isArray(r) && r.every((e) => typeof e == "string");
	function W(r) {
		if (!r) throw new Error(gr.invalid);
	}
	var se = class extends Error {};
	function pr(r) {
		if (r > 268435456) throw new se(gr.tooLarge);
	}
	function oe(r) {
		try {
			return JSON.parse(Xr(r));
		} catch {
			throw new Error(gr.invalid);
		}
	}
	function fe(r) {
		W(rr(r) && Array.isArray(r.messages) && Array.isArray(r.plans) && Array.isArray(r.compactions) && r.compactions.every(rr) && jr(r.archivedSkillIds) && Array.isArray(r.localSources) && jr(r.deletedCardFiles));
		for (const n of r.messages) W(rr(n) && [
			"user",
			"assistant",
			"tool",
			"notice"
		].includes(n.role) && typeof n.content == "string" && !n.streaming && !n.approvalRequest && !("sessionId" in n) && !("order" in n) && (n.compactionEpoch === void 0 || Number.isSafeInteger(n.compactionEpoch) && n.compactionEpoch >= 0 && n.compactionEpoch <= r.compactions.length) && (n.toolCalls === void 0 || Array.isArray(n.toolCalls) && n.toolCalls.every((a) => rr(a) && typeof a.id == "string" && typeof a.name == "string" && typeof a.arguments == "string")) && (n.thoughts === void 0 || Array.isArray(n.thoughts) && n.thoughts.every((a) => rr(a) && typeof a.text == "string")) && (n.attachments === void 0 || Array.isArray(n.attachments) && n.attachments.every((a) => rr(a) && a.kind === "image" && typeof a.name == "string")));
		const e = /* @__PURE__ */ new Set();
		for (const n of r.plans) W(rr(n) && typeof n.id == "string" && n.id && !e.has(n.id) && !("sessionId" in n) && typeof n.title == "string" && typeof n.status == "string"), e.add(n.id);
		const t = /* @__PURE__ */ new Map();
		for (const n of r.localSources) {
			W(rr(n) && typeof n.sourceId == "string" && n.sourceId && typeof n.rootPath == "string" && Array.isArray(n.files) && jr(n.directories));
			for (const a of n.files) {
				const o = rr(a) && Tr(a);
				if (W(o && o.path === a.path && (a.kind === "image" || typeof a.content == "string")), a.kind !== "image") continue;
				const v = t.get(a.blobId);
				W(!v || v.mimeType === a.mimeType && v.sizeBytes === a.sizeBytes), t.set(a.blobId, a);
			}
		}
		return W(Ze(r.localSources).ok && r.deletedCardFiles.every((n) => n.startsWith("local/cards/") && !n.includes(".."))), [...rt(r.localSources).values()];
	}
	async function et({ data: r, blobs: e }) {
		const t = fe(r);
		W(t.length === e.length);
		const n = Sr(JSON.stringify(r)), a = { [yr]: n }, o = { [yr]: Nr(n) };
		let v = n.length;
		for (const [p, g] of e.entries()) W(g instanceof Blob && g.size === t[p].sizeBytes && g.type === t[p].mimeType), v += g.size;
		pr(v);
		for (const [p, g] of e.entries()) {
			const i = new Uint8Array(await g.arrayBuffer()), c = ie(p);
			o[c] = Nr(i), a[c] = [i, { level: 0 }];
		}
		a[ir] = Sr(JSON.stringify({
			format: ne,
			version: ae,
			hashes: o
		})), pr(v + a[ir].length);
		const h = be(a, { level: 1 });
		return pr(h.length), h;
	}
	function tt(r) {
		pr(r.byteLength);
		let e, t = 0;
		const n = /* @__PURE__ */ new Set();
		try {
			e = ke(r, { filter(h) {
				return W(!n.has(h.name) && (h.name === ir || h.name === yr || /^images\/\d+$/.test(h.name))), n.add(h.name), t += h.originalSize, pr(t), !0;
			} });
		} catch (h) {
			throw h instanceof se ? h : new Error(gr.invalid, { cause: h });
		}
		W(e[ir] && e[yr]);
		const a = oe(e[ir]);
		if (W(a?.format === ne), a.version !== ae) throw new Error(gr.version);
		W(rr(a.hashes) && n.size === Object.keys(a.hashes).length + 1);
		for (const h of n) h !== ir && W(Nr(e[h]) === a.hashes[h]);
		const o = oe(e[yr]), v = fe(o);
		return W(n.size === v.length + 2), {
			data: o,
			blobs: v.map((h, p) => {
				const g = e[ie(p)];
				return W(g && g.byteLength === h.sizeBytes), new Blob([g], { type: h.mimeType });
			})
		};
	}
	self.onmessage = async ({ data: { operation: r, value: e } }) => {
		try {
			if (r === "encode") {
				const t = await et(e);
				self.postMessage({ value: t }, [t.buffer]);
			} else self.postMessage({ value: tt(e) });
		} catch (t) {
			self.postMessage({ error: String(t?.message || t) });
		}
	};
})();
