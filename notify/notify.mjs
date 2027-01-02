// 5분마다 GitHub Actions 에서 실행: 새 답변·질문·기도제목·기도했어요를 찾아 푸시 알림을 보냅니다.
// 이 저장소는 공개이므로 로그에는 이름이나 내용 같은 개인 정보를 절대 찍지 않습니다(개수만).
import admin from 'firebase-admin';
import { createHash, randomInt } from 'node:crypto';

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
      try { await fcm.send({ token, webpush: { notification: { title: '🔔 알림 시험', body: '1TFTY 알림이 잘 도착했어요!', icon: SITE + 'icon-192.png' }, fcmOptions: { link: SITE } } }); ok++; }
      catch (e) { fail++; console.log('시험 실패:', e.code || 'unknown'); }
    }
  }
  console.log(`시험 알림 보냄 ${ok}, 실패 ${fail}`);
  process.exit(0);
}

// 관리 화면에서 요청한 일(비밀번호 새로 만들기, 이름 바꾸기)을 처리합니다. 결과는 adminTasks 문서에 적고, 목사님만 볼 수 있습니다.
// 앱의 idEmail 과 똑같이 계산해야 합니다.
const idEmail = name => 'm' + createHash('sha256').update('1tfty:' + name.normalize('NFC').replace(/\s+/g, '').toLowerCase()).digest('hex').slice(0, 24) + '@member.1tfty.app';
const isPwMember = u => (u.email || '').endsWith('@member.1tfty.app');
{
  const pend = (await db.collection('adminTasks').where('status', '==', 'pending').get()).docs;
  let done = 0;
  for (const d of pend) {
    const t = d.data(), fail = reason => d.ref.update({ status: 'fail', reason, doneAt: now });
    let u = null; try { u = await admin.auth().getUser(t.uid); } catch (e) { await fail('nouser'); continue; }
    if (t.type === 'reset') {
      if (!isPwMember(u)) { await fail(u.email ? 'google' : 'nopw'); continue; }
      const pin = String(randomInt(0, 1e6)).padStart(6, '0');
      await admin.auth().updateUser(t.uid, { password: 'tfty#' + pin });
      await d.ref.update({ status: 'done', pin, doneAt: now }); done++;
    } else if (t.type === 'rename') {
      const nn = String(t.newName || '').trim();
      if (!nn || nn.length > 20) { await fail('badname'); continue; }
      if (isPwMember(u)) {
        try { await admin.auth().updateUser(t.uid, { email: idEmail(nn) }); }
        catch (e) { await fail(e.code === 'auth/email-already-exists' ? 'samename' : 'error'); continue; }
      }
      await db.doc('members/' + t.uid).update({ name: nn });
      for (const col of ['checks', 'prayers', 'questions']) {
        const ds = (await db.collection(col).where('uid', '==', t.uid).get()).docs;
        for (let i = 0; i < ds.length; i += 400) { const b = db.batch(); ds.slice(i, i + 400).forEach(x => b.update(x.ref, { name: nn })); await b.commit(); }
      }
      await d.ref.update({ status: 'done', doneAt: now }); done++;
    } else await fail('unknown');
  }
  // 끝난 지 7일 지난 요청은 지웁니다(새 비밀번호가 오래 남지 않도록).
  for (const d of (await db.collection('adminTasks').where('doneAt', '<', now - 7 * 864e5).get()).docs) await d.ref.delete();
  if (pend.length) console.log(`관리 요청 처리 ${done}/${pend.length}`);
  // 비밀번호 찾기 요청은 14일 지나면 지웁니다.
  for (const d of (await db.collection('pwHelp').where('at', '<', now - 14 * 864e5).get()).docs) await d.ref.delete();
  // 목장보고서는 1년 뒤 지웁니다(하루 한 번, 오전 9시대).
  if (new Date(now + 9 * 3600e3).getUTCHours() === 9) {
    const cut = new Date(now - 365 * 864e5).toISOString().slice(0, 10);
    const old = (await db.collection('reports').where('week', '<', cut).get()).docs;
    for (const d of old) await d.ref.delete();
    if (old.length) console.log(`오래된 목장보고서 정리 ${old.length}`);
  }
}

// 저장소 seed/ 에 "publish": true 로 준비된 주간 묵상을, 아직 게시되지 않았으면 게시합니다(이미 있는 주는 덮지 않음).
{
  const fs = await import('node:fs');
  let ids = []; try { ids = JSON.parse(fs.readFileSync('../seed/index.json', 'utf8')); } catch (e) {}
  for (const id of ids) {
    let w; try { w = JSON.parse(fs.readFileSync('../seed/' + id + '.json', 'utf8')); } catch (e) { continue; }
    if (!w.publish || !/^\d{4}-\d{2}-\d{2}$/.test(id)) continue;
    const ref = db.doc('weeks/' + id);
    if ((await ref.get()).exists) continue;
    await ref.set({ title: w.title || '', passage: w.passage || '', summary: w.summary || '', intl: { en: (w.intl || {}).en || '', ru: (w.intl || {}).ru || '', ne: (w.intl || {}).ne || '' }, days: (w.days || []).slice(0, 5), updatedAt: now });
    console.log('준비된 묵상 게시: ' + id);
  }
}

// 밤 10시 ~ 아침 8시(한국 시간)에는 보내지 않고, 상태를 그대로 두어 아침에 모아서 보냅니다.
const kstHour = new Date(now + 9 * 3600e3).getUTCHours();
if (kstHour >= 22 || kstHour < 8) { console.log('조용한 시간이라 건너뜁니다.'); process.exit(0); }

const stRef = db.doc('server/notify');
const st = (await stRef.get()).data() || {};
const since = (st.lastRun || now - 10 * 60e3) - 3 * 60e3; // 시계 차이를 감안해 3분 겹쳐 봅니다
const sent = st.sent || {};
const prayedSeen = st.prayedSeen || {};

// 목사님이 관리 화면에서 보낸 전체 알림 (config/announce). 아직 안 보낸 것만.
const anRef = db.doc('config/announce');
const anItems = ((await anRef.get()).data() || {}).items || [];
const anPend = anItems.filter(a => !a.sentAt && a.title);
const q = (col, f) => db.collection(col).where(f, '>', since).get();
const [qa, qq, pa, pp, rs, ru, pw] = await Promise.all([q('questions', 'answeredAt'), q('questions', 'at'), q('prayers', 'at'), q('prayers', 'prayedAt'), q('reports', 'submittedAt'), q('reports', 'urgentAt'), q('pwHelp', 'at')]);
// 목요일 저녁 8시~10시(한국 시간): 아직 목장보고서를 내지 않은 목자에게 마감(밤 11시) 알림
const kst = new Date(now + 9 * 3600e3);
let remind = [];
if (kst.getUTCDay() === 4 && kst.getUTCHours() >= 20) {
  const wkS = new Date(kst.getTime() - 4 * 864e5).toISOString().slice(0, 10);
  const [cs, rp] = await Promise.all([db.collection('cells').get(), db.collection('reports').where('week', '==', wkS).get()]);
  const doneC = new Set(rp.docs.map(d => d.data()).filter(x => x.status === 'submitted').map(x => x.cellId));
  remind = cs.docs.filter(c => !doneC.has(c.id) && c.data().leaderUid).map(c => ({ uid: c.data().leaderUid, key: 'rem:' + c.id + ':' + wkS })).filter(x => !sent[x.key]);
}
// 월~금 저녁 9시대(한국 시간): 그날 평일묵상을 아직 안 한 함대원에게 묵상 알림 (하루 한 번)
let devo = null;
const kDow = kst.getUTCDay(), kDate = kst.toISOString().slice(0, 10);
if (kDow >= 1 && kDow <= 5 && kst.getUTCHours() === 21 && st.devoDay !== kDate) {
  const wk = new Date(kst.getTime() - kDow * 864e5).toISOString().slice(0, 10);
  const w = (await db.doc('weeks/' + wk).get()).data();
  const day = ((w && w.days) || [])[kDow - 1];
  if (day && day.title) {
    const [mem, ck] = await Promise.all([db.collection('members').get(), db.collection('checks').where('week', '==', wk).where('day', '==', kDow).get()]);
    const did = new Set(ck.docs.map(d => d.data().uid));
    devo = { uids: mem.docs.map(d => d.id).filter(u => !did.has(u)), title: day.title, key: kDate };
  } else devo = { uids: [], key: kDate };
}
// 새 소식이 없으면 기기 목록은 읽지 않습니다(무료 사용량 절약).
if (qa.empty && qq.empty && pa.empty && pp.empty && rs.empty && ru.empty && pw.empty && !remind.length && !anPend.length && !(devo && devo.uids.length)) { await stRef.set({ lastRun: now, sent, prayedSeen, devoDay: devo ? devo.key : (st.devoDay || null) }); console.log('새 소식 없음'); process.exit(0); }
const toks = new Map((await db.collection('tokens').get()).docs.map(d => [d.id, d.data()]));
let adminUids = [];
const uids = [...toks.keys()];
for (let i = 0; i < uids.length; i += 100) {
  const r = await admin.auth().getUsers(uids.slice(i, i + 100).map(uid => ({ uid })));
  adminUids.push(...r.users.filter(u => (u.email || '').toLowerCase() === ADMIN_EMAIL).map(u => u.uid));
}
const isAdm = uid => adminUids.includes(uid);
const viewerUids = (rs.empty && ru.empty) ? [] : (await db.collection('roles').where('role', '==', 'viewer').get()).docs.map(d => d.id);
const staff = [...new Set([...adminUids, ...viewerUids])];
const pref = (uid, k) => {
  const t = toks.get(uid); if (!t || !(t.tokens || []).length) return false;
  const p = t.prefs || {}; if (k in p) return !!p[k];
  if (['report', 'urgent', 'remind', 'announce'].includes(k)) return true;
  if (k === 'devo') return !isAdm(uid);
  return isAdm(uid) ? k !== 'prayer' : ['answer', 'prayer', 'prayed'].includes(k);
};
const nim = n => { n = n || '함대원'; return n.endsWith('님') ? n : n + '님'; };
const out = new Map();
const add = (uid, key, msg) => { if (sent[key]) return; sent[key] = now; if (!out.has(uid)) out.set(uid, []); out.get(uid).push(msg); };

for (const d of qa.docs) {
  const x = d.data();
  if (x.answer && pref(x.uid, 'answer')) add(x.uid, 'a:' + d.id + ':' + x.answeredAt, { title: '목사님이 질문에 답했어요', body: '묵상 화면에서 답변을 확인해 보세요.', link: SITE + '#devo' });
}
for (const d of qq.docs) {
  for (const a of adminUids) if (pref(a, 'question')) add(a, 'q:' + d.id + ':' + a, { title: '새 질문이 들어왔어요', body: nim(d.data().name) + '이 말씀 질문을 남겼어요.', link: SITE + '#admin' });
}
for (const d of pw.docs) {
  for (const a of adminUids) if (pref(a, 'pwhelp')) add(a, 'pw:' + d.id + ':' + a, { title: '🔑 비밀번호 찾기 요청', body: nim(d.data().name) + '이 비밀번호를 잊었다고 요청했어요.', link: SITE + '#admin' });
}
for (const d of pa.docs) {
  const x = d.data();
  if (x.public) {
    for (const uid of toks.keys()) if (uid !== x.uid && pref(uid, 'prayer')) add(uid, 'p:' + d.id + ':' + uid, { title: '새 기도제목이 올라왔어요', body: nim(x.name) + '의 기도제목에 함께 기도해 주세요.', link: SITE + '#pray' });
  } else {
    for (const a of adminUids) if (pref(a, 'privatePrayer')) add(a, 'pp:' + d.id + ':' + a, { title: '목사님께만 온 기도제목', body: nim(x.name) + '이 기도제목을 보냈어요.', link: SITE + '#admin' });
  }
}
for (const d of pp.docs) {
  const x = d.data(), cur = Object.keys(x.prayed || {}), seen = new Set(prayedSeen[d.id] || []);
  const fresh = cur.filter(u => !seen.has(u) && u !== x.uid);
  prayedSeen[d.id] = cur;
  if (fresh.length && pref(x.uid, 'prayed')) {
    const names = fresh.map(u => nim(x.prayed[u])).slice(0, 3).join(', ') + (fresh.length > 3 ? ' 외 ' + (fresh.length - 3) + '명' : '');
    add(x.uid, 'pr:' + d.id + ':' + fresh.sort().join(','), { title: names + '이 기도했어요', body: '내 기도제목을 위해 함께 기도해 주었어요.', link: SITE + '#pray' });
  }
}

const anCount = {};
for (const a of anPend) {
  anCount[a.id] = 0;
  for (const uid of toks.keys()) if (pref(uid, 'announce')) { add(uid, 'an:' + a.id + ':' + uid, { an: true, title: '📣 ' + a.title, body: a.body || '', link: SITE + (a.link || '') }); anCount[a.id]++; }
}

let devoN = 0;
if (devo) for (const uid of devo.uids) if (pref(uid, 'devo')) { add(uid, 'dv:' + devo.key + ':' + uid, { an: true, title: '📖 오늘 묵상, 아직 늦지 않았어요', body: '「' + devo.title + '」 말씀 한 구절 붙들고 하루를 마무리해요.', link: SITE + '#devo' }); devoN++; }
if (devo) console.log('묵상 알림 ' + devoN + '명');

// 목장보고서: 목사님과 열람 권한자에게. 잠금 화면에는 목장 이름·내용을 넣지 않습니다.
const repMsg = (d, x) => {
  for (const s of staff) {
    if (x.urgent && x.urgentAt) { if (pref(s, 'urgent')) add(s, 'u:' + d.id + ':' + x.urgentAt + ':' + s, { title: '🚨 긴급 표시된 목장보고서가 있어요', body: '특이사항을 확인해 주세요.', link: SITE + '#cell' }); }
    else if (pref(s, 'report')) add(s, 'r:' + d.id + ':' + s, { title: '목장보고서가 제출됐어요', body: '목장 탭에서 확인해 보세요.', link: SITE + '#cell' });
  }
};
for (const d of rs.docs) { const x = d.data(); if (x.status === 'submitted') repMsg(d, x); }
for (const d of ru.docs) { const x = d.data(); if (x.status === 'submitted' && x.urgent) repMsg(d, x); }
for (const r of remind) if (pref(r.uid, 'remind')) add(r.uid, r.key, { title: '목장보고서 마감이 오늘 밤 11시예요', body: '아직 제출하지 않은 보고서가 있어요.', link: SITE + '#cell' });
// 알림을 못 받는 목자도 같은 저녁에 다시 계산하지 않도록 표시해 둡니다.
for (const r of remind) sent[r.key] = sent[r.key] || now;

let ok = 0, fail = 0, removed = 0;
for (const [uid, all] of out) {
  // 전체 알림(📣)은 따로 한 통씩, 나머지는 묶어서 한 통으로 보냅니다.
  const an = all.filter(x => x.an), msgs = all.filter(x => !x.an);
  const list = [...an, ...(msgs.length ? [msgs.length === 1 ? msgs[0] : { title: '새 소식 ' + msgs.length + '개', body: msgs.slice(0, 3).map(x => x.title).join(' · '), link: msgs[0].link }] : [])];
  const bad = [];
  for (const m of list) for (const token of toks.get(uid).tokens || []) {
    if (bad.includes(token)) continue;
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

// 전체 알림은 보냄 표시(받는 사람 수만)를 남깁니다. 그사이 관리 화면에서 바뀐 것을 덮지 않도록 다시 읽어서 고칩니다.
if (anPend.length) {
  await db.runTransaction(async tr => {
    const cur = ((await tr.get(anRef)).data() || {}).items || [];
    tr.set(anRef, { items: cur.map(a => a.id in anCount && !a.sentAt ? { ...a, sentAt: now, count: anCount[a.id] } : a) }, { merge: true });
  });
  console.log('전체 알림 ' + anPend.length + '건');
}
for (const k of Object.keys(sent)) if (now - sent[k] > 2 * 864e5) delete sent[k];
const pIds = Object.keys(prayedSeen); if (pIds.length > 800) pIds.slice(0, pIds.length - 800).forEach(k => delete prayedSeen[k]);
await stRef.set({ lastRun: now, sent, prayedSeen, devoDay: devo ? devo.key : (st.devoDay || null) });
console.log(`보냄 ${ok}, 실패 ${fail}, 만료 토큰 정리 ${removed}, 받는 사람 ${out.size}`);
