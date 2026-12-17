/* Do4You, shared logic. Plain JS, no framework, no build step.
   A clean install starts with no tournaments or matches. Each sport accepts
   one real tournament and one real, not-yet-started fixture.
*/

(function () {
  'use strict';

  /* ---------- Small store helpers ---------- */
  function loadJSON(key, fallback) {
    try {
      var v = JSON.parse(localStorage.getItem(key) || 'null');
      return v === null || v === undefined ? fallback : v;
    } catch (err) { return fallback; }
  }
  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (err) { /* storage full or blocked, app still works in memory */ }
    if (window.TASync && typeof window.TASync.push === 'function') {
      try { window.TASync.push(key, value); } catch (err) { /* sync is optional */ }
    }
  }
  function cleanOldDemoData() {
    if (localStorage.getItem('ta_clean_start_v2')) return;
    var demoCodes = ['AU26-BDM-01', 'AU26-CRI-01', 'AU26-FTB-01'];
    var demoNames = ['AU Open Badminton 2026', 'Vizag T20 Cup', 'Vizag 5-a-side League'];
    var removedFixtureIds = [];
    ['ta_tournaments', 'ta_fixtures', 'ta_joins', 'ta_teams', 'ta_registrations'].forEach(function (key) {
      var records = loadJSON(key, []);
      if (!Array.isArray(records)) return;
      var filtered = records.filter(function (record) {
        if (!record) return false;
        var id = String(record.id || record.matchId || '');
        var code = String(record.code || '').toUpperCase();
        var name = String(record.name || record.tournament || '');
        return !/^(bm|cr|fb)-example$/.test(id) && demoCodes.indexOf(code) === -1 && demoNames.indexOf(name) === -1;
      });
      if (key === 'ta_tournaments') {
        var usedSports = {};
        filtered = filtered.filter(function (tournament) {
          var sport = String(tournament.sport || '');
          if (!sport || usedSports[sport]) return false;
          usedSports[sport] = true;
          return true;
        });
      } else if (key === 'ta_fixtures') {
        var tournaments = loadJSON('ta_tournaments', []);
        var tournamentIds = {};
        tournaments.forEach(function (tournament) { if (tournament && tournament.id) tournamentIds[tournament.id] = true; });
        var usedSports = {};
        filtered = filtered.filter(function (fixture) {
          if (fixture.tournamentId && !tournamentIds[fixture.tournamentId]) return false;
          var sport = String(fixture.sport || '');
          if (!sport || usedSports[sport]) return false;
          usedSports[sport] = true;
          return true;
        });
        records.forEach(function (fixture) {
          if (fixture && fixture.id && filtered.indexOf(fixture) === -1) removedFixtureIds.push(String(fixture.id));
        });
      }
      if (filtered.length !== records.length) saveJSON(key, filtered);
    });
    removedFixtureIds.forEach(function (id) {
      ['badminton', 'cricket', 'football'].forEach(function (sport) {
        var currentKey = 'ta_current_match_' + sport;
        var unlockKey = 'ta_unlock_' + sport;
        [currentKey, unlockKey].forEach(function (key) {
          var value = loadJSON(key, null);
          if (value && String(value.id || '') === id) localStorage.removeItem(key);
        });
      });
      var encoded = encodeURIComponent(id);
      ['ta_bm_' + encoded + '_singles', 'ta_bm_' + encoded + '_doubles', 'ta_cr_' + encoded,
        'ta_fb_' + encoded, 'ta_match_status_' + encoded].forEach(function (key) { localStorage.removeItem(key); });
    });
    ['ta_bm', 'ta_bm_singles', 'ta_bm_doubles', 'ta_cr', 'ta_fb',
      'ta_role', 'ta_name', 'ta_assigned_match_ids'].forEach(function (key) { localStorage.removeItem(key); });
    ['badminton', 'cricket', 'football'].forEach(function (sport) {
      var currentKey = 'ta_current_match_' + sport;
      var unlockKey = 'ta_unlock_' + sport;
      [currentKey, unlockKey].forEach(function (key) {
        var value = loadJSON(key, null);
        if (value && /^(bm|cr|fb)-example$/.test(String(value.id || ''))) localStorage.removeItem(key);
      });
    });
    ['ta_winners', 'ta_results'].forEach(function (key) {
      var records = loadJSON(key, key === 'ta_winners' ? {} : []);
      if (Array.isArray(records)) {
        saveJSON(key, records.filter(function (record) { return record && !/^(bm|cr|fb)-example$/.test(String(record.matchId || '')); }));
      } else if (records && typeof records === 'object') {
        ['bm-example', 'cr-example', 'fb-example'].forEach(function (id) { delete records[id]; });
        saveJSON(key, records);
      }
    });
    localStorage.setItem('ta_clean_start_v2', '1');
  }
  cleanOldDemoData();
  function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
  function cleanHistory(history) {
    if (!Array.isArray(history)) return [];
    return history.filter(function (snapshot) { return snapshot && typeof snapshot === 'object'; }).map(function (snapshot) {
      snapshot.history = [];
      return snapshot;
    });
  }
  /* Score animation: restart a short pop on a changed number. */
  function bump(el, cls) {
    if (!el) return;
    var c = cls || 'score-pop';
    el.classList.remove(c);
    void el.offsetWidth;
    el.classList.add(c);
  }
  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  /* ---------- Light and dark themes ---------- */
  function applyTheme(theme, persist) {
    theme = theme === 'dark' ? 'dark' : 'light';
    if (document.documentElement) document.documentElement.setAttribute('data-theme', theme);
    var toggle = document.getElementById('themeToggle');
    if (toggle) {
      toggle.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
      toggle.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    }
    var themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute('content', theme === 'dark' ? '#07111F' : '#F3F7FB');
    if (persist) localStorage.setItem('ta_theme', theme);
  }
  var storedTheme = localStorage.getItem('ta_theme');
  var systemPrefersDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  applyTheme(storedTheme || (systemPrefersDark ? 'dark' : 'light'), false);
  var themeToggle = document.getElementById('themeToggle');
  if (themeToggle) themeToggle.addEventListener('click', function () {
    var activeTheme = document.documentElement ? document.documentElement.getAttribute('data-theme') : storedTheme;
    applyTheme(activeTheme === 'dark' ? 'light' : 'dark', true);
  });

  /* ---------- Match access code ---------- */
  /* Match codes are generated only for real fixtures created by the admin. */
  function currentMatch(sport) {
    var saved = loadJSON('ta_current_match_' + sport, null);
    var fixtures = loadJSON('ta_fixtures', []);
    if (saved && saved.id && saved.code) {
      for (var s = 0; s < fixtures.length; s++) if (fixtures[s] && fixtures[s].id === saved.id) return fixtures[s];
      return saved;
    }
    for (var i = 0; i < fixtures.length; i++) {
      if (fixtures[i] && fixtures[i].sport === sport) return fixtures[i];
    }
    return null;
  }
  function setCurrentMatch(sport, id, code) {
    var fixtures = loadJSON('ta_fixtures', []);
    for (var i = 0; i < fixtures.length; i++) {
      if (fixtures[i] && fixtures[i].id === id && fixtures[i].sport === sport) {
        saveJSON('ta_current_match_' + sport, fixtures[i]);
        return;
      }
    }
    saveJSON('ta_current_match_' + sport, { id: id, code: code });
  }
  function setFixtureStatus(matchId, status) {
    var fixtures = loadJSON('ta_fixtures', []);
    var updated = false;
    fixtures.forEach(function (fixture) {
      if (fixture && fixture.id === matchId) {
        fixture.status = status;
        fixture.started = status === 'live' || status === 'finished';
        updated = true;
      }
    });
    if (updated) {
      localStorage.setItem('ta_fixtures', JSON.stringify(fixtures));
      saveJSON('ta_match_status_' + matchId, status);
    }
  }
  function markMatchStarted(matchId) { setFixtureStatus(matchId, 'live'); }
  function markMatchFinished(matchId) { setFixtureStatus(matchId, 'finished'); }
  function isMatchUnlocked(sport, matchId) {
    var u = loadJSON('ta_unlock_' + sport, null);
    return !!(u && u.id === matchId);
  }
  /* Tapping a fixture sets the match that its live page will open. */
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-match-id]') : null;
    if (!t) return;
    var sport = t.getAttribute('data-sport');
    var id = t.getAttribute('data-match-id');
    var code = t.getAttribute('data-match-code');
    if (sport && id && code) setCurrentMatch(sport, id, code);
  });
  /* Lock the scoring controls on a live page until the match code is entered.
     Players never score, even with the code. Call from each live page init. */
  function setupMatchCode(sport, prefix) {
    var box = document.getElementById(prefix + 'CodeBox');
    if (!box) return;
    var match = currentMatch(sport);
    var pending = document.getElementById(prefix + 'MatchPending');
    if (!match) {
      box.classList.add('hidden');
      if (pending) pending.classList.remove('hidden');
      var noMatchControls = document.querySelectorAll('.scorer-only');
      for (var nm = 0; nm < noMatchControls.length; nm++) noMatchControls[nm].classList.add('hidden');
      return;
    }
    if (pending) pending.classList.add('hidden');
    var shown = document.getElementById(prefix + 'CodeShown');
    if (shown) shown.textContent = match.code;
    var controls = document.querySelectorAll('.scorer-only');
    var unlockedNote = document.getElementById(prefix + 'CodeUnlocked');
    function setLocked(locked) {
      for (var i = 0; i < controls.length; i++) {
        if (controls[i] === box) continue;
        controls[i].classList.toggle('hidden', locked);
      }
      box.classList.toggle('hidden', !locked);
      if (unlockedNote) unlockedNote.classList.toggle('hidden', locked);
    }
    if (isPlayer() || !window.TAAuth.canScore(window.TAAuth.getProfile(), match.id)) {
      box.classList.add('hidden');
      for (var j = 0; j < controls.length; j++) {
        if (controls[j] !== box) controls[j].classList.add('hidden');
      }
      return;
    }
    if (isMatchUnlocked(sport, match.id)) setLocked(false);
    else setLocked(true);
    var btn = document.getElementById(prefix + 'CodeBtn');
    var input = document.getElementById(prefix + 'CodeInput');
    var msg = document.getElementById(prefix + 'CodeMsg');
    if (btn && input) {
      btn.addEventListener('click', function () {
        var v = input.value.trim();
        if (v === match.code) {
          saveJSON('ta_unlock_' + sport, { id: match.id, code: match.code });
          if (msg) { msg.className = 'code-msg ok'; msg.textContent = 'Code correct. Scoring unlocked.'; }
          setLocked(false);
        } else {
          if (msg) { msg.className = 'code-msg wrong'; msg.textContent = 'Wrong code. Check the code on the fixtures page and try again.'; }
          setLocked(true);
        }
      });
    }
  }

  /* ---------- Navigation ---------- */
  var menuBtn = document.getElementById('menuBtn');
  var siteNav = document.getElementById('siteNav');
  if (menuBtn && siteNav) {
    menuBtn.addEventListener('click', function () {
      siteNav.classList.toggle('open');
    });
  }
  /* Fixtures and Tournaments are an accordion: opening one closes the other.
     Clicking outside a dropdown closes it, and it never reopens on its own.
     Picking a menu item closes its dropdown too. */
  var navDrops = document.querySelectorAll('.nav-drop');
  function closeNavDrops(except) {
    for (var cd = 0; cd < navDrops.length; cd++) {
      if (navDrops[cd] !== except && navDrops[cd].open) navDrops[cd].open = false;
    }
  }
  for (var nd = 0; nd < navDrops.length; nd++) {
    navDrops[nd].addEventListener('toggle', function () {
      if (this.open) closeNavDrops(this);
    });
  }
  document.addEventListener('click', function (e) {
    var inside = e.target && e.target.closest ? e.target.closest('.nav-drop') : null;
    if (!inside) closeNavDrops(null);
  });
  var navDropLinks = document.querySelectorAll('.nav-drop-menu a');
  for (var nl = 0; nl < navDropLinks.length; nl++) {
    navDropLinks[nl].addEventListener('click', function () { closeNavDrops(null); });
  }

  /* ---------- Service worker (PWA install) ---------- */
  if ('serviceWorker' in navigator && (location.protocol === 'http:' || location.protocol === 'https:')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline cache is optional */ });
    });
  }

  /* ---------- Auth profile and Google sign-in structure ---------- */
  window.TAAuth = (function () {
    var roleAliases = {
      'top-admin': 'main-admin',
      'scorer': 'volunteer-host',
      'main-admin': 'main-admin',
      'volunteer-host': 'volunteer-host',
      'player': 'player'
    };
    function normalizeRole(role) { return roleAliases[String(role || '')] || ''; }
    function profileFromClaims(user, claims, assignedMatchIds) {
      claims = claims || {};
      return {
        uid: user && user.uid ? String(user.uid) : '',
        email: user && user.email ? String(user.email) : '',
        displayName: user && user.displayName ? String(user.displayName) : '',
        provider: 'google',
        role: normalizeRole(claims.role),
        assignedMatchIds: Array.isArray(assignedMatchIds) ? assignedMatchIds.map(String) : [],
        preview: false
      };
    }
    function loadAssignedMatchIds(uid) {
      if (!window.firebase || typeof window.firebase.database !== 'function') return Promise.resolve([]);
      return window.firebase.database().ref('matchAssignments/' + uid).once('value').then(function (snapshot) {
        var assigned = snapshot.val() || {};
        if (Array.isArray(assigned)) return assigned.filter(Boolean).map(String);
        return Object.keys(assigned).filter(function (matchId) { return assigned[matchId] === true; });
      });
    }
    function getProfile() {
      try {
        var saved = JSON.parse(localStorage.getItem('ta_auth_profile') || 'null');
        if (saved && normalizeRole(saved.role)) {
          saved.role = normalizeRole(saved.role);
          saved.assignedMatchIds = Array.isArray(saved.assignedMatchIds) ? saved.assignedMatchIds.map(String) : [];
          return saved;
        }
      } catch (err) { /* ignore an invalid cached profile */ }
      return null;
    }
    function canScore(profile, matchId) {
      if (!profile || !matchId) return false;
      var role = normalizeRole(profile.role);
      if (role === 'main-admin') return true;
      return role === 'volunteer-host' && Array.isArray(profile.assignedMatchIds) &&
        profile.assignedMatchIds.map(String).indexOf(String(matchId)) !== -1;
    }
    function googleAvailable() {
      return !!(window.TA_FIREBASE_CONFIG && window.firebase && typeof window.firebase.auth === 'function' &&
        window.firebase.auth.GoogleAuthProvider);
    }
    function initializeFirebase() {
      var firebase = window.firebase;
      if (!window.TA_FIREBASE_CONFIG || !firebase || typeof firebase.initializeApp !== 'function') return false;
      if (!firebase.apps || !firebase.apps.length) firebase.initializeApp(window.TA_FIREBASE_CONFIG);
      return true;
    }
    function signInWithGoogle() {
      if (!window.TA_FIREBASE_CONFIG || !window.firebase || typeof window.firebase.auth !== 'function' ||
          !window.firebase.auth.GoogleAuthProvider) {
        return Promise.reject(new Error('Google sign-in needs Firebase Auth SDK and project configuration.'));
      }
      var firebase = window.firebase;
      if (!initializeFirebase()) return Promise.reject(new Error('Firebase could not be initialized.'));
      var auth = firebase.auth();
      return auth.signInWithPopup(new firebase.auth.GoogleAuthProvider()).then(function (result) {
        var user = result.user;
        return user.getIdTokenResult(true).then(function (token) {
          if (normalizeRole(token.claims && token.claims.role)) return token;
          if (!firebase.functions || typeof firebase.functions !== 'function') {
            throw new Error('Account setup is incomplete. Ask the administrator to deploy the account functions.');
          }
          return firebase.app().functions('asia-south1').httpsCallable('ensureCurrentUserRole')({}).then(function () {
            return user.getIdToken(true).then(function () { return user.getIdTokenResult(true); });
          });
        }).then(function (token) {
          var profile = profileFromClaims(user, token.claims, []);
          if (!profile.uid || !profile.role) throw new Error('This Google account has no approved Do4You role.');
          var assignments = profile.role === 'volunteer-host' ? loadAssignedMatchIds(profile.uid) : Promise.resolve([]);
          return assignments.then(function (matchIds) {
            profile.assignedMatchIds = matchIds;
            localStorage.removeItem('ta_role');
            localStorage.removeItem('ta_name');
            localStorage.removeItem('ta_assigned_match_ids');
            localStorage.setItem('ta_auth_profile', JSON.stringify(profile));
            return profile;
          });
        }).catch(function (err) {
          return auth.signOut().then(function () { throw err; });
        });
      });
    }
    function signOut() {
      localStorage.removeItem('ta_auth_profile');
      localStorage.removeItem('ta_role');
      localStorage.removeItem('ta_name');
      localStorage.removeItem('ta_assigned_match_ids');
      if (initializeFirebase() && typeof window.firebase.auth === 'function') return window.firebase.auth().signOut();
      return Promise.resolve();
    }
    initializeFirebase();
    return {
      normalizeRole: normalizeRole,
      profileFromClaims: profileFromClaims,
      getProfile: getProfile,
      canScore: canScore,
      googleAvailable: googleAvailable,
      signInWithGoogle: signInWithGoogle,
      signOut: signOut
    };
  })();

  /* ---------- Roles ---------- */
  function getRole() { var profile = window.TAAuth.getProfile(); return profile ? profile.role : ''; }
  function getUserName() { var profile = window.TAAuth.getProfile(); return profile ? profile.displayName : ''; }
  function roleLabel(role) {
    if (role === 'main-admin' || role === 'top-admin') return 'Main Admin';
    if (role === 'volunteer-host' || role === 'scorer') return 'Volunteer Host';
    if (role === 'player') return 'Player';
    return '';
  }
  function isTopAdmin() { return getRole() === 'main-admin' || getRole() === 'top-admin'; }
  function isScorer() { return getRole() === 'volunteer-host' || getRole() === 'scorer'; }
  function isPlayer() { return getRole() === 'player'; }
  function canScore(sport, matchId) {
    return window.TAAuth.canScore(window.TAAuth.getProfile(), matchId) && isMatchUnlocked(sport, matchId);
  }

  var navUser = document.getElementById('navUser');
  var navUserText = document.getElementById('navUserText');
  var navLogout = document.getElementById('navLogout');
  var role = getRole();
  if (role && navUser && navUserText) {
    navUser.classList.remove('hidden');
    navUserText.textContent = 'Logged in as ' + getUserName() + ' (' + roleLabel(role) + ')';
  }
  if (navLogout) {
    navLogout.addEventListener('click', function () {
      window.TAAuth.signOut().then(function () { window.location.reload(); });
    });
  }
  /* Player watches only: no scoring controls anywhere. */
  if (isPlayer()) {
    var scorerEls = document.querySelectorAll('.scorer-only');
    for (var i = 0; i < scorerEls.length; i++) scorerEls[i].classList.add('hidden');
    var watchNote = document.getElementById('watchNote');
    if (watchNote) watchNote.classList.remove('hidden');
  }
  /* Winner announcement is Main Admin only, on every page. */
  if (!isTopAdmin()) {
    var adminEls = document.querySelectorAll('.topadmin-only');
    for (var j = 0; j < adminEls.length; j++) adminEls[j].classList.add('hidden');
  }
  /* Navigation by role. Volunteer Host: no Tournaments, no Create Tournament.
     Player: no Create Tournament. Join and My Team links are for players only. */
  if (isScorer()) {
    var navT = document.querySelectorAll('.nav-tournaments');
    for (var nt = 0; nt < navT.length; nt++) navT[nt].classList.add('hidden');
  }
  if (isScorer() || isPlayer()) {
    var navC = document.querySelectorAll('.nav-create');
    for (var nc = 0; nc < navC.length; nc++) navC[nc].classList.add('hidden');
  }
  if (!isPlayer()) {
    var navP = document.querySelectorAll('.nav-player');
    for (var np = 0; np < navP.length; np++) navP[np].classList.add('hidden');
  }
  /* Player-only sections (home page card). */
  if (isPlayer()) {
    var pOnly = document.querySelectorAll('.player-only');
    for (var po = 0; po < pOnly.length; po++) pOnly[po].classList.remove('hidden');
  }
  /* Volunteer Host gate on the tournaments pages: show the role note, hide admin controls. */
  if (isScorer()) {
    var gate = document.getElementById('roleGate');
    if (gate) {
      gate.classList.remove('hidden');
      var mainEl = document.querySelector('main.page');
      if (mainEl) {
        for (var rg = 0; rg < mainEl.children.length; rg++) {
          if (mainEl.children[rg] !== gate) mainEl.children[rg].classList.add('hidden');
        }
      }
    }
  }

  /* ---------- Winners (announced by the Main Admin) ---------- */
  /* Stored as { matchId: { sport, winner, tournament, at } } in ta_winners. */
  function getWinners() { return loadJSON('ta_winners', {}); }
  function announceWinner(matchId, sport, winnerName, tournament) {
    var w = getWinners();
    w[matchId] = { sport: sport, winner: winnerName, tournament: tournament || '', at: new Date().toISOString() };
    saveJSON('ta_winners', w);
    return w[matchId];
  }
  function clearWinner(matchId) {
    var w = getWinners();
    if (w[matchId]) { delete w[matchId]; saveJSON('ta_winners', w); }
  }
  function showWinnerBanner(el, matchId) {
    if (!el) return;
    var w = getWinners()[matchId];
    if (w) {
      el.classList.remove('hidden');
      el.textContent = 'Winner announced: ' + w.winner + (w.tournament ? ' (' + w.tournament + ')' : '') + '.';
    } else {
      el.classList.add('hidden');
      el.textContent = '';
    }
  }
  function winnerForTournament(tournamentName) {
    var w = getWinners();
    for (var k in w) { if (w[k] && w[k].tournament === tournamentName) return w[k]; }
    return null;
  }

  /* ---------- Finished results (drives the points and league tables) ---------- */
  function getResults() { return loadJSON('ta_results', []); }
  function recordResult(r) {
    var res = getResults();
    for (var i = 0; i < res.length; i++) { if (res[i].matchId === r.matchId) return; }
    res.push(r);
    saveJSON('ta_results', res);
  }
  function removeResult(matchId) {
    var res = getResults().filter(function (r) { return r.matchId !== matchId; });
    saveJSON('ta_results', res);
  }
  function clearMatchOutcome(matchId) {
    var winners = getWinners();
    if (Object.prototype.hasOwnProperty.call(winners, matchId)) clearWinner(matchId);
    if (getResults().some(function (r) { return r.matchId === matchId; })) removeResult(matchId);
  }

  /* ---------- Tournaments ---------- */
  function findTournamentByCode(code) {
    code = String(code || '').trim().toUpperCase();
    if (!code) return null;
    var saved = loadJSON('ta_tournaments', []);
    for (var i = 0; i < saved.length; i++) {
      if (saved[i] && String(saved[i].code || '').toUpperCase() === code) return saved[i];
    }
    return null;
  }
  function tournamentCodeForName(name) {
    var saved = loadJSON('ta_tournaments', []);
    for (var i = 0; i < saved.length; i++) {
      if (saved[i] && saved[i].name === name) return saved[i].code || '';
    }
    return '';
  }

  /* ---------- Joins (a player joins a tournament by its ID) ---------- */
  function getJoins() { return loadJSON('ta_joins', []); }
  function myJoins() {
    var name = getUserName();
    return getJoins().filter(function (j) { return !name || j.player === name; });
  }
  function hasJoined(code) {
    var name = getUserName();
    return getJoins().some(function (j) { return j.code === code && (!name || j.player === name); });
  }

  /* ---------- Teams (a player creates a team and adds player names) ---------- */
  function getTeams() { return loadJSON('ta_teams', []); }
  function teamsFor(code) {
    return getTeams().filter(function (t) { return t.code === code; });
  }
  function teamsHtml(code) {
    var teams = teamsFor(code);
    if (!teams.length) return '<p class="meta">No teams yet. Players join with the Tournament ID and create their team on the My Team page.</p>';
    var html = '<h3>Teams in this tournament</h3>';
    teams.forEach(function (t) {
      html += '<div class="row-item"><div class="row-main"><h3>' + esc(t.teamName) + '</h3><p>' + esc(t.players.join(', ')) + '</p><p>' + t.players.length + ' player' + (t.players.length === 1 ? '' : 's') + ', added by ' + esc(t.owner) + '</p></div></div>';
    });
    return html;
  }

  /* ---------- Registrations ---------- */
  function getRegistrations() { return loadJSON('ta_registrations', []); }
  function registrationsFor(tournamentName) {
    return getRegistrations().filter(function (r) { return r.tournament === tournamentName; });
  }

  /* ---------- Badminton live ---------- */
  var COURT = {
    singles: {
      topLeft:    { x: 41,  y: 20,    w: 119, h: 216.5 },
      topRight:   { x: 160, y: 20,    w: 119, h: 216.5 },
      bottomLeft: { x: 41,  y: 418.5, w: 119, h: 216.5 },
      bottomRight:{ x: 160, y: 418.5, w: 119, h: 216.5 }
    },
    doubles: {
      topLeft:    { x: 20,  y: 55,    w: 140, h: 181.5 },
      topRight:   { x: 160, y: 55,    w: 140, h: 181.5 },
      bottomLeft: { x: 20,  y: 418.5, w: 140, h: 181.5 },
      bottomRight:{ x: 160, y: 418.5, w: 140, h: 181.5 }
    }
  };
  var BM_NAMES = {
    singles: ['Side A', 'Side B'],
    doubles: ['Side A', 'Side B']
  };

  function bmDefault() {
    return { mode: 'singles', score: [0, 0], games: [0, 0], server: 0, gameNo: 1, history: [], over: false, winner: -1, finished: false };
  }

  function bmBoxKey(side, leftRight) {
    return side + (leftRight === 'left' ? 'Left' : 'Right');
  }

  function bmInit() {
    if (!document.getElementById('bmScoreA')) return;
    var bmMatch = currentMatch('badminton');
    var bmMatchId = bmMatch ? bmMatch.id : 'pending-badminton';
    var bmTournament = bmMatch ? bmMatch.tournament : '';
    var bmNames = [bmMatch && bmMatch.teamA || 'Side A', bmMatch && bmMatch.teamB || 'Side B'];
    BM_NAMES.singles = bmNames.slice();
    BM_NAMES.doubles = bmNames.slice();
    var state;
    function bmKey(mode) {
      return 'ta_bm_' + encodeURIComponent(bmMatchId) + '_' + (mode || (state && state.mode) || 'singles');
    }
    state = loadJSON(bmKey('singles'), bmDefault());
    if (!state || !state.score) state = bmDefault();
    state.mode = state.mode || 'singles';
    state.history = state.history || [];
    var prevScore = state.score.slice();

    function save() { saveJSON(bmKey(), state); }
    function snap() {
      return { score: state.score.slice(), games: state.games.slice(), server: state.server, gameNo: state.gameNo, over: state.over, winner: state.winner, finished: state.finished };
    }
    function restore(s) {
      state.score = s.score.slice(); state.games = s.games.slice();
      state.server = s.server; state.gameNo = s.gameNo; state.over = s.over; state.winner = s.winner; state.finished = s.finished;
    }

    function checkGame(scorer) {
      var s = state.score[scorer], o = state.score[1 - scorer];
      var won = (s === 30) || (s >= 21 && (s - o) >= 2);
      if (!won) return;
      state.games[scorer]++;
      if (state.games[scorer] === 2) {
        state.over = true;
        state.finished = true;
        state.winner = scorer;
      } else {
        state.score = [0, 0];
        state.gameNo++;
        state.server = scorer; // winner of the game serves first in the next game
      }
    }

    /* A point plays the racket-and-cock scene first, then the score changes. */
    var bmAnimating = false;
    function playBmAnim(done) {
      var stage = document.getElementById('bmAnimStage');
      if (!stage) { done(); return; }
      stage.classList.remove('anim-point');
      void stage.offsetWidth;
      stage.classList.add('anim-point');
      setTimeout(function () {
        stage.classList.remove('anim-point');
        done();
      }, 1200);
    }

    function point(i) {
      if (!canScore('badminton', bmMatchId) || state.over || bmAnimating) return;
      bmAnimating = true;
      playBmAnim(function () {
        bmAnimating = false;
        applyPoint(i);
      });
    }

    function applyPoint(i) {
      state.history.push(snap());
      if (state.history.length > 60) state.history.shift();
      state.score[i]++;
      if (i !== state.server) state.server = i; // receiver wins the rally, gains the serve
      checkGame(i);
      markMatchStarted(bmMatchId);
      if (state.finished) markMatchFinished(bmMatchId);
      save();
      render();
    }

    function undo() {
      if (!canScore('badminton', bmMatchId)) return;
      var s = state.history.pop();
      if (!s) return;
      restore(s);
      clearMatchOutcome(bmMatchId);
      save();
      render();
    }

    function finishMatch() {
      if (!canScore('badminton', bmMatchId) || state.over) return;
      state.finished = true;
      markMatchFinished(bmMatchId);
      state.over = true;
      if (state.score[0] !== state.score[1]) state.winner = state.score[0] > state.score[1] ? 0 : 1;
      save();
      render();
    }

    function setMode(mode) {
      if (state.mode === mode) return;
      save();
      var next = loadJSON(bmKey(mode), null);
      if (!next || !next.score) next = bmDefault();
      next.mode = mode;
      next.history = next.history || [];
      state = next;
      prevScore = state.score.slice();
      save();
      render();
      document.getElementById('bmSinglesBtn').classList.toggle('on', mode === 'singles');
      document.getElementById('bmDoublesBtn').classList.toggle('on', mode === 'doubles');
      document.getElementById('bmModeLabel').textContent = mode === 'singles' ? 'Singles' : 'Doubles';
      document.getElementById('bmMatchTitle').textContent = bmMatch
        ? (mode === 'singles' ? 'Singles' : 'Doubles') + ': ' + bmNames[0] + ' vs ' + bmNames[1]
        : 'No match has been created';
    }

    function boxFor(side, leftRight) {
      return COURT[state.mode][bmBoxKey(side, leftRight)];
    }

    function drawCourt() {
      var serveBox = document.getElementById('serveBox');
      var receiveBox = document.getElementById('receiveBox');
      var arrow = document.getElementById('serveArrow');
      var sLabel = document.getElementById('serveLabel');
      var rLabel = document.getElementById('receiveLabel');
      if (!serveBox) return;
      var serverSide = state.server === 0 ? 'bottom' : 'top';
      var serverScore = state.score[state.server];
      var side = (serverScore % 2 === 0) ? 'right' : 'left';
      var sBox = boxFor(serverSide, side);
      var rSide = serverSide === 'bottom' ? 'top' : 'bottom';
      var rSideLR = side === 'right' ? 'left' : 'right'; // serve goes diagonally
      var rBox = boxFor(rSide, rSideLR);
      function setRect(el, b) {
        el.setAttribute('x', b.x); el.setAttribute('y', b.y);
        el.setAttribute('width', b.w); el.setAttribute('height', b.h);
      }
      setRect(serveBox, sBox);
      setRect(receiveBox, rBox);
      var scx = sBox.x + sBox.w / 2, scy = sBox.y + sBox.h / 2;
      var rcx = rBox.x + rBox.w / 2, rcy = rBox.y + rBox.h / 2;
      arrow.setAttribute('x1', scx); arrow.setAttribute('y1', scy);
      arrow.setAttribute('x2', rcx); arrow.setAttribute('y2', rcy);
      /* Labels sit at the top of the box, the stickman stands in the middle. */
      sLabel.setAttribute('x', scx); sLabel.setAttribute('y', sBox.y + 18);
      rLabel.setAttribute('x', rcx); rLabel.setAttribute('y', rBox.y + 18);
      /* A stickman stands on each side and they all move on their own when
         the score or the serve changes. The server, with a racket, stands in
         the box the server must serve from. The receiver stands in the box
         the serve goes to. In doubles each side has a partner in the other
         box on that side. */
      var stick = document.getElementById('bmStickServer');
      if (stick) {
        stick.style.display = '';
        stick.style.transform = 'translate(' + scx + 'px,' + scy + 'px)';
      }
      var partner = document.getElementById('bmStickPartner');
      if (partner) {
        if (state.mode === 'doubles') {
          var pBox = boxFor(serverSide, side === 'right' ? 'left' : 'right');
          partner.style.display = '';
          partner.style.transform = 'translate(' + (pBox.x + pBox.w / 2) + 'px,' + (pBox.y + pBox.h / 2) + 'px)';
        } else {
          partner.style.display = 'none';
        }
      }
      var receiver = document.getElementById('bmStickReceiver');
      if (receiver) {
        receiver.style.display = '';
        receiver.style.transform = 'translate(' + rcx + 'px,' + rcy + 'px)';
      }
      var rPartner = document.getElementById('bmStickReceiverPartner');
      if (rPartner) {
        if (state.mode === 'doubles') {
          var rpBox = boxFor(rSide, side);
          rPartner.style.display = '';
          rPartner.style.transform = 'translate(' + (rpBox.x + rpBox.w / 2) + 'px,' + (rpBox.y + rpBox.h / 2) + 'px)';
        } else {
          rPartner.style.display = 'none';
        }
      }
    }

    function render() {
      var names = BM_NAMES[state.mode];
      var title = document.getElementById('bmMatchTitle');
      if (title) title.textContent = bmMatch ? (state.mode === 'singles' ? 'Singles' : 'Doubles') + ': ' + names[0] + ' vs ' + names[1] : 'No match has been created';
      var matchContext = document.getElementById('bmMatchContext');
      if (matchContext) matchContext.textContent = bmMatch ? bmTournament + [bmMatch.categories, bmMatch.court].filter(Boolean).map(function (part) { return ', ' + part; }).join('') : 'Create a tournament to schedule the first match.';
      var matchStatus = document.getElementById('bmMatchStatus');
      if (matchStatus) matchStatus.textContent = !bmMatch ? 'No match scheduled' : state.finished ? 'Finished' : (bmMatch.started || state.score[0] + state.score[1] + state.games[0] + state.games[1] > 0) ? 'Live' : 'Upcoming';
      document.getElementById('bmNameA').textContent = names[0];
      document.getElementById('bmNameB').textContent = names[1];
      document.getElementById('bmScoreA').textContent = state.score[0];
      document.getElementById('bmScoreB').textContent = state.score[1];
      if (state.score[0] !== prevScore[0]) bump(document.getElementById('bmScoreA'));
      if (state.score[1] !== prevScore[1]) bump(document.getElementById('bmScoreB'));
      prevScore = state.score.slice();
      document.getElementById('bmGamesA').textContent = 'Games won: ' + state.games[0];
      document.getElementById('bmGamesB').textContent = 'Games won: ' + state.games[1];
      document.getElementById('bmServeA').style.visibility = state.server === 0 ? 'visible' : 'hidden';
      document.getElementById('bmServeB').style.visibility = state.server === 1 ? 'visible' : 'hidden';
      document.getElementById('bmPlusA').textContent = '+1 ' + names[0].split(' ')[0];
      document.getElementById('bmPlusB').textContent = '+1 ' + names[1].split(' ')[0];
      document.getElementById('bmSinglesBtn').classList.toggle('on', state.mode === 'singles');
      document.getElementById('bmDoublesBtn').classList.toggle('on', state.mode === 'doubles');
      document.getElementById('bmModeLabel').textContent = state.mode === 'singles' ? 'Singles' : 'Doubles';
      var line = document.getElementById('bmServeLine');
      var result = document.getElementById('bmResult');
      if (!bmMatch) {
        line.textContent = 'No match is scheduled. Create a tournament to add its first fixture.';
        result.classList.add('hidden');
      } else if (state.over) {
        var winText = state.winner >= 0 ? names[state.winner] : 'No winner yet';
        line.innerHTML = '<strong>' + esc(winText) + '</strong> lead the match ' + state.games[0] + '-' + state.games[1] + '.';
        result.classList.remove('hidden');
        result.textContent = state.winner >= 0
          ? 'Match over. ' + names[state.winner] + ' win ' + state.games[0] + '-' + state.games[1] + '.'
          : 'Match finished. The Main Admin announces the winner below.';
      } else {
        var sName = names[state.server];
        var sScore = state.score[state.server];
        var side = (sScore % 2 === 0) ? 'RIGHT' : 'LEFT';
        line.innerHTML = '<strong>' + esc(sName) + '</strong> serves at ' + sScore + ' (' + (sScore % 2 === 0 ? 'even' : 'odd') + '), from the <strong>' + side + ' box</strong>, diagonally. Game ' + state.gameNo + ' of 3.';
        result.classList.add('hidden');
      }
      var finishBtn = document.getElementById('bmFinish');
      if (finishBtn) finishBtn.disabled = state.over;
      var ann = document.getElementById('bmAnnounce');
      if (ann) ann.classList.toggle('hidden', !(state.finished && isTopAdmin()));
      var sel = document.getElementById('bmWinnerSelect');
      if (sel) {
        sel.innerHTML = '';
        names.forEach(function (n, idx) {
          var opt = document.createElement('option');
          opt.value = String(idx);
          opt.textContent = n;
          sel.appendChild(opt);
        });
        if (state.winner >= 0) sel.value = String(state.winner);
      }
      showWinnerBanner(document.getElementById('bmWinnerBanner'), bmMatchId);
      drawCourt();
    }

    document.getElementById('bmPlusA').addEventListener('click', function () { point(0); });
    document.getElementById('bmPlusB').addEventListener('click', function () { point(1); });
    document.getElementById('bmUndo').addEventListener('click', undo);
    var finishBtn = document.getElementById('bmFinish');
    if (finishBtn) finishBtn.addEventListener('click', finishMatch);
    var annBtn = document.getElementById('bmAnnounceBtn');
    if (annBtn) annBtn.addEventListener('click', function () {
      if (!isTopAdmin() || !state.finished) return;
      var sel = document.getElementById('bmWinnerSelect');
      var idx = parseInt(sel.value, 10);
      if (idx !== 0 && idx !== 1) return;
      announceWinner(bmMatchId, 'badminton', BM_NAMES[state.mode][idx], bmTournament);
      var msg = document.getElementById('bmAnnounceMsg');
      if (msg) { msg.classList.remove('hidden'); msg.textContent = 'Winner announced: ' + BM_NAMES[state.mode][idx] + '.'; }
      render();
    });
    document.getElementById('bmSinglesBtn').addEventListener('click', function () { setMode('singles'); });
    document.getElementById('bmDoublesBtn').addEventListener('click', function () { setMode('doubles'); });
    setupMatchCode('badminton', 'bm');
    render();
  }
  bmInit();

  /* ---------- Cricket live ---------- */
  function crNewMatchDefault(overs) {
    return {
      runs: 0, wkts: 0, balls: 0, target: 0, maxBalls: (parseInt(overs, 10) || 10) * 6, chips: [],
      batsmen: [
        { name: 'Batter 1', runs: 0, balls: 0, fours: 0, sixes: 0, out: false, striker: true, how: '' },
        { name: 'Batter 2', runs: 0, balls: 0, fours: 0, sixes: 0, out: false, striker: false, how: '' }
      ],
      bowler: { name: 'Bowler', balls: 0, runs: 0, wkts: 0 }, history: [], finished: false
    };
  }

  function cricketInit() {
    if (!document.getElementById('crScore')) return;
    var crMatch = currentMatch('cricket');
    var crMatchId = crMatch ? crMatch.id : 'pending-cricket';
    var crTournament = crMatch ? crMatch.tournament : '';
    var CR_TEAMS = [crMatch && crMatch.teamA || 'Side A', crMatch && crMatch.teamB || 'Side B'];
    var crKey = 'ta_cr_' + encodeURIComponent(crMatchId);
    var state = loadJSON(crKey, crNewMatchDefault(crMatch && crMatch.overs));
    if (typeof state.runs !== 'number') state = crNewMatchDefault(crMatch && crMatch.overs);
    var crWinnerSelect = document.getElementById('crWinnerSelect');
    if (crWinnerSelect) {
      crWinnerSelect.innerHTML = '';
      CR_TEAMS.forEach(function (team) {
        var option = document.createElement('option');
        option.value = team;
        option.textContent = team;
        crWinnerSelect.appendChild(option);
      });
    }
    state.history = cleanHistory(state.history);
    var prevCr = { runs: state.runs, wkts: state.wkts, balls: state.balls };
    var justBall = false;

    function save() { saveJSON(crKey, state); }
    function striker() {
      for (var i = 0; i < state.batsmen.length; i++) if (state.batsmen[i].striker) return state.batsmen[i];
      return state.batsmen[0];
    }
    function otherBatsman(b) {
      for (var i = 0; i < state.batsmen.length; i++) {
        if (state.batsmen[i] !== b && !state.batsmen[i].out) return state.batsmen[i];
      }
      return null;
    }
    function swapStrike() {
      var s = striker(), o = otherBatsman(s);
      if (!o) return;
      s.striker = false; o.striker = true;
    }
    function inningsOver() {
      return state.balls >= state.maxBalls || state.wkts >= 10 || (state.target > 0 && state.runs >= state.target);
    }

    /* A ball plays its scene first, bat hits ball, ball reaches the
       scoreboard (or the stumps), then the score changes. */
    var crAnimating = false;
    function playCricketAnim(kind, runs, done) {
      var stage = document.getElementById('crAnimStage');
      if (!stage) { done(); return; }
      var boardText = document.getElementById('crBoardText');
      if (boardText) boardText.textContent = kind === 'wicket' ? 'W' : '+' + runs;
      var cls = 'anim-' + kind;
      stage.classList.remove('anim-four', 'anim-six', 'anim-runs', 'anim-wicket');
      void stage.offsetWidth;
      stage.classList.add(cls);
      var dur = kind === 'six' ? 1400 : kind === 'wicket' ? 1250 : kind === 'four' ? 1250 : 1150;
      setTimeout(function () {
        stage.classList.remove(cls);
        done();
      }, dur);
    }

    function ball(runs, isWicket) {
      if (!canScore('cricket', crMatchId) || inningsOver() || state.finished || crAnimating) return;
      var kind = isWicket ? 'wicket' : runs === 4 ? 'four' : runs === 6 ? 'six' : runs > 0 ? 'runs' : 'dot';
      if (kind === 'dot') { applyBall(runs, isWicket); return; }
      crAnimating = true;
      playCricketAnim(kind, runs, function () {
        crAnimating = false;
        applyBall(runs, isWicket);
      });
    }

    function applyBall(runs, isWicket) {
      var snapshot = clone(state);
      snapshot.history = [];
      state.history.push(snapshot);
      if (state.history.length > 120) state.history.shift();
      var s = striker();
      state.balls++;
      state.bowler.balls++;
      if (isWicket) {
        state.wkts++;
        state.bowler.wkts++;
        state.chips.push('W');
        if (s) {
          s.out = true; s.how = 'b Bowler'; s.striker = false; s.balls++;
          var o = otherBatsman(s);
          if (o) { o.striker = true; }
          else {
            var next = { name: 'Batter ' + (state.batsmen.length + 1), runs: 0, balls: 0, fours: 0, sixes: 0, out: false, striker: true, how: '' };
            state.batsmen.push(next);
          }
        }
      } else {
        state.runs += runs;
        state.bowler.runs += runs;
        state.chips.push(runs);
        if (s) {
          s.runs += runs; s.balls++;
          if (runs === 4) s.fours++;
          if (runs === 6) s.sixes++;
        }
        if (runs % 2 === 1) swapStrike();
      }
      if (state.balls % 6 === 0 && !inningsOver()) swapStrike(); // strike changes at the end of the over
      if (inningsOver()) state.finished = true;
      markMatchStarted(crMatchId);
      if (state.finished) markMatchFinished(crMatchId);
      justBall = true;
      save();
      render();
    }

    function undoBall() {
      if (!canScore('cricket', crMatchId)) return;
      var prev = state.history.pop();
      if (!prev) return;
      prev.history = state.history;
      state = prev;
      clearMatchOutcome(crMatchId);
      save();
      render();
    }

    function finishMatch() {
      if (!canScore('cricket', crMatchId) || state.finished) return;
      state.finished = true;
      markMatchFinished(crMatchId);
      save();
      render();
    }

    function oversText(balls) {
      return Math.floor(balls / 6) + '.' + (balls % 6);
    }
    function render() {
      document.getElementById('crScore').textContent = state.runs + '/' + state.wkts;
      document.getElementById('crOvers').textContent = '(' + oversText(state.balls) + ' ov)';
      if (state.runs !== prevCr.runs || state.wkts !== prevCr.wkts) bump(document.getElementById('crScore'));
      if (state.balls !== prevCr.balls) bump(document.getElementById('crOvers'));
      prevCr = { runs: state.runs, wkts: state.wkts, balls: state.balls };
      var crr = state.balls > 0 ? (state.runs / (state.balls / 6)).toFixed(1) : '0.0';
      document.getElementById('crCrr').textContent = 'CRR ' + crr;
      var needEl = document.getElementById('crNeed');
      if (needEl) {
        if (!state.balls && !state.finished) needEl.textContent = 'Match not started';
        else if (state.finished || inningsOver()) needEl.textContent = 'Innings finished at ' + state.runs + '/' + state.wkts + '.';
        else needEl.textContent = 'Innings in progress';
      }
      var heading = document.getElementById('crMatchTitle');
      if (heading) heading.textContent = crMatch ? CR_TEAMS[0] + ' vs ' + CR_TEAMS[1] : 'No match has been created';
      var context = document.getElementById('crMatchContext');
      if (context) context.textContent = crMatch ? crTournament + (crMatch.overs ? ', ' + crMatch.overs + ' overs' : '') : 'Create a tournament to schedule the first match.';
      var matchStatus = document.getElementById('crMatchStatus');
      if (matchStatus) matchStatus.textContent = !crMatch ? 'No match scheduled' : state.finished ? 'Finished' : (crMatch.started || state.balls > 0) ? 'Live' : 'Upcoming';
      var battingTitle = document.getElementById('crBattingTitle');
      if (battingTitle) battingTitle.textContent = 'Batting and bowling';
      var chips = document.getElementById('crChips');
      chips.innerHTML = '';
      state.chips.slice(-12).forEach(function (c, idx, arr) {
        var span = document.createElement('span');
        span.className = 'ball-chip' + (c === 4 ? ' four' : c === 6 ? ' six' : c === 'W' ? ' wicket' : '');
        if (justBall && idx === arr.length - 1) span.className += ' chip-in';
        span.textContent = c;
        chips.appendChild(span);
      });
      justBall = false;
      var body = document.getElementById('crBatBody');
      body.innerHTML = '';
      state.batsmen.forEach(function (b) {
        var tr = document.createElement('tr');
        var sr = b.balls > 0 ? (b.runs / b.balls * 100).toFixed(1) : '0.0';
        var label = b.name + (b.striker ? ' *' : '') + (b.out ? ' (' + b.how + ')' : '');
        tr.innerHTML = '<td>' + esc(label) + '</td><td class="num">' + b.runs + '</td><td class="num">' + b.balls + '</td><td class="num">' + b.fours + '</td><td class="num">' + b.sixes + '</td><td class="num">' + sr + '</td>';
        body.appendChild(tr);
      });
      var bowlBody = document.getElementById('crBowlBody');
      if (bowlBody) {
        var bw = state.bowler;
        var econ = bw.balls > 0 ? (bw.runs / (bw.balls / 6)).toFixed(1) : '0.0';
        bowlBody.innerHTML = '<tr><td>' + esc(bw.name) + ' *</td><td class="num">' + oversText(bw.balls) + '</td><td class="num">' + bw.runs + '</td><td class="num">' + bw.wkts + '</td><td class="num">' + econ + '</td></tr>';
      }
      var finishBtn = document.getElementById('crFinish');
      if (finishBtn) finishBtn.disabled = state.finished;
      var ann = document.getElementById('crAnnounce');
      if (ann) ann.classList.toggle('hidden', !(state.finished && isTopAdmin()));
      showWinnerBanner(document.getElementById('crWinnerBanner'), crMatchId);
      renderPoints();
    }

    function renderPoints() {
      var box = document.getElementById('crPoints');
      if (!box) return;
      var res = getResults().filter(function (r) { return r.sport === 'cricket'; });
      if (!res.length) {
        box.innerHTML = '<p class="meta">No points table yet. League results will appear here when a match finishes and the winner is announced.</p>';
        return;
      }
      var teams = {};
      res.forEach(function (r) {
        [r.a, r.b].forEach(function (t) { if (!teams[t]) teams[t] = { p: 0, w: 0, l: 0, pts: 0 }; });
        teams[r.a].p++; teams[r.b].p++;
        if (r.winner && teams[r.winner]) { teams[r.winner].w++; teams[r.winner].pts += 2; }
        if (r.loser && teams[r.loser]) teams[r.loser].l++;
      });
      var rows = Object.keys(teams).map(function (t) { return { team: t, p: teams[t].p, w: teams[t].w, l: teams[t].l, pts: teams[t].pts }; });
      rows.sort(function (x, y) { return y.pts - x.pts || y.w - x.w; });
      var html = '<table class="score-table"><thead><tr><th>Team</th><th class="num">P</th><th class="num">W</th><th class="num">L</th><th class="num">Pts</th></tr></thead><tbody>';
      rows.forEach(function (r) {
        html += '<tr><td>' + esc(r.team) + '</td><td class="num">' + r.p + '</td><td class="num">' + r.w + '</td><td class="num">' + r.l + '</td><td class="num">' + r.pts + '</td></tr>';
      });
      box.innerHTML = html + '</tbody></table>';
    }

    var btns = document.querySelectorAll('.cr-ball');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        ball(parseInt(this.getAttribute('data-runs'), 10), this.getAttribute('data-wicket') === '1');
      });
    }
    var undoBtn = document.getElementById('crUndo');
    if (undoBtn) undoBtn.addEventListener('click', undoBall);
    var finishBtn = document.getElementById('crFinish');
    if (finishBtn) finishBtn.addEventListener('click', finishMatch);
    var annBtn = document.getElementById('crAnnounceBtn');
    if (annBtn) annBtn.addEventListener('click', function () {
      if (!isTopAdmin() || !state.finished) return;
      var sel = document.getElementById('crWinnerSelect');
      var winner = sel.value;
      if (CR_TEAMS.indexOf(winner) === -1) return;
      var loser = winner === CR_TEAMS[0] ? CR_TEAMS[1] : CR_TEAMS[0];
      announceWinner(crMatchId, 'cricket', winner, crTournament);
      recordResult({ matchId: crMatchId, sport: 'cricket', a: CR_TEAMS[0], b: CR_TEAMS[1], winner: winner, loser: loser });
      var msg = document.getElementById('crAnnounceMsg');
      if (msg) { msg.classList.remove('hidden'); msg.textContent = 'Winner announced: ' + winner + '.'; }
      render();
    });
    setupMatchCode('cricket', 'cr');
    render();
  }
  cricketInit();

  /* ---------- Football live ---------- */
  function fbNewMatchDefault() {
    return { a: 0, b: 0, minute: 0, goals: [], history: [], finished: false };
  }

  function footballInit() {
    if (!document.getElementById('fbScoreA')) return;
    var fbMatch = currentMatch('football');
    var fbMatchId = fbMatch ? fbMatch.id : 'pending-football';
    var fbTournament = fbMatch ? fbMatch.tournament : '';
    var FB_TEAMS = [fbMatch && fbMatch.teamA || 'Side A', fbMatch && fbMatch.teamB || 'Side B'];
    var fbKey = 'ta_fb_' + encodeURIComponent(fbMatchId);
    var state = loadJSON(fbKey, fbNewMatchDefault());
    if (typeof state.a !== 'number') state = fbNewMatchDefault();
    var fbWinnerSelect = document.getElementById('fbWinnerSelect');
    if (fbWinnerSelect) {
      fbWinnerSelect.innerHTML = '';
      FB_TEAMS.forEach(function (team) {
        var option = document.createElement('option');
        option.value = team;
        option.textContent = team;
        fbWinnerSelect.appendChild(option);
      });
    }
    state.history = cleanHistory(state.history);
    var prevFb = { a: state.a, b: state.b, minute: state.minute };
    var justGoal = false;

    function save() { saveJSON(fbKey, state); }
    function render() {
      document.getElementById('fbScoreA').textContent = state.a;
      document.getElementById('fbScoreB').textContent = state.b;
      document.getElementById('fbMinute').textContent = state.finished ? 'Full time' : (!fbMatch || !fbMatch.started ? 'Not started' : state.minute + "'");
      var teamLine = document.getElementById('fbTeams');
      if (teamLine) teamLine.textContent = FB_TEAMS[0] + ' vs ' + FB_TEAMS[1];
      var heading = document.getElementById('fbMatchTitle');
      if (heading) heading.textContent = fbMatch ? 'Match 1' : 'No match has been created';
      var context = document.getElementById('fbMatchContext');
      if (context) context.textContent = fbMatch ? fbTournament + [fbMatch.side, fbMatch.duration ? fbMatch.duration + ' minutes' : ''].filter(Boolean).map(function (part) { return part ? ', ' + part : ''; }).join('') : 'Create a tournament to schedule the first match.';
      var matchStatus = document.getElementById('fbMatchStatus');
      if (matchStatus) matchStatus.textContent = !fbMatch ? 'No match scheduled' : state.finished ? 'Finished' : (fbMatch.started || state.minute > 0 || state.a + state.b > 0) ? 'Live' : 'Upcoming';
      var goalA = document.getElementById('fbGoalA');
      var goalB = document.getElementById('fbGoalB');
      if (goalA) goalA.textContent = '+ Goal, ' + FB_TEAMS[0];
      if (goalB) goalB.textContent = '+ Goal, ' + FB_TEAMS[1];
      var scorerALabel = document.querySelector('label[for="fbScorerA"]');
      var scorerBLabel = document.querySelector('label[for="fbScorerB"]');
      if (scorerALabel) scorerALabel.textContent = 'Scorer, ' + FB_TEAMS[0] + ' (optional)';
      if (scorerBLabel) scorerBLabel.textContent = 'Scorer, ' + FB_TEAMS[1] + ' (optional)';
      if (state.a !== prevFb.a) bump(document.getElementById('fbScoreA'));
      if (state.b !== prevFb.b) bump(document.getElementById('fbScoreB'));
      if (state.minute !== prevFb.minute) bump(document.getElementById('fbMinute'));
      prevFb = { a: state.a, b: state.b, minute: state.minute };
      var ul = document.getElementById('fbTimeline');
      ul.innerHTML = '';
      if (!fbMatch) {
        var pending = document.createElement('li');
        pending.textContent = 'No match has been scheduled.';
        ul.appendChild(pending);
      }
      state.goals.forEach(function (g, idx) {
        var li = document.createElement('li');
        if (justGoal && idx === 0) li.className = 'slide-in';
        li.innerHTML = '<span class="min">' + g.min + "'</span> " + esc(g.text);
        ul.appendChild(li);
      });
      justGoal = false;
      var fullBtn = document.getElementById('fbFullTime');
      if (fullBtn) fullBtn.disabled = state.finished;
      var ann = document.getElementById('fbAnnounce');
      if (ann) ann.classList.toggle('hidden', !(state.finished && isTopAdmin()));
      showWinnerBanner(document.getElementById('fbWinnerBanner'), fbMatchId);
      renderTable();
    }
    function renderTable() {
      var box = document.getElementById('fbTable');
      if (!box) return;
      var res = getResults().filter(function (r) { return r.sport === 'football'; });
      if (!res.length) {
        box.innerHTML = '<p class="meta">No league table yet. Finished league matches will appear here when the winner is announced.</p>';
        return;
      }
      var teams = {};
      res.forEach(function (r) {
        [r.a, r.b].forEach(function (t) { if (!teams[t]) teams[t] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }; });
        teams[r.a].p++; teams[r.b].p++;
        teams[r.a].gf += r.scoreA; teams[r.a].ga += r.scoreB;
        teams[r.b].gf += r.scoreB; teams[r.b].ga += r.scoreA;
        if (r.scoreA === r.scoreB) { teams[r.a].d++; teams[r.b].d++; teams[r.a].pts++; teams[r.b].pts++; }
        else if (r.winner === r.a) { teams[r.a].w++; teams[r.b].l++; teams[r.a].pts += 3; }
        else { teams[r.b].w++; teams[r.a].l++; teams[r.b].pts += 3; }
      });
      var rows = Object.keys(teams).map(function (t) {
        var x = teams[t];
        return { team: t, p: x.p, w: x.w, d: x.d, l: x.l, gd: x.gf - x.ga, pts: x.pts };
      });
      rows.sort(function (x, y) { return y.pts - x.pts || y.gd - x.gd; });
      var html = '<table class="score-table"><thead><tr><th>Team</th><th class="num">P</th><th class="num">W</th><th class="num">D</th><th class="num">L</th><th class="num">GD</th><th class="num">Pts</th></tr></thead><tbody>';
      rows.forEach(function (r) {
        html += '<tr><td>' + esc(r.team) + '</td><td class="num">' + r.p + '</td><td class="num">' + r.w + '</td><td class="num">' + r.d + '</td><td class="num">' + r.l + '</td><td class="num">' + (r.gd > 0 ? '+' : '') + r.gd + '</td><td class="num">' + r.pts + '</td></tr>';
      });
      box.innerHTML = html + '</tbody></table>';
    }
    function goal(team) {
      if (!canScore('football', fbMatchId) || state.finished || (team !== 'a' && team !== 'b')) return;
      var snapshot = clone(state);
      snapshot.history = [];
      state.history.push(snapshot);
      if (state.history.length > 60) state.history.shift();
      var input = document.getElementById(team === 'a' ? 'fbScorerA' : 'fbScorerB');
      var scorer = input ? input.value.trim() : '';
      state[team]++;
      markMatchStarted(fbMatchId);
      var teamName = team === 'a' ? FB_TEAMS[0] : FB_TEAMS[1];
      var text = scorer ? 'Goal, ' + teamName + ', ' + scorer : 'Goal, ' + teamName;
      state.goals.unshift({ min: state.minute, team: team, text: text });
      if (input) input.value = '';
      justGoal = true;
      save();
      render();
    }
    function undoGoal() {
      if (!canScore('football', fbMatchId)) return;
      var prev = state.history.pop();
      if (!prev) return;
      prev.history = state.history;
      state = prev;
      clearMatchOutcome(fbMatchId);
      save();
      render();
    }
    document.getElementById('fbGoalA').addEventListener('click', function () { goal('a'); });
    document.getElementById('fbGoalB').addEventListener('click', function () { goal('b'); });
    var minBtn = document.getElementById('fbMinutePlus');
    if (minBtn) minBtn.addEventListener('click', function () {
      if (!canScore('football', fbMatchId) || state.finished) return;
      if (state.minute < 120) { state.minute++; markMatchStarted(fbMatchId); save(); render(); }
    });
    var undoBtn = document.getElementById('fbUndo');
    if (undoBtn) undoBtn.addEventListener('click', undoGoal);
    var fullBtn = document.getElementById('fbFullTime');
    if (fullBtn) fullBtn.addEventListener('click', function () {
      if (!canScore('football', fbMatchId) || state.finished) return;
      state.finished = true; markMatchFinished(fbMatchId); save(); render();
    });
    var annBtn = document.getElementById('fbAnnounceBtn');
    if (annBtn) annBtn.addEventListener('click', function () {
      if (!isTopAdmin() || !state.finished) return;
      var sel = document.getElementById('fbWinnerSelect');
      var winner = sel.value;
      if (FB_TEAMS.indexOf(winner) === -1) return;
      announceWinner(fbMatchId, 'football', winner, fbTournament);
      recordResult({ matchId: fbMatchId, sport: 'football', a: FB_TEAMS[0], b: FB_TEAMS[1], scoreA: state.a, scoreB: state.b, winner: winner });
      var msg = document.getElementById('fbAnnounceMsg');
      if (msg) { msg.classList.remove('hidden'); msg.textContent = 'Winner announced: ' + winner + '.'; }
      render();
    });
    setupMatchCode('football', 'fb');
    render();
  }
  footballInit();

  /* ---------- Login ---------- */
  function loginInit() {
    var status = document.getElementById('loginStatus');
    var googleBtn = document.getElementById('googleLoginBtn');
    var googleStatus = document.getElementById('googleAuthStatus');
    var volunteerLink = document.getElementById('volunteerFormLink');
    var volunteerStatus = document.getElementById('volunteerFormStatus');
    var logoutBtn = document.getElementById('logoutBtn');
    if (!googleBtn && !volunteerLink && !logoutBtn) return;
    var volunteerFormUrl = String(window.TA_VOLUNTEER_FORM_URL || '').trim();
    if (volunteerLink) {
      var validForm = /^https:\/\/docs\.google\.com\/forms\//i.test(volunteerFormUrl);
      volunteerLink.href = validForm ? volunteerFormUrl : '#';
      volunteerLink.setAttribute('aria-disabled', validForm ? 'false' : 'true');
      volunteerLink.classList.toggle('disabled-link', !validForm);
      if (volunteerStatus) volunteerStatus.textContent = validForm
        ? 'Submit the form using the Google account you will use to sign in.'
        : 'The Main Admin must add the Google Form link in firebase-config.js.';
      if (!validForm) volunteerLink.addEventListener('click', function (e) { e.preventDefault(); });
    }
    if (googleBtn) {
      var googleReady = window.TAAuth.googleAvailable();
      googleBtn.disabled = !googleReady;
      if (googleStatus && googleReady) googleStatus.textContent = 'Sign in with Google. New accounts become Players. Approved staff roles come from the account service.';
      if (googleStatus && !googleReady) googleStatus.textContent = 'Google sign-in is unavailable until Firebase Auth is configured.';
      googleBtn.addEventListener('click', function () {
        if (!googleReady) return;
        googleBtn.disabled = true;
        window.TAAuth.signInWithGoogle().then(function (profile) {
          if (status) {
            status.classList.remove('hidden');
            status.textContent = 'Signed in as ' + profile.displayName + ' (' + roleLabel(profile.role) + ').';
          }
          window.setTimeout(function () { window.location.href = 'index.html'; }, 500);
        }).catch(function (err) {
          googleBtn.disabled = false;
          if (googleStatus) googleStatus.textContent = err.message;
        });
      });
    }
    var current = getRole();
    if (current && status) {
      status.classList.remove('hidden');
      status.textContent = 'You are logged in as ' + getUserName() + ' (' + roleLabel(current) + ').';
    }
    if (logoutBtn) {
      logoutBtn.classList.toggle('hidden', !current);
      logoutBtn.addEventListener('click', function () {
        window.TAAuth.signOut().then(function () { window.location.reload(); });
      });
    }
  }
  loginInit();

  /* ---------- Fixture generation (one not-started match per tournament) ---------- */
  function generateFixtures(t) {
    if (!t || !t.id || !t.name || !t.sport || !String(t.teamA || '').trim() || !String(t.teamB || '').trim()) return [];
    if (loadJSON('ta_fixtures', []).some(function (f) { return f && f.tournamentId === t.id; })) return [];
    var usedCodes = {};
    loadJSON('ta_fixtures', []).forEach(function (f) { if (f && f.code) usedCodes[String(f.code)] = true; });
    function matchCode() {
      for (var attempt = 0; attempt < 9000; attempt++) {
        var candidate = String(1000 + Math.floor(Math.random() * 9000));
        if (!usedCodes[candidate]) { usedCodes[candidate] = true; return candidate; }
      }
      for (var n = 1000; n <= 9999; n++) {
        if (!usedCodes[String(n)]) { usedCodes[String(n)] = true; return String(n); }
      }
      throw new Error('No unused match codes remain.');
    }
    return [{
      id: 'fx-' + t.id,
      tournamentId: t.id,
      tournament: t.name,
      sport: t.sport,
      title: String(t.teamA).trim() + ' vs ' + String(t.teamB).trim(),
      label: 'Match 1',
      teamA: String(t.teamA).trim(),
      teamB: String(t.teamB).trim(),
      date: t.dates || '',
      time: t.time || '',
      venue: t.venue || '',
      court: t.court || '',
      categories: t.categories || '',
      overs: t.overs || '',
      side: t.side || '',
      duration: t.duration || '',
      status: 'upcoming',
      started: false,
      code: matchCode()
    }];
  }

  function nextTournamentCode(sport, saved) {
    var sportCode = sport === 'badminton' ? 'BDM' : sport === 'cricket' ? 'CRI' : 'FTB';
    var used = {};
    (saved || []).forEach(function (t) { if (t && t.code) used[String(t.code).toUpperCase()] = true; });
    var seq = 1, code;
    do {
      code = 'D4Y-' + sportCode + '-' + (seq < 10 ? '0' + seq : String(seq));
      seq++;
    } while (used[code]);
    return code;
  }
  function canCreateTournament(sport, saved) {
    var existing = Array.isArray(saved) ? saved : loadJSON('ta_tournaments', []);
    return !!sport && !existing.some(function (tournament) { return tournament && tournament.sport === sport; });
  }
  function uniqueTournamentId(saved, now) {
    var used = {};
    (saved || []).forEach(function (t) { if (t && t.id) used[String(t.id)] = true; });
    var base = 't' + (now === undefined ? Date.now() : now);
    var id = base, suffix = 1;
    while (used[id]) { id = base + '-' + suffix; suffix++; }
    return id;
  }

  /* ---------- Create tournament (Main Admin only) ---------- */
  function createInit() {
    var form = document.getElementById('ctForm');
    if (!form) return;
    var gate = document.getElementById('ctGate');
    if (!isTopAdmin()) {
      if (gate) gate.classList.remove('hidden');
      form.classList.add('hidden');
      return;
    }
    var sport = '';
    var pickBtns = document.querySelectorAll('.ct-sport');
    var limitNote = document.getElementById('ctLimitNote');
    var createButton = document.getElementById('ctSubmit');
    function showSport(s) {
      sport = s;
      var saved = loadJSON('ta_tournaments', []);
      var alreadyCreated = !canCreateTournament(s, saved);
      for (var i = 0; i < pickBtns.length; i++) pickBtns[i].classList.toggle('on', pickBtns[i].getAttribute('data-sport') === s);
      document.getElementById('ctBadminton').classList.toggle('hidden', s !== 'badminton');
      document.getElementById('ctCricket').classList.toggle('hidden', s !== 'cricket');
      document.getElementById('ctFootball').classList.toggle('hidden', s !== 'football');
      document.getElementById('ctCommon').classList.remove('hidden');
      if (limitNote) {
        limitNote.classList.toggle('hidden', !alreadyCreated);
        limitNote.textContent = alreadyCreated ? 'A tournament already exists for ' + s + '. This app allows one tournament and one match per sport.' : '';
      }
      if (createButton) createButton.disabled = alreadyCreated;
    }
    for (var j = 0; j < pickBtns.length; j++) {
      pickBtns[j].addEventListener('click', function () { showSport(this.getAttribute('data-sport')); });
    }
    var assignButton = document.getElementById('ctVolunteerAssign');
    if (assignButton) assignButton.addEventListener('click', function () {
      var card = document.getElementById('ctVolunteerAssignCard');
      var matchId = card ? card.getAttribute('data-match-id') : '';
      var emailInput = document.getElementById('ctVolunteerEmail');
      var message = document.getElementById('ctVolunteerAssignMsg');
      var email = emailInput ? emailInput.value.trim() : '';
      if (!email || !matchId) {
        if (message) message.textContent = 'Enter a volunteer email for the match just created.';
        return;
      }
      if (!window.firebase || typeof window.firebase.functions !== 'function') {
        if (message) message.textContent = 'Firebase is not configured. Follow SETUP.md to enable Volunteer Host assignments.';
        return;
      }
      assignButton.disabled = true;
      window.firebase.app().functions('asia-south1').httpsCallable('assignVolunteerToMatch')({ email: email, matchId: matchId })
        .then(function () { if (message) message.textContent = 'Volunteer assigned. They can score this match after signing in.'; })
        .catch(function (err) { if (message) message.textContent = err.message; })
        .then(function () { assignButton.disabled = false; });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = document.getElementById('ctName').value.trim();
      var teamA = document.getElementById('ctSideA').value.trim();
      var teamB = document.getElementById('ctSideB').value.trim();
      if (!name || !sport || !teamA || !teamB) {
        alert('Enter a tournament name, pick a sport, and name both sides.');
        return;
      }
      if (sport === 'cricket' && (!document.getElementById('ctCrOvers').value || parseInt(document.getElementById('ctCrOvers').value, 10) < 1)) {
        alert('Enter the number of overs for the cricket match.');
        return;
      }
      if (sport === 'football' && (!document.getElementById('ctFbDuration').value || parseInt(document.getElementById('ctFbDuration').value, 10) < 10)) {
        alert('Enter a football match duration of at least 10 minutes.');
        return;
      }
      var saved = loadJSON('ta_tournaments', []);
      if (!canCreateTournament(sport, saved)) {
        if (limitNote) {
          limitNote.classList.remove('hidden');
          limitNote.textContent = 'A tournament already exists for ' + sport + '. Only one is allowed per sport.';
        }
        if (createButton) createButton.disabled = true;
        return;
      }
      var tCode = nextTournamentCode(sport, saved);
      var t = {
        id: uniqueTournamentId(saved),
        code: tCode,
        sport: sport,
        name: name,
        format: 'Single match',
        teamA: teamA,
        teamB: teamB,
        fee: document.getElementById('ctFee').value.trim(),
        venue: document.getElementById('ctVenue').value.trim(),
        dates: document.getElementById('ctDates').value,
        formLink: document.getElementById('ctFormLink').value.trim(),
        status: 'upcoming',
        createdAt: new Date().toISOString()
      };
      if (sport === 'badminton') {
        t.categories = document.getElementById('ctBmCats').value;
        t.court = document.getElementById('ctBmCourt').value.trim();
      } else if (sport === 'cricket') {
        t.overs = document.getElementById('ctCrOvers').value.trim();
      } else {
        t.side = document.getElementById('ctFbSide').value;
        t.duration = document.getElementById('ctFbDuration').value;
      }
      saved.push(t);
      saveJSON('ta_tournaments', saved);
      var fixtures = generateFixtures(t);
      var allFx = loadJSON('ta_fixtures', []);
      fixtures.forEach(function (f) { allFx.push(f); });
      saveJSON('ta_fixtures', allFx);
      var done = document.getElementById('ctDone');
      var doneText = document.getElementById('ctDoneText');
      var doneLink = document.getElementById('ctDoneLink');
      doneText.textContent = 'Tournament created: ' + name + '. Tournament ID: ' + tCode + '. One upcoming match was created for ' + teamA + ' vs ' + teamB + '.';
      doneLink.href = sport + '-tournaments.html';
      doneLink.textContent = 'View ' + sport + ' tournaments';
      done.classList.remove('hidden');
      var assignCard = document.getElementById('ctVolunteerAssignCard');
      if (assignCard && fixtures[0]) {
        assignCard.setAttribute('data-match-id', fixtures[0].id);
        assignCard.classList.remove('hidden');
      }
      form.classList.add('hidden');
      window.scrollTo(0, 0);
    });
  }
  createInit();

  /* ---------- Registration (shared handler for every tournament form) ---------- */
  function regFormHtml(tournamentName, sport, fee) {
    return '<form class="reg-form" data-tournament="' + esc(tournamentName) + '" data-sport="' + esc(sport) + '">' +
      '<label>Your name</label>' +
      '<input type="text" class="reg-name" placeholder="Enter your name" required>' +
      '<label>Entry fee, Rs ' + esc(fee || '') + '</label>' +
      '<div class="radio-row">' +
      '<label class="radio-pill"><input type="radio" name="pay" value="Cash at venue" checked> Cash at venue</label>' +
      '<label class="radio-pill"><input type="radio" name="pay" value="UPI"> UPI</label>' +
      '</div>' +
      '<p class="help">UPI payment is kept ready here. UPI details will come later, no payment is taken in this app. Pay cash at the venue for now.</p>' +
      '<div class="btn-row"><button class="btn" type="submit">Register</button></div>' +
      '<p class="toast hidden reg-msg"></p>' +
      '</form>';
  }
  function regCountHtml(tournamentName) {
    var regs = registrationsFor(tournamentName);
    if (!regs.length) return '<p class="meta">No registrations yet.</p>';
    var names = regs.map(function (r) { return esc(r.player); }).join(', ');
    return '<p class="meta">' + regs.length + ' registered: ' + names + '</p>';
  }

  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (!form || !form.classList || !form.classList.contains('reg-form')) return;
    e.preventDefault();
    var nameInput = form.querySelector('.reg-name');
    var name = nameInput ? nameInput.value.trim() : '';
    var msg = form.querySelector('.reg-msg');
    if (!name) {
      if (msg) { msg.classList.remove('hidden'); msg.textContent = 'Enter your name to register.'; }
      return;
    }
    var pay = 'Cash at venue';
    var checked = form.querySelector('input[name="pay"]:checked');
    if (checked) pay = checked.value;
    var regs = getRegistrations();
    regs.push({ tournament: form.getAttribute('data-tournament'), sport: form.getAttribute('data-sport'), player: name, payment: pay, at: new Date().toISOString() });
    saveJSON('ta_registrations', regs);
    if (msg) {
      msg.classList.remove('hidden');
      msg.textContent = pay === 'UPI'
        ? 'Registered, ' + name + '. UPI details will come later. Please pay cash at the venue for now.'
        : 'Registered, ' + name + '. Pay the entry fee in cash at the venue.';
    }
    if (nameInput) nameInput.value = '';
    var list = form.parentElement ? form.parentElement.querySelector('.reg-list') : null;
    if (list) list.innerHTML = regCountHtml(form.getAttribute('data-tournament'));
  });

  /* ---------- Saved tournaments on the tournaments pages ---------- */
  function savedInit() {
    var box = document.getElementById('savedTournaments');
    if (!box) return;
    var page = document.querySelector('.page');
    var sport = page ? page.getAttribute('data-sport') : '';
    var saved = loadJSON('ta_tournaments', []);
    var mine = saved.filter(function (t) { return t.sport === sport; });
    var empty = document.getElementById('emptyTournaments');
    var winnerBox = document.getElementById('tournamentWinner');
    if (winnerBox) winnerBox.classList.add('hidden');
    if (!mine.length) {
      if (empty) empty.classList.remove('hidden');
      return;
    }
    if (empty) empty.classList.add('hidden');
    box.classList.remove('hidden');
    box.innerHTML = '';
    mine.forEach(function (t) {
      var div = document.createElement('div');
      div.className = 'card';
      var detail = '';
      if (t.sport === 'badminton') detail = 'Badminton, ' + esc(t.categories || 'Singles or doubles');
      else if (t.sport === 'cricket') detail = 'Cricket' + (t.overs ? ', ' + esc(t.overs) + ' overs' : '');
      else detail = 'Football' + (t.side ? ', ' + esc(t.side) : '') + (t.duration ? ', ' + esc(t.duration) + ' minutes' : '');
      var tw = winnerForTournament(t.name);
      var winnerLine = tw ? '<p><strong>Winner announced: ' + esc(tw.winner) + '</strong></p>' : '';
      var formLink = t.formLink ? '<p><a href="' + esc(t.formLink) + '" target="_blank" rel="noopener">Player registration form</a></p>' : '';
      var details = [t.dates, t.venue, t.fee ? 'Entry fee Rs ' + t.fee : ''].filter(Boolean).join(' · ');
      div.innerHTML = '<div class="row-main"><h3>' + esc(t.name) + '</h3><p>' + detail + '</p><p>' + esc(t.teamA) + ' vs ' + esc(t.teamB) + '</p>' + (details ? '<p>' + esc(details) + '</p>' : '') + '<p>Tournament ID: <strong>' + esc(t.code || '') + '</strong>.</p></div>' +
        '<span class="tag">UPCOMING</span>' + winnerLine + formLink +
        '<div class="reg-list">' + regCountHtml(t.name) + '</div>' +
        '<div class="team-list">' + teamsHtml(t.code || '') + '</div>' +
        '<a class="btn btn-secondary" href="' + esc(t.sport) + '-fixtures.html">View the upcoming match</a>';
      box.appendChild(div);
    });
  }
  savedInit();

  /* ---------- Generated fixtures on the fixtures pages ---------- */
  function fixturesInit() {
    var box = document.getElementById('generatedFixtures');
    if (!box) return;
    var page = document.querySelector('.page');
    var sport = page ? page.getAttribute('data-sport') : '';
    var all = loadJSON('ta_fixtures', []);
    var mine = all.filter(function (f) { return f.sport === sport; });
    var empty = document.getElementById('emptyFixtures');
    var fw = document.getElementById('fixtureWinner');
    if (fw) fw.classList.add('hidden');
    if (!mine.length) {
      if (empty) empty.classList.remove('hidden');
      return;
    }
    if (empty) empty.classList.add('hidden');
    box.innerHTML = '';
    var livePage = sport + '-live.html';
    var changed = false;
    mine.forEach(function (f) {
      if (!f.code) { f.code = String(1000 + Math.floor(Math.random() * 9000)); changed = true; }
      var a = document.createElement('a');
      a.className = 'row-item row-link';
      a.href = livePage;
      a.setAttribute('data-sport', sport);
      a.setAttribute('data-match-id', f.id);
      a.setAttribute('data-match-code', f.code);
      var when = [f.date, f.time].filter(Boolean).join(', ') || 'Date and time to be announced';
      var place = [f.court, f.venue].filter(Boolean).join(', ') || 'Venue to be announced';
      var savedStatus = loadJSON('ta_match_status_' + f.id, '');
      var status = savedStatus === 'finished' || f.status === 'finished' ? 'FINISHED' :
        (savedStatus === 'live' || f.started ? 'LIVE' : 'UPCOMING');
      a.innerHTML = '<div class="row-time">' + status + '</div>' +
        '<div class="row-main"><h3>' + esc(f.label || 'Match 1') + '</h3><p>' + esc(f.teamA || 'Side A') + ' vs ' + esc(f.teamB || 'Side B') + '</p><p>' + esc(when) + ' · ' + esc(place) + '</p><p>' + esc(f.tournament) + '</p><p>Match code: <strong>' + esc(f.code) + '</strong>.</p></div>' +
        '<span class="tag">' + status + '</span>';
      box.appendChild(a);
    });
    if (changed) saveJSON('ta_fixtures', all);
  }
  fixturesInit();

  /* ---------- Join Tournament (player enters a Tournament ID) ---------- */
  function joinInit() {
    var form = document.getElementById('joinForm');
    if (!form) return;
    var gate = document.getElementById('joinGate');
    if (getRole() !== 'player') {
      if (gate) gate.classList.remove('hidden');
      form.classList.add('hidden');
      var jl = document.getElementById('joinedList');
      if (jl) jl.classList.add('hidden');
      return;
    }
    var msg = document.getElementById('joinMsg');
    var done = document.getElementById('joinDone');
    var doneText = document.getElementById('joinDoneText');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var code = document.getElementById('joinCode').value.trim().toUpperCase();
      if (!code) {
        msg.classList.remove('hidden');
        msg.textContent = 'Enter a Tournament ID.';
        return;
      }
      var t = findTournamentByCode(code);
      if (!t) {
        msg.classList.remove('hidden');
        msg.textContent = 'No tournament with ID ' + code + ' was found. Check the ID on the tournament page and try again.';
        if (done) done.classList.add('hidden');
        return;
      }
      if (hasJoined(code)) {
        msg.classList.remove('hidden');
        msg.textContent = 'You have already joined ' + t.name + ' (' + code + ').';
        if (done) done.classList.remove('hidden');
        if (doneText) doneText.textContent = 'You joined ' + t.name + ' (' + code + '). Now create your team on the My Team page.';
        return;
      }
      var joins = getJoins();
      joins.push({ code: code, tournament: t.name, sport: t.sport, player: getUserName(), at: new Date().toISOString() });
      saveJSON('ta_joins', joins);
      msg.classList.add('hidden');
      if (done) done.classList.remove('hidden');
      if (doneText) doneText.textContent = 'You joined ' + t.name + ' (' + code + '). Now create your team on the My Team page.';
      var link = document.getElementById('joinTeamLink');
      if (link) link.href = 'my-team.html?code=' + encodeURIComponent(code);
      renderJoined();
    });
    function renderJoined() {
      var list = document.getElementById('joinedList');
      if (!list) return;
      var mine = myJoins();
      if (!mine.length) { list.innerHTML = '<p class="meta">You have not joined a tournament yet.</p>'; return; }
      var html = '';
      mine.forEach(function (j) {
        html += '<div class="row-item"><div class="row-main"><h3>' + esc(j.tournament) + '</h3><p>Tournament ID: ' + esc(j.code) + ', ' + esc(j.sport) + '</p></div><a class="btn btn-secondary" href="my-team.html?code=' + encodeURIComponent(j.code) + '">My team</a></div>';
      });
      list.innerHTML = html;
    }
    renderJoined();
  }
  joinInit();

  /* ---------- My Team (player creates a team and adds player names) ---------- */
  function teamInit() {
    var form = document.getElementById('teamForm');
    if (!form) return;
    var gate = document.getElementById('teamGate');
    if (getRole() !== 'player') {
      if (gate) gate.classList.remove('hidden');
      form.classList.add('hidden');
      var mt = document.getElementById('myTeamsList');
      if (mt) mt.classList.add('hidden');
      return;
    }
    var sel = document.getElementById('teamTournament');
    var nameInput = document.getElementById('teamName');
    var playerInput = document.getElementById('teamPlayerName');
    var addBtn = document.getElementById('teamAddPlayer');
    var playersList = document.getElementById('teamPlayersList');
    var msg = document.getElementById('teamMsg');
    var players = [];
    var params = new URLSearchParams(window.location.search || '');
    var preCode = params.get('code') || '';
    function refreshTournamentOptions() {
      var mine = myJoins();
      sel.innerHTML = '';
      if (!mine.length) {
        var opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'No joined tournament yet';
        sel.appendChild(opt);
      } else {
        mine.forEach(function (j) {
          var o = document.createElement('option');
          o.value = j.code;
          o.textContent = j.tournament + ' (' + j.code + ')';
          sel.appendChild(o);
        });
        if (preCode) sel.value = preCode;
      }
    }
    function renderPlayers() {
      playersList.innerHTML = '';
      if (!players.length) {
        playersList.innerHTML = '<p class="meta">No players added yet.</p>';
        return;
      }
      players.forEach(function (p, idx) {
        var div = document.createElement('div');
        div.className = 'row-item';
        div.innerHTML = '<div class="row-main"><h3>' + esc(p) + '</h3></div><button type="button" class="btn btn-secondary" data-idx="' + idx + '">Remove</button>';
        playersList.appendChild(div);
      });
      var btns = playersList.querySelectorAll('button[data-idx]');
      for (var i = 0; i < btns.length; i++) {
        btns[i].addEventListener('click', function () {
          players.splice(parseInt(this.getAttribute('data-idx'), 10), 1);
          renderPlayers();
        });
      }
    }
    function renderMyTeams() {
      var box = document.getElementById('myTeamsList');
      if (!box) return;
      var mine = getTeams().filter(function (t) { return t.owner === getUserName(); });
      if (!mine.length) { box.innerHTML = '<p class="meta">No team created yet.</p>'; return; }
      var html = '';
      mine.forEach(function (t) {
        html += '<div class="card"><h3>' + esc(t.teamName) + '</h3><p>' + esc(t.tournament) + ' (' + esc(t.code) + ')</p><p>' + esc(t.players.join(', ')) + '</p></div>';
      });
      box.innerHTML = html;
    }
    refreshTournamentOptions();
    renderPlayers();
    renderMyTeams();
    if (addBtn) addBtn.addEventListener('click', function () {
      var p = playerInput.value.trim();
      if (!p) return;
      players.push(p);
      playerInput.value = '';
      renderPlayers();
      playerInput.focus();
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var code = sel.value;
      var teamName = nameInput.value.trim();
      if (!code || !hasJoined(code)) {
        msg.classList.remove('hidden');
        msg.textContent = 'Join a tournament first, then pick it here.';
        return;
      }
      if (!teamName) {
        msg.classList.remove('hidden');
        msg.textContent = 'Enter a team name.';
        return;
      }
      if (!players.length) {
        msg.classList.remove('hidden');
        msg.textContent = 'Add at least one player to the team.';
        return;
      }
      var t = findTournamentByCode(code);
      var teams = getTeams();
      var existing = null;
      for (var i = 0; i < teams.length; i++) {
        if (teams[i].code === code && teams[i].owner === getUserName()) existing = teams[i];
      }
      if (existing) {
        existing.teamName = teamName;
        existing.players = players.slice();
      } else {
        teams.push({ code: code, tournament: t ? t.name : '', sport: t ? t.sport : '', teamName: teamName, players: players.slice(), owner: getUserName(), at: new Date().toISOString() });
      }
      saveJSON('ta_teams', teams);
      msg.classList.remove('hidden');
      msg.textContent = 'Team saved: ' + teamName + ' (' + players.length + ' players) for ' + (t ? t.name : code) + '. It now shows on that tournament page.';
      renderMyTeams();
    });
  }
  teamInit();

  /* ---------- Home page: created tournaments + install hint ---------- */
  function homeInit() {
    if (isPlayer()) {
      var pl = document.getElementById('playerJoinedList');
      if (pl) {
        var mine = myJoins();
        if (!mine.length) pl.innerHTML = '<p class="meta">You have not joined a tournament yet.</p>';
        else {
          var html = '';
          mine.forEach(function (j) {
            html += '<div class="row-item"><div class="row-main"><h3>' + esc(j.tournament) + '</h3><p>Tournament ID: ' + esc(j.code) + '</p></div><a class="btn btn-secondary" href="my-team.html?code=' + encodeURIComponent(j.code) + '">My team</a></div>';
          });
          pl.innerHTML = html;
        }
      }
    }
    var box = document.getElementById('homeTournaments');
    if (box) {
      var saved = loadJSON('ta_tournaments', []);
      if (saved.length) {
        box.innerHTML = '<h2>Tournaments you created</h2>';
        saved.forEach(function (t) {
          var div = document.createElement('div');
          div.className = 'row-item';
          var details = [t.sport, t.format, t.teamA && t.teamB ? t.teamA + ' vs ' + t.teamB : '', t.fee ? 'Entry Rs ' + t.fee : ''].filter(Boolean).join(' · ');
          div.innerHTML = '<div class="row-main"><h3>' + esc(t.name) + '</h3><p>' + esc(details) + '</p></div><span class="tag">UPCOMING</span>';
          box.appendChild(div);
          var row = document.createElement('div');
          row.className = 'btn-row';
          row.innerHTML = '<a class="btn btn-secondary" href="' + esc(t.sport) + '-tournaments.html">View ' + esc(t.sport) + ' tournaments</a>';
          box.appendChild(row);
        });
      }
    }
    var installBtn = document.getElementById('installBtn');
    var installNote = document.getElementById('installNote');
    var deferred = null;
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      deferred = e;
      if (installBtn) installBtn.classList.remove('hidden');
      if (installNote) installNote.textContent = 'Tap Install below to add Do4You to your home screen.';
    });
    if (installBtn) installBtn.addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred = null;
      installBtn.classList.add('hidden');
    });
    if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
      var hint = document.getElementById('installHint');
      if (hint) hint.classList.add('hidden');
    }
  }
  homeInit();

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      TAAuth: window.TAAuth,
      canScore: canScore,
      currentMatch: currentMatch,
      generateFixtures: generateFixtures,
      nextTournamentCode: nextTournamentCode,
      canCreateTournament: canCreateTournament,
      uniqueTournamentId: uniqueTournamentId,
      findTournamentByCode: findTournamentByCode
    };
  }
})();
