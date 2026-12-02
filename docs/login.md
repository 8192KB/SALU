# SALU 인증 계약

이메일 로그인, Google OIDC, 네이버 OAuth2가 같은 Spring 세션 사용. 개인 자료 연결은 [저장 계약](personal-storage.md)

## API

| 경로 | 요청 | 응답 |
|---|---|---|
| `GET /api/csrf` | | 세션 masked token, headerName, no-store |
| `POST /api/auth/email-check` | JSON email, CSRF | `200 {available}`(가입한 이메일이면 false), 형식 오류 `400` |
| `POST /api/auth/signup` | JSON email, displayName, password(8자 이상), CSRF | `201`, 중복 `409` |
| `POST /api/auth/login` | form email, password, CSRF 헤더 | `200` id, email(nullable), displayName, storageContext, role / 실패 `401 LOGIN_FAILED` |
| `GET /api/auth/me` | | 로그인 회원 정보(displayName은 DB 현재 값), 비로그인 `401` |
| `PATCH /api/auth/me` | JSON displayName(1~50자), CSRF | `200` 회원 정보 |
| `POST /api/auth/password` | JSON currentPassword, newPassword(8자 이상), CSRF | `204`, 세션 ID 교체 / 현재 비밀번호 오류 `400 CURRENT_PASSWORD_INVALID` / 소셜 가입 계정 `409 PASSWORD_NOT_SET` |
| `POST /api/auth/password-reset` | JSON email, CSRF | 가입 여부와 무관하게 `202`. 메일 꺼짐 `503 MAIL_UNAVAILABLE` |
| `POST /api/auth/password-reset/confirm` | JSON token, newPassword, CSRF | `204` / 없는 토큰, 30분 경과, 사용한 토큰 `400 RESET_TOKEN_INVALID` |
| `POST /api/auth/logout` | CSRF | `204`, 세션 무효화, `SALU_SESSION` 삭제. GET 로그아웃 없음 |

- 비밀번호 변경과 재설정은 다른 기기 세션을 끊지 않음
- 재설정 메일은 ACTIVE이고 비밀번호가 있는 계정에만, 같은 계정 1분에 한 번. 새로 보내면 이전 링크 무효

## 화면 처리

- 변경 요청 전 CSRF 조회, 쿠키 자동 전송
- 성공 뒤 화면 전환을 토큰 재조회로 늦추지 않음. 재조회 일시 실패가 성공한 로그인과 로그아웃을 실패로 바꾸지 않음
- 비밀번호는 전송 후 입력칸에서 제거, localStorage와 로그 저장 없음
- 가입과 비밀번호 변경은 확인 칸이 같아야 요청, 입력 중 일치 여부 표시

## 세션

- cookie만 사용(URL jsessionid 제외), HttpOnly, SameSite=Lax
- 마지막 요청 기준 1시간 유지
- HTTPS에서는 `SALU_COOKIE_SECURE=true`
- 인증 성공 시 세션 ID 교체, 이전 CSRF 무효화
- 보호 요청마다 계정 상태 DB 재확인
- 로그인 조회는 단일 SELECT, 불필요한 쓰기 트랜잭션 없음

## 입력과 권한

- 로그인 query string 거부(URL 비밀번호 금지), 중복 파라미터, 이메일, BCrypt 72바이트 제한 검사
- 로그인, 가입, 이메일 확인, 비밀번호 변경과 찾기: 경로별 IP당 60초 30회 초과 시 `429`. `X-Forwarded-For` 불신
- IP 제한은 단일 서버 범위. 프록시, 분산 환경 방어는 별도 검증 필요
- 요청의 role, memberId로 권한을 주지 않음
- 역할은 `members.role`의 `USER`, `ADMIN`. 관리자 지정은 DB에서만, `/api/admin/**`은 ADMIN만
- 응답 `role`은 화면 표시용. DB 역할이 세션과 다르면 다음 요청에서 세션 종료 후 `401`
- ACTIVE 계정만 로그인. 없는 계정, 틀린 비밀번호, 비활성 계정은 같은 실패 응답

## 비밀번호 찾기 메일

- SMTP(`spring-boot-starter-mail`). `SALU_MAIL_HOST`, `SALU_MAIL_PORT`(기본 587, STARTTLS), `SALU_MAIL_USERNAME`, `SALU_MAIL_PASSWORD`, `SALU_MAIL_FROM`
- `SALU_MAIL_HOST`가 비면 발송 꺼짐. 로컬은 Mailpit, 시험 사이트는 Gmail 앱 비밀번호
- 링크 `{SALU_PUBLIC_ORIGIN}/password-reset#token=…`. `#` 뒤라 서버 로그와 Referer에 남지 않음, 화면이 읽은 뒤 주소에서 제거
- 토큰은 무작위 32바이트, DB(`password_reset_tokens`)에는 SHA-256 해시만. 30분, 1회
- 메일은 commit 뒤 별도 thread에서 전송. 실패는 응답에 영향 없고 로그에 종류만(주소, 토큰 제외)

## DB 장애

- 로그인 `503 AUTHENTICATION_UNAVAILABLE`, 기존 세션 요청 `503 DATABASE_UNAVAILABLE`
- 내부 DB 예외를 고정 예외로 바꿔 SQL과 비밀 값 노출 차단
- 장애 중에도 유효 CSRF로 로그아웃 가능
- 공개 health는 `503 HealthResponse` 유지

## 화면 계정 경계

- `/api/auth/me`의 `401`만 비로그인 처리. `503`, 연결 실패는 확인 불가로 보고 개인 초안 유지
- 늦은 응답이 최신 인증 결과를 덮지 않게 순서 검사
- 창 복귀 시 세션 재확인
- 로그인 뒤 게스트 자료는 사용자가 고를 때만 계정 공간으로 연결([저장 계약](personal-storage.md))
- 로그아웃, 계정 변경 시 해당 자료를 숨기고 다른 공간 표시
- 로그아웃 실패를 성공으로 표시하지 않음
- 예시 메모리는 개인 자료와 분리
- 회원 정보, CSRF, storageContext는 localStorage, sessionStorage 저장 금지
- `CSRF_INVALID`만 한 번 재조회 후 재전송. `ACCESS_DENIED`, 네트워크 실패는 자동 재전송 없음

## 소셜 로그인

- 이메일 로그인과 같은 세션, ROLE_MEMBER, ACTIVE, CSRF, 세션 교체 규칙
- `/api/auth/oauth2/providers`: client 설정이 완전한 제공자만. 없으면 버튼 숨김
- 흐름: `/api/auth/oauth2/authorize/{provider}` → `/api/auth/oauth2/callback/{provider}` → `/auth/complete`, 실패는 `/login?socialError=1`. 출발 전 기기 초안 저장 완료 대기
- 신원은 provider + subject. 이메일로 자동 병합하지 않음. 소셜 신규 회원의 이메일과 비밀번호는 nullable
- `/account` 계정 연결: CSRF, 현재 principal과 storageContext, 제공자, 5분 만료, OAuth state 검증. 다른 회원의 소셜 신원 이동 금지
- 설정: `.env.example`의 `SALU_GOOGLE_*`, `SALU_NAVER_*`, `SALU_PUBLIC_ORIGIN`. 제공자 콘솔에 `{PUBLIC_ORIGIN}/api/auth/oauth2/callback/google`(또는 `/naver`) 등록
- 비밀 값과 등록 정보는 Git 공유 금지
- 실제 제공자 동의와 콜백은 client 설정 뒤 별도 검증. 테스트 제공자 결과를 실제 계정 검증으로 주장하지 않음
- 참고: [Spring OAuth2/OIDC](https://docs.spring.io/spring-security/reference/servlet/oauth2/login/advanced.html), [Google 웹 서버 로그인](https://developers.google.com/identity/protocols/oauth2/web-server), [네이버 로그인 API](https://developers.naver.com/docs/login/api/api.md)

## 검증 기준

- 공통 규칙: [개발 계약](development-contract.md)
- 세션 ID 교체, 이전 세션과 CSRF 차단, 로그인 유지, 로그아웃 후 `401`
- 소셜 로그인과 계정 연결의 state, nonce, ACTIVE 상태, 연결 만료
- 잘못된 입력, 중복 파라미터, 긴 비밀번호, 비활성 계정, 인증 중 상태 변경
- 고정 실패 응답, 해시 비노출, IP 제한과 헤더 위조, DB 장애와 복구
- 다른 프로젝트의 role, memberId 신뢰, CSRF 예외, 평문 로그를 가져오지 않음
- DB 장애 검증은 분리해 SALU 전용 DB만 중단하고 반드시 복구
