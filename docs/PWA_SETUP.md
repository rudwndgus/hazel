# HAZEL PWA와 배포

GitHub Actions의 `deploy.yml`이 main 변경마다 빌드한 뒤 Pages에 배포합니다. React HashRouter와 Vite의 `/hazel/` base를 사용합니다. manifest의 상대 start_url/scope, 앱 아이콘과 Service Worker는 저장소 하위 경로에 대응합니다.

최종 주소: https://rudwndgus.github.io/hazel/

Safari에서 위 주소를 열고 공유 → 홈 화면에 추가 → HAZEL을 실행합니다. 설치는 필수가 아니며 일반 브라우저에서도 사용할 수 있습니다.

Service Worker는 기본 셸과 실제로 요청한 정적 JS/CSS/이미지를 같은 origin에서만 캐싱합니다. 첫 방문 전 오프라인 실행은 불가능합니다. 날씨는 마지막 캐시 데이터와 오래됨 표시를 사용하고, 체험 모드 일기는 LocalStorage에 남습니다. Firebase 계정 토큰이나 서버 응답은 공용 앱 캐시에 넣지 않습니다.

현재 서버 푸시·알림 클릭 처리는 연결되어 있지 않습니다. 홈 화면 설치가 잠금화면 알림 수신까지 보장하지 않습니다. iPhone 실기기 설치·업데이트·복귀 동작과 푸시 수신은 후속 확인이 필요합니다. 앱 업데이트는 network-first로 새 셸을 받고 다음 로딩에서 적용합니다. 별도의 업데이트 안내 배너는 아직 없습니다.
