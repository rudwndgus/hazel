# HAZEL Firebase 연결

현재 프로젝트 `hazel-8d9a1`의 이메일 인증·두 사용자 연결 절차는 [실제 연결 안내](LIVE_CONNECTION.md)를 따릅니다. 아래는 최초 연결 준비 시점의 관리자 UID 등록 방식에 대한 참고 문서입니다. 현재 UI는 사전 허용된 두 이메일이 인증 후 각자 프로필을 연결하도록 변경되었습니다.

## 무료 프로젝트 준비

1. Firebase Console에서 새 프로젝트를 생성하고 **Spark**를 유지합니다. Google Analytics는 이 앱에 필요하지 않습니다.
2. 결제 계정이나 카드를 연결하지 않습니다. Blaze, Functions, Storage는 사용하지 않습니다.
3. Authentication에서 이메일/비밀번호 제공업체를 활성화하고 두 사람의 계정만 관리자가 생성합니다.
4. 두 UID를 메모합니다. 공개 회원가입 기능은 제공하지 않습니다.
5. Cloud Firestore를 생성합니다. 테스트 모드 공개 규칙은 사용하지 않습니다.
6. 웹앱을 등록하여 공개 클라이언트 설정을 가져옵니다.

## 보안 규칙 배포

Node.js 24와 Firebase CLI로 본인 계정에 로그인한 뒤 실행합니다.

```sh
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules,firestore:indexes --project YOUR_SPARK_PROJECT_ID
```

프로젝트 과금 설정을 변경하는 명령은 필요하지 않습니다. 두 사용자 프로필과 커플 멤버십은 Firebase Console의 신뢰할 수 있는 관리자 환경에서 생성합니다. 클라이언트는 새 멤버를 만들거나 `memberIds`를 변경할 수 없습니다.

`couples/YOUR_COUPLE_ID`:

```json
{"memberIds":["FIRST_UID","SECOND_UID"]}
```

`couples/YOUR_COUPLE_ID/members/FIRST_UID` 및 두 번째 UID 문서를 만듭니다. 아래는 **가상 예시**입니다. `statusUpdatedAt`, `serverUpdatedAt`은 Console의 timestamp 타입으로 생성합니다. 문서에 `id` 필드는 넣지 않습니다.

```json
{
  "name":"나",
  "city":"New York",
  "country":"United States",
  "timezone":"America/New_York",
  "latitude":40.7128,
  "longitude":-74.006,
  "color":"#789abf",
  "avatar":0,
  "activity":"idle",
  "statusUpdatedAt":"CONSOLE_TIMESTAMP_TYPE",
  "callAvailable":false,
  "availableUntil":null,
  "message":"나 지금 통화 가능해!",
  "serverUpdatedAt":"CONSOLE_TIMESTAMP_TYPE"
}
```

두 번째 프로필은 Seoul / South Korea / Asia/Seoul / 위도 37.5665 / 경도 126.978 등을 설정할 수 있습니다. 실제 사용 도시로 수정하세요. 각 프로필에서 알 수 없는 추가 필드를 넣으면 엄격한 쓰기 규칙이 업데이트를 거절할 수 있습니다.

## GitHub Pages 연결

저장소 Settings → Secrets and variables → Actions → **Variables**에 다음 공개 웹 설정을 추가합니다.

```text
VITE_FIREBASE_API_KEY
VITE_FIREBASE_AUTH_DOMAIN
VITE_FIREBASE_PROJECT_ID
VITE_FIREBASE_APP_ID
VITE_COUPLE_ID
```

이 값은 웹 브라우저에 전달되는 공개 설정입니다. 관리자 Private Key와 구분하세요. `.env.example`을 `.env`로 복사해서 로컬에서 먼저 검증할 수도 있습니다. `.env`는 Git에서 제외됩니다. Firebase Authentication의 Authorized domains에 `rudwndgus.github.io`와 로컬 테스트 도메인을 등록합니다.

값을 모두 설정하고 Deploy HAZEL workflow를 다시 실행하면 로그인 모드가 활성화됩니다. 두 계정으로 각각 로그인하여 서로의 상태와 기록이 반영되는지 확인해야 합니다. 한 설정이라도 빠져 있으면 체험 모드로 유지됩니다.

## 보안 규칙 테스트

Java 21 이상을 설치한 로컬 개발 환경에서 실행합니다. 실제 Firebase 프로젝트나 결제 계정이 필요하지 않습니다.

```sh
npm run test:rules
```

`demo-hazel` Emulator에서 비인증·제3자 접근, 다른 사람 상태 수정, 일기 작성자 위조, 개인 일정 수정, 공동 일정 권한, 서버 전용 데이터 접근을 검사합니다. 단순 `npm test`에서는 에뮬레이터 없이 보안 규칙 검사가 건너뛰어집니다.
