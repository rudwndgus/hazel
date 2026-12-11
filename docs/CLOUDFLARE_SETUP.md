# HAZEL 단축어 API 연결 준비

일반 앱용 Worker는 현재 `https://hazel-api.jh122975.workers.dev`에 배포했습니다. Firebase ID 토큰을 사용해 본인의 Firestore 권한으로 상태를 변경하도록 연결했습니다. [현재 연결 상태](LIVE_CONNECTION.md)를 먼저 확인해주세요. 아래 내용 중 관리자 키는 단축어 전용 기능에만 해당하며, 일반 앱 동작을 위해 만들 필요가 없습니다.

현재 Worker 소스는 포함되어 있지만 배포되지 않았습니다. 푸시 발송은 구현되어 있지 않습니다. `/health` 및 상태 변경 응답도 `not-configured`로 표시합니다. 통화 가능 데이터 저장과 알림 발송을 구분합니다.

1. Cloudflare 계정을 만들고 Workers **Free**를 선택합니다. 카드나 유료 구독은 필요하지 않습니다.
2. `worker/wrangler.toml`의 공개 설정을 본인의 Spark project ID, couple ID, 정확히 두 사용자 UID, 프론트엔드 origin으로 변경합니다. origin은 경로 없는 `https://rudwndgus.github.io`입니다.
3. Firebase 프로젝트에서 최소한의 Firestore 접근 권한을 가진 서비스 계정을 준비합니다. 서버 자격 증명은 클라이언트 규칙을 우회하므로 Worker는 별도로 두 UID와 커플 멤버십을 확인합니다.
4. 개인키는 비밀 관리에만 넣습니다. 채팅·GitHub·`.env.example`에 넣지 마세요.

```sh
npx wrangler login
npx wrangler secret put FIREBASE_CLIENT_EMAIL --config worker/wrangler.toml
npx wrangler secret put FIREBASE_PRIVATE_KEY --config worker/wrangler.toml
npm run check:worker
npx wrangler deploy --config worker/wrangler.toml
```

서비스 계정 키를 만들 수 없는 조직 정책이라면 조직 정책을 우회하지 말고 API 연결을 보류하세요. 이 배포로 Firebase Blaze나 유료 Cloudflare 플랜을 켜지 않습니다. Durable Object는 Free에서 사용할 수 있는 SQLite 클래스를 지정합니다.

## API 범위

- `POST /v1/activity`: `{ "status": "eating" }`
- `POST /v1/availability/on`: `{ "durationMinutes": 60, "message": "통화 가능해!" }`
- `POST /v1/availability/off`: `{}`
- `GET /v1/availability`: 본인의 유효한 상태만 조회
- `POST /v1/shortcuts/credentials`: Firebase ID 토큰으로 전용 토큰 발급/재발급
- `DELETE /v1/shortcuts/credentials`: Firebase ID 토큰으로 전용 토큰 폐기
- `GET /health`

단축어 토큰은 SHA-256 해시만 Firestore에 저장하고 90일 뒤 만료됩니다. 사용자별 한 개의 활성 토큰만 유지하며 재발급 시 이전 토큰을 폐기합니다. 단축어는 토큰 관리나 일기·일정 조회 권한을 갖지 않습니다. 프로필 생성과 다른 사용자의 UID 지정도 허용하지 않습니다.

상태 변경 POST에는 `Idempotency-Key` 헤더가 필요합니다. 16~100자 영문/숫자/밑줄/하이픈으로 생성한 UUID를 쓰세요. 동일 요청을 재시도할 때 키와 JSON을 그대로 유지합니다. 다른 내용으로 같은 키를 쓰면 409를 반환합니다. UID당 분당 20회 제한이며 최대 최근 100건, 24시간의 응답만 보관합니다. 만료된 키를 다시 사용하면 새 요청으로 취급합니다.

## 남은 작업

실제 계정 배포, 서버 통합 테스트, 설정 화면에서 ID 토큰을 이용한 발급 UI, Web Push/FCM의 구독·서버 발송·중복 방지·구독 폐기·로그아웃 처리, iOS 기기 검증이 필요합니다. 현재 UI에는 작동하지 않는 토큰 발급 버튼이나 가짜 성공 메시지를 넣지 않았습니다. 무료 정책과 iOS 지원을 확인한 뒤 푸시를 별도 단계로 연결해야 합니다.
