# HAZEL 무료 운영 정책

2026-12-11: Workers 유료 구독이 없는 계정에서 앱용 API를 배포했습니다. Firebase는 사용자가 Spark 프로젝트를 준비했으며, CLI 관리자 인증과 서버 전용 자격 증명 연결 후 운영 적용을 마칩니다. 초대 코드 방식으로 연결하며 사용자 이메일을 미리 등록하지 않습니다. 결제 설정을 변경하지 않았습니다. 최신 연결 상태는 [실제 연결 문서](LIVE_CONNECTION.md)를 따릅니다. 아래는 최초 구축 시점의 정책 검토 기록입니다.

확인일: 2026-12-10. 현재 배포는 공개 GitHub 저장소와 GitHub Pages, 브라우저 로컬 저장, 개인 비상업용 Open-Meteo만 사용합니다. 유료 계정/카드/도메인/서버/외부 유료 API를 만들거나 연결하지 않았습니다.

| 서비스 | 정책과 운영 범위 |
| --- | --- |
| [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site) | GitHub Free 공개 저장소 배포. 웹 코드 공개와 개인 Firestore 자료 접근은 분리 |
| [Firebase Spark](https://firebase.google.com/pricing) | 현재 미연결. 결제 수단 없이 설정. Blaze 전환 금지 |
| [Cloud Firestore](https://firebase.google.com/docs/firestore/pricing) | 무료 쿼터: 1GiB 저장, 일별 50,000 읽기/20,000 쓰기/20,000 삭제. 초과 시 과금 업그레이드 대신 요청 축소 또는 기능 중단 |
| [Cloudflare Workers Free](https://developers.cloudflare.com/workers/platform/pricing/) | 현재 미배포. 일별 100,000 요청. 유료 플랜 전환 금지 |
| [SQLite Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) | 무료 플랜의 SQLite 클래스만 지정. 현재 미배포. 요청 제한/멱등 응답을 bounded storage로 관리 |
| [Open-Meteo](https://open-meteo.com/en/pricing) | 개인 비상업용, 하루 10,000회 한도. 도시별 30분 캐시와 백그라운드 요청 중지 |

서비스 정책은 변경될 수 있습니다. 무료 제공량이 영구히 동일하다고 보장하지 않습니다. 실제 Firebase와 Cloudflare 계정의 플랜은 사용자가 생성·연결한 뒤 직접 확인해야 합니다. 현재 이 계정들이 연결되었다고 보고하지 않습니다.

푸시는 미구현·미배포 상태입니다. 알림을 위해 Blaze, Cloud Functions, Cloud Storage, 유료 알림 서비스나 Apple Developer Program을 활성화하지 않습니다. 사진 업로드, GPS 추적, 자체 통화 서버는 제외합니다.
