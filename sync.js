/* Do4You Firebase Realtime Database sync. Local storage remains the fast cache. */
(function () {
  'use strict';

  var config = window.TA_FIREBASE_CONFIG || null;
  var globalPaths = {
    ta_tournaments: 'tournaments',
    ta_fixtures: 'fixtures',
    ta_winners: 'winners',
    ta_results: 'results'
  };
  var reloadTimer = null;
  var remoteChangeHandler = null;
  var started = false;

  function safeMatchId(id) {
    id = String(id || '');
    return id && !/[.#$\/\[\]]/.test(id) ? id : '';
  }

  function route(key, uid) {
    if (globalPaths[key]) return globalPaths[key];
    if (key === 'ta_joins' || key === 'ta_teams' || key === 'ta_registrations') {
      return uid ? 'playerData/' + uid + '/' + key.slice(3) : '';
    }
    var bm = key.match(/^ta_bm_(.+)_(singles|doubles)$/);
    if (bm && safeMatchId(decodeURIComponent(bm[1]))) return 'live/badminton/' + decodeURIComponent(bm[1]) + '/' + bm[2];
    var cricket = key.match(/^ta_cr_(.+)$/);
    if (cricket && safeMatchId(decodeURIComponent(cricket[1]))) return 'live/cricket/' + decodeURIComponent(cricket[1]) + '/state';
    var football = key.match(/^ta_fb_(.+)$/);
    if (football && safeMatchId(decodeURIComponent(football[1]))) return 'live/football/' + decodeURIComponent(football[1]) + '/state';
    var status = key.match(/^ta_match_status_(.+)$/);
    if (status && safeMatchId(decodeURIComponent(status[1]))) return 'live/matchStatus/' + decodeURIComponent(status[1]);
    return '';
  }

  function updateLocal(key, value) {
    var serialized = JSON.stringify(value);
    if (localStorage.getItem(key) === serialized) return false;
    localStorage.setItem(key, serialized);
    if (remoteChangeHandler) remoteChangeHandler(key, value);
    if (!reloadTimer) reloadTimer = window.setTimeout(function () {
      reloadTimer = null;
      window.location.reload();
    }, 250);
    return true;
  }

  function initialize() {
    if (started || !config || !window.firebase || typeof window.firebase.initializeApp !== 'function') return;
    started = true;
    if (!window.firebase.apps || !window.firebase.apps.length) window.firebase.initializeApp(config);
    var auth = window.firebase.auth();
    var db = window.firebase.database();
    auth.onAuthStateChanged(function (user) {
      window.TASync.ready = !!user;
      window.TASync.mode = user ? 'firebase' : 'local';
      if (!user) return;
      var uid = user.uid;
      Object.keys(globalPaths).forEach(function (key) {
        db.ref(globalPaths[key]).on('value', function (snap) {
          if (snap.exists()) updateLocal(key, snap.val());
        });
      });
      ['joins', 'teams', 'registrations'].forEach(function (name) {
        db.ref('playerData/' + uid + '/' + name).on('value', function (snap) {
          if (snap.exists()) updateLocal('ta_' + name, snap.val());
        });
      });
      db.ref('live').on('value', function (snap) {
        var live = snap.val() || {};
        Object.keys(live).forEach(function (sport) {
          if (sport === 'matchStatus') {
            Object.keys(live.matchStatus || {}).forEach(function (matchId) {
              updateLocal('ta_match_status_' + matchId, live.matchStatus[matchId]);
            });
            return;
          }
          Object.keys(live[sport] || {}).forEach(function (matchId) {
            var match = live[sport][matchId] || {};
            if (sport === 'badminton') {
              ['singles', 'doubles'].forEach(function (mode) {
                if (Object.prototype.hasOwnProperty.call(match, mode)) updateLocal('ta_bm_' + encodeURIComponent(matchId) + '_' + mode, match[mode]);
              });
            } else if (sport === 'cricket' && Object.prototype.hasOwnProperty.call(match, 'state')) {
              updateLocal('ta_cr_' + encodeURIComponent(matchId), match.state);
            } else if (sport === 'football' && Object.prototype.hasOwnProperty.call(match, 'state')) {
              updateLocal('ta_fb_' + encodeURIComponent(matchId), match.state);
            }
          });
        });
      });
    });
  }

  window.TASync = {
    mode: config ? 'connecting' : 'local',
    ready: false,
    push: function (key, value) {
      if (!config || !started || !window.firebase || typeof window.firebase.database !== 'function') return;
      var user = window.firebase.auth().currentUser;
      var path = route(key, user && user.uid);
      if (!user || !path) return;
      window.firebase.database().ref(path).set(value).catch(function (err) {
        if (window.console && console.warn) console.warn('Do4You sync failed for ' + key + ': ' + err.message);
      });
    },
    listen: function (onRemoteChange) {
      remoteChangeHandler = typeof onRemoteChange === 'function' ? onRemoteChange : null;
      initialize();
    },
    start: initialize
  };

  if (window.addEventListener) window.addEventListener('load', initialize);
})();
