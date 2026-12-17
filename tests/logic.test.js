const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const appSource = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

class ClassList {
  constructor() { this.values = new Set(); }
  add(...names) { names.forEach((name) => this.values.add(name)); }
  remove(...names) { names.forEach((name) => this.values.delete(name)); }
  contains(name) { return this.values.has(name); }
  toggle(name, force) {
    const next = force === undefined ? !this.contains(name) : !!force;
    if (next) this.add(name); else this.remove(name);
    return next;
  }
}

class Element {
  constructor(attrs = {}) {
    this.attributes = { ...attrs };
    this.classList = new ClassList();
    this.style = { setProperty() {} };
    this.children = [];
    this.listeners = {};
    this.value = '';
    this._textContent = '';
    this._innerHTML = '';
    this.disabled = false;
    this.open = false;
  }
  get textContent() { return this._textContent; }
  set textContent(value) { this._textContent = String(value); }
  get innerHTML() { return this._innerHTML; }
  set innerHTML(value) { this._innerHTML = String(value); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  dispatch(type, event = {}) {
    event.preventDefault ||= () => {};
    for (const fn of this.listeners[type] || []) fn.call(this, event);
  }
  click() { this.dispatch('click'); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  getAttribute(name) { return this.attributes[name] ?? null; }
  appendChild(child) { child.parentNode = this; this.children.push(child); return child; }
  removeChild(child) { this.children = this.children.filter((item) => item !== child); child.parentNode = null; }
  querySelectorAll() { return []; }
  querySelector() { return null; }
  closest() { return null; }
  focus() {}
}

class MemoryStorage {
  constructor(initial = {}) { this.values = new Map(Object.entries(initial)); }
  getItem(key) { return this.values.has(key) ? this.values.get(key) : null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}

function loadApp({ storage = new MemoryStorage(), ids = [], selectors = {}, firebase = null, config = null } = {}) {
  const elements = new Map(ids.map((id) => [id, new Element()]));
  const document = {
    getElementById: (id) => elements.get(id) || null,
    querySelectorAll: (selector) => selectors[selector] || [],
    querySelector: () => null,
    addEventListener() {},
    createElement: () => new Element()
  };
  const location = { protocol: 'file:', search: '', href: '' };
  const window = {
    location, TASync: null, firebase, TA_FIREBASE_CONFIG: config,
    addEventListener() {}, setTimeout: (fn) => { fn(); return 1; }, scrollTo() {},
    matchMedia: () => ({ matches: false })
  };
  const module = { exports: {} };
  const sandbox = { document, window, location, navigator: {}, localStorage: storage, module,
    URLSearchParams, setTimeout: window.setTimeout, alert() {}, console };
  vm.runInNewContext(appSource, sandbox, { filename: 'app.js' });
  return { api: module.exports, elements, storage };
}

function json(storage, key) { return JSON.parse(storage.getItem(key)); }
function unlock(storage, sport, matchId) {
  storage.setItem(`ta_current_match_${sport}`, JSON.stringify({ id: matchId, code: '1234' }));
  storage.setItem(`ta_unlock_${sport}`, JSON.stringify({ id: matchId, code: '1234' }));
}

const badmintonIds = [
  'bmScoreA', 'bmScoreB', 'bmNameA', 'bmNameB', 'bmGamesA', 'bmGamesB', 'bmServeA', 'bmServeB',
  'bmPlusA', 'bmPlusB', 'bmSinglesBtn', 'bmDoublesBtn', 'bmModeLabel', 'bmServeLine', 'bmResult',
  'bmUndo', 'bmFinish', 'bmWinnerSelect', 'serveBox', 'receiveBox', 'serveArrow', 'serveLabel', 'receiveLabel'
];
const cricketIds = ['crScore', 'crOvers', 'crCrr', 'crNeed', 'crChips', 'crBatBody', 'crBowlBody', 'crUndo', 'crFinish'];
const footballIds = ['fbScoreA', 'fbScoreB', 'fbMinute', 'fbTimeline', 'fbGoalA', 'fbGoalB', 'fbMinutePlus', 'fbUndo', 'fbFullTime'];

test('Google profiles map approved roles and restrict volunteer hosts to assigned matches', () => {
  const auth = loadApp().api.TAAuth;
  const volunteer = auth.profileFromClaims({ uid: 'u1', email: 'v@example.test', displayName: 'V' }, { role: 'volunteer-host' }, ['fx-1']);
  assert.equal(volunteer.provider, 'google');
  assert.equal(volunteer.role, 'volunteer-host');
  assert.equal(auth.canScore(volunteer, 'fx-1'), true);
  assert.equal(auth.canScore(volunteer, 'fx-2'), false);
  assert.equal(auth.canScore({ role: 'player' }, 'fx-1'), false);
  assert.equal(auth.canScore({ role: 'main-admin' }, 'fx-2'), true);
  assert.equal(auth.normalizeRole('top-admin'), 'main-admin');
  assert.equal(auth.normalizeRole('scorer'), 'volunteer-host');
});

test('Google sign-in fails closed without setup and reads volunteer assignments after sign-in', async () => {
  const missing = loadApp().api.TAAuth;
  await assert.rejects(missing.signInWithGoogle(), /Firebase Auth SDK and project configuration/);

  const storage = new MemoryStorage();
  const authInstance = {
    signInWithPopup: () => Promise.resolve({ user: {
      uid: 'vol-7', email: 'v@example.test', displayName: 'Volunteer',
      getIdTokenResult: () => Promise.resolve({ claims: { role: 'volunteer-host' } })
    } }),
    signOut: () => Promise.resolve()
  };
  function firebaseAuth() { return authInstance; }
  firebaseAuth.GoogleAuthProvider = function GoogleAuthProvider() {};
  const firebase = {
    apps: [], initializeApp(config) { this.apps.push(config); }, auth: firebaseAuth,
    database: () => ({ ref: (path) => ({ once: () => Promise.resolve({ val: () => path === 'matchAssignments/vol-7' ? { 'fx-a': true, 'fx-b': false } : {} }) }) })
  };
  const app = loadApp({ storage, firebase, config: { projectId: 'test' } });
  const profile = await app.api.TAAuth.signInWithGoogle();
  assert.equal(profile.uid, 'vol-7');
  assert.equal(profile.assignedMatchIds.join(','), 'fx-a');
  assert.equal(json(storage, 'ta_auth_profile').role, 'volunteer-host');
});

test('one real fixture is generated per tournament and starts upcoming', () => {
  const { api } = loadApp();
  const fixtures = api.generateFixtures({ id: 'cup-1', name: 'Open Cup', sport: 'badminton', format: 'League', teamA: 'Asha', teamB: 'Mira', players: 10, courts: 3 });
  assert.equal(fixtures.length, 1);
  assert.ok(fixtures.every((item) => item.tournamentId === 'cup-1'));
  assert.equal(fixtures[0].title, 'Asha vs Mira');
  assert.equal(fixtures[0].started, false);
  assert.equal(fixtures[0].status, 'upcoming');
  assert.equal(api.nextTournamentCode('badminton', [{ code: 'D4Y-BDM-01' }, { code: 'D4Y-BDM-03' }]), 'D4Y-BDM-02');
  assert.equal(api.canCreateTournament('badminton', []), true);
  assert.equal(api.canCreateTournament('badminton', [{ sport: 'badminton' }]), false);
  assert.equal(api.uniqueTournamentId([{ id: 't42' }], 42), 't42-1');
});

test('a tournament cannot generate a second fixture', () => {
  const storage = new MemoryStorage({
    ta_tournaments: JSON.stringify([{ id: 'cup-1', code: 'D4Y-BDM-01', name: 'Open Cup', sport: 'badminton' }]),
    ta_fixtures: JSON.stringify([{ id: 'fx-cup-1', tournamentId: 'cup-1', sport: 'badminton', code: '4321' }])
  });
  const { api } = loadApp({ storage });
  assert.equal(api.generateFixtures({ id: 'cup-1', name: 'Open Cup', sport: 'badminton', teamA: 'Asha', teamB: 'Mira' }).length, 0);
});

test('players can join by Tournament ID but cannot create a team before joining', () => {
  const storage = new MemoryStorage({
    ta_auth_profile: JSON.stringify({ uid: 'player-1', email: 'asha@example.test', displayName: 'Asha', role: 'player', assignedMatchIds: [] }),
    ta_tournaments: JSON.stringify([{ id: 'cup-1', code: 'D4Y-BDM-01', name: 'Open Cup', sport: 'badminton' }])
  });
  const joinIds = ['joinForm', 'joinCode', 'joinMsg', 'joinDone', 'joinDoneText', 'joinTeamLink', 'joinedList'];
  let app = loadApp({ storage, ids: joinIds });
  app.elements.get('joinCode').value = 'd4y-bdm-01';
  app.elements.get('joinForm').dispatch('submit');
  assert.equal(json(storage, 'ta_joins').length, 1);

  const teamIds = ['teamForm', 'teamTournament', 'teamName', 'teamPlayerName', 'teamAddPlayer', 'teamPlayersList', 'teamMsg', 'myTeamsList'];
  app = loadApp({ storage, ids: teamIds });
  app.elements.get('teamTournament').value = 'D4Y-BDM-01';
  app.elements.get('teamName').value = 'Blue Birds';
  app.elements.get('teamPlayerName').value = 'Asha';
  app.elements.get('teamAddPlayer').click();
  app.elements.get('teamForm').dispatch('submit');
  assert.equal(json(storage, 'ta_teams')[0].players[0], 'Asha');

  storage.setItem('ta_auth_profile', JSON.stringify({ uid: 'player-2', email: 'other@example.test', displayName: 'Other Player', role: 'player', assignedMatchIds: [] }));
  app = loadApp({ storage, ids: teamIds });
  app.elements.get('teamTournament').value = 'D4Y-BDM-01';
  app.elements.get('teamName').value = 'Unauthorized Team';
  app.elements.get('teamPlayerName').value = 'Guest';
  app.elements.get('teamAddPlayer').click();
  app.elements.get('teamForm').dispatch('submit');
  assert.equal(json(storage, 'ta_teams').length, 1);
});

test('clean start removes the seeded demo records and local role previews', () => {
  const storage = new MemoryStorage({
    ta_tournaments: JSON.stringify([{ id: 'bm-t', code: 'AU26-BDM-01', name: 'AU Open Badminton 2026', sport: 'badminton' }]),
    ta_fixtures: JSON.stringify([{ id: 'bm-example', sport: 'badminton', code: '1122' }]),
    ta_bm: JSON.stringify({ score: [9, 6] }),
    ta_role: 'main-admin',
    ta_name: 'Preview Admin'
  });
  const { api } = loadApp({ storage });
  assert.deepEqual(json(storage, 'ta_tournaments'), []);
  assert.deepEqual(json(storage, 'ta_fixtures'), []);
  assert.equal(storage.getItem('ta_bm'), null);
  assert.equal(storage.getItem('ta_role'), null);
  assert.equal(api.TAAuth.getProfile(), null);
  assert.equal(api.currentMatch('badminton'), null);
});

test('volunteer match assignment and code gate protect badminton scoring and service side', () => {
  const storage = new MemoryStorage({ ta_auth_profile: JSON.stringify({ uid: 'vol-1', role: 'volunteer-host', assignedMatchIds: ['fx-a'], displayName: 'Volunteer' }) });
  unlock(storage, 'badminton', 'fx-a');
  let app = loadApp({ storage, ids: badmintonIds });
  assert.equal(app.elements.get('serveBox').getAttribute('x'), '160');
  app.elements.get('bmPlusA').click();
  assert.deepEqual(json(storage, 'ta_bm_fx-a_singles').score, [1, 0]);
  assert.equal(app.elements.get('serveBox').getAttribute('x'), '41');
  app.elements.get('bmUndo').click();
  assert.deepEqual(json(storage, 'ta_bm_fx-a_singles').score, [0, 0]);
  app.elements.get('bmPlusA').click();
  app.elements.get('bmFinish').click();
  app.elements.get('bmPlusB').click();
  const finished = json(storage, 'ta_bm_fx-a_singles');
  assert.equal(finished.finished, true);
  assert.deepEqual(finished.score, [1, 0]);

  unlock(storage, 'badminton', 'fx-b');
  storage.setItem('ta_current_match_badminton', JSON.stringify({ id: 'fx-b', code: '1234' }));
  app = loadApp({ storage, ids: badmintonIds });
  app.elements.get('bmPlusA').click();
  assert.equal(storage.getItem('ta_bm_fx-b_singles'), null);
});

test('cricket scoring, undo, finish, and compact history work', () => {
  const storage = new MemoryStorage({ ta_auth_profile: JSON.stringify({ uid: 'admin-1', role: 'main-admin', assignedMatchIds: [], displayName: 'Admin' }) });
  unlock(storage, 'cricket', 'cr-1');
  const one = new Element({ 'data-runs': '1', 'data-wicket': '0' });
  const four = new Element({ 'data-runs': '4', 'data-wicket': '0' });
  const app = loadApp({ storage, ids: cricketIds, selectors: { '.cr-ball': [one, four] } });
  one.click(); four.click(); one.click();
  let state = json(storage, 'ta_cr_cr-1');
  assert.equal(state.runs, 6);
  assert.equal(state.balls, 3);
  assert.ok(state.history.every((snapshot) => snapshot.history.length === 0));
  app.elements.get('crUndo').click();
  state = json(storage, 'ta_cr_cr-1');
  assert.equal(state.runs, 5);
  assert.equal(state.balls, 2);
  app.elements.get('crFinish').click();
  four.click();
  state = json(storage, 'ta_cr_cr-1');
  assert.equal(state.finished, true);
  assert.equal(state.runs, 5);
});

test('football match state is isolated and scoring stops after undo and full time', () => {
  const storage = new MemoryStorage({ ta_auth_profile: JSON.stringify({ uid: 'admin-1', role: 'main-admin', assignedMatchIds: [], displayName: 'Admin' }) });
  unlock(storage, 'football', 'fb-1');
  const app = loadApp({ storage, ids: footballIds });
  assert.equal(app.elements.get('fbScoreA').textContent, '0');
  app.elements.get('fbGoalA').click();
  assert.equal(json(storage, 'ta_fb_fb-1').a, 1);
  app.elements.get('fbUndo').click();
  assert.equal(json(storage, 'ta_fb_fb-1').a, 0);
  app.elements.get('fbFullTime').click();
  app.elements.get('fbGoalB').click();
  const state = json(storage, 'ta_fb_fb-1');
  assert.equal(state.finished, true);
  assert.equal(state.b, 0);
});

test('no Reset buttons are added to the HTML pages', () => {
  for (const page of fs.readdirSync(root).filter((name) => name.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.doesNotMatch(html, /<button\b[^>]*>\s*Reset\s*<\/button>/i, page);
    assert.doesNotMatch(html, /<input\b[^>]*type=["']reset["']/i, page);
  }
});
