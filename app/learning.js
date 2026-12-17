(function () {
  'use strict';
  var selected = 0, columns = 20, cells = [], observations = {}, previous = '', request = 0, timer;
  function el(id) { return document.getElementById(id); }

  function describe(row, dir) {
    var step = row[dir];
    return step ? step.to + (step.state === 'confirmed' ? ' (confirmed)' : ' (seen once)') : 'unknown';
  }

  function select(level) {
    if (level < 0 || level > 100) return;
    if (cells[selected]) cells[selected].className = 'level';
    selected = level;
    cells[level].className = 'level active';
    var row = observations[level] || {};
    el('detail').textContent = 'From ' + level + '     ↑ ' + describe(row, 'up') + '     ↓ ' + describe(row, 'down');
  }

  function renderMap(byLevel, changeProfile) {
    observations = byLevel;
    var map = el('observations'), first = -1;
    if (!cells.length) {
      // Five rows of twenty, with 100 at the end of the last row.
      for (var n = 0; n <= 100; n++) {
        var cell = document.createElement('span');
        cell.className = 'level';
        cell.textContent = String(n);
        cell.appendChild(document.createElement('i'));
        cell.appendChild(document.createElement('i'));
        cell.onclick = (function (level) {
          return function () { map.focus(); select(level); };
        }(n));
        map.appendChild(cell);
        cells.push(cell);
      }
    }
    cells.forEach(function (cell, level) {
      var row = byLevel[level] || {};
      if ((row.up || row.down) && first < 0) first = level;
      cell.children[0].className = row.up ? row.up.state : '';
      cell.children[1].className = row.down ? row.down.state : '';
    });
    select(changeProfile || first < 0 ? Math.max(0, first) : selected);
  }

  function move(key) {
    if (key === 37 && selected > 0) select(selected - 1);
    else if (key === 39) select(selected + 1);
    else if (key === 38) select(selected === 100 ? 79 : selected - columns);
    else if (key === 40 && selected < 80) select(selected + columns);
    else return false;
    return true;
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
    renderMap(byLevel, previous !== profile);
    previous = profile;
    el('profile').textContent = message ? '' : profile && profile !== 'unknown' ? profile : 'Soundbar unidentified';
    var levels = Object.keys(byLevel).map(function (k) { return byLevel[k]; });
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
    el('detail').style.display = levels.length ? 'block' : 'none';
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
  el('refresh').onclick = refresh;
  window.learning = {
    move: move,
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
