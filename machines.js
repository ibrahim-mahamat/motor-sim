/* Motor Sim - machine models: build the FEA geometry from a Motor Design Pro result object. */
var Machines = (function () {
  var F = FEA;
  function gcd(a, b) { a = Math.round(a); b = Math.round(b); while (b) { var t = a % b; a = b; b = t; } return a; }
  var BELT = [['a', 1], ['c', -1], ['b', 1], ['a', -1], ['c', 1], ['b', -1]];
  function phaseOfSlot(k, Ss, p) { // top-layer phase of global slot k: [phase index 0..2, sign]
    k = ((k % Ss) + Ss) % Ss;
    var ae = (k + 0.5) * p * 360 / Ss, belt = Math.floor((ae % 360) / 60) % 6, b = BELT[belt];
    return [{ a: 0, b: 1, c: 2 }[b[0]], b[1]];
  }
  /* shared stator slot geometry: returns a matAt-style classifier for the stator region (rc >= R bore)
     ring: {R, rTop, rBot, Ro, b0rad, slotPitchAng, open(mat 0 iron 3), slotWdgW0, slotRootW, Ss}
     slot ids: k*2 + layer (layer 0 upper) */
  function statorMat(r) {
    var R = r.D / 2, Ro = r.Do / 2, rTop = R + r.hOpen + r.hWedge, rBot = R + r.dst, Ro2 = r.Do / 2;
    var slotPitchAng = 2 * Math.PI / r.Ss;
    return function (rc, th) {
      if (rc < rTop) { // slot opening / wedge zone
        var s = th / slotPitchAng, f = s - Math.floor(s), d = Math.abs(f - 0.5) * slotPitchAng * R;
        if (d < r.inp.b0s * 1e-3 / 2) return { mat: 0, sat: false };
        return { mat: 3, sat: true };
      }
      if (rc < rBot) {
        var s2 = th / slotPitchAng, k2 = Math.floor(s2), f2 = s2 - k2, d2 = Math.abs(f2 - 0.5) * slotPitchAng * rc;
        var wsl = r.slotWdgW0 + (r.slotRootW - r.slotWdgW0) * (rc - rTop) / (rBot - rTop);
        if (d2 < wsl / 2) { var layer = (rc < (rTop + rBot) / 2) ? 0 : 1; return { mat: 4, sat: false, nu: F.NUAIR, slot: k2 * 2 + layer }; }
        return { mat: 3, sat: true };
      }
      return { mat: 3, sat: true };
    };
  }
  /* ---------- induction machine (squirrel cage, imposed bar currents from the circuit model) ---------- */
  function im(r, opt) {
    opt = opt || {};
    var Ss = r.Ss, Sr = r.Sr, poles = r.inp.poles, p = poles / 2;
    var g = gcd(gcd(Ss, poles), Sr), pps = poles / g, sgn = (pps % 2) ? -1 : 1;
    var R = r.D / 2, Rr = r.Dr / 2, Rsh = Math.max(r.Dsh / 2, 0.003), Ro = r.Do / 2;
    var rTop = R + r.hOpen + r.hWedge, rBot = R + r.dst;
    var rBt = Rr - r.bridge, rBb = rBt - r.dr;
    var slotPitchAng = 2 * Math.PI / Ss, barPitch = 2 * Math.PI / Sr;
    var thMax = 2 * Math.PI / g;
    var NT = opt.NT || Math.max(90, Math.round(thMax * 144 / Math.PI));
    var keys = [Rsh, rBb, rBt, R, rTop, rBot, Ro];
    var nc = [Math.max(5, Math.round((rBb - Rsh) / 0.0025)), 4, Math.max(6, Math.round((R - rBt) / 8e-5)), 2, Math.max(4, Math.round((rBot - rTop) / 0.0016)), Math.max(3, Math.round((Ro - rBot) / 0.0025))];
    var M = F.build({ Rkeys: keys, ncell: nc, NT: NT, thMax: thMax, sgn: sgn, L: r.L, g: g });
    M.r = r; M.type = 'im'; M.Ss = Ss; M.Sr = Sr; M.p = p; M.g = g; M.Rg = [Rr, R];
    M.thetaR = 0; M.lastAT = null;
    var st = statorMat(r);
    var nBarSec = Sr / g;
    function matAt(rc, th) {
      if (rc < rBb) return { mat: 5, sat: true }; // rotor core
      if (rc < rBt) { // rotor bars
        var u = th - M.thetaR; u = ((u % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        var s = u / barPitch, k = Math.floor(s), f = s - k, d = Math.abs(f - 0.5) * barPitch * rc;
        var wb = r.rSlotBot + (r.rSlotTop - r.rSlotBot) * (rc - rBb) / (rBt - rBb);
        if (d < wb / 2) return { mat: 6, sat: false, nu: F.NUAIR, slot: Ss * 2 + ((k % nBarSec) ) };
        return { mat: 5, sat: true };
      }
      if (rc < Rr) return { mat: 5, sat: true }; // closed-slot bridge (iron, saturates)
      if (rc < R) return { mat: 0, sat: false }; // air gap
      return st(rc, th);
    }
    M.matAt = matAt;
    M.setRotor = function (thm) { M.thetaR = thm; F.assign(M, matAt); if (M.lastArgs) M.applyCurrents.apply(null, M.lastArgs); };
    // I1pk: stator phase peak current; delta: stator current angle (time); Ibpk: rotor bar peak current (0 for no-load);
    // phiBar0: rotor current wave angle, phiBar0 = p*theta0 + beta with beta = pi/2 + atan(X2/(R2/s))
    M.applyCurrents = function (I1pk, delta, Ibpk, phiBar0) {
      M.lastArgs = [I1pk, delta, Ibpk, phiBar0];
      var AT = {}, SsSec = Ss / g, k, ph = [Math.cos(delta), Math.cos(delta - 2 * Math.PI / 3), Math.cos(delta + 2 * Math.PI / 3)];
      var Zs2 = r.Zs / 2;
      for (k = 0; k < SsSec; k++) {
        var t0 = phaseOfSlot(k, Ss, p), tb = phaseOfSlot(k - r.chord, Ss, p);
        AT[k * 2] = I1pk * ph[t0[0]] * t0[1] * Zs2;
        AT[k * 2 + 1] = -I1pk * ph[tb[0]] * tb[1] * Zs2;
      }
      for (k = 0; k < nBarSec; k++) {
        var al = barPitch * k + M.thetaR; // bar centre, global angle
        AT[Ss * 2 + k] = Ibpk * Math.cos(p * al - phiBar0);
      }
      M.lastAT = AT; F.setSources(M, AT);
    };
    M.fluxLinkage = function () {
      var lam = [0, 0, 0], SsSec = Ss / g, k, t, kk, sumA = {}, sumAr = {};
      for (t = 0; t < M.nt; t++) {
        var sl = M.slot[t]; if (sl < 0 || sl >= Ss * 2) continue;
        var m = 0;
        for (kk = 0; kk < 3; kk++) { var n = M.nid[t * 3 + kk]; if (n >= 0) m += M.nsg[t * 3 + kk] * M.A[n]; }
        m /= 3; sumA[sl] = (sumA[sl] || 0) + m * M.ar[t]; sumAr[sl] = (sumAr[sl] || 0) + M.ar[t];
      }
      for (k = 0; k < SsSec; k++) {
        var t0 = phaseOfSlot(k, Ss, p), tb = phaseOfSlot(k - r.chord, Ss, p);
        lam[t0[0]] += t0[1] * r.Zs / 2 * r.L * sumA[k * 2] / sumAr[k * 2];
        lam[tb[0]] += -tb[1] * r.Zs / 2 * r.L * sumA[k * 2 + 1] / sumAr[k * 2 + 1];
      }
      return [lam[0] * g, lam[1] * g, lam[2] * g];
    };
    // fundamental gap-field angle from a gap Br profile (for the rotor current reference)
    M.gapFund = function () {
      var pr = F.gapProfile(M, (R + Rr) / 2), C = 0, S = 0, j, th;
      for (j = 0; j < pr.th.length; j++) { th = pr.th[j]; C += pr.Br[j] * Math.cos(p * th); S += pr.Br[j] * Math.sin(p * th); }
      var B1 = 2 * Math.hypot(C, S) / pr.th.length;
      return { B1: B1, th0: Math.atan2(S, C) / p };
    };
    M.gapTorque = function () { var ra = Rr + 0.02 * (R - Rr), rb = R - 0.02 * (R - Rr); return F.torque(M, ra, rb); };
    M.setRotor(0);
    return M;
  }
  /* ---------- PM machine (surface magnets, distributed 3-phase winding) ---------- */
  function pm(r, opt) {
    opt = opt || {};
    var Ss = r.Ss, poles = r.inp.poles, p = poles / 2, g = gcd(Ss, poles), pps = poles / g, sgn = (pps % 2) ? -1 : 1;
    var R = r.D / 2, Rr = r.Dr / 2, Rm = r.Dm / 2, Rsh = Math.max(r.Dsh / 2, 0.003), Ro = r.Do / 2;
    var rTop = R + r.hOpen + r.hWedge, rBot = R + r.dst;
    var slotPitchAng = 2 * Math.PI / Ss, open = (r.inp.b0s * 1e-3) / R;
    var cps = opt.cps || Math.max(12, Math.min(28, Math.ceil(3 * slotPitchAng / open)));
    var tgt = opt.rcell || (Ro - Rsh) / 48;
    var keys = [Rsh, Rm, Rr, R, rTop, rBot, Ro];
    var nc = [Math.max(4, Math.round((Rm - Rsh) / tgt)), 2, 8, 3, Math.max(4, Math.round((rBot - rTop) / (tgt * 0.7))), Math.max(3, Math.round((Ro - rBot) / tgt))];
    var M = F.build({ Rkeys: keys, ncell: nc, NT: (Ss / g) * cps, thMax: 2 * Math.PI / g, sgn: sgn, L: r.L, g: g });
    M.r = r; M.type = 'pm'; M.Ss = Ss; M.p = p; M.g = g; M.Rg = [Rr, R];
    var mg = r.mag, Brm = r.Br, nuM = 1 / (F.MU0 * mg.mur);
    var tau = Math.PI / p, arc = r.magArcMech * Math.PI / 180;
    M.thetaR = 0; M.lastAT = null;
    var Zs2 = r.Zs / 2;
    function matAt(rc, th) {
      if (rc < Rm) return { mat: 1, sat: true };
      if (rc < Rr) {
        var u = th - M.thetaR; u = ((u % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        var k = Math.floor(u / tau), w = u - k * tau;
        if (Math.abs(w - tau / 2) < arc / 2) return { mat: 2, sat: false, nu: nuM, Br: Brm, dir: 'r', sign: (k % 2 ? -1 : 1) };
        return { mat: 0, sat: false };
      }
      if (rc < R) return { mat: 0, sat: false };
      if (rc < rTop) {
        var s = th / slotPitchAng, f = s - Math.floor(s), d = Math.abs(f - 0.5) * slotPitchAng * R;
        if (d < r.inp.b0s * 1e-3 / 2) return { mat: 0, sat: false };
        return { mat: 3, sat: true };
      }
      if (rc < rBot) {
        var s2 = th / slotPitchAng, k2 = Math.floor(s2), f2 = s2 - k2, d2 = Math.abs(f2 - 0.5) * slotPitchAng * rc;
        var wsl = r.slotWdgW0 + (r.slotRootW - r.slotWdgW0) * (rc - rTop) / (rBot - rTop);
        if (d2 < wsl / 2) { var layer = (rc < (rTop + rBot) / 2) ? 0 : 1; return { mat: 4, sat: false, nu: F.NUAIR, slot: k2 * 2 + layer }; }
        return { mat: 3, sat: true };
      }
      return { mat: 3, sat: true };
    }
    M.matAt = matAt;
    M.setRotor = function (thm) { M.thetaR = thm; F.assign(M, matAt); if (M.lastAT) M.applyCurrents(M.lastI, M.lastDelta); };
    M.applyCurrents = function (Ipk, delta) {
      M.lastI = Ipk; M.lastDelta = delta;
      var AT = {}, SsSec = Ss / g, k, ph = [Math.cos(delta), Math.cos(delta - 2 * Math.PI / 3), Math.cos(delta + 2 * Math.PI / 3)];
      for (k = 0; k < SsSec; k++) {
        var t0 = phaseOfSlot(k, Ss, p), tb = phaseOfSlot(k - r.chord, Ss, p);
        AT[k * 2] = Ipk * ph[t0[0]] * t0[1] * Zs2;
        AT[k * 2 + 1] = -Ipk * ph[tb[0]] * tb[1] * Zs2;
      }
      M.lastAT = AT; F.setSources(M, AT);
    };
    M.fluxLinkage = function () {
      var lam = [0, 0, 0], SsSec = Ss / g, k, t, kk, sumA = {}, sumAr = {};
      for (t = 0; t < M.nt; t++) {
        var sl = M.slot[t]; if (sl < 0) continue; var m = 0;
        for (kk = 0; kk < 3; kk++) { var n = M.nid[t * 3 + kk]; if (n >= 0) m += M.nsg[t * 3 + kk] * M.A[n]; }
        m /= 3; sumA[sl] = (sumA[sl] || 0) + m * M.ar[t]; sumAr[sl] = (sumAr[sl] || 0) + M.ar[t];
      }
      for (k = 0; k < SsSec; k++) {
        var t0 = phaseOfSlot(k, Ss, p), tb = phaseOfSlot(k - r.chord, Ss, p);
        lam[t0[0]] += t0[1] * Zs2 * r.L * sumA[k * 2] / sumAr[k * 2];
        lam[tb[0]] += -tb[1] * Zs2 * r.L * sumA[k * 2 + 1] / sumAr[k * 2 + 1];
      }
      return [lam[0] * g, lam[1] * g, lam[2] * g];
    };
    M.gapTorque = function () { var ra = Rr + 0.02 * (R - Rr), rb = R - 0.02 * (R - Rr); return F.torque(M, ra, rb); };
    M.dAxisE = function (thm) { return p * (thm + tau / 2); };
    M.setRotor(0);
    return M;
  }
  return { pm: pm, im: im, phaseOfSlot: phaseOfSlot, gcd: gcd };
})();
if (typeof module !== 'undefined') module.exports = Machines;
