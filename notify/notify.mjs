// 5분마다 GitHub Actions 에서 실행: 새 답변·질문·기도제목·기도했어요를 찾아 푸시 알림을 보냅니다.
// 이 저장소는 공개이므로 로그에는 이름이나 내용 같은 개인 정보를 절대 찍지 않습니다(개수만).
import admin from 'firebase-admin';

const SA = process.env.FIREBASE_SERVICE_ACCOUNT, ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
if (!SA || !ADMIN_EMAIL) { console.log('알림 설정(비밀 값)이 아직 없습니다. 건너뜁니다.'); process.exit(0); }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(SA)) });
const db = admin.firestore(), fcm = admin.messaging();
const SITE = 'https://sanghyun2612-ux.github.io/devotional/';
const now = Date.now();

// 시험 모드: 알림 켠 사람이 1명뿐이면 그 사람에게, 아니면 최근 30분 안에 알림을 켠 기기에만 시험 알림을 보냅니다 (조용한 시간과 상관없이).
if (process.env.TEST === 'true') {
  const docs = (await db.collection('tokens').get()).docs;
  console.log('알림 켠 사람 ' + docs.filter(d => (d.data().tokens || []).length).length + '명');
  let ok = 0, fail = 0;
  const reg = docs.filter(d => (d.data().tokens || []).length);
  const targets = reg.length <= 1 ? reg : reg.filter(d => (d.data().at || 0) > now - 30 * 60e3);
  for (const d of targets) {
    for (const token of d.data().tokens || []) {
      try { await fcm.send({ token, webpush: { notification: { title: '🔔 알림 시험', body: '1TFTY 묵상 알림이 잘 도착했어요!', icon: SITE + 'icon-192.png' }, fcmOptions: { link: SITE } } }); ok++; }
      catch (e) { fail++; console.log('시험 실패:', e.code || 'unknown'); }
    }
  }
  console.log(`시험 알림 보냄 ${ok}, 실패 ${fail}`);
  process.exit(0);
}

// 밤 10시 ~ 아침 8시(한국 시간)에는 보내지 않고, 상태를 그대로 두어 아침에 모아서 보냅니다.
const kstHour = new Date(now + 9 * 3600e3).getUTCHours();
if (kstHour >= 22 || kstHour < 8) { console.log('조용한 시간이라 건너뜁니다.'); process.exit(0); }

const stRef = db.doc('server/notify');
const st = (await stRef.get()).data() || {};
const since = (st.lastRun || now - 10 * 60e3) - 3 * 60e3; // 시계 차이를 감안해 3분 겹쳐 봅니다
const sent = st.sent || {};
const prayedSeen = st.prayedSeen || {};

const toks = new Map((await db.collection('tokens').get()).docs.map(d => [d.id, d.data()]));
let adminUids = [];
const uids = [...toks.keys()];
for (let i = 0; i < uids.length; i += 100) {
  const r = await admin.auth().getUsers(uids.slice(i, i + 100).map(uid => ({ uid })));
  adminUids.push(...r.users.filter(u => (u.email || '').toLowerCase() === ADMIN_EMAIL).map(u => u.uid));
}
const isAdm = uid => adminUids.includes(uid);
const pref = (uid, k) => {
  const t = toks.get(uid); if (!t || !(t.tokens || []).length) return false;
  const p = t.prefs || {}; if (k in p) return !!p[k];
  return isAdm(uid) ? k !== 'prayer' : ['answer', 'prayer', 'prayed'].includes(k);
};
const nim = n => { n = n || '함대원'; return n.endsWith('님') ? n : n + '님'; };
const out = new Map();
const add = (uid, key, msg) => { if (sent[key]) return; sent[key] = now; if (!out.has(uid)) out.set(uid, []); out.get(uid).push(msg); };
const q = (col, f) => db.collection(col).where(f, '>', since).get();

for (const d of (await q('questions', 'answeredAt')).docs) {
  const x = d.data();
  if (x.answer && pref(x.uid, 'answer')) add(x.uid, 'a:' + d.id + ':' + x.answeredAt, { title: '목사님이 질문에 답했어요', body: '묵상 화면에서 답변을 확인해 보세요.', link: SITE });
}
for (const d of (await q('questions', 'at')).docs) {
  for (const a of adminUids) if (pref(a, 'question')) add(a, 'q:' + d.id + ':' + a, { title: '새 질문이 들어왔어요', body: nim(d.data().name) + '이 말씀 질문을 남겼어요.', link: SITE + '#admin' });
}
for (const d of (await q('prayers', 'at')).docs) {
  const x = d.data();
  if (x.public) {
    for (const uid of toks.keys()) if (uid !== x.uid && pref(uid, 'prayer')) add(uid, 'p:' + d.id + ':' + uid, { title: '새 기도제목이 올라왔어요', body: nim(x.name) + '의 기도제목에 함께 기도해 주세요.', link: SITE + '#pray' });
  } else {
    for (const a of adminUids) if (pref(a, 'privatePrayer')) add(a, 'pp:' + d.id + ':' + a, { title: '목사님께만 온 기도제목', body: nim(x.name) + '이 기도제목을 보냈어요.', link: SITE + '#admin' });
  }
}
for (const d of (await q('prayers', 'prayedAt')).docs) {
  const x = d.data(), cur = Object.keys(x.prayed || {}), seen = new Set(prayedSeen[d.id] || []);
  const fresh = cur.filter(u => !seen.has(u) && u !== x.uid);
  prayedSeen[d.id] = cur;
  if (fresh.length && pref(x.uid, 'prayed')) {
    const names = fresh.map(u => nim(x.prayed[u])).slice(0, 3).join(', ') + (fresh.length > 3 ? ' 외 ' + (fresh.length - 3) + '명' : '');
    add(x.uid, 'pr:' + d.id + ':' + fresh.sort().join(','), { title: names + '이 기도했어요', body: '내 기도제목을 위해 함께 기도해 주었어요.', link: SITE + '#pray' });
  }
}

let ok = 0, fail = 0, removed = 0;
for (const [uid, msgs] of out) {
  const m = msgs.length === 1 ? msgs[0] : { title: '새 소식 ' + msgs.length + '개', body: msgs.slice(0, 3).map(x => x.title).join(' · '), link: msgs[0].link };
  const bad = [];
  for (const token of toks.get(uid).tokens || []) {
    try {
      await fcm.send({ token, webpush: { notification: { title: m.title, body: m.body, icon: SITE + 'icon-192.png' }, fcmOptions: { link: m.link } } });
      ok++;
    } catch (e) {
      if (['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument'].includes(e.code)) bad.push(token);
      else { fail++; console.log('보내기 실패:', e.code || 'unknown'); }
    }
  }
  if (bad.length) { removed += bad.length; await db.doc('tokens/' + uid).update({ tokens: admin.firestore.FieldValue.arrayRemove(...bad) }); }
}

for (const k of Object.keys(sent)) if (now - sent[k] > 2 * 864e5) delete sent[k];
const pIds = Object.keys(prayedSeen); if (pIds.length > 800) pIds.slice(0, pIds.length - 800).forEach(k => delete prayedSeen[k]);
await stRef.set({ lastRun: now, sent, prayedSeen });
console.log(`보냄 ${ok}, 실패 ${fail}, 만료 토큰 정리 ${removed}, 받는 사람 ${out.size}`);
