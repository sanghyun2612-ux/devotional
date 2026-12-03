// 앱이 닫혀 있을 때 푸시 알림을 보여 주는 서비스 워커
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
// config.js 와 같은 공개 설정값 (서비스 워커는 모듈을 불러올 수 없어 한 번 더 적습니다)
firebase.initializeApp({
  apiKey: "AIzaSyB6G0jBCExqsgERawaWbUozXp_nA9cXSYQ",
  authDomain: "tfty-sunday-to-everyday.firebaseapp.com",
  projectId: "tfty-sunday-to-everyday",
  storageBucket: "tfty-sunday-to-everyday.firebasestorage.app",
  messagingSenderId: "735414446258",
  appId: "1:735414446258:web:a9cf3540b12168e88f01ab"
});
firebase.messaging();
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
