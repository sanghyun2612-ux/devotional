// 1TFTY 묵상 알림 깨우기 (Google Apps Script)
// 5분마다 GitHub의 '푸시 알림 보내기' 작업을 실행시킵니다.
// 설치: script.google.com 새 프로젝트에 붙여 넣기 → 프로젝트 설정 > 스크립트 속성에 GITHUB_TOKEN 추가 → setup 한 번 실행

function kick() {
  // 밤 10시 ~ 아침 7시 55분(한국 시간)에는 깨우지 않습니다. 아침 8시 실행에서 밤사이 소식을 모아 보냅니다.
  const h = Number(Utilities.formatDate(new Date(), 'Asia/Seoul', 'H'));
  const m = Number(Utilities.formatDate(new Date(), 'Asia/Seoul', 'm'));
  if (h >= 22 || h < 7 || (h === 7 && m < 55)) return;
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) { console.log('GITHUB_TOKEN 스크립트 속성이 없습니다.'); return; }
  const res = UrlFetchApp.fetch(
    'https://api.github.com/repos/sanghyun2612-ux/devotional/actions/workflows/notify.yml/dispatches',
    {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
      payload: JSON.stringify({ ref: 'main' }),
      muteHttpExceptions: true
    }
  );
  if (res.getResponseCode() !== 204) console.log('실패 ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
}

// 처음 한 번만 실행: 5분마다 kick 을 부르는 예약을 만들고 바로 한 번 실행합니다.
function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('kick').timeBased().everyMinutes(5).create();
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) { console.log('먼저 스크립트 속성에 GITHUB_TOKEN 을 넣어 주세요.'); return; }
  const res = UrlFetchApp.fetch(
    'https://api.github.com/repos/sanghyun2612-ux/devotional/actions/workflows/notify.yml/dispatches',
    {
      method: 'post', contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' },
      payload: JSON.stringify({ ref: 'main' }), muteHttpExceptions: true
    }
  );
  console.log(res.getResponseCode() === 204 ? '연결 성공! 이제 5분마다 알림을 확인합니다.' : '연결 실패 ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 200));
}
