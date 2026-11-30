(function () {
  var root = document.getElementById('demo');
  if (!root) return;
  var G = {
    home: '<path d="M6 21L10 3M18 21L14 3M12 7v2M12 13v2M12 18v2"/>',
    meal: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',
    mtn: '<path d="M2 19l7-11 4 6 3-4 6 9z"/>',
    sea: '<path d="M2 14c3 0 3-2 6-2s3 2 6 2 3-2 6-2"/><path d="M2 18c3 0 3-2 6-2s3 2 6 2 3-2 6-2"/><circle cx="17" cy="6" r="2.5"/>',
    city: '<path d="M3 21V9h5v12M8 21V4h6v17M14 21v-9h7v9"/>',
    lake: '<path d="M3 15c4 3 14 3 18 0"/><path d="M8 11l3-4 3 4"/>',
    shot: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M10 7h4M10 11h4M10 15h2"/>'
  };
  // [day, x km, y km, scene, glyph, near-duplicate of the previous photo]
  var P = [
    [1,2,1,'home','home'],[1,3,2,'home','meal'],[2,0,0,'shot','shot'],[3,4,1,'home','home'],
    [5,200,40,'mtn','mtn'],[5,201,40,'mtn','mtn',1],[5,203,42,'mtn','meal'],[6,0,0,'shot','shot'],[6,210,44,'mtn','mtn'],[6,214,47,'mtn','mtn'],[7,208,41,'mtn','mtn'],
    [9,1,3,'home','meal'],[10,0,0,'shot','shot'],[11,5,2,'home','home'],
    [12,90,10,'lake','lake'],[12,91,11,'lake','lake'],
    [14,2,2,'home','home'],[16,1,4,'home','meal'],
    [20,540,-120,'sea','sea'],[20,541,-121,'sea','sea',1],[21,548,-118,'sea','sea'],[21,550,-117,'sea','meal'],[22,560,-125,'sea','sea'],[23,566,-122,'sea','sea'],
    [24,1230,300,'city','city'],[24,1232,301,'city','meal'],[25,1236,303,'city','city'],[26,1229,298,'city','city'],[26,0,0,'shot','shot'],
    [28,3,1,'home','home'],[29,2,2,'home','meal'],[30,0,0,'shot','shot'],[31,4,3,'home','home'],[32,1,1,'home','home']
  ];
  var photos = P.map(function (p, i) {
    return { i: i, day: p[0], x: p[1], y: p[2], scene: p[3], glyph: p[4], dup: !!p[5],
      shot: p[3] === 'shot', home: Math.hypot(p[1], p[2]) <= 60, km: Math.round(Math.hypot(p[1], p[2])) };
  });
  var dist = function (a, b) { return Math.hypot(a.x - b.x, a.y - b.y); };
  var STEPS = [
    { label: 'Camera roll', rule: 'Everything, in the order it was shot. Each square shows the day it was taken.' },
    { label: 'Drop junk', rule: 'Screenshots go, and so do near-duplicates: a photo that looks the same as one taken in the previous 3 minutes.' },
    { label: 'Drop home', rule: 'Photos within 60 km of home are everyday life, not travel.' },
    { label: 'Make trips', rule: 'A new trip starts after more than 2 days or a jump of more than 200 km between photos. Groups with too few photos are dropped. What is left becomes a day-by-day trip.' }
  ];
  var step = 0, minPhotos = 3;

  function tile(p, out) {
    var tag = out ? '<span class="tag">' + out + '</span>' : '<span class="d">' + p.day + '</span>';
    return '<span class="ph ' + p.scene + (out ? ' out' : '') + '" title="Day ' + p.day + ', ' + p.km + ' km from home"><svg viewBox="0 0 24 24" aria-hidden="true">' + G[p.glyph] + '</svg>' + tag + '</span>';
  }
  function reason(p, s) {
    if (s >= 1 && p.shot) return 'shot';
    if (s >= 1 && p.dup) return 'dup';
    if (s >= 2 && p.home) return 'home';
    return '';
  }
  function groups() {
    var kept = photos.filter(function (p) { return !p.shot && !p.dup && !p.home; });
    var out = [], cur = null;
    kept.forEach(function (p) {
      var last = cur && cur.photos[cur.photos.length - 1];
      if (!cur) { cur = { photos: [], why: 'First photo away from home' }; out.push(cur); }
      else if (p.day - last.day > 2) { cur = { photos: [], why: (p.day - last.day) + ' days after the last photo' }; out.push(cur); }
      else if (dist(p, last) > 200) { cur = { photos: [], why: Math.round(dist(p, last)).toLocaleString() + ' km from the last photo' }; out.push(cur); }
      cur.photos.push(p);
    });
    return out;
  }
  function itinerary(g) {
    var byDay = {};
    g.photos.forEach(function (p) { (byDay[p.day] = byDay[p.day] || []).push(p); });
    var first = g.photos[0].day;
    return '<div class="itin">' + Object.keys(byDay).map(function (d) {
      return '<div class="day"><span class="dl">Day ' + (d - first + 1) + '</span><div class="dg">' + byDay[d].map(function (p) { return tile(p, ''); }).join('') + '</div></div>';
    }).join('') + '</div>';
  }

  var heading = document.getElementById('demo-h');
  root.innerHTML = '<ol class="steps" aria-label="Steps"></ol><p class="rule" aria-live="polite"></p><div class="stage"></div>';
  var stepsEl = root.querySelector('.steps'), ruleEl = root.querySelector('.rule'), stage = root.querySelector('.stage');

  function render() {
    stepsEl.innerHTML = STEPS.map(function (s, n) {
      return '<li><button type="button" data-step="' + n + '"' + (n === step ? ' aria-current="step"' : '') + '>' + (n + 1) + '. ' + s.label + '</button></li>';
    }).join('');
    ruleEl.textContent = STEPS[step].rule;
    var gs = groups(), trips = gs.filter(function (g) { return g.photos.length >= minPhotos; }).length;
    if (heading) heading.textContent = 'How ' + photos.length + ' photos become ' + trips + ' trip' + (trips === 1 ? '' : 's');

    if (step < 3) {
      stage.dataset.mode = '';
      var dropped = { shot: 0, dup: 0, home: 0 };
      var html = photos.map(function (p) { var r = reason(p, step); if (r) dropped[r]++; return tile(p, r); }).join('');
      var left = photos.length - dropped.shot - dropped.dup - dropped.home;
      var parts = [dropped.shot ? dropped.shot + ' screenshots' : '', dropped.dup ? dropped.dup + ' near-duplicates' : '', dropped.home ? dropped.home + ' near home' : ''].filter(Boolean);
      var note = step === 0 ? photos.length + ' photos over 32 days.' : left + ' of ' + photos.length + ' left. Dropped ' + parts.join(', ') + '.';
      stage.innerHTML = '<div class="grid" role="img" aria-label="' + note + '">' + html + '</div><p class="counts">' + note + '</p>';
      return;
    }
    if (stage.dataset.mode !== 'trips') {
      stage.dataset.mode = 'trips';
      stage.innerHTML = '<div class="groups"></div>' +
        '<div class="min"><label for="minp">Fewest photos a trip can have</label><input id="minp" type="range" min="1" max="5" step="1" value="' + minPhotos + '"><output for="minp">' + minPhotos + '</output><span class="counts" role="status"></span></div>';
      stage.querySelector('#minp').addEventListener('input', function (e) { minPhotos = +e.target.value; render(); });
    }
    var n = 0;
    stage.querySelector('.groups').innerHTML = gs.map(function (g) {
      var ok = g.photos.length >= minPhotos; if (ok) n++;
      var days = g.photos[g.photos.length - 1].day - g.photos[0].day + 1;
      var far = Math.max.apply(null, g.photos.map(function (p) { return p.km; }));
      var head = '<div class="gh"><b>' + (ok ? 'Trip ' + n : 'Not a trip') + '</b><span>Starts: ' + g.why + '. ' + g.photos.length + ' photo' + (g.photos.length > 1 ? 's' : '') + ', ' + days + ' day' + (days > 1 ? 's' : '') + ', about ' + far.toLocaleString() + ' km away' + (ok ? '.' : '. Too few photos.') + '</span></div>';
      var body = ok ? itinerary(g) : '<div class="grid small">' + g.photos.map(function (p) { return tile(p, ''); }).join('') + '</div>';
      return '<div class="group' + (ok ? '' : ' too-few') + '">' + head + body + '</div>';
    }).join('');
    stage.querySelector('output').textContent = minPhotos;
    stage.querySelector('[role="status"]').textContent = trips + ' trip' + (trips === 1 ? '' : 's');
  }
  stepsEl.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-step]'); if (!b) return;
    step = +b.dataset.step; render(); stepsEl.querySelector('[data-step="' + step + '"]').focus();
  });
  render();
})();
