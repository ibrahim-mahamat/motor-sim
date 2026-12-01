/* Motor Sim - simplified on-device 2D magnetostatic FEA for motors designed with Motor Design Pro.
   Compares FEA results against MDP analytical estimates. FR/TR/EN. */
(function () {
  var LANG = localStorage.msLang || 'fr';
  var S = {
    sub: ['Simulation électromagnétique 2D simplifiée, sur appareil', 'Basitleştirilmiş 2D elektromanyetik benzetim, cihaz üzerinde', 'Simplified 2D electromagnetic simulation, on device'],
    step1: ['1. Machine', '1. Makine', '1. Machine'],
    srcParams: ['Paramètres', 'Parametreler', 'Parameters'],
    srcJson: ['Rapport PDF', 'PDF raporu', 'PDF report'],
    mtype: ['Type de machine', 'Makine tipi', 'Machine type'],
    im: ['Asynchrone (cage)', 'Asenkron (kafesli)', 'Induction (squirrel cage)'],
    pmsm: ['Synchrone à aimants (PMSM)', 'Mıknatıslı senkron (PMSM)', 'Permanent magnet (PMSM)'],
    power: ['Puissance (kW)', 'Güç (kW)', 'Power (kW)'],
    poles: ['Pôles', 'Kutup', 'Poles'],
    volt: ['Tension (V)', 'Gerilim (V)', 'Voltage (V)'],
    freq: ['Fréquence (Hz)', 'Frekans (Hz)', 'Frequency (Hz)'],
    speed: ['Vitesse (tr/min)', 'Hız (dev/dk)', 'Speed (rpm)'],
    calc: ['Calculer (analytique MDP)', 'Hesapla (MDP analitik)', 'Compute (MDP analytical)'],
    importGo: ['Importer le rapport', 'Raporu içe aktar', 'Import report'],
    jsonHint: ['Collez ici le JSON exporté depuis Motor Design Pro.', 'Motor Design Pro\'dan dışa aktarılan JSON\'u buraya yapıştırın.', 'Paste the JSON exported from Motor Design Pro here.'],
    badJson: ['JSON invalide ou rapport non reconnu.', 'Geçersiz JSON veya tanınmayan rapor.', 'Invalid JSON or unrecognized report.'],
    fileLbl: ['Rapport Motor Design Pro en PDF (depuis MDP : imprimer / enregistrer en PDF) :', 'Motor Design Pro raporu PDF olarak (MDP\'den: yazdır / PDF olarak kaydet):', 'Motor Design Pro report as PDF (from MDP: print / save as PDF):'],
    pdfOnly: ['Seuls les fichiers PDF sont acceptés.', 'Yalnızca PDF dosyaları kabul edilir.', 'Only PDF files are accepted.'],
    pdfNoData: ['PDF lu, mais caractéristiques non trouvées. Vérifiez que ce PDF vient bien de Motor Design Pro.', 'PDF okundu ama değerler bulunamadı. Bunun bir Motor Design Pro raporu olduğundan emin olun.', 'PDF read, but ratings not found. Make sure this PDF is a Motor Design Pro report.'],
    importedAs: ['Rapport lu depuis le PDF :', 'PDF\'den okunan rapor:', 'Report read from PDF:'],
    needAll: ['Remplissez puissance, pôles, tension et vitesse (et fréquence).', 'Güç, kutup, gerilim ve hızı (ve frekansı) doldurun.', 'Fill in power, poles, voltage and speed (and frequency).'],
    step2: ['2. Simulation FEA', '2. FEA Benzetimi', '2. FEA simulation'],
    mesh: ['Maillage', 'Kafes', 'Mesh'],
    mFast: ['Rapide', 'Hızlı', 'Fast'],
    mStd: ['Standard', 'Standart', 'Standard'],
    mFine: ['Fin', 'İnce', 'Fine'],
    runSim: ['Lancer la simulation', 'Benzetimi başlat', 'Run simulation'],
    optCurves: ['Courbes (plus lent)', 'Eğriler (daha yavaş)', 'Curves (slower)'],
    optCogg: ['Couple de détente (cogging)', 'Koging torku', 'Cogging torque'],
    optSweep: ['Couple vs angle de courant', 'Tork - akım açısı', 'Torque vs current angle'],
    running: ['Calcul en cours...', 'Hesaplanıyor...', 'Computing...'],
    resT: ['Résultats FEA', 'FEA sonuçları', 'FEA results'],
    fluxmap: ['Carte du flux |B| (T)', 'Akı haritası |B| (T)', 'Flux map |B| (T)'],
    gapB: ['Induction dans l\'entrefer B(θ)', 'Hava aralığı indüksiyonu B(θ)', 'Air-gap flux density B(θ)'],
    noload: ['À vide', 'Boşta', 'No load'],
    load: ['En charge', 'Yüklü', 'Loaded'],
    cmp: ['Comparaison FEA / analytique MDP', 'FEA / MDP analitik karşılaştırma', 'FEA / MDP analytical comparison'],
    qty: ['Grandeur', 'Büyüklük', 'Quantity'],
    fea: ['FEA', 'FEA', 'FEA'],
    ana: ['Analytique', 'Analitik', 'Analytical'],
    diff: ['Écart', 'Fark', 'Diff'],
    losses: ['Pertes et rendement (analytique MDP)', 'Kayıplar ve verim (MDP analitik)', 'Losses and efficiency (MDP analytical)'],
    opPoint: ['Point de fonctionnement (analytique MDP)', 'Çalışma noktası (MDP analitik)', 'Operating point (MDP analytical)'],
    disc: ['FEA magnétostatique 2D simplifiée (maillage triangulaire du 1er ordre, B-H non linéaire). Comparaison avec les estimations analytiques de Motor Design Pro. Ni validée contre Ansys Maxwell, ni contre un essai matériel.',
      'Basitleştirilmiş 2D magnetostatik FEA (1. mertebe üçgen kafes, doğrusal olmayan B-H). Motor Design Pro analitik tahminleriyle karşılaştırma. Ansys Maxwell veya donanım testi ile doğrulanmamıştır.',
      'Simplified 2D magnetostatic FEA (first-order triangular mesh, nonlinear B-H). Comparison against Motor Design Pro analytical estimates. Not validated against Ansys Maxwell or hardware.'],
    about: ['Motor Sim, conçu et développé par', 'Motor Sim, geliştirici', 'Motor Sim, designed and developed by'],
    meshInfo: ['éléments', 'eleman', 'elements'],
    psi: ['Flux enlacé (crête)', 'Akı bağlanımı (tepe)', 'Flux linkage (peak)'],
    b1: ['B1 fondamental entrefer', 'B1 temel hava aralığı', 'B1 air-gap fundamental'],
    trq: ['Couple électromagnétique', 'Elektromanyetik tork', 'Electromagnetic torque'],
    emf: ['FEM fondamentale (rms)', 'Temel EMK (rms)', 'Back-EMF fundamental (rms)'],
    cogg: ['Détente crête-à-crête', 'Koging tepe-tepe', 'Cogging peak-to-peak'],
    errRun: ['Erreur pendant la simulation: ', 'Benzetim hatası: ', 'Simulation error: ']
  };
  var LI = { fr: 0, tr: 1, en: 2 }[LANG] || 0;
  function t(k) { return (S[k] || [])[LI] || k }
  function $(id) { return document.getElementById(id) }
  function nf(x, d) { if (x === null || x === undefined || !isFinite(x)) return '-'; var m = Math.pow(10, d == null ? 2 : d); return (Math.round(x * m) / m).toString() }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;') }

  var TYPE = 'pmsm', R = null, M = null; // R: MDP engine result, M: FEA model
  var MESH = 'std';

  /* ---------- UI: language + input ---------- */
  function drawLang() {
    $('lg').innerHTML = ['fr', 'tr', 'en'].map(function (l) { return '<button data-l="' + l + '"' + (l === LANG ? ' class="on"' : '') + '>' + l.toUpperCase() + '</button>' }).join('');
    Array.prototype.forEach.call($('lg').children, function (b) { b.onclick = function () { LANG = b.dataset.l; localStorage.msLang = LANG; LI = { fr: 0, tr: 1, en: 2 }[LANG]; drawAll(); } });
  }
  function fld(id, lab, ph, val) { return '<label class="fl"><span>' + lab + '</span><input id="' + id + '" inputmode="decimal" placeholder="' + ph + '" value="' + (val || '') + '"></label>' }
  function num(id) { var x = $(id); if (!x) return null; var s = x.value.replace(',', '.').trim(); if (s === '') return null; var n = parseFloat(s); return isNaN(n) ? null : n }
  function drawAll() {
    $('sub').textContent = t('sub');
    $('foot').innerHTML = t('about') + ' <b>Eng. Mahamat Alamine Ibrahim</b>';
    drawLang(); drawStep1(); drawStep2();
  }
  var SRCTAB = 'params';
  function drawStep1() {
    var h = '<h2>' + t('step1') + '</h2><div class="tabs">' +
      '<button class="ty' + (SRCTAB === 'params' ? ' on' : '') + '" id="tabP">' + t('srcParams') + '</button>' +
      '<button class="ty' + (SRCTAB === 'json' ? ' on' : '') + '" id="tabJ">' + t('srcJson') + '</button></div>';
    if (SRCTAB === 'params') {
      h += '<label class="fl"><span>' + t('mtype') + '</span><select id="kind"><option value="pmsm"' + (TYPE === 'pmsm' ? ' selected' : '') + '>' + t('pmsm') + '</option><option value="im"' + (TYPE === 'im' ? ' selected' : '') + '>' + t('im') + '</option></select></label><div class="grid" style="margin-top:8px">' +
        fld('kW', t('power'), 'ex. 3') + fld('poles', t('poles'), 'ex. 4') + fld('V', t('volt'), 'ex. 380') + fld('n', t('speed'), 'ex. 1450') + '<span id="fw">' + fld('f', t('freq'), 'ex. 50') + '</span></div>' +
        '<button class="go" id="goA">' + t('calc') + '</button>';
    } else {
      h += '<p class="hint">' + t('fileLbl') + '</p><input type="file" id="fileIn" accept=".pdf,application/pdf" style="color:#9fb3c8;margin:4px 0 10px">';
    }
    h += '<p id="err" class="err"></p>';
    $('step1').innerHTML = h;
    $('tabP').onclick = function () { SRCTAB = 'params'; drawStep1() };
    $('tabJ').onclick = function () { SRCTAB = 'json'; drawStep1() };
    if (SRCTAB === 'params') {
      $('kind').onchange = function () { TYPE = $('kind').value; $('fw').style.display = TYPE === 'im' ? '' : 'none' };
      $('fw').style.display = TYPE === 'im' ? '' : 'none';
      $('goA').onclick = runAnalytic;
    } else { $('fileIn').onchange = function (e) { if (e.target.files && e.target.files[0]) importFile(e.target.files[0]) }; }
  }
  function runAnalytic() {
    var kW = num('kW'), poles = num('poles'), V = num('V'), n = num('n'), f = num('f');
    if (!(kW > 0) || !(poles > 0) || !(V > 0) || !(n > 0) || (TYPE === 'im' && !(f > 0))) { $('err').textContent = t('needAll'); return }
    $('err').textContent = '';
    try {
      if (TYPE === 'im') {
        var au = Eng.autoIM({ kW: kW, poles: poles, V: V, f: f, conn: 'auto', rotorMat: 'Al', steel: 'M19_24G', speed: n });
        R = au ? au.best.r : Eng.designIM({ kW: kW, poles: poles, V: V, f: f, conn: 'auto', rotorMat: 'Al', steel: 'M19_24G', speed: n });
      } else R = Eng.designPM({ kind: 'pmsm', kW: kW, poles: poles, V: V, n: n });
      if (!R || R.fail) throw new Error('design failed');
      M = null; drawStep2(); $('res').innerHTML = ''; window.scrollTo(0, document.body.scrollHeight);
    } catch (e) { $('err').textContent = t('errRun') + e.message }
  }
  function b64decUtf8(s) { var bin = atob(s), b = new Uint8Array(bin.length), i; for (i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i); return new TextDecoder().decode(b); }
  function payloadFromText(str) {
    var m, out = '', re = /\(MJ>([A-Za-z0-9+/=]*)\)\s*Tj/g;
    while ((m = re.exec(str))) out += m[1];
    if (out) return b64decUtf8(out);
    return str;
  }
  function acceptReport(o) {
    var res = o && (o.result || o), kind = o && (o.kind || (o.result && o.result.inp && o.result.inp.kind));
    if (!res || !res.inp || !(res.D > 0) || !(res.Ss > 0)) { $('err').textContent = t('badJson'); return false }
    if (kind === 'im' || res.inp.kind === 'im' || res.Sr > 0) TYPE = 'im'; else TYPE = 'pmsm';
    R = res; $('err').textContent = ''; M = null; drawStep2(); $('res').innerHTML = '';
    return true;
  }
  function importFile(f) {
    var rd = new FileReader();
    rd.onload = function () {
      var b = new Uint8Array(rd.result);
      if (b.length > 5 && b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46) { importPdf(b); return; }
      $('err').textContent = t('pdfOnly');
    };
    rd.onerror = function () { $('err').textContent = t('pdfOnly'); };
    rd.readAsArrayBuffer(f);
  }
  function pdfTextLines(buf) {
    return pdfjsLib.getDocument({ data: buf }).promise.then(function (pdf) {
      var lines = [], p;
      function page(p) {
        return pdf.getPage(p).then(function (pg) {
          return pg.getTextContent().then(function (tc) {
            var rows = {};
            tc.items.forEach(function (it) { var y = Math.round(it.transform[5]); (rows[y] = rows[y] || []).push(it); });
            Object.keys(rows).sort(function (a, b) { return b - a }).forEach(function (y) {
              lines.push(rows[y].sort(function (a, b) { return a.transform[4] - b.transform[4] }).map(function (it) { return it.str }).join(' ').replace(/\s+/g, ' ').trim());
            });
          });
        });
      }
      var chain = Promise.resolve();
      for (p = 1; p <= pdf.numPages; p++) (function (pp) { chain = chain.then(function () { return page(pp) }) })(p);
      return chain.then(function () { return lines });
    });
  }
  function inputsFromLines(lines) {
    var txt = lines.join('\n'), m, o = {};
    m = txt.match(/([\d.,]+)\s*kW\s*·\s*(\d+)\s*p\s*·\s*([\d.,]+)\s*V\s*·\s*([\d.,]+)\s*(Hz|rpm|tr\/min)/i);
    if (m) {
      o.kW = parseFloat(m[1].replace(',', '.')); o.poles = parseInt(m[2], 10); o.V = parseFloat(m[3].replace(',', '.'));
      if (/hz/i.test(m[5])) o.f = parseFloat(m[4].replace(',', '.')); else o.n = parseFloat(m[4].replace(',', '.'));
    } else {
      var g = function (re) { var q = re.exec(txt); return q ? parseFloat(q[1].replace(',', '.')) : 0; };
      o.kW = g(/([\d.,]+)\s*kW/i); o.V = g(/([\d.,]+)\s*V\s*[·\n]/); o.f = g(/([\d.,]+)\s*Hz/i); o.n = g(/([\d.,]+)\s*(?:tr\/min|rpm)/i);
      var pm2 = txt.match(/(\d+)\s*p\s*·/); o.poles = pm2 ? parseInt(pm2[1], 10) : 0;
    }
    if (!o.n) { var mn = txt.match(/([\d.,]+)\s*(?:tr\/min|rpm)/i); if (mn) o.n = parseFloat(mn[1].replace(',', '.')); }
    if (/asenkron|induction|asynchron|kafesli|squirrel|monophas|tek faz/i.test(txt)) o.kind = 'im';
    else o.kind = /(\bpmsm\b|\bbldc\b|brushless|fırçasız|aimants?|sabit mıknatıs|\bmıknatıs(lı|lar)?\b|magnets?\b|permanent magnet)/i.test(txt) ? 'pmsm' : 'im';
    return o;
  }
  function importPdf(b) {
    if (!window.pdfjsLib) { $('err').textContent = t('pdfNoData'); return }
    pdfTextLines(b).then(function (lines) {
      try {
        var inp = inputsFromLines(lines);
        if (!(inp.kW > 0) || !(inp.poles > 0) || !(inp.V > 0) || (inp.kind === 'im' && (!(inp.f > 0) || !(inp.n > 0)))) { $('err').textContent = t('pdfNoData'); return }
        var r;
        if (inp.kind === 'im') {
          var au = Eng.autoIM ? Eng.autoIM({ kW: inp.kW, poles: inp.poles, V: inp.V, f: inp.f, conn: 'auto', rotorMat: 'Al', steel: 'M19_24G', speed: inp.n }) : null;
          r = au && au.best ? au.best.r : Eng.designIM({ kW: inp.kW, poles: inp.poles, V: inp.V, f: inp.f, conn: 'auto', rotorMat: 'Al', steel: 'M19_24G', speed: inp.n });
        } else r = Eng.designPM({ kind: 'pmsm', kW: inp.kW, poles: inp.poles, V: inp.V, n: inp.n });
        if (!r || r.fail) { $('err').textContent = t('pdfNoData'); return }
        TYPE = inp.kind === 'im' ? 'im' : 'pmsm';
        R = r; M = null; drawStep2();
        $('res').innerHTML = '<p class="hint">' + t('importedAs') + ' ' + inp.kW + ' kW · ' + inp.poles + 'p · ' + inp.V + ' V' + (inp.f ? ' · ' + inp.f + ' Hz' : '') + (inp.n ? ' · ' + inp.n + ' rpm' : '') + '</p>';
        $('err').textContent = '';
      } catch (e) { $('err').textContent = t('pdfNoData'); }
    }, function () { $('err').textContent = t('pdfNoData'); });
  }
  /* ---------- step 2: FEA ---------- */
  function drawStep2() {
    if (!R) { $('step2').style.display = 'none'; return }
    $('step2').style.display = '';
    var h = '<h2>' + t('step2') + '</h2>';
    h += '<div class="grid"><label class="fl"><span>' + t('mesh') + '</span><select id="mesh">' +
      '<option value="fast"' + (MESH === 'fast' ? ' selected' : '') + '>' + t('mFast') + '</option>' +
      '<option value="std"' + (MESH === 'std' ? ' selected' : '') + '>' + t('mStd') + '</option>' +
      '<option value="fine"' + (MESH === 'fine' ? ' selected' : '') + '>' + t('mFine') + '</option></select></label></div>';
    h += '<div style="margin-top:6px"><b>' + t('optCurves') + '</b>' +
      '<label class="chk"><input type="checkbox" id="optSweep">' + t('optSweep') + '</label>' +
      (TYPE === 'pmsm' ? '<label class="chk"><input type="checkbox" id="optCogg">' + t('optCogg') + '</label>' : '') + '</div>';
    h += '<button class="go" id="goF">' + t('runSim') + '</button><p class="prog" id="prog"></p>';
    $('step2').innerHTML = h;
    $('mesh').onchange = function () { MESH = $('mesh').value };
    $('goF').onclick = runFEA;
  }
  /* async chunked runner */
  function runSeq(steps, prog, done, fail) {
    var i = 0, t0 = Date.now();
    function one() {
      if (i >= steps.length) return done();
      var st = steps[i++];
      prog.textContent = t('running') + ' ' + st[0] + '  (' + i + '/' + steps.length + ', ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)';
      setTimeout(function () {
        try { st[1](); one() } catch (e) { fail(e) }
      }, 30);
    }
    one();
  }
  var OUT = {}; // simulation outputs
  function runFEA() {
    $('goF').disabled = true; $('res').innerHTML = '';
    var prog = $('prog'); OUT = {};
    try {
      var opt = {};
      if (TYPE === 'pmsm') { if (MESH === 'fast') opt.cps = 12; else if (MESH === 'fine') opt.cps = 28; }
      else { if (MESH === 'fast') opt.NT = 90; else if (MESH === 'fine') opt.NT = 216; else opt.NT = 144; }
      M = (TYPE === 'im') ? Machines.im(R, opt) : Machines.pm(R, opt);
      FEA.enableIC(M);
    } catch (e) { prog.textContent = t('errRun') + e.message; $('goF').disabled = false; return }
    var wantSweep = $('optSweep') && $('optSweep').checked, wantCogg = $('optCogg') && $('optCogg').checked;
    var steps = [];
    if (TYPE === 'im') buildIMSteps(steps, wantSweep); else buildPMSteps(steps, wantSweep, wantCogg);
    runSeq(steps, prog, function () {
      prog.textContent = ''; $('goF').disabled = false; renderResults();
    }, function (e) { prog.textContent = t('errRun') + e.message; $('goF').disabled = false });
  }
  function buildPMSteps(steps, wantSweep, wantCogg) {
    var r = R;
    steps.push(['No-load solve', function () {
      M.applyCurrents(0, 0); FEA.solve(M, { maxIt: 40, tol: 1e-7 });
      var lam = M.fluxLinkage(), lpk = Math.max.apply(null, lam.map(Math.abs));
      var om = 2 * Math.PI * M.p * r.inp.n / 60;
      OUT.lam = lam; OUT.lpk = lpk; OUT.E1 = om * lpk / Math.SQRT2;
      OUT.gapNL = FEA.gapProfile(M, (r.D / 2 + r.Dr / 2) / 2);
      OUT.Bm = FEA.Bmag(M);
    }]);
    steps.push(['Load solve (rated current)', function () {
      // calibrate q-axis: sweep current angle, pick max torque
      var best = null, d, T;
      var deltas = [0, 45, 90, 135, 180, 225, 270, 315];
      for (var i = 0; i < deltas.length; i++) {
        M.applyCurrents(r.Ipk, deltas[i] * Math.PI / 180); FEA.solve(M, { maxIt: 30, tol: 1e-7 });
        T = M.gapTorque(); if (!best || T > best.T) best = { d: deltas[i], T: T };
      }
      // refine +-15 deg
      for (var k = -1; k <= 1; k++) {
        d = best.d + k * 15; M.applyCurrents(r.Ipk, d * Math.PI / 180); FEA.solve(M, { maxIt: 30, tol: 1e-7 });
        T = M.gapTorque(); if (T > best.T) best = { d: d, T: T };
      }
      OUT.bestD = best.d; OUT.Tfea = best.T;
      M.applyCurrents(r.Ipk, best.d * Math.PI / 180); FEA.solve(M, { maxIt: 30, tol: 1e-7 });
      OUT.gapLD = FEA.gapProfile(M, (r.D / 2 + r.Dr / 2) / 2);
      OUT.BmL = FEA.Bmag(M);
    }]);
    if (wantSweep) steps.push(['Torque vs current angle', function () {
      var pts = [];
      for (var d = 0; d < 360; d += 20) { M.applyCurrents(r.Ipk, d * Math.PI / 180); FEA.solve(M, { maxIt: 30, tol: 1e-7 }); pts.push([d, M.gapTorque()]); }
      OUT.sweep = pts;
      M.applyCurrents(r.Ipk, OUT.bestD * Math.PI / 180); FEA.solve(M, { maxIt: 30, tol: 1e-7 });
    }]);
    if (wantCogg) steps.push(['Cogging', function () {
      var sp = 360 / (2 * M.p) / (r.Ss / (2 * M.p)), pts = [], a;
      for (a = 0; a <= sp + 0.01; a += sp / 5) { M.setRotor(a * Math.PI / 180); M.applyCurrents(0, 0); FEA.solve(M, { maxIt: 30, tol: 1e-7 }); pts.push([a, M.gapTorque()]); }
      OUT.cogg = pts; M.setRotor(0);
      var mx = -1e9, mn = 1e9; pts.forEach(function (p) { mx = Math.max(mx, p[1]); mn = Math.min(mn, p[1]) }); OUT.coggPP = mx - mn;
      M.applyCurrents(r.Ipk, OUT.bestD * Math.PI / 180); FEA.solve(M, { maxIt: 30, tol: 1e-7 });
    }]);
  }
  function buildIMSteps(steps, wantSweep) {
    var r = R;
    steps.push(['No-load solve (Im)', function () {
      M.applyCurrents(Math.SQRT2 * r.Im, 0, 0, 0); FEA.solve(M, { maxIt: 50, tol: 1e-7 });
      var gf = M.gapFund(); OUT.B1 = gf.B1; OUT.th0 = gf.th0;
      OUT.gapNL = FEA.gapProfile(M, (r.D / 2 + r.Dr / 2) / 2);
      OUT.Bm = FEA.Bmag(M);
    }]);
    // one solve per step so no single synchronous block trips the browser hang watchdog
    var cal = { k: 0, best: null, I1: 0, Ib: 0, base: 0 };
    steps.push(['Load: rotor phase calibration', function () {
      cal.I1 = Math.SQRT2 * r.Iph; cal.Ib = Math.SQRT2 * r.Ib; cal.base = 2 * OUT.th0; cal.k = 0; cal.best = null;
    }]);
    var calStep = function () {
      var ph = cal.k < 8 ? cal.base + cal.k * Math.PI / 4 : cal.best.ph + (cal.k - 9) * Math.PI / 16;
      cal.k++;
      M.applyCurrents(cal.I1, 0, cal.Ib, ph); FEA.solve(M, { maxIt: 35, tol: 1e-7 });
      var T = M.gapTorque(); if (!cal.best || T > cal.best.T) cal.best = { ph: ph, T: T };
    };
    for (var ci = 0; ci < 11; ci++) steps.push(['Load: rotor phase calibration', calStep]);
    steps.push(['Load: calibrated solve', function () {
      OUT.phiBar0 = cal.best.ph; OUT.Tfea = cal.best.T;
      M.applyCurrents(cal.I1, 0, cal.Ib, cal.best.ph); FEA.solve(M, { maxIt: 35, tol: 1e-7 });
      OUT.gapLD = FEA.gapProfile(M, (r.D / 2 + r.Dr / 2) / 2);
      OUT.BmL = FEA.Bmag(M);
    }]);
    if (wantSweep) {
      var sw = { k: 0, pts: [], I1: 0, Ib: 0 };
      steps.push(['Torque vs rotor phase', function () { sw.I1 = Math.SQRT2 * r.Iph; sw.Ib = Math.SQRT2 * r.Ib; sw.k = 0; sw.pts = []; }]);
      var swStep = function () {
        var ph = OUT.phiBar0 - Math.PI / 2 + sw.k * Math.PI / 6;
        M.applyCurrents(sw.I1, 0, sw.Ib, ph); FEA.solve(M, { maxIt: 35, tol: 1e-7 });
        sw.pts.push([sw.k * 30 - 90, M.gapTorque()]); sw.k++;
      };
      for (var si = 0; si < 12; si++) steps.push(['Torque vs rotor phase', swStep]);
      steps.push(['Torque vs rotor phase', function () {
        OUT.sweep = sw.pts;
        M.applyCurrents(sw.I1, 0, sw.Ib, OUT.phiBar0); FEA.solve(M, { maxIt: 35, tol: 1e-7 });
      }]);
    }
  }
  /* ---------- rendering ---------- */
  function bColor(b, bmax) {
    var x = Math.max(0, Math.min(1, b / bmax)), h = (1 - x) * 240; // blue -> red
    return 'hsl(' + h + ',90%,' + (35 + 25 * x) + '%)';
  }
  function drawFluxMap(cv, Bm) {
    var W = 620, H = 620; cv.width = W; cv.height = H;
    var c = cv.getContext('2d'); c.fillStyle = '#0b1220'; c.fillRect(0, 0, W, H);
    var Ro = R.Do / 2, sc = (W / 2 - 8) / Ro, cx = W / 2, cy = H / 2, k, t;
    var bmax = 2.0;
    for (t = 0; t < M.nt; t++) { if (Bm[t] > bmax) bmax = Math.min(Bm[t], 2.6); }
    bmax = Math.max(bmax, 0.8);
    for (k = 0; k < M.g; k++) {
      var off = k * M.thMax, cs = Math.cos(off), sn = Math.sin(off);
      for (t = 0; t < M.nt; t++) {
        var g0 = M.gid[t * 3], g1 = M.gid[t * 3 + 1], g2 = M.gid[t * 3 + 2];
        c.fillStyle = bColor(Bm[t], bmax);
        c.beginPath();
        [[g0], [g1], [g2]].forEach(function (gg, ii) {
          var x = M.Xg[gg[0]], y = M.Yg[gg[0]];
          var X = cx + sc * (x * cs - y * sn), Y = cy + sc * (x * sn + y * cs);
          if (ii === 0) c.moveTo(X, Y); else c.lineTo(X, Y);
        });
        c.closePath(); c.fill();
      }
    }
    // scale note
    c.fillStyle = '#9fb3d1'; c.font = '12px system-ui'; c.fillText('Bmax ' + nf(bmax, 2) + ' T', 8, H - 8);
  }
  function plot(cv, xs, ys, ylab, xs2, ys2, lab2) {
    var W = 620, H = 300, P = 38; cv.width = W; cv.height = H;
    var c = cv.getContext('2d'); c.fillStyle = '#0b1220'; c.fillRect(0, 0, W, H);
    var xmin = Math.min.apply(null, xs), xmax = Math.max.apply(null, xs);
    var all = ys.concat(ys2 || []), ymin = Math.min.apply(null, all), ymax = Math.max.apply(null, all);
    if (ymin === ymax) { ymin -= 1; ymax += 1 }
    var pad = (ymax - ymin) * 0.08; ymin -= pad; ymax += pad;
    function X(x) { return P + (x - xmin) / (xmax - xmin) * (W - 2 * P) }
    function Y(y) { return H - P - (y - ymin) / (ymax - ymin) * (H - 2 * P) }
    c.strokeStyle = '#2a3a5a'; c.fillStyle = '#8fa3c0'; c.font = '11px system-ui'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(X(xmin), Y(0 > ymin && 0 < ymax ? 0 : ymin)); c.lineTo(X(xmax), Y(0 > ymin && 0 < ymax ? 0 : ymin)); c.stroke();
    c.beginPath(); c.moveTo(X(xmin), Y(ymin)); c.lineTo(X(xmin), Y(ymax)); c.stroke();
    c.fillText(nf(ymax, 2), 4, Y(ymax) + 3); c.fillText(nf(ymin, 2), 4, Y(ymin));
    c.fillText(nf(xmin, 0) + '°', X(xmin) - 6, H - P + 14); c.fillText(nf(xmax, 0) + '°', X(xmax) - 14, H - P + 14);
    c.fillText(ylab, P + 4, 14);
    function curve(xv, yv, col) {
      c.strokeStyle = col; c.lineWidth = 1.6; c.beginPath();
      for (var i = 0; i < xv.length; i++) { var Xx = X(xv[i]), Yy = Y(yv[i]); if (i === 0) c.moveTo(Xx, Yy); else c.lineTo(Xx, Yy) }
      c.stroke();
    }
    curve(xs, ys, '#6ea8ff');
    if (xs2) { curve(xs2, ys2, '#ffc400'); if (lab2) { c.fillStyle = '#ffc400'; c.fillText(lab2, P + 90, 14) } }
  }
  function tbl(rows) { return '<table>' + rows.map(function (x) { return '<tr><td>' + x[0] + '</td><td class="v">' + x[1] + '</td><td class="u">' + (x[2] || '') + '</td></tr>' }).join('') + '</table>' }
  function cmpRow(name, fea, ana, unit, d) {
    if (!(ana > 0 || ana < 0) || !(fea || fea === 0)) return null;
    var pc = (fea - ana) / Math.abs(ana) * 100;
    var cls = Math.abs(pc) < 10 ? 'pos' : (Math.abs(pc) < 25 ? '' : 'neg');
    return '<tr><td>' + name + '</td><td class="v">' + nf(fea, d) + '</td><td class="v">' + nf(ana, d) + '</td><td class="v ' + cls + '">' + (pc > 0 ? '+' : '') + nf(pc, 1) + ' %</td><td class="u">' + (unit || '') + '</td></tr>';
  }
  function renderResults() {
    var r = R, h = '';
    h += '<div class="card"><h2>' + t('resT') + '</h2>';
    h += '<section><h3>' + t('fluxmap') + '</h3><canvas class="sk" id="cvMap"></canvas></section>';
    h += '<section><h3>' + t('gapB') + '</h3><canvas class="sk" id="cvGap"></canvas></section>';
    if (OUT.sweep) h += '<section><h3>' + t('optSweep') + '</h3><canvas class="sk" id="cvSw"></canvas></section>';
    if (OUT.cogg) h += '<section><h3>' + t('cogg') + '</h3><canvas class="sk" id="cvCg"></canvas></section>';
    // comparison
    h += '<section><h3>' + t('cmp') + '</h3><table><tr><td>' + t('qty') + '</td><td class="v">' + t('fea') + '</td><td class="v">' + t('ana') + '</td><td class="v">' + t('diff') + '</td><td class="u"></td></tr>';
    if (TYPE === 'pmsm') {
      h += cmpRow(t('psi'), OUT.lpk, r.psi, 'Wb', 4) || '';
      h += cmpRow(t('trq'), OUT.Tfea, r.Tem, 'N·m', 2) || '';
      h += cmpRow(t('emf'), OUT.E1, r.Eph, 'V', 1) || '';
    } else {
      h += cmpRow(t('b1'), OUT.B1, r.Bgmax, 'T', 3) || '';
      h += cmpRow(t('trq'), OUT.Tfea, r.Tn, 'N·m', 2) || '';
    }
    h += '</table></section>';
    // operating point (analytic)
    var op = [];
    if (TYPE === 'im') {
      op.push(['Slip s', nf(r.s * 100, 2), '%'], ['I1', nf(r.Iph, 2), 'A'], ['Bar current Ib', nf(r.Ib, 1), 'A'], ['cos φ', nf(r.pfA, 3), '']);
    } else {
      op.push(['I1 (peak)', nf(r.Ipk, 2), 'A'], ['Back-EMF const. ψ', nf(r.psi, 4), 'Wb'], ['Bg (design)', nf(r.Bg, 3), 'T']);
    }
    h += '<section><h3>' + t('opPoint') + '</h3>' + tbl(op) + '</section>';
    var lo = [];
    if (r.Pfe) lo.push(['Core loss Pfe', nf(r.Pfe, 1), 'W']);
    if (r.Pfw) lo.push(['Mech. loss Pfw', nf(r.Pfw, 1), 'W']);
    if (r.Pst) lo.push(['Stray loss Pst', nf(r.Pst, 1), 'W']);
    if (r.etaA) lo.push(['Efficiency η', nf(r.etaA * 100, 1), '%']);
    if (r.Pcu1) lo.push(['Stator Cu loss', nf(r.Pcu1, 1), 'W']);
    if (r.Pcu2) lo.push(['Rotor Cu loss', nf(r.Pcu2, 1), 'W']);
    if (lo.length) h += '<section><h3>' + t('losses') + '</h3>' + tbl(lo) + '</section>';
    h += '<p class="hint">' + t('disc') + '</p></div>';
    $('res').innerHTML = h;
    // canvases
    drawFluxMap($('cvMap'), OUT.BmL || OUT.Bm);
    var th = OUT.gapNL.th.map(function (x) { return x * 180 / Math.PI });
    plot($('cvGap'), th, OUT.gapNL.Br, t('noload') + ' Br (T)', OUT.gapLD ? OUT.gapLD.th.map(function (x) { return x * 180 / Math.PI }) : null, OUT.gapLD ? OUT.gapLD.Br : null, OUT.gapLD ? t('load') : null);
    if (OUT.sweep) plot($('cvSw'), OUT.sweep.map(function (p) { return p[0] }), OUT.sweep.map(function (p) { return p[1] }), 'T (N·m)');
    if (OUT.cogg) plot($('cvCg'), OUT.cogg.map(function (p) { return p[0] }), OUT.cogg.map(function (p) { return p[1] }), 'T cogging (N·m)');
    window.scrollTo(0, 0);
  }
  drawAll();
})();
