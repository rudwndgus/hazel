# HAZEL 알림

## 휴대폰에서 켜기

각자 로그인한 뒤 설정 → 알림 → **알림 받기**를 누르고 기기의 알림 요청을 허용합니다. **확인 알림 보내기**로 해당 기기의 연결을 확인할 수 있습니다. 기기마다 한 번씩 설정합니다.

iPhone·iPad는 iOS/iPadOS 16.4 이상에서 Safari 공유 메뉴 → **홈 화면에 추가**를 선택하고, 추가된 HAZEL을 열어 설정합니다. 일반 브라우저 탭에는 홈 화면 추가 안내를 표시합니다. Android는 알림을 지원하는 Chrome에서 설정할 수 있습니다. 집중 모드, 방해 금지, 잠금화면 알림과 브라우저/OS 설정은 사용자가 조정합니다.

## 알림이 오는 경우

- 상대방이 활동을 실제로 바꿨을 때. 같은 상태를 다시 저장하면 보내지 않습니다.
- 상대방이 통화 가능 상태를 켜거나 껐을 때. 만료된 통화 가능 상태를 다시 켜는 경우도 포함합니다.
- 본인이 ‘확인 알림 보내기’를 눌렀을 때는 현재 기기로만 전송합니다.

앱이 닫힌 상태에서도 Service Worker가 알림을 표시하며, 알림을 누르면 HAZEL 창문으로 이동합니다. 자동 만료 시각 도달만으로 별도 알림을 보내지는 않습니다. 잠금화면에는 상대방 이름과 상태가 표시될 수 있습니다.

## 무료 서버 연결

Cloudflare Workers Free에서 표준 Web Push를 직접 사용합니다. VAPID 서명과 RFC 8291 aes128gcm 암호화는 `@block65/webcrypto-web-push` 2.0.0을 사용합니다. Firebase Cloud Functions, Blaze, 별도 유료 푸시 서비스는 사용하지 않습니다.

서명 키 `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`는 Cloudflare Secrets에 보관하며 개인 키를 파일/저장소/프론트엔드에 넣지 않습니다. 공개 키는 `/v1/push/config`로 브라우저에 전달합니다. 이미 발급한 구독을 유지하기 위해 재배포 시 키를 새로 만들지 않습니다.

기기 구독은 서버 전용 `pushDevices/{endpointHash}`에 UID·Couple ID와 함께 저장하고, 사용자별 최대 5개 기기를 지원합니다. 다른 계정으로 등록된 같은 기기, 해제된 공간, 이전 공간의 기기에는 보내지 않습니다. 로그아웃/본인의 연결 해제 시 현재 기기를 구독 해제합니다. 서비스가 만료 응답(404/410)을 보낸 구독은 정리합니다. Google/Mozilla/Apple/Windows의 HTTPS 푸시 도메인만 허용하고 리다이렉트를 따르지 않습니다.

상태 저장과 알림 전송은 분리되어 푸시 장애가 상태 저장을 실패시키지 않습니다. 수신자 Durable Object는 현재 두 사람의 멤버십을 다시 확인하고 이벤트 중복을 방지합니다. 알림 유효기간은 180초입니다. 수신 허용, 네트워크, OS 정책에 따라 실제 표시가 달라질 수 있으며, 전송 서비스의 접수와 휴대폰 표시를 구분합니다.

## API

- `GET /v1/push/config`: 공개 VAPID 키
- `POST /v1/push/subscribe`: `{ subscription }`
- `POST /v1/push/status`: `{ endpoint }`
- `POST /v1/push/unsubscribe`: `{ endpoint }`
- `POST /v1/push/test`: `{ endpoint }`

공개 키를 제외한 API는 이메일 인증된 Firebase ID 토큰과 멱등 키가 필요합니다. 단축어 토큰은 구독/확인 알림 API를 사용할 수 없습니다. 서버 내부 알림 경로는 외부에서 접근할 수 없습니다.

## 확인 범위

암호화 페이로드를 실제 수신자 ECDH 키로 복호화하여 한국어 알림을 확인했고, VAPID 헤더·중복 방지·만료 구독 정리·공간 변경과 소유권 변경 차단·전송 실패 처리를 검사했습니다. 사용자 동작에서의 권한 요청 순서, 거절 후 미등록, 등록 실패 복구, 로그아웃 시 구독 해제, Service Worker 표시/클릭, 설정 UI와 iPhone 설치 안내도 검사했습니다. 브라우저 UI 테스트는 별도 fixture와 권한 모형을 사용합니다. 실제 iPhone/Android 잠금화면 표시는 사용자의 기기에서 확인 알림으로 확인해야 합니다.

참고: [Apple Web Push 안내](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), [사용한 Web Push 구현](https://github.com/block65/webcrypto-web-push).
