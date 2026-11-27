// ============================================================================
//  Data layer — Firebase (Auth + Firestore) or local DEMO backend.
//  Collections:
//    users/{uid}        { email, name, role: superadmin|overall|user, active, stores[] }
//    stores/{id}        { ...store input, type: CO|FR, members[], updatedAt, updatedBy }
//    settings/salaries  master salary matrix (overall / superadmin only)
//    settings/standards standard rates & franchise cost base (overall / superadmin only)
// ============================================================================
import { FIREBASE_CONFIG, SUPERADMIN_EMAIL } from './config.js';
import { DEFAULT_SALARIES, DEFAULT_STANDARDS, sampleStore } from './defaults.js';

const clone = (o) => JSON.parse(JSON.stringify(o));
const SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';

export async function initBackend() {
  if (FIREBASE_CONFIG.apiKey) {
    try { return await firebaseBackend(); }
    catch (e) { console.error('Firebase init failed, falling back to demo', e); }
  }
  return demoBackend();
}

// ------------------------------------------------------------------ Firebase
async function firebaseBackend() {
  const appM = await import(SDK + 'firebase-app.js');
  const authM = await import(SDK + 'firebase-auth.js');
  const fs = await import(SDK + 'firebase-firestore.js');
  const app = appM.initializeApp(FIREBASE_CONFIG);
  const auth = authM.getAuth(app);
  const db = fs.getFirestore(app);
  let profile = null;

  const be = {
    mode: 'firebase',
    onAuth(cb) {
      return authM.onAuthStateChanged(auth, async (u) => {
        if (!u) { profile = null; return cb(null); }
        const ref = fs.doc(db, 'users', u.uid);
        let snap = await fs.getDoc(ref);
        if (!snap.exists() && (u.email || '').toLowerCase() === SUPERADMIN_EMAIL.toLowerCase()) {
          await fs.setDoc(ref, { email: u.email, name: 'Super Admin', role: 'superadmin', active: true, stores: [], createdAt: fs.serverTimestamp() });
          snap = await fs.getDoc(ref);
        }
        if (!snap.exists()) { profile = null; return cb({ uid: u.uid, email: u.email, profile: null, error: 'This login has no portal account yet. Ask the Super Admin to set it up.' }); }
        profile = { uid: u.uid, ...snap.data() };
        if (profile.active === false) return cb({ uid: u.uid, email: u.email, profile: null, error: 'This account is deactivated. Contact the Super Admin.' });
        cb({ uid: u.uid, email: u.email, profile });
      });
    },
    signIn: (email, pw) => authM.signInWithEmailAndPassword(auth, email, pw),
    signOut: () => authM.signOut(auth),
    resetPassword: (email) => authM.sendPasswordResetEmail(auth, email),

    subscribeStores(cb) {
      const col = fs.collection(db, 'stores');
      const q = profile && (profile.role === 'superadmin' || profile.role === 'overall')
        ? col : fs.query(col, fs.where('members', 'array-contains', profile.uid));
      return fs.onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
        (err) => { console.error(err); cb([]); });
    },
    async saveStore(id, data) {
      const payload = clone(data); delete payload.id;
      payload.updatedAt = Date.now(); payload.updatedBy = profile?.name || profile?.email || '';
      if (!id) {
        payload.createdAt = Date.now();
        payload.members = payload.members?.length ? payload.members : [profile.uid];
        const ref = await fs.addDoc(fs.collection(db, 'stores'), payload);
        return ref.id;
      }
      await fs.setDoc(fs.doc(db, 'stores', id), payload);
      return id;
    },
    deleteStore: (id) => fs.deleteDoc(fs.doc(db, 'stores', id)),

    subscribeSettings(cb) {
      const out = { salaries: clone(DEFAULT_SALARIES), standards: clone(DEFAULT_STANDARDS) };
      let seeded = false;
      return fs.onSnapshot(fs.collection(db, 'settings'), async (snap) => {
        snap.docs.forEach((d) => { if (d.id in out) out[d.id] = { ...out[d.id], ...d.data() }; });
        const isAdmin = profile && (profile.role === 'superadmin' || profile.role === 'overall');
        if (!seeded && isAdmin) {
          seeded = true;
          for (const k of ['salaries', 'standards']) if (!snap.docs.find((d) => d.id === k)) await fs.setDoc(fs.doc(db, 'settings', k), out[k]);
        }
        cb(clone(out));
      }, () => cb(clone(out)));
    },
    saveSettings: (name, data) => fs.setDoc(fs.doc(db, 'settings', name), { ...clone(data), updatedAt: Date.now(), updatedBy: profile?.name || '' }),

    async listUsers() {
      const snap = await fs.getDocs(fs.collection(db, 'users'));
      return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
    },
    // Creates the Auth login on a SECONDARY app instance so the Super Admin stays signed in.
    async createUser({ email, password, name, role, stores }) {
      const sec = appM.initializeApp(FIREBASE_CONFIG, 'secondary-' + Date.now());
      const secAuth = authM.getAuth(sec);
      try {
        const cred = await authM.createUserWithEmailAndPassword(secAuth, email, password);
        const uid = cred.user.uid;
        await fs.setDoc(fs.doc(db, 'users', uid), { email, name, role, active: true, stores: stores || [], createdAt: fs.serverTimestamp(), createdBy: profile.email });
        await be.setUserStores(uid, stores || [], []);
        await authM.signOut(secAuth);
        return uid;
      } finally { try { await appM.deleteApp(sec); } catch (_) {} }
    },
    updateUser: (uid, patch) => fs.updateDoc(fs.doc(db, 'users', uid), patch),
    async setUserStores(uid, add, remove) {
      for (const id of add) await fs.updateDoc(fs.doc(db, 'stores', id), { members: fs.arrayUnion(uid) });
      for (const id of remove) await fs.updateDoc(fs.doc(db, 'stores', id), { members: fs.arrayRemove(uid) });
    },
  };
  return be;
}

// ---------------------------------------------------------------------- Demo
function demoBackend() {
  const K = 'qii-be-demo-v1';
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || null; } catch (_) { return null; } };
  let mem = load();
  if (!mem) {
    const co = sampleStore('CO'), fr = sampleStore('FR');
    mem = {
      users: [
        { uid: 'u-super', email: 'superadmin@demo', name: 'Super Admin (demo)', role: 'superadmin', active: true, stores: [] },
        { uid: 'u-overall', email: 'overall@demo', name: 'Overall Admin (demo)', role: 'overall', active: true, stores: [] },
        { uid: 'u-user', email: 'storeuser@demo', name: 'Account Holder (demo)', role: 'user', active: true, stores: ['s-co-1'] },
      ],
      stores: [
        { id: 's-co-1', ...co, members: ['u-user'], updatedAt: Date.now(), updatedBy: 'Workbook import' },
        { id: 's-fr-1', ...fr, members: [], updatedAt: Date.now(), updatedBy: 'Workbook import' },
      ],
      settings: { salaries: clone(DEFAULT_SALARIES), standards: clone(DEFAULT_STANDARDS) },
    };
  }
  const persist = () => { try { localStorage.setItem(K, JSON.stringify(mem)); } catch (_) {} };
  let profile = null, authCb = null;
  const storeSubs = new Set(), setSubs = new Set();
  const visible = () => (profile.role === 'user' ? mem.stores.filter((s) => (s.members || []).includes(profile.uid)) : mem.stores);
  const emitStores = () => storeSubs.forEach((cb) => cb(clone(visible())));
  const emitSettings = () => setSubs.forEach((cb) => cb(clone(mem.settings)));

  return {
    mode: 'demo',
    onAuth(cb) { authCb = cb; cb(null); return () => {}; },
    async demoSignIn(uid) { profile = mem.users.find((u) => u.uid === uid); authCb({ uid, email: profile.email, profile }); },
    async signIn() { throw new Error('Demo mode: choose a demo role below.'); },
    async signOut() { profile = null; authCb(null); },
    async resetPassword() {},
    subscribeStores(cb) { storeSubs.add(cb); cb(clone(visible())); return () => storeSubs.delete(cb); },
    async saveStore(id, data) {
      const payload = clone(data); payload.updatedAt = Date.now(); payload.updatedBy = profile.name;
      if (!id) { id = 's-' + Math.random().toString(36).slice(2, 9); payload.members = [profile.uid]; payload.createdAt = Date.now(); mem.stores.push({ ...payload, id }); }
      else { const i = mem.stores.findIndex((s) => s.id === id); mem.stores[i] = { ...payload, id }; }
      persist(); emitStores(); return id;
    },
    async deleteStore(id) { mem.stores = mem.stores.filter((s) => s.id !== id); persist(); emitStores(); },
    subscribeSettings(cb) { setSubs.add(cb); cb(clone(mem.settings)); return () => setSubs.delete(cb); },
    async saveSettings(name, data) { mem.settings[name] = clone(data); persist(); emitSettings(); },
    async listUsers() { return clone(mem.users); },
    async createUser({ email, name, role, stores }) {
      const uid = 'u-' + Math.random().toString(36).slice(2, 9);
      mem.users.push({ uid, email, name, role, active: true, stores: stores || [] });
      await this.setUserStores(uid, stores || [], []); persist(); return uid;
    },
    async updateUser(uid, patch) { Object.assign(mem.users.find((u) => u.uid === uid), patch); persist(); },
    async setUserStores(uid, add, remove) {
      for (const s of mem.stores) {
        s.members = s.members || [];
        if (add.includes(s.id) && !s.members.includes(uid)) s.members.push(uid);
        if (remove.includes(s.id)) s.members = s.members.filter((m) => m !== uid);
      }
      persist(); emitStores();
    },
    resetDemo() { localStorage.removeItem(K); location.reload(); },
    demoUsers: () => mem.users,
  };
}
