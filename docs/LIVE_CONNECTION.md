# HAZEL 실제 연결 · 2026-12-11

## 현재 배포 구성

- 프론트엔드: https://rudwndgus.github.io/hazel/
- Firebase project: `hazel-8d9a1` (사용자가 생성한 Spark 프로젝트)
- 공간 ID: `hazel-home`
- Cloudflare Worker: https://hazel-api.jh122975.workers.dev
- Workers 유료 구독이 없는 계정을 확인한 뒤 배포했습니다. 결제 설정을 변경하지 않았습니다.
- GitHub Actions 변수로 Firebase 공개 웹앱 설정과 API URL을 연결했습니다. 서버 비밀키나 이메일 허용 목록은 소스와 빌드에 포함하지 않습니다.

## 실제 Firebase 적용에 남은 필수 단계

Firebase CLI는 아직 로그인되지 않았습니다. 로그인 완료 후 아래 보안 규칙과 색인을 실제 프로젝트에 배포하고, 두 사람의 이메일로 공간을 초기 설정해야 합니다. 현재 문서는 그 작업을 완료했다고 보고하지 않습니다. Firebase Authentication의 승인된 도메인에 `rudwndgus.github.io`도 추가해야 합니다.

```sh
npx firebase-tools@15.39.0 deploy --only firestore:rules,firestore:indexes --project hazel-8d9a1
```

두 사람의 이메일을 받은 뒤 관리자 권한으로 `couples/hazel-home`에 다음 구조를 만듭니다. 아래 이메일은 형식을 설명하는 가상 값이며 실제 프로젝트에 사용하지 않습니다.

```json
{
  "memberEmails": ["first@example.test", "second@example.test"],
  "memberIds": [],
  "memberBindings": {}
}
```

이미 이 공간이나 사용자 기록이 있다면 초기값으로 덮어쓰지 않고 먼저 현재 멤버십과 데이터를 확인합니다. 실제 이메일·비밀번호·인증 코드·CLI 자격 증명은 Git에 넣지 않습니다.

## 두 사람의 연결 순서

1. 같은 웹앱 주소에서 각자 본인의 이메일로 계정을 만듭니다.
2. 받은 인증 메일의 링크를 열고 앱에서 ‘인증 완료했어요’를 누릅니다.
3. 이름과 도시를 정하고 ‘연결하기’를 누릅니다.
4. 두 번째 사용자가 같은 과정을 마치면 서로의 방·메모·일정을 볼 수 있습니다.

이메일은 미리 등록한 두 주소만 허용됩니다. 인증하지 않은 이메일, 초대받지 않은 이메일, 같은 이메일을 사용하는 다른 UID, 세 번째 사용자는 공간에 참여할 수 없습니다. 멤버 목록과 프로필은 하나의 트랜잭션으로 생성하며 클라이언트에서 기존 연결을 바꾸거나 지울 수 없습니다.

## 저장과 API

메모·일정은 Firestore에 저장하고 onSnapshot으로 반영합니다. 상태·통화 가능 변경은 Firebase ID 토큰을 Cloudflare로 전달하고, Worker가 토큰과 멤버십을 확인한 뒤 같은 사용자 자격으로 Firestore에 기록합니다. Firestore 보안 규칙이 서버 경유 쓰기에도 그대로 적용됩니다. 시간 필드는 Firestore `REQUEST_TIME`으로 저장합니다.

일반 앱 동작에 Firebase 서비스 계정 Private Key는 필요하지 않습니다. 단축어 전용 자격 증명과 푸시는 별도 기능이며 아직 연결하지 않았습니다. 해당 기능이 동작하거나 알림이 전달됐다고 표시하지 않습니다.

프로덕션에는 로컬 체험 데이터로의 fallback이 없습니다. `VITE_LOCAL_ONLY=true`는 Vite 개발 환경의 자동 테스트에서만 동작하며 production에서는 무시합니다. 과거 로컬 기록을 실사용 계정으로 자동 복사하거나 실제 Firestore 기록을 샘플로 덮어쓰지 않습니다.

## 검증 상태

- Firebase 공개 웹 설정 정상 응답, 비인증 Firestore 접근 403.
- Worker health 200, 인증 없는 요청 401, 잘못된 토큰 401, 잘못된 origin 403.
- Firestore Emulator: 접근 제어·개별 이메일/UID 연결·원자적 가입·멤버 간 실시간 상태/노트 전파 테스트 8개 통과.
- 실제 두 사람의 로그인·초대 이메일 등록·운영 DB 쓰기·운영 API 인증 요청·기기 간 동기화는 Firebase 인증 및 공간 초기 설정 후 검증합니다.

## 이번 UI 변경

일기 탭은 ‘노트’로 바꿨습니다. 제목과 기분은 선택 사항이고 내용만으로 저장할 수 있습니다. 창문 위 감성 문구와 여백을 제거하고, 배경을 연한 세이지로 바꿨습니다. 문서 전체 대신 앱 내부만 스크롤되며 상단·하단에서 추가 스크롤이 이어지지 않습니다. 로그인 화면과 열린 바텀시트는 각 영역 안에서 스크롤합니다. 실제 iPhone에서의 관성·바운스 동작은 기기 확인이 필요합니다.
