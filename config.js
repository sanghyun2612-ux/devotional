// Firebase 콘솔 > 프로젝트 설정 > 내 앱(웹) 의 firebaseConfig 값.
// 이 값은 공개되어도 괜찮은 '주소' 정보이며, 실제 보호는 firestore.rules 가 맡습니다.
export const firebaseConfig = {
  apiKey: "AIzaSyB6G0jBCExqsgERawaWbUozXp_nA9cXSYQ",
  authDomain: "tfty-sunday-to-everyday.firebaseapp.com",
  projectId: "tfty-sunday-to-everyday",
  storageBucket: "tfty-sunday-to-everyday.firebasestorage.app",
  messagingSenderId: "735414446258",
  appId: "1:735414446258:web:a9cf3540b12168e88f01ab"
};

// 푸시 알림용 웹 푸시 인증서 공개 키 (Firebase 콘솔 > 프로젝트 설정 > 클라우드 메시징 > 웹 구성).
// 공개 키라서 여기에 적어도 괜찮습니다. 비어 있으면 알림 켜기 버튼이 준비 중으로 표시됩니다.
export const vapidKey = "BCeXS_HafZFlSwbgPi4wuhtB68xP8-bOC9Rr62KHTmkWfNr81qSyWDz01ZvYBbu7eob29iHGb6PLVq6hi3_aDxw";
