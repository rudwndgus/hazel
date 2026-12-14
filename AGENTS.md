# HAZEL 배포 절차

- 기존 계정과 데이터, Firebase Spark 및 Cloudflare Workers Free를 유지한다. 유료 플랜이나 결제 수단을 추가하지 않는다.
- 변경 후 커밋과 푸시 전에 npm ci, npm ls --depth=0, npm test, npm run build 순으로 검증한다. .github/workflows/deploy.yml의 Ubuntu 및 Node 환경에서 로컬 전용 환경 변수 없이 테스트하고 빌드에만 Pages 설정을 전달한다.
- npm run check:worker, npm run test:rules, npm run test:e2e를 실행한다. 테스트를 삭제하거나 강제로 건너뛰지 않는다. 실패하면 원본 로그를 분석하고 수정 후 다시 검증한다.
- 검증이 모두 통과한 작업만 커밋하고 푸시한다. 해당 커밋의 GitHub Actions build와 deploy가 모두 성공하고 실제 Pages에서 변경된 파일이 제공되는지 확인한 후 완료를 보고한다.
- README에는 웹앱 링크만 유지한다.
