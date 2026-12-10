# HAZEL iOS 단축어

이 안내는 Firebase와 Cloudflare API를 실제 설정한 뒤 적용합니다. 현재 공개 웹앱은 로컬 체험 모드이며 앱 밖 상태 변경과 알림 발송을 하지 않습니다.

1. Firebase 계정으로 로그인하고 검증된 ID 토큰을 사용하여 `POST /v1/shortcuts/credentials`에서 본인 전용 토큰을 발급합니다. 발급 UI는 추후 연결해야 합니다. Firebase 비밀번호나 관리자 키를 단축어에 넣지 않습니다.
2. iPhone의 단축어 앱에서 새 단축어를 만듭니다.
3. ‘UUID 생성’ 동작을 추가합니다. 이것을 요청 재시도에도 유지할 멱등 키로 사용합니다.
4. ‘URL의 콘텐츠 가져오기’에서 배포된 `https://YOUR_WORKER.workers.dev/v1/activity`를 설정합니다.
5. Method는 POST, 헤더는 `Authorization: Bearer YOUR_SHORTCUT_TOKEN`, `Content-Type: application/json`, `Idempotency-Key: 생성한 UUID`를 설정합니다.
6. JSON 본문에 `status` 텍스트 필드로 `eating`을 넣습니다.
7. 응답의 `success`를 확인하고 실패하면 `error` 메시지를 표시합니다. 요청 성공은 푸시 수신이나 상대방 읽음 확인을 뜻하지 않습니다.
8. ‘식사 중’ 등으로 이름을 붙이고 홈 화면의 기본 단축어 위젯에 추가합니다.

활동 값: `idle`, `eating`, `working`, `sleeping`, `relaxing`, `playing`, `studying`, `away`, `commuting`, `missing`.

통화 가능은 `/v1/availability/on`에 `{"durationMinutes":60,"message":"목소리 듣고 싶어"}`를 보냅니다. 30/60/120분 또는 0(직접 종료)을 지원합니다. 통화 불가는 `/v1/availability/off`에 빈 객체 `{}`를 보냅니다. 상태 API는 자신만 변경하며 일기나 달력을 읽지 못합니다.

401은 만료·폐기된 토큰이나 잘못된 로그인, 403은 커플 연결, 409는 멱등 키 재사용, 429는 짧은 시간의 반복 요청을 확인합니다. 공유할 단축어에는 개인 토큰을 넣지 마세요. 허구의 iCloud 공유 링크는 제공하지 않습니다. 실제 iPhone의 최초 권한 요청·홈 위젯 실행·잠금화면 푸시는 아직 검증되지 않았습니다.
