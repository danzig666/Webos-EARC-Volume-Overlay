(function () {
  'use strict';
  var page = 0, pageSize = 5, levels = [], previous = '', request = 0, timer;
  function el(id) { return document.getElementById(id); }

  function renderPage() {
    var count = Math.ceil(levels.length / pageSize);
    page = Math.max(0, Math.min(page, count - 1));
    el('page').textContent = count ? (page + 1) + ' / ' + count : '—';
    el('prev').setAttribute('aria-disabled', page === 0 ? 'true' : 'false');
    el('next').setAttribute('aria-disabled', page + 1 >= count ? 'true' : 'false');
    var body = el('observations');
    body.textContent = '';
    levels.slice(page * pageSize, (page + 1) * pageSize).forEach(function (row) {
      var tr = document.createElement('tr');
      var start = document.createElement('th');
      start.textContent = row.level;
      tr.appendChild(start);
      ['up', 'down'].forEach(function (dir) {
        var cell = document.createElement('td'), step = row[dir];
        if (step) {
          cell.textContent = '→ ' + step.to;
          var tag = document.createElement('span');
          tag.className = step.state;
          tag.textContent = step.state === 'confirmed' ? 'Confirmed' : 'Seen once';
          cell.appendChild(tag);
        } else {
          cell.className = 'missing';
          cell.textContent = '—';
        }
        tr.appendChild(cell);
      });
      body.appendChild(tr);
    });
  }

  function render(raw, message) {
    var lines = raw.trim().split(/\r?\n/), profile = lines.shift();
    var rules = {}, runs = {}, byLevel = {};
    lines.forEach(function (line) {
      var f = line.split(' ');
      if (/^(up|down) (usual|repeat|none) \d+$/.test(line)) {
        rules[f[0]] = f;
      } else if (/^run (up|down) \d+ (once|repeated)$/.test(line)) {
        runs[f[1]] = f;
      } else if (/^\d+ (up|down) \d+ (confirmed|once)$/.test(line)) {
        var row = byLevel[f[0]] || (byLevel[f[0]] = {level: f[0]});
        row[f[1]] = {to: f[2], state: f[3]};
      }
    });
    if (raw && (!rules.up || !rules.down)) {
      message = 'Learning data is incomplete. Select Refresh to try again.';
    }
    if (message) { byLevel = {}; rules = {}; runs = {}; profile = ''; }
    if (previous !== profile) page = 0;
    previous = profile;
    el('profile').textContent = message ? '' : profile && profile !== 'unknown' ? profile : 'Soundbar unidentified';
    levels = Object.keys(byLevel).sort(function (a,b) { return a-b; }).map(function (k) { return byLevel[k]; });
    ['up','down'].forEach(function (dir) {
      var rule = rules[dir], run = runs[dir], sign = dir === 'up' ? '+' : '−';
      var hasLevels = levels.some(function (r) { return !!r[dir]; });
      var summary = hasLevels ? 'By level only' : 'No estimate yet';
      if (rule && rule[1] !== 'none') {
        summary = sign + rule[2] + (rule[1] === 'repeat' ? ' on repeats' : ' per press');
      } else if (hasLevels && !levels.some(function (r) { return r[dir] && r[dir].state === 'confirmed'; })) {
        summary = 'Still learning';
      }
      el(dir + '-rule').textContent = message ? '—' : summary;
      el(dir + '-run').textContent = message ? '' : run ?
        'Repeat average ' + sign + run[2] + (run[3] === 'once' ? ' · seen once' : ' · repeated') :
        'No repeat average yet';
    });
    el('empty').textContent = message || (levels.length ? '' : runs.up || runs.down ?
      'Only averages so far. Individual levels appear when the soundbar reports each step.' :
      'No steps learned yet. With the overlay enabled, press volume up or down on the TV remote.');
    el('empty').style.display = levels.length ? 'none' : 'block';
    renderPage();
  }

  // Read only the watcher's atomic snapshot. No profile name enters the command.
  var command = '[ -d /var/lib/earc-volume-steps ] || exit 0\ncd /var/lib/earc-volume-steps || exit 1\n' +
    'if [ -f display ]; then cat display; else for f in *.steps; do ' +
    'if [ -s "$f" ]; then echo legacy; break; fi; done; fi';
  function refresh() {
    window.clearTimeout(timer);
    var current = ++request;
    window.earcRootExec(command, function (error, output) {
      if (current !== request) return;
      var raw = (output || '').trim();
      render(raw, error ? 'Could not read learned steps. Check Homebrew access and select Refresh.' :
        raw === 'legacy' ? 'Saved steps found. Select Enable to start the updated watcher, then Refresh.' : '');
    });
  }
  el('prev').onclick = function () { page--; renderPage(); };
  el('next').onclick = function () { page++; renderPage(); };
  el('refresh').onclick = refresh;
  window.learning = {
    refresh: refresh,
    afterVolume: function () {
      window.clearTimeout(timer);
      timer = window.setTimeout(function () {
        if (document.body.className === 'setup-mode' && !document.hidden) refresh();
      }, 1800);
    },
    reset: function () { ++request; window.clearTimeout(timer); render('', ''); }
  };
}());
