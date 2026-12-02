# SALU 작업 기준

## 시작 전

- 개인 AI 지침(`~/.agents/AI_INSTRUCTIONS.md`, `~/.agents/HOST.md`, Codex는 `~/.codex/AGENTS.md`)이 있으면 먼저 확인
- 로컬 `.local/AGENTS.md`가 있으면 개인 검증 절차 적용
- `docs/development-contract.md`와 해당 기능의 로컬 검증 기록 확인

## 범위

- README 기능 표와 GitHub Issue #15에서 맡은 기능만 구현. 새 기능, 메뉴, 테이블은 조원과 합의해 #15에 적은 뒤 작업
- 개인 기록은 `docs/personal-storage.md`, 서버 API는 `docs/*-api.md` 계약 적용
- 예시 체험은 메모리 전용
- 소셜 로그인은 실제 제공자 client 설정과 동의를 확인하기 전까지 미완료

## 서버 규칙

- Controller는 입력과 응답, Service는 업무 규칙과 소유권, 트랜잭션, Mapper는 SQL
- URL 인증과 역할 규칙은 `SecurityConfig`, 자원 소유권과 상담 참여자 검사는 Service
- 오류는 `SecurityConfig`(filter)와 `GlobalExceptionHandler`(MVC)에서 같은 ApiError JSON으로. Controller별 try-catch, redirect, 별도 오류 형식 금지
- 여러 DB 변경은 Service의 `@Transactional`로 묶고 proxy 경유 호출. 조회 전용은 필요 시 `readOnly=true`, checked exception 롤백은 `rollbackFor` 명시
- 오류를 성공 응답으로 바꾸지 않음. 조건부 UPDATE 0행, 중복 key도 실패
- 파일, HTTP, STOMP는 DB 롤백 대상이 아님. 실시간 신호는 `RealtimePublisher`(commit 뒤), 알림은 `NotificationService.create`(업무 트랜잭션 안)로만
- 로그인 변경 전 `docs/login.md` 확인. 요청의 role, memberId 사용 금지. ACTIVE 상태, 전체 CSRF, 세션 교체, JSON 실패 계약 유지
- API 경로, 필드, 오류를 바꿀 때는 코드보다 `docs/*-api.md`를 먼저 수정
- `.env`, 비밀번호, 원문 요청, SQL 오류를 응답, 로그, Git에 넣지 않음
- 적용한 Flyway migration 수정, 다른 프로젝트나 기존 DB 초기화 금지

## 테스트와 확인

- 테스트, Playwright, 검증 도구, Linux 전용 DB 도구, NAS 설정은 로컬 전용(Git 제외)
- MySQL 커밋과 롤백 검증은 `salu_test`와 fixture 사용. 테스트 메서드에 `@Transactional`을 붙이지 않음
- 테스트용 API, 테이블, 보안 완화는 `src/test`에만
- 공통 동작 변경은 빌드뿐 아니라 실제 서버, DB, 브라우저에서 확인. 화면 확인, 인증 확인, 저장과 API, DB 확인을 구분하고 예시 화면 통과를 서버 저장 확인으로 주장하지 않음

## 함께 작업할 때

- 기능마다 Issue를 만들지 않음. 작업 하나에 branch 하나(`fix/<이름>`, `feat/<이름>`), main 직접 push 없이 PR로 merge
- 새 화면과 이동은 `docs/screen-flow.md`를 먼저 수정. 제목, 뒤로 링크, 완료 화면은 `PageHeading`, `BackLink`, `completion.tsx` 사용
- 화면 작업은 `DESIGN.md`, `PRODUCT.md` 기준, `frontend/src/theme.css` 토큰 사용. 디자인 skill도 이 기준 안에서만
- `backend/`, migration, `docs/`, 작업 지침은 CODEOWNERS 승인 필요. 화면 작업에서 서버 코드를 함께 고치지 않음
- 다른 프로젝트 코드는 로직만 참고. 피할 점은 `docs/development-contract.md`의 `피할 구현 방식`

## Git에 두는 문서

- README, `docs/files.md`, 작업 지침, `DESIGN.md`, `PRODUCT.md`, skill, PR 템플릿, 개발과 인증, 저장 계약, API 계약, 화면 흐름만
- 파일을 추가, 삭제, 이동하면 `docs/files.md` 갱신
- 진행 상황, 할 일, 기능 검토, 구버전, 배포 안내, 발표 메모는 로컬 보관. 새 공유 문서는 `.gitignore` 허용 목록에 추가
