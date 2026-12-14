# HAZEL Cloudflare 연결

Worker는 `https://hazel-api.jh122975.workers.dev`에 배포합니다. Workers Free와 SQLite Durable Objects만 사용합니다. 유료 구독이나 결제 설정을 켜지 않습니다.

## 서버 권한

초대 생성·수락·멤버십 변경은 서버 전용입니다. Firebase CLI 관리자 인증을 완료한 뒤 프로젝트의 Firestore 데이터 접근용 서비스 계정을 설정하고 다음 값을 **Cloudflare Secrets**로 전달합니다.

```text
FIREBASE_CLIENT_EMAIL
FIREBASE_PRIVATE_KEY
```

서비스 계정은 `hazel-8d9a1` 프로젝트의 `roles/datastore.user` 등 필요한 데이터 권한만 갖도록 설정합니다. 사용자 이메일·비밀번호와 다른 서버 자격 증명이며, 프론트엔드나 GitHub에 넣지 않습니다. 서버는 ID 토큰의 프로젝트/서명/만료/이메일 인증 상태를 확인하고, 요청 UID의 공간 매핑과 멤버십을 별도로 검증합니다.

```sh
npx wrangler login
npm run check:worker
npx wrangler deploy --config worker/wrangler.toml
```

2026-12-14 Firebase 관리자 인증과 서버 자격 증명 연결을 완료했습니다. `/health`의 `storageReady`는 true이며 운영 환경에서 초대 생성·동시 수락의 두 명 제한·실시간 공유를 검증했습니다. Cloudflare 유료 구독은 없습니다. 표준 Web Push 연결과 기기 설정은 [알림 문서](NOTIFICATIONS.md)를 따릅니다.

## API

- `POST /v1/spaces`: `{ "name": "나", "city": "Seoul" }` — 새 공간과 초대 생성
- `POST /v1/spaces/disconnect`: `{ "coupleId": "연결된 공간 ID" }` — 멤버만 실행 가능. 두 사람의 연결과 활성 초대를 원자적으로 해제하며 기존 기록은 접근 불가 상태로 보관
- `POST /v1/invites`: `{}` — 이전 초대를 무효화하고 새 코드 생성
- `POST /v1/invites/accept`: `{ "name": "너", "city": "New York", "code": "전달받은 코드" }` — 초대 수락
- `POST /v1/activity`: `{ "status": "working" }`
- `POST /v1/availability/on`: `{ "durationMinutes": 60, "message": "통화할 수 있어" }`
- `POST /v1/availability/off`: `{}`
- `GET /v1/availability`

인증 헤더는 Firebase ID 토큰입니다. POST에는 UUID 형식의 `Idempotency-Key`를 보냅니다. 단축어 전용 토큰은 자신의 활동/통화 가능 정보만 다룰 수 있으며, 공간이나 초대를 만들거나 수락할 수 없습니다.

멤버십 API는 고정 이메일·UID 목록·Couple ID를 사용하지 않습니다. 서버가 생성한 `userSpaces/{uid}`와 `couples/{id}`로 권한을 확인합니다. 만료·일회성·동시 요청 처리는 [연결 구조](LIVE_CONNECTION.md)를 참고합니다.

초대 발급 응답의 원본 코드는 멱등 캐시에 넣지 않습니다. 응답을 잃어버린 경우 서버가 저장한 코드 해시를 복구하는 대신, 본인이 앱에서 새 코드를 발급합니다.
