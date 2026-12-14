# HAZEL Firebase 설정

현재 연결 방식은 **회원가입 → 공간 만들기 → 초대 코드/링크 수락**입니다. 이메일·UID·Couple ID를 사전 등록하거나 Firestore에 수동 멤버십을 만들 필요가 없습니다.

최신 아키텍처와 진행 상태는 [실제 연결 문서](LIVE_CONNECTION.md)를 따릅니다.

## Spark 프로젝트

Firebase Console에서 `hazel-8d9a1`을 열고 Spark를 유지합니다. Firestore와 이메일/비밀번호 Authentication을 사용합니다. 승인된 도메인에 `rudwndgus.github.io`를 추가합니다. 결제 계정, Blaze, Functions, Storage는 사용하지 않습니다.

GitHub Actions Variables에는 다음 **공개 웹앱 설정**만 저장합니다.

```text
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_APP_ID
VITE_API_URL
```

고정 `VITE_COUPLE_ID`는 사용하지 않습니다. 각 사용자는 본인의 `userSpaces/{uid}`에서 서버가 연결한 Couple ID를 받습니다.

## 관리자 인증과 규칙 배포

2026-12-14 운영 보안 규칙·색인·승인 도메인·Cloudflare 서버 권한 설정을 완료했습니다. 실제 운영 검증 결과는 [연결 문서](LIVE_CONNECTION.md)와 [QA](QA_REPORT.md)에 기록했습니다. 아래 명령은 이후 재인증/배포 시 사용합니다.

```sh
npx firebase-tools@latest login --interactive
npx firebase-tools@15.39.0 deploy --only firestore:rules,firestore:indexes --project hazel-8d9a1
```

로컬 PC에서는 CLI가 안내하는 Google 로그인 링크를 열면 localhost 콜백으로 자동 완료됩니다. localhost에 접근할 수 없는 원격 환경에서만 `--no-localhost`를 사용합니다. 서버 Private Key를 사용자에게 채팅으로 보내달라고 요청하거나 저장소에 기록하지 않습니다. 서버 계정의 자격 증명은 Cloudflare Secrets에만 전달합니다.

## 테스트

Java 21 이상에서 다음 명령을 실행합니다. 테스트는 실제 프로젝트나 결제 계정을 사용하지 않습니다.

```sh
npm run test:rules
```

비인증·다른 UID·다른 공간 접근, 서버 전용 초대/멤버십 쓰기 차단, 작성자 권한, 초대 만료/일회성/동시 수락, 공간 연결 후 실시간 전파를 검사합니다. `npm test`만 실행하면 Emulator가 필요한 검사는 건너뜁니다.
