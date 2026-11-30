/* Motor Design Pro - analytical engine, induction machine (squirrel cage).
   Classical sizing (output equation, MMF/magnetic circuit, equivalent circuit). Not FEA. SI units inside. */
var Eng = (function () {
  var MU0 = 4e-7 * Math.PI;
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function lerp(x, xs, ys) { // piecewise-linear in x
    if (x <= xs[0]) return ys[0];
    for (var i = 1; i < xs.length; i++) if (x <= xs[i]) { var t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + t * (ys[i] - ys[i - 1]); }
    return ys[ys.length - 1];
  }
  // B-H of non-oriented electrical steel 0.5 mm (typ. M400-50A), at(B) in A/m, log-linear interpolation
  var BH_B = [0.5, 1.0, 1.2, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2.0, 2.1, 2.3];
  var BH_H = [60, 190, 260, 430, 620, 1000, 1800, 3500, 7500, 14000, 26000, 90000];
  function atOf(B) {
    B = Math.max(B, 0.5);
    var lh = BH_H.map(Math.log);
    return Math.exp(lerp(B, BH_B, lh));
  }
  // catalogue-style typical efficiency / power factor, 4-pole 50 Hz, versus kW (IE3-like)
  var KW_T = [0.37, 0.75, 1.5, 3, 5.5, 7.5, 11, 15, 22, 37, 55, 90, 160, 315, 1000];
  var ETA4 = [0.77, 0.807, 0.85, 0.882, 0.904, 0.914, 0.926, 0.933, 0.94, 0.948, 0.953, 0.96, 0.966, 0.969, 0.972];
  var PF4 = [0.70, 0.76, 0.80, 0.82, 0.84, 0.85, 0.86, 0.87, 0.88, 0.89, 0.90, 0.90, 0.91, 0.92, 0.93];
  function lk(k) { return Math.log(Math.max(k, 0.37)); }
  var LKW = KW_T.map(Math.log);
  function typEta(kW, poles) {
    var e = lerp(lk(kW), LKW, ETA4);
    var adj = { 2: 0.005, 4: 0, 6: -0.008, 8: -0.015, 10: -0.022, 12: -0.03 }[poles];
    if (adj === undefined) adj = -0.03;
    return clamp(e + adj, 0.6, 0.98);
  }
  function typPf(kW, poles) {
    var p = lerp(lk(kW), LKW, PF4);
    var adj = { 2: 0.02, 4: 0, 6: -0.03, 8: -0.06, 10: -0.09, 12: -0.12 }[poles];
    if (adj === undefined) adj = -0.12;
    return clamp(p + adj, 0.45, 0.95);
  }
  // standard enamelled round wire diameters (mm)
  var WIRES = [0.28, 0.31, 0.35, 0.40, 0.45, 0.50, 0.56, 0.63, 0.71, 0.80, 0.90, 1.00, 1.12, 1.25, 1.40, 1.50, 1.60, 1.80, 2.00];
  function pickWire(areaMm2) {
    for (var n = 1; n <= 16; n++) {
      var dreq = Math.sqrt(4 * areaMm2 / (n * Math.PI));
      if (dreq <= 1.32) {
        for (var i = 0; i < WIRES.length; i++) if (WIRES[i] >= dreq - 1e-9) { var a1 = Math.PI * WIRES[i] * WIRES[i] / 4; return { d: WIRES[i], n: n, area: n * a1 }; }
      }
    }
    var d2 = 1.32, a2 = Math.PI * d2 * d2 / 4, n2 = Math.ceil(areaMm2 / a2);
    return { d: d2, n: n2, area: n2 * a2, rect: true };
  }
  function cx(r, i) { return { r: r, i: i || 0 }; }
  function cadd(a, b) { return cx(a.r + b.r, a.i + b.i); }
  function cmul(a, b) { return cx(a.r * b.r - a.i * b.i, a.r * b.i + a.i * b.r); }
  function cdiv(a, b) { var d = b.r * b.r + b.i * b.i; return cx((a.r * b.r + a.i * b.i) / d, (a.i * b.r - a.r * b.i) / d); }
  function cabs(a) { return Math.hypot(a.r, a.i); }
  function cpar(a, b) { return cdiv(cmul(a, b), cadd(a, b)); }

  var STEELS = { 'M19_24G': { pfe15: 3.8, ki: 0.92, t: 0.635 }, 'M19_29G': { pfe15: 3.2, ki: 0.95, t: 0.36 }, 'M250-35A': { pfe15: 2.5, ki: 0.95, t: 0.35 }, 'M330-50A': { pfe15: 3.3, ki: 0.95, t: 0.5 }, 'M400-50A': { pfe15: 4.0, ki: 0.95, t: 0.5 }, 'M470-50A': { pfe15: 4.7, ki: 0.95, t: 0.5 }, 'M600-100A': { pfe15: 6.0, ki: 0.96, t: 1.0 } };
  function defaults(kW, poles, V, f) {
    var lg = Math.log10(Math.max(kW, 0.1));
    return {
      kW: kW, poles: poles, V: V, f: f,
      conn: 'auto',
      eff: null, pf: null,
      Bav: clamp(0.40 + 0.07 * lg, 0.34, 0.60),
      ac: clamp(20000 + 8000 * lg, 14000, 45000),
      LT: poles <= 2 ? 1.8 : poles <= 4 ? 1.5 : poles <= 6 ? 1.2 : 1.0,
      delta: clamp(5.6 - 0.95 * lg, 3.4, 6.2),
      Bts: 1.65, Bys: 1.40, Btr: 1.75, Bcr: 1.30,
      Kf: 0.40, ki: 0.92, steel: 'M19_24G',
      rotorMat: 'Al', deltaB: 4.5,
      pfe15: 3.8, Tref: 75,
      Eratio: 0.97,
      b0s: 3.0, k_skew: 1
    };
  }

  function designOnce(inp, etaA, pfA) {
    var r = { warn: [], notes: [] };
    var P = inp.kW * 1000, poles = inp.poles, p = poles / 2, f = inp.f, V = inp.V;
    var ns = 120 * f / poles, nsr = ns / 60, ws = 2 * Math.PI * f / p;
    var star = inp.conn === 'star' || (inp.conn === 'auto' && inp.kW <= 4 && V >= 300) || (inp.conn === 'auto' && V > 600);
    var Vph = star ? V / Math.sqrt(3) : V;
    r.ns = ns; r.conn = star ? 'star' : 'delta'; r.Vph = Vph;
    // output equation
    var Q = inp.kW / (etaA * pfA);           // kVA
    var Kw0 = 0.955;
    var C0 = 11 * inp.Bav * inp.ac * Kw0 * 1e-3;
    var D2L = Q / (C0 * nsr);
    var D = Math.cbrt(D2L * poles / (inp.LT * Math.PI));
    var tau = Math.PI * D / poles, L = inp.LT * tau;
    D = Math.round(D * 1000) / 1000;
    tau = Math.PI * D / poles; L = Math.round(inp.LT * tau * 1000) / 1000; // 1 mm
    var lg = (0.1 + 0.95 * Math.sqrt(D * L)) * 1e-3;
    lg = Math.max(0.0002, Math.round(lg * 1e4) / 1e4);
    if (inp.gap > 0) lg = inp.gap / 1000;
    r.Q = Q; r.C0 = C0; r.D2L = D2L; r.D = D; r.L = L; r.tau = tau; r.lg = lg;
    r.Lbar = L + 0.0; // no axial ducts counted below
    // winding
    var ysT = (8.5 + 2.5 * Math.log10(Math.max(inp.kW, 0.1))) * 1e-3;
    var q = clamp(Math.round(Math.PI * D / (3 * poles * ysT)), 2, 9);
    if (inp.Ss > 0) q = Math.max(1, Math.round(inp.Ss / (3 * poles)));
    var Ss = 3 * q * poles, ys = Math.PI * D / Ss, gam = 60 / q;
    var chord = 3 * q - 1; // coil span in slots, short-pitched by one slot
    var alpha = 180 / (3 * q); // chording angle (el. deg)
    var Kd = Math.sin(q * gam / 2 * Math.PI / 180) / (q * Math.sin(gam / 2 * Math.PI / 180));
    var Kp = Math.cos(alpha / 2 * Math.PI / 180);
    var Kw = Kd * Kp;
    var Eph = inp.Eratio * Vph;
    var Phi = inp.Bav * tau * L;
    var Tph0 = Eph / (4.44 * f * Kw * Phi);
    var Zs = Math.max(2, 2 * Math.round(6 * Tph0 / Ss / 2));
    var Tph = Zs * Ss / 6;
    var Phi2 = Eph / (4.44 * f * Kw * Tph), Bav2 = Phi2 / (tau * L);
    Phi = Phi2;
    var Iph = P / (3 * Vph * etaA * pfA);
    var Iline = star ? Iph : Iph * Math.sqrt(3);
    var as = Iph / inp.delta; // mm2
    var wire = pickWire(as);
    var Acu = Zs * wire.area; // mm2 per slot
    r.q = q; r.Ss = Ss; r.ys = ys; r.chord = chord; r.Kd = Kd; r.Kp = Kp; r.Kw = Kw; r.Eph = Eph; r.Phi = Phi; r.Tph = Tph; r.Zs = Zs; r.Bav = Bav2;
    r.Iph = Iph; r.Iline = Iline; r.as = as; r.wire = wire; r.delta = Iph / wire.area; r.acAct = 6 * Tph * Iph * Math.SQRT2 * 0 + (6 * Tph * Iph) / (Math.PI * D);
    // slots
    var Bgmax = Bav2 * Math.PI / 2;
    var wt = Bgmax * ys / (inp.Bts * inp.ki);
    var Aslot = Acu / inp.Kf * 1e-6; // m2
    var a2 = Math.PI / Ss, b2 = Math.PI * D / Ss - wt, c2 = -Aslot;
    var dsw = (-b2 + Math.sqrt(b2 * b2 - 4 * a2 * c2)) / (2 * a2);
    var hOpen = 0.001, hWedge = 0.0015, dst = dsw + hOpen + hWedge;
    var bs_mid = Math.PI * (D + dsw) / Ss - wt;
    var bs_root = Math.PI * (D + 2 * dsw) / Ss - wt;
    var dcs = Phi / (2 * inp.Bys * L * inp.ki);
    var Do = D + 2 * dst + 2 * dcs;
    r.wt = wt; r.Aslot = Aslot; r.dsw = dsw; r.dst = dst; r.bs = bs_mid; r.bsRoot = bs_root; r.dcs = dcs; r.Do = Do; r.hOpen = hOpen; r.hWedge = hWedge;
    r.Bgmax = Bgmax; r.slotTop = Math.PI * D / Ss - wt; r.slotRootW = Math.PI * (D + 2 * dst) / Ss - wt; r.slotWdgW0 = Math.PI * (D + 2 * (hOpen + hWedge)) / Ss - wt;
    if (dsw / bs_mid > 6) r.warn.push('slot_deep');
    // rotor
    var Dr = D - 2 * lg;
    var cands = [], P2 = poles;
    function badSr(s) {
      var d = Math.abs(Ss - s);
      if (d == 0 || d == 1 || d == 2) return true;
      var bad = [P2 - 2, P2 - 1, P2, P2 + 1, P2 + 2, 2 * P2 - 2, 2 * P2 - 1, 2 * P2, 2 * P2 + 1, 2 * P2 + 2, 3 * P2];
      if (bad.indexOf(d) >= 0) return true;
      if (s % 2 === 1 && poles <= 2) return false;
      return false;
    }
    var Sr = 0, base = Math.round(0.80 * Ss);
    if (inp.Sr > 0) { Sr = Math.round(inp.Sr); }
    for (var k = 0; k < 40 && !Sr; k++) { var s1 = base + (k % 2 ? -((k + 1) >> 1) : (k >> 1)); if (s1 > 8 && !badSr(s1) && s1 < Ss * 1.0) Sr = s1; }
    if (!Sr) Sr = base;
    r.Sr = Sr; r.Dr = Dr;
    var Ib = 2 * 3 * Tph * Kw / Sr * (Iph * pfA); // A rms, I2' ~ I1*cos(phi)
    var matB = inp.rotorMat === 'Cu' ? { rho: 2.1e-8 * 1.0, dens: 8900 } : { rho: 3.3e-8, dens: 2700 }; // at 75 C
    var rhoB = inp.rhoBar > 0 ? inp.rhoBar * 1e-8 : (inp.rotorMat === 'Cu' ? 2.1e-8 : 3.3e-8);
    var dB = inp.rotorMat === 'Cu' ? inp.deltaB * 1.3 : inp.deltaB;
    var Ab = Ib / dB * 1e-6;
    var yr = Math.PI * Dr / Sr;
    var wtr = Bgmax * yr / (inp.Btr * inp.ki);
    var h01 = 0.001, br, dr;
    var rbt, rbb; (function () { var a = Math.PI / Sr, b = Math.PI * (Dr - 2 * h01) / Sr - wtr; dr = (b - Math.sqrt(Math.max(0, b * b - 4 * a * Ab))) / (2 * a); br = Math.PI * (Dr - 2 * h01 - dr) / Sr - wtr; rbt = b; rbb = Math.max(0.0008, b - 2 * a * dr); })();
    // dr: bar height measured inward, mean width br at mid height
    var dcr = Phi / (2 * inp.Bcr * L * inp.ki);
    var Dsh_in = Dr - 2 * dr - 2 * h01 - 2 * dcr; // inner diameter available for shaft
    var Tn = P / (2 * Math.PI * ns / 60 * (1 - 0.03));
    var Dsh = Math.cbrt(16 * Tn / (Math.PI * 30e6));
    Dsh = Math.ceil(Dsh * 1000 / 2) * 2 / 1000;
    var Ie = Ib / (2 * Math.sin(Math.PI * p / Sr));
    var dEr = inp.deltaB * 0.85 * (inp.rotorMat === 'Cu' ? 1.3 : 1);
    var Ae = Ie / dEr * 1e-6;
    var ringD = clamp(dr, 0.008, 0.06), ringB = Ae / ringD;
    var De = Dr - ringD; // mean ring diameter
    r.rSlotTop = rbt; r.rSlotBot = rbb; r.wtrRoot = Math.PI * (Dr - 2 * h01 - 2 * dr) / Sr - rbb; r.BtrRoot = Bgmax * yr / (Math.max(r.wtrRoot, 0.0005) * inp.ki); r.bridge = 0.0005; r.rH0 = 0.0005; r.rH1 = 0.0005; r.rB0 = 0.0015; if (r.wtrRoot < 0.0025 || r.BtrRoot > 2.05) r.warn.push('rotor_root_tooth');
    r.Ib = Ib; r.Ab = Ab; r.wtr = wtr; r.br = br; r.dr = dr; r.dcr = dcr; r.Dsh = Dsh; r.DshIn = Dsh_in; r.Ie = Ie; r.Ae = Ae; r.ringA = ringD; r.ringB = ringB; r.De = De; r.rhoB = rhoB; r.dB = dB; r.dEr = dEr;
    r.Dsh_ok = Dsh_in >= Dsh;
    if (!r.Dsh_ok) r.warn.push('shaft_tight');
    // magnetic circuit (per pole, at peak flux)
    var Kcs = ys / (ys - ((inp.b0s * 1e-3 / lg) * (inp.b0s * 1e-3 / lg) / (5 + inp.b0s * 1e-3 / lg)) * lg);
    var Kcr = yr / (yr - ((0.0015 / lg) * (0.0015 / lg) / (5 + 0.0015 / lg)) * lg);
    var Kg = Kcs * Kcr;
    var ATg = 800000 * Bgmax * Kg * lg;
    // tooth flux density at 1/3 height from narrow end
    var D13 = D + 2 * dsw / 3;
    var wt13 = wt; // parallel-sided tooth
    var Bt13 = Bgmax * (Math.PI * D / Ss) / (wt13 * inp.ki);
    var ATs = atOf(Bt13) * (dsw + hOpen + hWedge * 0) ;
    var Btr13 = Bgmax * yr / (((wtr + r.wtrRoot) / 2) * inp.ki);
    var ATr = atOf(Btr13) * (dr);
    var kLy = function (B) { return lerp(B, [0.4, 1.0, 1.4, 1.85, 2.0], [0.7, 0.65, 0.5, 0.25, 0.2]); };
    var Bys = Phi / (2 * dcs * L * inp.ki), Bcrr = Phi / (2 * dcr * L * inp.ki);
    var Ly = Math.PI * (Do - dcs) / (2 * poles), Lr = Math.PI * (Dr - 2 * dr - dcr) / (2 * poles);
    var kys = kLy(Bys), kyr = kLy(Bcrr);
    var ATy = atOf(Bys) * Ly * kys, ATcr = atOf(Bcrr) * Lr * kyr;
    r.kys = kys; r.kyr = kyr;
    var ATp = ATg + ATs + ATr + ATy + ATcr;
    var Im = ATp * p / (1.35 * Kw * Tph) * 1; // note: AT per pole = 1.35 Kw Tph Im / p
    Im = ATp * p / (1.35 * Kw * Tph);
    r.Kg = Kg; r.ATg = ATg; r.ATs = ATs; r.ATr = ATr; r.ATy = ATy; r.ATcr = ATcr; r.ATp = ATp; r.Im = Im; r.Bt = Bt13; r.Btr = Btr13; r.ByAct = Bys; r.BcrAct = Bcrr;
    r.satK = (ATs + ATr + ATy + ATcr) / ATg;
    // resistance / leakage
    var rhoCu = 2.1e-8 * (1 + 0.0039 * (inp.Tref - 75));
    var tauc = tau * chord / (3 * q);
    var lend = 2 * 0.5 * (2.3 * tau * 0.5 + 0.12) * 0 + 1.15 * tauc + 0.05; // per-end coil overhang length incl. straight part (m)
    var Lmt = 2 * L + 2.8 * tauc + 0.01;
    var R1 = rhoCu * Lmt * Tph / (wire.area * 1e-6);
    r.Lmt = Lmt; r.R1 = R1;
    var lamS = MU0 * ((dsw - 0.0) / (3 * Math.max(bs_mid, 0.002)) * 0.85 * 0 + (dsw / (3 * Math.max(bs_mid, 0.002))) * 0.85 + hWedge / Math.max(bs_mid, 0.002) * 0.9 + hOpen / (inp.b0s * 1e-3)) / MU0;
    var Xslot = 2 * Math.PI * f * MU0 * L * lamS * 2 * Tph * Tph / (p * q);
    var Xend = 2 * Math.PI * f * MU0 * L * (0.34 * (q / L) * (1.15 * tauc + 0.05 - 0.64 * tauc)) * 2 * Tph * Tph / (p * q);
    // magnetising reactance first (needed for harmonic part)
    var Xm = Eph / Im;
    var Xdiff = (({ 2: 0.025, 3: 0.014, 4: 0.010, 5: 0.008 }[q]) || 0.007) * Xm;
    var X1 = Xslot + Xend + Xdiff;
    r.lamS = lamS; r.Xslot = Xslot; r.Xend = Xend; r.Xdiff = Xdiff; r.X1 = X1; r.Xm = Xm;
    // rotor
    var Lb = L + 0.0;
    var rb = rhoB * (Lb * 1.0) / Ab;
    var reSeg = rhoB * Math.PI * De / (Sr * Ae);
    var rEq = reSeg / (2 * Math.sin(Math.PI * p / Sr) * Math.sin(Math.PI * p / Sr));
    var rr = rb + rEq;
    var k2 = 4 * 3 * Tph * Tph * Kw * Kw / Sr;
    var lamR = (function () {
      var bt = Math.max(r.rSlotTop, 0.0008), bb = Math.max(r.rSlotBot, 0.0008), h = dr, N = 60, A = h * (bt + bb) / 2, acc = 0, y, bw, a;
      for (var i = 0; i < N; i++) { y = (i + 0.5) / N * h; bw = bb + (bt - bb) * y / h; a = (bb * y + 0.5 * (bt - bb) * y * y / h) / A; acc += a * a / bw * (h / N); }
      var lip = 0.0005 / 0.0015 + 0.0005 / (0.5 * (0.0015 + bt));
      return acc + lip;
    })();
    var lamRing = 2.3 * De / (4 * Sr * L * Math.pow(Math.sin(Math.PI * p / Sr), 2)) * Math.log10(4.7 * De / (2 * (ringD + ringB)));
    var sdq = { 2: 0.025, 3: 0.014, 4: 0.010, 5: 0.008 }[q] || 0.007;
    var Xdiff_s = sdq * Xm, Xdiff_r_ref = 0.6 * sdq * Xm;
    var xrSlot = 2 * Math.PI * f * MU0 * L * lamR, xrEnd = 2 * Math.PI * f * MU0 * L * lamRing;
    var skx = Math.PI * p / Ss, ksk = Math.sin(skx) / skx;
    var Xskew = Xm * (1 - ksk * ksk);
    r.ksk = ksk; r.Xskew = Xskew;
    var xr = xrSlot + xrEnd;
    r.X2slot = k2 * xrSlot; r.X2end = k2 * xrEnd; r.X2diff = Xdiff_r_ref; r.X2skew = Xskew;
    r.rb = rb; r.rEq = rEq; r.rr = rr; r.k2 = k2; r.R2 = k2 * rr; r.X2 = k2 * xr + Xdiff_r_ref + Xskew; r.lamR = lamR; r.lamRing = lamRing;
    // losses data
    var ro = 7650;
    var Wt = Ss * wt * dsw * L * inp.ki * ro;
    var Wy = Math.PI * (Do - dcs) * dcs * L * inp.ki * ro;
    var fs = f / 50;
    var pFeT = inp.pfe15 * Math.pow(Bt13 / 1.5, 2) * Math.pow(fs, 1.3);
    var pFeY = inp.pfe15 * Math.pow(Bys / 1.5, 2) * Math.pow(fs, 1.3);
    var Pfe = 1.3 * (1.8 * pFeT * Wt + 1.5 * pFeY * Wy); // building factors on teeth / yoke
    r.Wt = Wt; r.Wy = Wy; r.Pfe = Pfe;
    var kfw = { 2: 1.5, 4: 1.0, 6: 0.8, 8: 0.7 }[poles]; if (!kfw) kfw = 0.6;
    r.Pfw = P * 0.0245 * Math.pow(Math.max(inp.kW, 0.2) / 1.5, -0.35) * Math.pow(ns * (1 - 0.03) / 1800, 0.8);
    r.Pst = 0.005 * P;
    r.Rc = 3 * Vph * Vph / Pfe;
    r.rhoCu = rhoCu;
    r.massCuS = 3 * Tph * Lmt * wire.area * 1e-6 * 8900;
    r.massFe = Wt + Wy + (Math.PI / 4 * (Dr * Dr) - Math.PI / 4 * Dsh * Dsh) * L * inp.ki * ro * 0.80;
    r.massRot = (Sr * Ab * L + 2 * Math.PI * De * Ae) * (inp.rotorMat === 'Cu' ? 8900 : 2700);
    r.Lover = L + 2 * (1.15 * tauc + 0.03);
    return r;
  }

  // circuit at slip s, returns operating quantities
  function circuit(r, V1, s) {
    var Z1 = cx(r.R1, r.X1), Zm = cpar(cx(r.Rc, 0), cx(0, r.Xm)), Z2 = cx(r.R2 / s, r.X2);
    var Zp = cpar(Zm, Z2), Zin = cadd(Z1, Zp);
    var I1 = cdiv(cx(V1, 0), Zin);
    var I2 = cmul(I1, cdiv(Zm, cadd(Zm, Z2)));
    var Pag = 3 * Math.pow(cabs(I2), 2) * r.R2 / s;
    var Pin = 3 * V1 * I1.r; // V1 real reference
    return { s: s, I1: cabs(I1), I2: cabs(I2), Pag: Pag, Pin: Pin, pf: I1.r / cabs(I1), Pmech: (1 - s) * Pag, T: Pag / (2 * Math.PI * r.ns / 60) };
  }
  function opPoint(r, V1, Pout) {
    var lo = 1e-5, hi = 0.5, mid;
    function pout(s) { var c = circuit(r, V1, s); return c.Pmech - r.Pfw - r.Pst * Math.pow(Pout / (r.Pn || Pout), 0) ; }
    var smax = 0.3, best = 0, bp = -1e18;
    for (var i = 1; i <= 300; i++) { var s0 = i / 300 * 0.3; var pv = pout(s0); if (pv > bp) { bp = pv; best = s0; } }
    if (bp < Pout) return null; // cannot deliver
    hi = best;
    for (var it = 0; it < 80; it++) { mid = (lo + hi) / 2; if (pout(mid) < Pout) lo = mid; else hi = mid; }
    var c = circuit(r, V1, (lo + hi) / 2);
    c.Pout = c.Pmech - r.Pfw - r.Pst;
    return c;
  }
  function analyse(r, inp) {
    var V1 = r.Vph, P = inp.kW * 1000;
    r.Pn = P;
    var op = opPoint(r, V1, P);
    if (!op) { r.fail = true; r.warn.push('cannot_deliver'); return r; }
    r.op = op;
    r.s = op.s; r.nr = r.ns * (1 - op.s);
    var wr = 2 * Math.PI * r.nr / 60;
    r.Tn = P / wr;
    var Pcu1 = 3 * op.I1 * op.I1 * r.R1;
    var Pcu2 = 3 * op.I2 * op.I2 * r.R2;
    var Ploss = Pcu1 + Pcu2 + r.Pfe + r.Pfw + r.Pst;
    r.Pcu1 = Pcu1; r.Pcu2 = Pcu2; r.Ploss = Ploss; r.Pin = P + Ploss;
    r.etaC = P / (P + Ploss);
    r.pfC = op.pf; r.I1 = op.I1; r.IlineC = r.conn === 'star' ? op.I1 : op.I1 * Math.sqrt(3);
    r.Pin2 = op.Pin;
    // curves
    var curve = [], Tmax = 0, sm = 0;
    for (var i = 0; i <= 200; i++) { var s = Math.max(i / 200, 0.0005); var c = circuit(r, V1, s); curve.push({ s: s, n: r.ns * (1 - s), T: c.T, I: r.conn === 'star' ? c.I1 : c.I1 * Math.sqrt(3) }); if (c.T > Tmax) { Tmax = c.T; sm = s; } }
    var cs = circuit(r, V1, 1);
    r.curve = curve; r.Tmax = Tmax; r.sMax = sm; r.Tst = cs.T; r.Ist = r.conn === 'star' ? cs.I1 : cs.I1 * Math.sqrt(3);
    var Z1 = cx(r.R1, r.X1), Zm = cpar(cx(r.Rc, 0), cx(0, r.Xm)); var Iop = cdiv(cx(V1, 0), cadd(Z1, cpar(Zm, cx(r.R2 / op.s, r.X2))));
    var E1 = cx(V1 - (Iop.r * r.R1 - Iop.i * r.X1), -(Iop.r * r.X1 + Iop.i * r.R1)); r.keC = cabs(E1) / V1;
    r.TstPu = r.Tst / r.Tn; r.TmaxPu = Tmax / r.Tn; r.IstPu = r.Ist / r.IlineC; r.IstPh = r.conn === 'star' ? r.Ist : r.Ist / Math.sqrt(3);
    // load curve
    var load = [];
    [0.25, 0.5, 0.75, 1.0, 1.25].forEach(function (k) {
      var o = opPoint(r, V1, P * k); if (!o) return;
      var pc1 = 3 * o.I1 * o.I1 * r.R1, pc2 = 3 * o.I2 * o.I2 * r.R2, pst = r.Pst * k * k;
      var po = P * k; var pl = pc1 + pc2 + r.Pfe + r.Pfw + pst;
      load.push({ k: k, eta: po / (po + pl), pf: o.pf, s: o.s, I: r.conn === 'star' ? o.I1 : o.I1 * Math.sqrt(3) });
    });
    r.load = load;
    r.AJ = (6 * r.Tph * r.I1 / (Math.PI * r.D)) / 1000 * (r.I1 / r.wire.area); // A*J in A^2/mm^3
    r.acAct = 6 * r.Tph * r.I1 / (Math.PI * r.D);
    r.Jr = r.Ib / (r.Ab * 1e6);
    r.Jrate = r.I1 / r.wire.area;
    // checks
    var w = r.warn;
    if (r.Bt > 1.85) w.push('tooth_sat'); if (r.ByAct > 1.6) w.push('yoke_sat');
    if (r.satK > 0.6) w.push('sat_high');
    if (r.Im / r.I1 > 0.65) w.push('im_high');
    if (r.TmaxPu < 1.6) w.push('tmax_low');
    if (r.s > 0.08 && inp.kW > 3) w.push('slip_high');
    if (Math.abs(r.etaC - r.etaA) > 0.03) w.push('eta_diff');
    if (r.TstPu < 1.2) w.push('tst_low');
    if (r.AJ > 250) w.push('thermal_high');
    if (inp.kW > 250 && inp.V < 1000) w.push('lv_big');
    r.Pshaft = P;
    return r;
  }

  function designIM(inp0) {
    var inp = {}; var d = defaults(inp0.kW, inp0.poles, inp0.V, inp0.f);
    for (var k in d) inp[k] = d[k];
    for (var k2 in inp0) if (inp0[k2] !== undefined && inp0[k2] !== null && inp0[k2] !== '') inp[k2] = inp0[k2];
    var st = STEELS[inp.steel];
    if (st) { if (!(inp0.pfe15 > 0)) inp.pfe15 = st.pfe15; if (!(inp0.ki > 0)) inp.ki = st.ki; }
    var P = inp.kW * 1000, ns = 120 * inp.f / inp.poles;
    var fixedEta = inp0.eff != null && inp0.eff !== '', fixedPf = inp0.pf != null && inp0.pf !== '';
    var eta = fixedEta ? +inp0.eff : typEta(inp.kW, inp.poles), pf = fixedPf ? +inp0.pf : typPf(inp.kW, inp.poles);
    var curGiven = inp0.current > 0;
    if (curGiven && !(fixedEta && fixedPf)) {
      var ep = P / (Math.sqrt(3) * inp.V * inp0.current);
      if (fixedPf) { eta = clamp(ep / pf, 0.5, 0.98); }
      else if (fixedEta) { pf = clamp(ep / eta, 0.4, 0.98); }
      else { eta = typEta(inp.kW, inp.poles); pf = ep / eta; if (pf > 0.95) { pf = 0.95; eta = clamp(ep / pf, 0.5, 0.98); } if (pf < 0.5) { pf = 0.5; eta = clamp(ep / pf, 0.5, 0.98); } }
      fixedEta = fixedPf = true; inp.currentUsed = true;
    }
    var sT = (inp0.speed > 0 && inp0.speed < ns && inp0.speed > 0.8 * ns) ? 1 - inp0.speed / ns : null;
    var r = null;
    for (var it = 0; it < 14; it++) {
      r = designOnce(inp, eta, pf); r.etaA = eta; r.pfA = pf; r.iter = it + 1;
      analyse(r, inp);
      if (r.fail) break;
      var conv = true;
      if (r.keC && Math.abs(r.keC - inp.Eratio) > 0.002) { inp.Eratio = clamp(inp.Eratio + 0.7 * (r.keC - inp.Eratio), 0.85, 0.99); conv = false; }
      if (!(fixedEta && fixedPf)) {
        var e2 = fixedEta ? eta : eta + 0.7 * (r.etaC - eta), p2 = fixedPf ? pf : pf + 0.7 * (r.pfC - pf);
        if (Math.abs(e2 - eta) > 0.002 || Math.abs(p2 - pf) > 0.01) conv = false;
        eta = clamp(e2, 0.5, 0.98); pf = clamp(p2, 0.4, 0.97);
      }
      if (sT) {
        if (Math.abs(r.s - sT) > 0.0004) {
          conv = false;
          var nd = clamp(inp.deltaB * Math.pow(sT / r.s, 0.9), 1.2, 9);
          if (nd === inp.deltaB) { r.warn.push('slip_target'); } else inp.deltaB = nd;
        }
      }
      if (conv) break;
    }
    r.inp = inp; r.typEta = typEta(inp.kW, inp.poles); r.typPf = typPf(inp.kW, inp.poles);
    r.fixed = { eta: fixedEta, pf: fixedPf }; r.sT = sT; r.givenCurrent = inp0.current > 0 ? inp0.current : null; r.givenSpeed = inp0.speed > 0 ? inp0.speed : null;
    return r;
  }
  function steelList() { return Object.keys(STEELS); }
  return { pickWire: pickWire, clamp: clamp, lerp: lerp, MU0: MU0, designIM: designIM, STEELS: STEELS, steelList: steelList, defaults: defaults, typEta: typEta, typPf: typPf, atOf: atOf, circuit: circuit };
})();
if (typeof module !== 'undefined') module.exports = Eng;
