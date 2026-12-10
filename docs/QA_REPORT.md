# HAZEL QA

검증일: 2026-12-10. 로컬 체험 데이터와 `demo-hazel` 에뮬레이터만 사용했습니다.

| 검사 | 결과 |
| --- | --- |
| 프론트엔드 TypeScript + Vite production build | 통과 |
| Worker TypeScript | 통과 |
| 시간/만료/경유점 단위 테스트 | 7개 통과 |
| Firestore Emulator 보안 규칙 | 6개 통과 |
| Playwright Chromium 브라우저 테스트 | 4개 통과 |
| 375/390/393/430px 가로 넘침 | 없음 |
| 일기 CRUD·임시 저장·새로고침 보존 | 통과 |
| 공동 종일 일정·새로고침 보존·JSON 다운로드 | 통과 |
| 상태 선택·통화 ON/OFF 독립 동작 | 통과 |
| 미국 DST gap/중복 시각·종일/자정 경계 | 통과 |
| 프로덕션 의존성 보안 감사 | 취약점 0개 |

스크린샷: `screenshots/hazel-mobile.png`, `hazel-desktop.png`, `window-mobile.png`, `diary-mobile.png`, `calendar-mobile.png`. 방 이미지가 로딩되고 작은 아바타와 독립된 야간 창문 합성이 표시되는 것을 직접 확인했습니다.

보안 검사는 비인증·미등록 UID 차단, 멤버 추가 금지, 다른 사람 상태 수정 금지, 자신의 유효 상태 변경, 잘못된 활동 차단, 일기 읽기/작성자 위조/수정/삭제, 개인/공동 일정 권한, 서버 전용 컬렉션 접근 차단을 포함합니다.

미검증: 실제 Firebase 로그인과 두 사용자 실시간 동기화, Workers 배포와 실제 API 통합, 푸시 알림, iOS 실기기 홈 화면·잠금화면·단축어, 모든 가구에 대한 정교한 충돌/깊이 정렬. 브라우저 테스트는 Open-Meteo 응답을 고정하여 안정화했으며, 실제 API 연결의 성공 여부와 구분합니다.

정상 `npm test`는 로컬 에뮬레이터가 없으면 보안 검사를 건너뜁니다. 위의 6개 보안 검사는 별도로 Emulator를 실행하여 실제 통과를 확인한 결과입니다. 최종 배포 결과는 GitHub Actions와 실제 웹 주소에서 확인합니다.
