/* Firebase adapter: the app talks only to window.CRM_BACKEND (the tests swap this file for tools/fake-backend.js). */
(function(){
  if (window.CRM_BACKEND || !window.firebase || !window.CRM_CONFIG || !window.CRM_CONFIG.apiKey) return;
  const cfg = window.CRM_CONFIG;
  firebase.initializeApp(cfg);
  const auth = firebase.auth();
  const fs = firebase.firestore();
  try { fs.enablePersistence({synchronizeTabs: true}).catch(() => {}); } catch (e) {}
  let sec = null;
  const secondary = () => (sec = sec || firebase.initializeApp(cfg, 'crm-secondary'));
  const toUser = u => u ? {uid: u.uid, email: u.email} : null;
  const flatten = (obj, pre, out) => {
    out = out || {};
    for (const k of Object.keys(obj)) {
      const v = obj[k], key = pre ? pre + '.' + k : k;
      if (v && typeof v === 'object' && !Array.isArray(v) && Object.getPrototypeOf(v) === Object.prototype && Object.keys(v).length) flatten(v, key, out);
      else out[key] = v;
    }
    return out;
  };
  const q = (col, filters, opts) => {
    let r = fs.collection(col);
    (filters || []).forEach(f => { r = r.where(f[0], f[1], f[2]); });
    if (opts && opts.orderBy) r = r.orderBy(opts.orderBy[0], opts.orderBy[1] || 'asc');
    if (opts && opts.limit) r = r.limit(opts.limit);
    return r;
  };
  const docs = snap => snap.docs.map(d => ({id: d.id, data: d.data()}));
  window.CRM_BACKEND = {
    projectId: cfg.projectId,
    auth: {
      onChange: cb => auth.onAuthStateChanged(u => cb(toUser(u))),
      current: () => toUser(auth.currentUser),
      signIn: (email, pw) => auth.signInWithEmailAndPassword(email, pw).then(c => toUser(c.user)),
      signUpSelf: (email, pw) => auth.createUserWithEmailAndPassword(email, pw).then(c => toUser(c.user)),
      signOut: () => auth.signOut(),
      /* makes a login for someone else without signing the owner out */
      createUser: async (email, pw) => {
        const a = secondary().auth();
        await a.setPersistence(firebase.auth.Auth.Persistence.NONE);
        const c = await a.createUserWithEmailAndPassword(email, pw);
        const uid = c.user.uid;
        await a.signOut();
        return uid;
      },
      changePassword: async (cur, nw) => {
        const u = auth.currentUser;
        if (!u) throw {code: 'auth/no-user'};
        await u.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(u.email, cur));
        await u.updatePassword(nw);
      }
    },
    db: {
      newId: col => fs.collection(col).doc().id,
      get: path => fs.doc(path).get().then(s => ({exists: s.exists, data: s.exists ? s.data() : null})),
      set: (path, data) => fs.doc(path).set(data),
      update: (path, data) => fs.doc(path).update(flatten(data)),
      batch: ops => {
        const b = fs.batch();
        ops.forEach(o => {
          const r = fs.doc(o.path);
          if (o.op === 'set') b.set(r, o.data); else if (o.op === 'update') b.update(r, flatten(o.data)); else b.delete(r);
        });
        return b.commit();
      },
      /* reads the counter, writes counter + 1 and the docs built from the new number, all in one transaction */
      counterTx: (counterPath, build) => fs.runTransaction(async tx => {
        const cref = fs.doc(counterPath);
        const s = await tx.get(cref);
        const n = (s.exists ? (s.data().n || 0) : 0) + 1;
        tx.set(cref, {n});
        build(n).forEach(o => tx.set(fs.doc(o.path), o.data));
        return n;
      }),
      watchDoc: (path, cb, err) => fs.doc(path).onSnapshot(s => cb({exists: s.exists, data: s.exists ? s.data() : null}), err),
      watchQuery: (col, filters, cb, err, opts) => q(col, filters, opts).onSnapshot(snap => cb(docs(snap)), err),
      getQuery: (col, filters, opts) => q(col, filters, opts).get().then(docs),
      del: path => fs.doc(path).delete()
    }
  };
})();
