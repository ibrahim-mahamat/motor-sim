/* Motor Design Pro - PM machines: PMSM (surface magnets, sinusoidal drive) and BLDC (surface magnets, 120 deg trapezoidal drive).
   Classical sizing (shear-stress output equation, dq model / trapezoidal EMF model). Not FEA. */
(function () {
  var E = Eng, clamp = E.clamp, lerp = E.lerp, MU0 = E.MU0;
  var MAGNETS = { 'NdFeB N35SH': { Br: 1.17, mur: 1.05, tc: 0.0012, dens: 7500, Hcj: 1990 }, 'NdFeB N38SH': { Br: 1.22, mur: 1.05, tc: 0.0012, dens: 7500, Hcj: 1990 }, 'NdFeB N42SH': { Br: 1.30, mur: 1.05, tc: 0.0012, dens: 7500, Hcj: 1990 }, 'SmCo Sm2Co17 (R28)': { Br: 1.04, mur: 1.05, tc: 0.0004, dens: 8400, Hcj: 2000 }, 'Ferrite Y30': { Br: 0.39, mur: 1.05, tc: 0.002, dens: 4800, Hcj: 280 } };
  function magList() { return Object.keys(MAGNETS); }
  function typEtaPM(kW) { return clamp(lerp(Math.log(Math.max(kW, 0.05)), [Math.log(0.05), Math.log(0.2), Math.log(1), Math.log(3), Math.log(10), Math.log(50), Math.log(300)], [0.72, 0.82, 0.88, 0.91, 0.935, 0.955, 0.97]), 0.6, 0.98); }
  function defaultsPM(kind, kW, poles, V, n) {
    var lg = Math.log10(Math.max(kW, 0.05));
    return {
      kind: kind, kW: kW, poles: poles, V: V, n: n,
      eff: null, Bg: 0.75, alphaP: kind === 'bldc' ? 0.85 : 0.80,
      ac: clamp(16000 + 8000 * lg, 10000, 45000), LT: poles <= 2 ? 1.5 : 1.0,
      delta: clamp(6.0 - 0.8 * lg, 3.5, 7), Bts: 1.6, Bys: 1.4, Bcr: 1.5, Kf: 0.42, ki: 0.95, steel: 'M470-50A', pfe15: 4.7,
      magnet: 'NdFeB N38SH', Tmag: 100, Tref: 100, b0s: 2.5, Imax: 2.5, Vsw: 1.5, k_leak: 1.05
    };
  }
  function cplx(r, i) { return { r: r, i: i || 0 }; }
  function designPM(inp0) {
    var inp = {}, d = defaultsPM(inp0.kind, inp0.kW, inp0.poles, inp0.V, inp0.n);
    for (var k in d) inp[k] = d[k];
    for (var k2 in inp0) if (inp0[k2] !== undefined && inp0[k2] !== null && inp0[k2] !== '') inp[k2] = inp0[k2];
    var st = E.STEELS[inp.steel]; if (st) { if (!(inp0.pfe15 > 0)) inp.pfe15 = st.pfe15; if (!(inp0.ki > 0)) inp.ki = st.ki; }
    var mg = MAGNETS[inp.magnet] || MAGNETS['NdFeB N38SH'];
    var r = { warn: [], kind: inp.kind, inp: inp, mag: mg };
    var P = inp.kW * 1000, poles = inp.poles, p = poles / 2, n = inp.n, wm = 2 * Math.PI * n / 60, f = p * n / 60, we = 2 * Math.PI * f;
    var bldc = inp.kind === 'bldc';
    var eta = inp0.eff > 0 ? (inp0.eff > 1 ? inp0.eff / 100 : inp0.eff) : typEtaPM(inp.kW);
    var Tout = P / wm;
    r.f = f; r.wm = wm; r.Tout = Tout; r.etaA = eta;
    // magnet and gap flux density
    var Br = mg.Br * (1 - mg.tc * (inp.Tmag - 20));
    var Bg = inp.Bg;
    if (Bg > 0.8 * Br) { Bg = 0.8 * Br; r.warn.push('bg_limited'); }
    r.Br = Br; r.Bg = Bg;
    var B1 = 4 / Math.PI * Bg * Math.sin(inp.alphaP * Math.PI / 2);
    r.B1 = B1;
    var Kw = 0.955, eiter = 0;
    var D, L, tau, lg, q, Ss, ys, Kd, Kp, chord, Tph, Zs, wire, Iph, Vph, Eph, R1, Lmt;
    // dimensions by shear stress
    var Tem = Tout / (eta * 1.0) * (eta + (1 - eta) * 0.3); // electromagnetic torque (shaft + part of the losses)
    var Arms = inp.ac;
    var D2L = Tem / (1.11 * Kw * B1 * Arms);
    D = Math.cbrt(D2L * poles / (inp.LT * Math.PI)); D = Math.round(D * 1000) / 1000;
    tau = Math.PI * D / poles; L = Math.round(inp.LT * tau * 1000) / 1000;
    lg = Math.max(0.0005, Math.round((0.4 + 1.2 * Math.sqrt(D * L) * 1) * 1e-3 * 1e4) / 1e4);
    if (inp.gap > 0) lg = inp.gap / 1000;
    var ysT = (9 + 2.5 * Math.log10(Math.max(inp.kW, 0.05))) * 1e-3;
    q = clamp(Math.round(Math.PI * D / (3 * poles * ysT)), 1, 5);
    if (inp.Ss > 0) q = Math.max(1, Math.round(inp.Ss / (3 * poles)));
    Ss = 3 * q * poles; ys = Math.PI * D / Ss; var gam = 60 / q;
    chord = q === 1 ? 3 : 3 * q - 1; var alpha = q === 1 ? 0 : 180 / (3 * q);
    Kd = Math.sin(q * gam / 2 * Math.PI / 180) / (q * Math.sin(gam / 2 * Math.PI / 180));
    Kp = Math.cos(alpha / 2 * Math.PI / 180); Kw = Kd * Kp;
    var kc = ys / (ys - (Math.pow(inp.b0s * 1e-3 / (lg + 0.0), 2) / (5 + inp.b0s * 1e-3 / lg)) * lg); // Carter on stator side only (smooth rotor)
    var hm = mg.mur * kc * lg * Bg * inp.k_leak / Math.max(Br - Bg * inp.k_leak, 0.05);
    hm = Math.max(0.0015 * 0 + 0.001, Math.round(hm * 1e4) / 1e4);
    var ge = kc * lg + hm / mg.mur;
    r.hm = hm; r.ge = ge; r.Kc = kc;
    // currents
    var Vph0 = bldc ? inp.V : inp.V / Math.sqrt(3);
    // winding turns by bisection on voltage limit
    var Phi1 = B1 * D * L / p, rhoCu = 2.1e-8 * (1 + 0.0039 * (inp.Tref - 75));
    var Dsl = D, tauc = tau * chord / (3 * q);
    Lmt = 2 * L + 2 * (1.15 * tauc) + 0.06;
    var EtaE = eta, Pem = P / Math.max(EtaE, 0.5) * (1 - 0.0);
    function perf(Tp, ca) {
      var a_s = ca; // copper area mm2
      var R = rhoCu * Lmt * Tp / (a_s * 1e-6);
      var out = { R: R };
      if (!bldc) {
        var psi = Kw * Tp * Phi1;
        var Lm = 6 * MU0 * Math.pow(Kw * Tp, 2) * tau * L / (Math.PI * Math.PI * p * ge);
        var iq = Tem / (1.5 * p * psi);
        var Vd = -we * Lm * iq * 1.0, Vq = R * iq + we * psi;
        out.psi = psi; out.Lm = Lm; out.iq = iq; out.V = Math.hypot(Vd, Vq) / Math.SQRT2; out.I = iq / Math.SQRT2;
      } else {
        var Ef = Kw * Tp * Bg * L * D * wm; // flat-top EMF per phase (V)
        var Iq = Tem * wm / (2 * Ef);
        out.Ef = Ef; out.I = Iq; out.V = 2 * Ef + 2 * Iq * R + inp.Vsw;
      }
      return out;
    }
    var Tlo = 5, Thi = 4000, Tp = 100, ca = 1, o;
    for (var it = 0; it < 80; it++) {
      Tp = 0.5 * (Tlo + Thi);
      var Itmp = (bldc ? P / Math.max(eta, .5) / inp.V : P / (Math.sqrt(3) * inp.V * eta * 0.95));
      var Ic = Itmp; ca = Math.max(Ic, 0.01) / inp.delta;
      o = perf(Tp, ca);
      // recompute copper area from actual current for consistency
      ca = Math.max(o.I, 0.01) / inp.delta; o = perf(Tp, ca);
      var Vt = bldc ? inp.V : Vph0;
      if (o.V < Vt) Tlo = Tp; else Thi = Tp;
    }
    // round to integer conductors per slot (even, double layer)
    Zs = Math.max(2, 2 * Math.round(6 * Tp / Ss / 2)); Tph = Zs * Ss / 6;
    ca = Math.max(perf(Tph, 1).I, 0.01) / inp.delta;
    o = perf(Tph, ca);
    Iph = o.I; wire = E.pickWire(Iph / inp.delta);
    ca = wire.area; o = perf(Tph, ca); Iph = o.I;
    R1 = o.R;
    r.D = D; r.L = L; r.tau = tau; r.lg = lg; r.q = q; r.Ss = Ss; r.ys = ys; r.chord = chord; r.Kd = Kd; r.Kp = Kp; r.Kw = Kw; r.Tph = Tph; r.Zs = Zs; r.wire = wire; r.Lmt = Lmt; r.R1 = R1; r.Iph = Iph; r.Phi1 = Phi1;
    r.Vph0 = Vph0; r.Tem = Tem;
    // slots
    var Bgp = Bg; var wt = Bgp * inp.alphaP * 0 + Bg * ys / (inp.Bts * inp.ki);
    var Aslot = Zs * wire.area / inp.Kf * 1e-6;
    var a2 = Math.PI / Ss, b2 = Math.PI * D / Ss - wt;
    var dsw = (-b2 + Math.sqrt(b2 * b2 + 4 * a2 * Aslot)) / (2 * a2);
    var hOpen = 0.001, hWedge = 0.0015, dst = dsw + hOpen + hWedge;
    var Phip = Bg * inp.alphaP * tau * L; // flux per pole
    var dcs = Phip / (2 * inp.Bys * L * inp.ki);
    var Do = D + 2 * dst + 2 * dcs;
    r.wt = wt; r.Aslot = Aslot; r.dsw = dsw; r.dst = dst; r.hOpen = hOpen; r.hWedge = hWedge; r.dcs = dcs; r.Do = Do; r.Phip = Phip;
    r.slotWdgW0 = Math.PI * (D + 2 * (hOpen + hWedge)) / Ss - wt; r.slotRootW = Math.PI * (D + 2 * dst) / Ss - wt; r.bs = Math.PI * (D + dsw) / Ss - wt;
    if (dsw / r.bs > 6) r.warn.push('slot_deep');
    // rotor
    var Dr = D - 2 * lg, Dm = Dr - 2 * hm; r.Dr = Dr; r.Dm = Dm;
    var dcr = Phip / (2 * inp.Bcr * L * inp.ki); r.dcr = dcr;
    var Dsh = Math.cbrt(16 * Tout / (Math.PI * 40e6)); Dsh = Math.ceil(Dsh * 1000 / 2) * 2 / 1000;
    r.Dsh = Dsh; r.DshRotorSolid = Dm - 2 * dcr <= Dsh; // solid or laminated rotor core
    r.Dcore = Math.max(Dm - 2 * dcr, Dsh);
    r.magArcMech = inp.alphaP * 360 / poles; r.magArcLen = inp.alphaP * Math.PI * (Dr - hm) / poles;
    r.Vmag = inp.alphaP * Math.PI * (Dr - hm) * hm * L * poles / poles * poles / 1; // total = alpha*pi*Dm_mean*hm*L
    r.Vmag = inp.alphaP * Math.PI * (Dr - hm) * hm * L; r.massMag = r.Vmag * mg.dens;
    // inductances and emf
    r.psi = Kw * Tph * Phi1;
    var Lm = 6 * MU0 * Math.pow(Kw * Tph, 2) * tau * L / (Math.PI * Math.PI * p * ge);
    var lamS = (dsw / (3 * Math.max(r.bs, 0.002)) * 0.85 + hWedge / Math.max(r.bs, 0.002) * 0.9 + hOpen / (inp.b0s * 1e-3));
    var Lslot = MU0 * L * lamS * 2 * Tph * Tph / (p * q);
    var Lend = MU0 * L * (0.34 * (q / L) * (1.15 * tauc + 0.05 - 0.64 * tauc)) * 2 * Tph * Tph / (p * q);
    var Ldif = (({ 1: 0.03, 2: 0.025, 3: 0.014, 4: 0.01 }[q]) || 0.008) * Lm;
    var Ll = Lslot + Lend + Ldif, Ls = Lm + Ll;
    r.Lm = Lm; r.Lslot = Lslot; r.Lend = Lend; r.Ldif = Ldif; r.Ll = Ll; r.Ls = Ls;
    // iron
    var ro = 7650, Wt = Ss * wt * dsw * L * inp.ki * ro, Wy = Math.PI * (Do - dcs) * dcs * L * inp.ki * ro;
    var fs = f / 50;
    var Btm = Bg * ys / (wt * inp.ki), Bym = Phip / (2 * dcs * L * inp.ki);
    r.Bt = Btm; r.By = Bym; r.Wt = Wt; r.Wy = Wy;
    r.Pfe = 1.8 * inp.pfe15 * Math.pow(Btm / 1.5, 2) * Math.pow(fs, 1.3) * Wt + 1.5 * inp.pfe15 * Math.pow(Bym / 1.5, 2) * Math.pow(fs, 1.3) * Wy;
    r.Pfw = P * 0.008 * Math.pow(Math.max(n, 300) / 3000, 1.2) * Math.pow(Math.max(inp.kW, 0.2) / 3, -0.1);
    r.Pmag = 0.0 * P; // magnet eddy losses neglected
    r.Pst = 0.005 * P;
    r.massCu = 3 * Tph * Lmt * wire.area * 1e-6 * 8900; r.massFe = Wt + Wy + (Math.PI / 4 * r.Dcore * r.Dcore) * L * inp.ki * ro; r.rhoCu = rhoCu;
    r.Lover = L + 2 * (1.15 * tauc + 0.03);
    // operating point
    if (!bldc) {
      var iq = Tem / (1.5 * p * r.psi), Vd = -we * Ls * iq, Vq = R1 * iq + we * r.psi;
      r.iq = iq; r.Ipk = iq; r.I1 = iq / Math.SQRT2; r.Vph = Math.hypot(Vd, Vq) / Math.SQRT2; r.Vl = r.Vph * Math.sqrt(3);
      var Eq = we * r.psi / Math.SQRT2; r.Eph = Eq; r.Vlrat = r.Vph / Vph0;
      var phiV = Math.atan2(Vd, Vq); r.pf = Math.cos(phiV - 0); // id=0: current along q, voltage angle delta
      r.pf = Math.cos(Math.atan2(-Vd, Vq)); r.pfC = r.pf;
      r.Pcu = 3 * r.I1 * r.I1 * R1;
      r.Pin = P + r.Pcu + r.Pfe + r.Pfw + r.Pst; r.etaC = P / r.Pin; r.Tn = Tout;
      r.KeLL = Math.sqrt(3) * Eq / (n / 1000); r.Kt = 1.5 * p * r.psi; // V(rms LL)/krpm, N.m/A(pk)
      r.Xs = we * Ls; r.Xd = r.Xs;
    } else {
      var Ef = Kw * Tph * Bg * L * D * wm, I = Tem * wm / (2 * Ef);
      r.Ef = Ef; r.Iq = I; r.I1 = I * Math.sqrt(2 / 3); r.Ipk = I; r.IdcRated = I;
      r.Vdc = 2 * Ef + 2 * I * R1 + inp.Vsw; r.Vph = r.Vdc; r.Vl = r.Vdc;
      r.Pcu = 2 * I * I * R1; r.Pin = P + r.Pcu + r.Pfe + r.Pfw + r.Pst; r.etaC = P / r.Pin; r.pfC = 1; r.Tn = Tout;
      r.KeLL = 2 * Ef / wm; r.Kt = 2 * Ef / wm; // V*s/rad (line-line), N.m/A
      r.KeLLkrpm = r.KeLL * (1000 * 2 * Math.PI / 60);
      r.Eph = Ef; r.IdcIn = r.Pin / r.Vdc;
    }
    r.etaA2 = eta;
    // curves
    r.curveTn = []; r.load = [];
    var Imax = inp.Imax * r.Ipk;
    if (!bldc) {
      for (var i = 0; i <= 60; i++) {
        var nn = n * 2.0 * i / 60, w = 2 * Math.PI * (nn / 60) * p, best = 0;
        var Vlim = Math.SQRT2 * Vph0 * 1.0; // phase peak
        for (var b = 0; b <= 80; b++) {
          var beta = b * Math.PI / 2 / 80 * 0.999;
          var Ipk = Imax, id = -Ipk * Math.sin(beta), iqq = Ipk * Math.cos(beta);
          var vd = R1 * id - w * Ls * iqq, vq = R1 * iqq + w * (Ls * id + r.psi);
          if (Math.hypot(vd, vq) <= Vlim) { best = 1.5 * p * r.psi * iqq; break; }
        }
        r.curveTn.push({ n: nn, T: best });
      }
    } else {
      var Rll = 2 * R1;
      for (var i2 = 0; i2 <= 60; i2++) {
        var nn2 = n * 1.4 * i2 / 60, w2 = 2 * Math.PI * nn2 / 60, Ii = Math.max(0, (r.Vdc - r.KeLL * w2 - inp.Vsw) / Rll);
        Ii = Math.min(Ii, Imax);
        r.curveTn.push({ n: nn2, T: r.Kt * Ii });
      }
    }
    [0.25, 0.5, 0.75, 1.0, 1.25].forEach(function (kk) {
      var T2 = Tout * kk, Ii2, pc, Pfw2 = r.Pfw, Pst2 = r.Pst * kk * kk, Pe = Tem * kk * wm;
      if (!bldc) { Ii2 = (T2 / (eta * 1.0) * (eta + (1 - eta) * 0.3)) / (1.5 * p * r.psi); pc = 3 * (Ii2 / Math.SQRT2) * (Ii2 / Math.SQRT2) * R1; }
      else { Ii2 = (T2 / (eta) * (eta + (1 - eta) * 0.3)) * wm / (2 * r.Ef); pc = 2 * Ii2 * Ii2 * R1; }
      var po = T2 * wm, tot = po + pc + r.Pfe + Pfw2 + Pst2; r.load.push({ k: kk, eta: po / tot });
    });
    // checks
    var w = r.warn;
    if (Btm > 1.85) w.push('tooth_sat'); if (Bym > 1.7) w.push('yoke_sat');
    if (Math.abs(r.Vph - Vph0) / Vph0 > 0.08 && !bldc) w.push('v_mismatch');
    if (hm < 0.0012) w.push('mag_thin');
    if (!bldc && r.Vph > Vph0 * 1.05) w.push('v_over');
    r.AJ = (6 * Tph * r.I1 / (Math.PI * D)) / 1000 * (r.I1 / wire.area); r.acAct = 6 * Tph * r.I1 / (Math.PI * D); r.Jrate = r.I1 / wire.area;
    if (r.AJ > 300) w.push('thermal_high');
    if (Math.abs(r.etaC - eta) > 0.04) w.push('eta_diff');
    if (n > 12000) w.push('hi_speed');
    r.cog = (function g(a, b) { return b ? g(b, a % b) : a; })(Ss, poles); r.cogCycles = Ss * poles / r.cog;
    r.fail = false;
    return r;
  }
  Eng.designPM = designPM; Eng.magList = magList; Eng.MAGNETS = MAGNETS;
})();
