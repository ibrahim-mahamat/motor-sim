/* Motor Sim - 2D magnetostatic finite-element core (first-order triangles, Az formulation, Newton-CG nonlinear solve).
   Structured polar mesh over a periodic/anti-periodic sector. Material per element (staircase geometry). */
var FEA = (function () {
  var MU0 = 4e-7 * Math.PI;
  // typical non-oriented electrical steel B-H (T, A/m), scaled by the steel grade loss figure
  var BH = [[0, 0], [0.2, 60], [0.4, 80], [0.6, 100], [0.8, 125], [1.0, 165], [1.2, 250], [1.4, 520], [1.5, 880], [1.6, 1600], [1.7, 3100], [1.8, 5800], [1.9, 10500], [2.0, 18500], [2.2, 50000]];
  var NUT = []; // nu(B) table on uniform B grid
  (function () {
    var N = 600, Bm = 3.0, i, B, H, j;
    for (i = 0; i <= N; i++) {
      B = Bm * i / N;
      if (B <= BH[BH.length - 1][0]) { for (j = 1; j < BH.length && BH[j][0] < B; j++); var a = BH[j - 1], b = BH[j]; H = a[1] + (b[1] - a[1]) * (B - a[0]) / (b[0] - a[0]); }
      else { var l = BH[BH.length - 1]; H = l[1] + (B - l[0]) / MU0; }
      NUT.push(B < 1e-9 ? 60 / 0.2 : H / B);
    }
    NUT.dB = Bm / N; NUT.N = N;
  })();
  function nuOf(B2, out) { // returns nu, writes dnu/dB2 into out.d
    var B = Math.sqrt(B2), x = B / NUT.dB, i = x | 0;
    if (i >= NUT.N) { out.d = 0; return NUT[NUT.N]; }
    var f = x - i, n0 = NUT[i], n1 = NUT[i + 1];
    out.d = B > 1e-6 ? (n1 - n0) / NUT.dB / (2 * B) : 0;
    return n0 + (n1 - n0) * f;
  }
  var NUAIR = 1 / MU0;

  /* spec: { Rkeys:[radii ascending], ncell:[cells per band], NT, thMax (sector angle), sgn (+1 periodic, -1 antiperiodic),
             matAt(rc, thc) -> {m: material code, nu0?:, J?:, Brx?,Bry? ...} } */
  function build(spec) {
    var rr = [spec.Rkeys[0]], i, j, k;
    for (i = 0; i < spec.ncell.length; i++) {
      var a = spec.Rkeys[i], b = spec.Rkeys[i + 1], n = spec.ncell[i];
      for (k = 1; k <= n; k++) rr.push(a + (b - a) * k / n);
    }
    var NR = rr.length - 1, NT = spec.NT, dth = spec.thMax / NT;
    var M = { NR: NR, NT: NT, rr: rr, dth: dth, thMax: spec.thMax, sgn: spec.sgn, L: spec.L, g: spec.g };
    // unknown numbering
    var id = new Int32Array((NR + 1) * (NT + 1)), nun = 0;
    for (i = 0; i <= NR; i++) for (j = 0; j <= NT; j++) {
      var q = i * (NT + 1) + j;
      if (i === 0 || i === NR) id[q] = -1;
      else if (j === NT) id[q] = id[i * (NT + 1)]; // wrapped to j=0 (set below)
      else id[q] = nun++;
    }
    for (i = 1; i < NR; i++) id[i * (NT + 1) + NT] = id[i * (NT + 1)];
    M.nun = nun;
    var ncell = NR * NT, nt = 2 * ncell;
    M.nt = nt;
    M.nid = new Int32Array(nt * 3); M.nsg = new Float64Array(nt * 3);
    M.bb = new Float64Array(nt * 3); M.cc = new Float64Array(nt * 3); M.ar = new Float64Array(nt);
    M.cell = new Int32Array(nt); M.rc = new Float64Array(nt); M.tc = new Float64Array(nt);
    var X = [], Y = [];
    for (i = 0; i <= NR; i++) for (j = 0; j <= NT; j++) { X[i * (NT + 1) + j] = rr[i] * Math.cos(j * dth); Y[i * (NT + 1) + j] = rr[i] * Math.sin(j * dth); }
    M.Xg = X; M.Yg = Y; M.gid = new Int32Array(nt * 3); M.NTp1 = NT + 1;
    var t = 0, tri;
    for (i = 0; i < NR; i++) for (j = 0; j < NT; j++) {
      var n00 = i * (NT + 1) + j, n10 = (i + 1) * (NT + 1) + j, n11 = (i + 1) * (NT + 1) + j + 1, n01 = i * (NT + 1) + j + 1;
      var tris = [[n00, n10, n11], [n00, n11, n01]];
      for (tri = 0; tri < 2; tri++) {
        var nn = tris[tri], x = [X[nn[0]], X[nn[1]], X[nn[2]]], y = [Y[nn[0]], Y[nn[1]], Y[nn[2]]];
        var bq = [y[1] - y[2], y[2] - y[0], y[0] - y[1]], cq = [x[2] - x[1], x[0] - x[2], x[1] - x[0]];
        var D = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]);
        M.ar[t] = Math.abs(D) / 2;
        var sD = D > 0 ? 1 : -1;
        for (k = 0; k < 3; k++) {
          var nid = nn[k], jj = nid % (NT + 1), ii = (nid - jj) / (NT + 1);
          M.nid[t * 3 + k] = id[nid];
          M.nsg[t * 3 + k] = (jj === NT) ? spec.sgn : 1;
          M.bb[t * 3 + k] = bq[k] * sD; M.cc[t * 3 + k] = cq[k] * sD;
        }
        for (k = 0; k < 3; k++) M.gid[t * 3 + k] = nn[k];
        M.cell[t] = i * NT + j;
        M.rc[t] = (rr[i] + rr[i + 1]) / 2; M.tc[t] = (j + 0.5) * dth;
        t++;
      }
    }
    // per-cell flags
    M.nu0 = new Float64Array(nt); M.sat = new Uint8Array(nt); M.f = new Float64Array(nun);
    M.Jz = new Float64Array(nt); M.Brx = new Float64Array(nt); M.Bry = new Float64Array(nt); M.mat = new Int16Array(nt);
    M.A = new Float64Array(nun); M.nuE = new Float64Array(nt); M.slot = new Int32Array(nt).fill(-1);
    return M;
  }

  /* assign materials: fn(rc, thc, tri) -> {mat, sat(bool), nu(for linear), J, Br:[bx,by]} ; then source vector */
  function assign(M, fn) {
    var t, k, o;
    for (t = 0; t < M.nt; t++) {
      o = fn(M.rc[t], M.tc[t]);
      M.mat[t] = o.mat; M.slot[t] = o.slot === undefined ? -1 : o.slot; M.sat[t] = o.sat ? 1 : 0; M.nu0[t] = o.nu || NUAIR; M.Jz[t] = o.J || 0;
      if (o.Br) { var c = Math.cos(M.tc[t]), s = Math.sin(M.tc[t]); M.Brx[t] = o.Br * (o.dir === 'r' ? c : o.dir === 'tn' ? -s : 0) * (o.sign || 1); M.Bry[t] = o.Br * (o.dir === 'r' ? s : o.dir === 'tn' ? c : 0) * (o.sign || 1); }
      else { M.Brx[t] = 0; M.Bry[t] = 0; }
    }
    setSources(M, null);
  }
  function setSources(M, AT) { // AT: array indexed by slot id -> ampere-turns (signed); J = AT / area of that slot region
    var t, k, ar = {};
    if (AT) { for (t = 0; t < M.nt; t++) if (M.slot[t] >= 0) ar[M.slot[t]] = (ar[M.slot[t]] || 0) + M.ar[t]; for (t = 0; t < M.nt; t++) M.Jz[t] = M.slot[t] >= 0 ? (AT[M.slot[t]] || 0) / ar[M.slot[t]] : 0; }
    M.f.fill(0);
    for (t = 0; t < M.nt; t++) {
      var js = M.Jz[t] * M.ar[t] / 3, nu = M.nu0[t];
      for (k = 0; k < 3; k++) {
        var n = M.nid[t * 3 + k]; if (n < 0) continue;
        var s = M.nsg[t * 3 + k];
        M.f[n] += s * (js + nu * (M.Brx[t] * M.cc[t * 3 + k] - M.Bry[t] * M.bb[t * 3 + k]) / 2);
      }
    }
  }

  function nuUpdate(M, A, tmp) { // compute nu per element from A
    var t, k, o = { d: 0 };
    for (t = 0; t < M.nt; t++) {
      if (!M.sat[t]) { M.nuE[t] = M.nu0[t]; tmp[t] = 0; continue; }
      var sb = 0, sc = 0;
      for (k = 0; k < 3; k++) { var n = M.nid[t * 3 + k]; if (n < 0) continue; var u = M.nsg[t * 3 + k] * A[n]; sb += M.bb[t * 3 + k] * u; sc += M.cc[t * 3 + k] * u; }
      var B2 = (sb * sb + sc * sc) / (4 * M.ar[t] * M.ar[t]);
      M.nuE[t] = nuOf(B2, o); tmp[t] = o.d;
    }
  }
  // y = J(A) v  (tangent) ; if tang false, plain linear with frozen nuE
  function applyK(M, A, v, y, dnu, useTang) {
    var t, k, nn = M.nid, sg = M.nsg, bb = M.bb, cc = M.cc;
    y.fill(0);
    for (t = 0; t < M.nt; t++) {
      var ar = M.ar[t], nu = M.nuE[t], t3 = t * 3;
      var vb = 0, vc = 0, ub = 0, uc = 0, k0;
      for (k = 0; k < 3; k++) { var n = nn[t3 + k]; if (n < 0) continue; var s = sg[t3 + k], b = bb[t3 + k], c = cc[t3 + k], w = s * v[n]; vb += b * w; vc += c * w; if (useTang) { var u = s * A[n]; ub += b * u; uc += c * u; } }
      var q = nu / (4 * ar), fb = q * vb, fc = q * vc;
      if (useTang && dnu[t] !== 0) { var dd = dnu[t] * 2 * (ub * vb + uc * vc) / (16 * ar * ar * ar); /* d(nu)/dB2 * dB2 * dF/dnu */ fb += dd * ub; fc += dd * uc; }
      for (k = 0; k < 3; k++) { var n2 = nn[t3 + k]; if (n2 < 0) continue; y[n2] += sg[t3 + k] * (bb[t3 + k] * fb + cc[t3 + k] * fc); }
    }
  }
  function diagK(M, d) {
    d.fill(0);
    for (var t = 0; t < M.nt; t++) { var q = M.nuE[t] / (4 * M.ar[t]); for (var k = 0; k < 3; k++) { var n = M.nid[t * 3 + k]; if (n < 0) continue; d[n] += q * (M.bb[t * 3 + k] * M.bb[t * 3 + k] + M.cc[t * 3 + k] * M.cc[t * 3 + k]); } }
  }
  /* ---- sparse structure + IC(0) preconditioner (structure fixed once per mesh) ---- */
  function spBuild(M) {
    if (M._sp) return M._sp;
    var n = M.nun, nt = M.nt, i, j, k, t;
    var sets = new Array(n); for (i = 0; i < n; i++) sets[i] = {};
    for (t = 0; t < nt; t++) {
      var ids = [];
      for (k = 0; k < 3; k++) { var nn = M.nid[t * 3 + k]; if (nn >= 0) ids.push(nn); }
      for (i = 0; i < ids.length; i++) for (j = 0; j < ids.length; j++) if (ids[i] !== ids[j]) sets[ids[i]][ids[j]] = 1;
    }
    var rowPtr = new Int32Array(n + 1);
    for (i = 0; i < n; i++) rowPtr[i + 1] = rowPtr[i] + Object.keys(sets[i]).length + 1;
    var nnz = rowPtr[n], colIdx = new Int32Array(nnz), dpos = new Int32Array(n);
    for (i = 0; i < n; i++) {
      var cols = Object.keys(sets[i]).map(Number); cols.push(i); cols.sort(function (a, b) { return a - b });
      var p = rowPtr[i];
      for (j = 0; j < cols.length; j++) { colIdx[p + j] = cols[j]; if (cols[j] === i) dpos[i] = p + j; }
    }
    var em = new Int32Array(nt * 9).fill(-1);
    for (t = 0; t < nt; t++) {
      for (var a = 0; a < 3; a++) {
        var na = M.nid[t * 3 + a]; if (na < 0) continue;
        for (var b = 0; b < 3; b++) {
          var nb = M.nid[t * 3 + b]; if (nb < 0) continue;
          // binary search nb in row na
          var lo = rowPtr[na], hi = rowPtr[na + 1] - 1;
          while (lo < hi) { var mid = (lo + hi) >> 1; if (colIdx[mid] < nb) lo = mid + 1; else hi = mid; }
          em[t * 9 + a * 3 + b] = lo;
        }
      }
    }
    M._sp = { n: n, rowPtr: rowPtr, colIdx: colIdx, dpos: dpos, em: em, vals: new Float64Array(nnz), L: new Float64Array(nnz), d: new Float64Array(n) };
    return M._sp;
  }
  function spAssemble(M, sp) {
    sp.vals.fill(0);
    var em = sp.em, v = sp.vals;
    for (var t = 0; t < M.nt; t++) {
      var q = M.nuE[t] / (4 * M.ar[t]), t3 = t * 3, t9 = t * 9;
      for (var a = 0; a < 3; a++) {
        var na = M.nid[t3 + a]; if (na < 0) continue;
        var sa = M.nsg[t3 + a], ba = M.bb[t3 + a], ca = M.cc[t3 + a];
        for (var b = 0; b < 3; b++) {
          var e = em[t9 + a * 3 + b]; if (e < 0) continue;
          v[e] += q * sa * M.nsg[t3 + b] * (ba * M.bb[t3 + b] + ca * M.cc[t3 + b]);
        }
      }
    }
  }
  function icFactor(M, sp) { // IC(0) with unit-diagonal L stored in sp.L, diagonal in sp.d
    spAssemble(M, sp);
    var n = sp.n, rp = sp.rowPtr, ci = sp.colIdx, A = sp.vals, L = sp.L, d = sp.d;
    var i, j, k, p, q;
    for (i = 0; i < n; i++) {
      var rs = rp[i], re = rp[i + 1];
      for (p = rs; p < re; p++) { j = ci[p]; if (j >= i) break;
        var s = A[p];
        for (q = rs; q < p; q++) { var m = ci[q]; if (m >= j) break;
          // lookup (j, m)
          var lo = rp[j], hi = rp[j + 1] - 1;
          while (lo < hi) { var mid = (lo + hi) >> 1; if (ci[mid] < m) lo = mid + 1; else hi = mid; }
          if (ci[lo] === m && m < j) s -= L[q] * d[m] * L[lo];
        }
        L[p] = s / d[j];
      }
      var dg = A[sp.dpos[i]];
      for (q = rs; q < re; q++) { if (ci[q] >= i) break; dg -= L[q] * L[q] * d[ci[q]]; }
      d[i] = (dg > 1e-30) ? dg : 1e-30;
    }
  }
  function icSolve(sp, r, z) { // z = (L D L^T)^-1 r
    var n = sp.n, rp = sp.rowPtr, ci = sp.colIdx, L = sp.L, d = sp.d, i, p;
    for (i = 0; i < n; i++) { var s = r[i]; for (p = rp[i]; p < rp[i + 1]; p++) { var j = ci[p]; if (j >= i) break; s -= L[p] * z[j]; } z[i] = s; }
    for (i = 0; i < n; i++) z[i] /= d[i];
    for (i = n - 1; i >= 0; i--) { var s2 = z[i]; for (p = rp[i]; p < rp[i + 1]; p++) { var j2 = ci[p]; if (j2 >= i) break; z[j2] -= L[p] * s2; } }
  }
  function pcg(M, A, dnu, useTang, rhs, x, tol, maxit) {
    var n = M.nun, r = new Float64Array(n), z = new Float64Array(n), p = new Float64Array(n), Ap = new Float64Array(n), dg = new Float64Array(n), i, it;
    var useIC = !!M._ic;
    if (useIC) { icFactor(M, M._sp); for (i = 0; i < n; i++) dg[i] = 1; } else diagK(M, dg);
    applyK(M, A, x, Ap, dnu, useTang);
    var rn0 = 0; for (i = 0; i < n; i++) { r[i] = rhs[i] - Ap[i]; rn0 += rhs[i] * rhs[i]; }
    if (useIC) icSolve(M._sp, r, z); else for (i = 0; i < n; i++) z[i] = r[i] / dg[i];
    for (i = 0; i < n; i++) p[i] = z[i];
    var rz = 0; for (i = 0; i < n; i++) rz += r[i] * z[i];
    var rn = 0; rn0 = Math.sqrt(rn0) + 1e-30;
    for (it = 0; it < maxit; it++) {
      applyK(M, A, p, Ap, dnu, useTang);
      var pAp = 0; for (i = 0; i < n; i++) pAp += p[i] * Ap[i];
      if (!(pAp > 0)) break;
      var al = rz / pAp; rn = 0;
      for (i = 0; i < n; i++) { x[i] += al * p[i]; r[i] -= al * Ap[i]; rn += r[i] * r[i]; }
      if (Math.sqrt(rn) < tol * rn0) { it++; break; }
      var rz2 = 0;
      if (useIC) icSolve(M._sp, r, z); else for (i = 0; i < n; i++) z[i] = r[i] / dg[i];
      for (i = 0; i < n; i++) rz2 += r[i] * z[i];
      var be = rz2 / rz; rz = rz2;
      for (i = 0; i < n; i++) p[i] = z[i] + be * p[i];
    }
    if (M.dbgPcg) M.dbgPcg(it, Math.sqrt(rn) / rn0);
    return it;
  }
  /* Picard (fixed-point on nu) with relaxation: robust for strongly saturating thin bridges.
     Each iteration is a linear solve with frozen nuE, warm-started. */
  function solvePicard(M, opt) {
    opt = opt || {};
    var n = M.nun, A = M.A, dnu = new Float64Array(M.nt), R = new Float64Array(n), i, it;
    var rel = opt.relax || 0.6, maxIt = opt.maxIt || 120, tol = opt.tol || 1e-7;
    function frozenRes() { // residual with current frozen nuE (does not touch nuE)
      applyK(M, A, A, R, dnu, false);
      var s = 0; for (var i = 0; i < n; i++) { R[i] -= M.f[i]; s += R[i] * R[i]; }
      return Math.sqrt(s);
    }
    nuUpdate(M, A, dnu);
    var rn = frozenRes(), fnorm = 0;
    for (i = 0; i < n; i++) fnorm += M.f[i] * M.f[i]; fnorm = Math.sqrt(fnorm) + 1e-30;
    for (it = 0; it < maxIt; it++) {
      if (rn / fnorm < tol) break;
      solveLinear(M, 1e-7);
      // relaxed nu update
      var o = { d: 0 }, dmax = 0;
      for (var t = 0; t < M.nt; t++) {
        if (!M.sat[t]) continue;
        var sb = 0, sc = 0;
        for (var k = 0; k < 3; k++) { var nn = M.nid[t * 3 + k]; if (nn < 0) continue; var u = M.nsg[t * 3 + k] * A[nn]; sb += M.bb[t * 3 + k] * u; sc += M.cc[t * 3 + k] * u; }
        var B2 = (sb * sb + sc * sc) / (4 * M.ar[t] * M.ar[t]);
        var nuN = nuOf(B2, o);
        var dn = rel * (nuN - M.nuE[t]); M.nuE[t] += dn;
        var rel_d = Math.abs(dn) / (M.nuE[t] + 1e-12); if (rel_d > dmax) dmax = rel_d;
      }
      rn = frozenRes();
      if (opt.progress) opt.progress(it, rn / fnorm);
      if (dmax < 1e-4 && rn / fnorm < 1e-4) { it++; break; }
    }
    return { it: it, res: rn / fnorm };
  }
  // residual R = F(A) - f
  function residual(M, A, R, dnu) {
    nuUpdate(M, A, dnu);
    applyK(M, A, A, R, dnu, false);
    var s = 0, i; for (i = 0; i < M.nun; i++) { R[i] -= M.f[i]; s += R[i] * R[i]; }
    return Math.sqrt(s);
  }
  /* Nonlinear solve (Newton-CG). Warm starts from M.A. Returns {it, res}. */
  function solve(M, opt) {
    opt = opt || {};
    var n = M.nun, A = M.A, R = new Float64Array(n), dnu = new Float64Array(M.nt), dl = new Float64Array(n), An = new Float64Array(n), i, it, fn = 0, anySat = 0;
    for (i = 0; i < M.nt; i++) if (M.sat[i]) { anySat = 1; break; }
    var rn = residual(M, A, R, dnu), fnorm = 0; for (i = 0; i < n; i++) fnorm += M.f[i] * M.f[i]; fnorm = Math.sqrt(fnorm) + 1e-30;
    var cold = 0; for (i = 0; i < n; i++) if (A[i] !== 0) { cold = 1; break; }
    if (!cold && anySat) { // linear cold start: one linear solve at initial nu, then Newton warm
      nuUpdate(M, A, dnu); solveLinear(M, 1e-8);
      rn = residual(M, A, R, dnu);
    }
    var maxIt = opt.maxIt || 25, rt = opt.tol || 1e-6;
    for (it = 0; it < maxIt; it++) {
      if (rn / fnorm < rt) break;
      var rhs = new Float64Array(n); for (i = 0; i < n; i++) rhs[i] = -R[i];
      dl.fill(0);
      pcg(M, A, dnu, !!anySat, rhs, dl, 3e-4, 1500);
      var lam = 1, ok = false, rn2;
      for (var ls = 0; ls < 6; ls++) {
        for (i = 0; i < n; i++) An[i] = A[i] + lam * dl[i];
        var R2 = new Float64Array(n); rn2 = residual(M, An, R2, dnu);
        if (rn2 < rn || ls === 5) { ok = true; for (i = 0; i < n; i++) { A[i] = An[i]; R[i] = R2[i]; } rn = rn2; break; }
        lam *= 0.5;
      }
      if (opt.progress) opt.progress(it, rn / fnorm);
      if (!anySat) { it++; break; }
    }
    nuUpdate(M, A, dnu);
    return { it: it, res: rn / fnorm };
  }
  /* linear re-solve with frozen permeability (current nuE) for a new source vector */
  function solveLinear(M, tol) {
    var rhs = M.f, dnu = new Float64Array(M.nt);
    if (M._ic) spBuild(M);
    pcg(M, M.A, dnu, false, rhs, M.A, tol || 1e-8, 800);
  }
  function enableIC(M) { spBuild(M); M._ic = true; }
  function disableIC(M) { M._ic = false; }
  // element flux density
  function Bel(M, t) {
    var sb = 0, sc = 0, k;
    for (k = 0; k < 3; k++) { var n = M.nid[t * 3 + k]; if (n < 0) continue; var u = M.nsg[t * 3 + k] * M.A[n]; sb += M.bb[t * 3 + k] * u; sc += M.cc[t * 3 + k] * u; }
    var q = 1 / (2 * M.ar[t]);
    return [sc * q, -sb * q]; // Bx, By
  }
  function Bpolar(M, t) { var b = Bel(M, t), c = Math.cos(M.tc[t]), s = Math.sin(M.tc[t]); return [b[0] * c + b[1] * s, -b[0] * s + b[1] * c]; }
  // torque by Maxwell stress in an air band between radii ra..rb (cells entirely within the band)
  function torque(M, ra, rb) {
    var T = 0, t, dr = 0;
    var sum = 0;
    for (t = 0; t < M.nt; t++) {
      if (M.rc[t] < ra || M.rc[t] > rb) continue;
      var bp = Bpolar(M, t); sum += M.rc[t] * bp[0] * bp[1] * M.ar[t];
    }
    // annulus radial thickness actually covered
    var rmin = 1e9, rmax = 0; for (t = 0; t < M.nt; t += 2) { if (M.rc[t] >= ra && M.rc[t] <= rb) { var i = Math.floor(M.cell[t] / M.NT); rmin = Math.min(rmin, M.rr[i]); rmax = Math.max(rmax, M.rr[i + 1]); } }
    dr = rmax - rmin;
    return M.g * M.L * sum / (MU0 * dr);
  }
  // air-gap flux density profile along angle at radius r (nearest cell row), returns {th[], Br[], Bt[]}
  function gapProfile(M, r) {
    var i = 0; while (i < M.NR - 1 && M.rr[i + 1] < r) i++;
    var th = [], Br = [], Bt = [], j, t;
    for (j = 0; j < M.NT; j++) { t = 2 * (i * M.NT + j); var a = Bpolar(M, t), b = Bpolar(M, t + 1); th.push((j + 0.5) * M.dth); Br.push((a[0] + b[0]) / 2); Bt.push((a[1] + b[1]) / 2); }
    return { th: th, Br: Br, Bt: Bt };
  }
  // average of A over elements flagged by predicate on cell (weighted by area)
  function avgA(M, pred) {
    var s = 0, a = 0, t, k;
    for (t = 0; t < M.nt; t++) {
      if (!pred(M.mat[t], t)) continue;
      var m = 0; for (k = 0; k < 3; k++) { var n = M.nid[t * 3 + k]; if (n >= 0) m += M.nsg[t * 3 + k] * M.A[n]; } m /= 3;
      s += m * M.ar[t]; a += M.ar[t];
    }
    return { sum: s, area: a };
  }
  function magEnergyIron(M) { return 0; }
  // per-element |B|
  function Bmag(M) {
    var out = new Float64Array(M.nt), t;
    for (t = 0; t < M.nt; t++) { var b = Bel(M, t); out[t] = Math.hypot(b[0], b[1]); }
    return out;
  }
  function dbgSp(M){return {spAssemble:function(a,b){spAssemble(a,b);},icFactor:function(a,b){icFactor(a,b);},icSolve:icSolve,applyK:applyK,sp:M._sp};}
  return { build: build, assign: assign, setSources: setSources, solve: solve, solvePicard: solvePicard, solveLinear: solveLinear, enableIC: enableIC, disableIC: disableIC, dbgSp: dbgSp, torque: torque, Bel: Bel, Bpolar: Bpolar, gapProfile: gapProfile, avgA: avgA, nuOf: nuOf, Bmag: Bmag, MU0: MU0, NUAIR: NUAIR };
})();
if (typeof module !== 'undefined') module.exports = FEA;
