/* Auto Design of slot counts / slot shape (RMxprt "Auto Design" style): evaluates candidate stator/rotor slot
   combinations with the full IM engine, scores them and returns the best plus the evaluated table and rationale. */
(function () {
  var E = Eng;
  function badSr(Ss, Sr, p) { // classical slot-combination rules (avoid synchronous cusps and strong parasitic torques)
    if (Sr === Ss) return true;
    var d = Math.abs(Ss - Sr);
    if (d === 2 * p || d === p || d === 1 || d === 2) return true;
    if (Sr === Ss + 2 * p || Sr === Ss + p) return true;
    if (Sr % (2 * p) === 0 && Ss % (2 * p) === 0 && d % (2 * p) === 0) return true;
    return false;
  }
  function score(r) {
    var s = 0;
    s += r.etaC * 100 * 1.0;
    s -= Math.max(0, r.Bt - 1.75) * 40 + Math.max(0, r.Btr - 1.85) * 40;
    s -= Math.max(0, (r.dsw / r.bs) - 5) * 4;
    s -= Math.abs(r.TstPu - 1.6) * 2 + (r.TmaxPu < 2 ? (2 - r.TmaxPu) * 6 : 0);
    s -= Math.max(0, r.IstPu - 7) * 3;
    s -= Math.max(0, 0.92 - r.pfC) * 30;
    s -= (r.warn || []).filter(function (w) { return ['rotor_root_tooth', 'sat_high', 'slot_deep', 'thermal_high'].indexOf(w) >= 0 }).length * 4;
    return s;
  }
  function tie(r){ return -Math.abs(r.Sr / r.Ss - 0.8) * 3 }
  function autoIM(inp) {
    var p = inp.poles / 2, base = null, tab = [];
    var userSs = inp.Ss > 0, userSr = inp.Sr > 0;
    var qs = userSs ? [Math.round(inp.Ss / (3 * inp.poles))] : [2, 3, 4, 5, 6];
    var best = null;
    qs.forEach(function (q) {
      var Ss = userSs ? inp.Ss : 3 * q * inp.poles;
      if (Ss < 12 || Ss > 120) return;
      var srs = [];
      if (userSr) srs = [inp.Sr]; else for (var d = 2; d <= 14; d++) { var c = Ss - d; if (c > 8 && !badSr(Ss, c, p)) srs.push(c); if (srs.length >= 3) break; }
      srs.forEach(function (Sr) {
        var i2 = {}; for (var k in inp) i2[k] = inp[k]; i2.Ss = Ss; i2.Sr = Sr;
        var r; try { r = E.designIM(i2) } catch (e) { return }
        if (!r || r.fail) return;
        var sc = score(r) + tie(r); tab.push({ Ss: Ss, Sr: Sr, q: q, sc: sc, eta: r.etaC, pf: r.pfC, Bt: r.Bt, Btr: r.Btr, ratio: r.dsw / r.bs, Tst: r.TstPu, Ist: r.IstPu, Tmax: r.TmaxPu, ys: r.ys * 1000, r: r });
        if (!best || sc > best.sc) best = tab[tab.length - 1];
      });
    });
    if (!best) return null;
    tab.sort(function (a, b) { return b.sc - a.sc });
    var r = best.r;
    var rs = [];
    var wd = r.wire ? r.wire.d : 0;
    var b0 = (inp.b0s > 0) ? inp.b0s : r.inp.b0s;
    rs.push({ k: 'ss', v: best.Ss + ' slots (q = ' + best.q + '), slot pitch ' + nf2(best.ys) + ' mm; Sr = ' + best.Sr + ' (rotor/stator combination rules: Sr ≠ Ss, Ss−Sr ≠ 1, 2, p, 2p; synchronous cusps avoided)' });
    rs.push({ k: 'tp', v: 'Open slot (Bs0) = ' + nf2(b0) + ' mm for Ø' + nf2(wd) + ' mm wire (wire + 0.8 to 1.3 mm, machine winding clearance); Hs0 1.0 mm and Hs1 1.5 mm lip and wedge, typical RMxprt defaults' });
    var round = (r.slotRootW * 1000) < 9;
    rs.push({ k: 'ty', v: round ? 'Round-bottom slot (type 3) chosen because the slot is narrow (Bs2 = ' + nf2(r.slotRootW * 1000) + ' mm < 9 mm): a rounded bottom avoids sharp corners on the insulation and gives a bit more area' : 'Flat-bottom trapezoid slot with parallel teeth (type 2): Bs2 = ' + nf2(r.slotRootW * 1000) + ' mm is wide enough that a flat bottom costs little area' });
    rs.push({ k: 'pt', v: 'Parallel tooth: tooth width ' + nf2(r.wt * 1000) + ' mm gives stator tooth flux density ' + nf2(r.Bt) + ' T (target ' + nf2(r.inp.Bts) + ' T)' });
    rs.push({ k: 'rt', v: 'Rotor slot type 1 (trapezoid, Hs0 / Hs01 / Hs2, Bs0 / Bs1 / Bs2) is the RMxprt induction default; depth sized for the bar area at the allowed current density' });
    rs.push({ k: 'sc', v: 'Search: ' + tab.length + ' candidate Ss/Sr combinations run through the full engine; score = efficiency − penalties for tooth saturation (> 1.75 T stator, > 1.85 T rotor), deep slots (depth/width > 5), starting torque far from 1.6 pu, low breakdown torque, high starting current, low power factor' });
    return { best: best, table: tab.slice(0, 6), rationale: rs, roundBottom: round, count: tab.length };
  }
  function nf2(x) { return (Math.round(x * 100) / 100).toString() }
  E.autoIM = autoIM;
})();
