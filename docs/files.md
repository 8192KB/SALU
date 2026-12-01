# 파일 안내

Git에 올라간 파일의 용도입니다. 2026-10-19 main 기준.

## 루트

| 파일 | 용도 |
|---|---|
| `README.md` | 기능 요약과 실행 방법 |
| `AGENTS.md` | AI 작업 지침(구조·트랜잭션·오류 처리 규칙) |
| `DESIGN.md` | 화면 디자인 기준(색·글자·배치·공통 패턴·문구) |
| `PRODUCT.md` | 제품 맥락(사용자·원칙·현재 범위) |
| `.env.example` | 환경 변수 목록. 실제 `.env`는 `scripts/init-env.py`로 만들고 공유하지 않음 |
| `compose.yml` | 개발용 MySQL을 Docker로 띄울 때 사용. `--profile search`를 붙이면 커뮤니티 검색용 Elasticsearch도 띄움 |
| `search/Dockerfile` | Elasticsearch에 한국어 분석기(nori)를 넣은 이미지 |
| `.agents/skills/`, `skills-lock.json` | AI 화면 디자인 skill |
| `.github/workflows/ci.yml` | PR마다 프론트 빌드·형식 검사, 백엔드 jar 빌드 |
| `.github/CODEOWNERS` | 서버·DB·문서·지침 변경에 저장소 관리자 승인 요구 |
| `.github/pull_request_template.md` | PR 작성 때 흐름·서버 규칙 확인 목록 |

## scripts

| 파일 | 용도 |
|---|---|
| `init-env.py` | `.env` 생성 |
| `init-backup-key.py` | 계정 백업 암호화 키 생성 |
| `backend-dev.sh` | `.env`를 읽어 백엔드 실행 |
| `create-dev-member.sh`, `CreateDevMember.java` | 개발용 로그인 계정 생성 |

## docs

| 파일 | 용도 |
|---|---|
| `development-contract.md` | 구조·화면 흐름·권한·트랜잭션 규칙 |
| `login.md` | 회원가입·로그인·세션·CSRF·소셜 로그인 규칙 |
| `personal-storage.md` | 기기 보관·ZIP·계정 암호화 백업 규칙 |
| `consultation-api.md` | 상담 요청·메시지·읽음 API 경로·응답·오류 |
| `notification-api.md` | 알림 API와 실시간 신호(WebSocket·STOMP) 연결 |
| `designer-api.md` | 디자이너 후기·찜·소속 이력 API |
| `ai-api.md` | AI 도우미(상담 글 다듬기·디자이너 찾기) API와 모델 연결 환경 값 |
| `payment-api.md` | 상담 요금 결제(토스페이먼츠)·취소·환불 API와 자동 취소 |
| `community-api.md` | 커뮤니티 글·댓글·도움돼요·신고·관리자 API |
| `feedback-api.md` | 운영자만 읽는 이용 의견 보내기·관리자 목록 API |
| `share-api.md` | 카카오톡 공유 링크 만들기와 로그인 없이 보고 답하는 API |
| `screen-flow.md` | 화면 목록·이동과 새 화면 추가 순서 |
| `files.md` | 이 문서 |

## backend (`backend/src/main/java/kr/salu`)

Controller는 입력·응답, Service는 업무 규칙·권한·트랜잭션, Mapper는 SQL을 맡습니다.

| 위치 | 용도 |
|---|---|
| `SaluApplication.java` | 시작점 |
| `config/SecurityConfig.java` | URL별 로그인 필요 여부·CSRF·세션·보안 오류 응답 |
| `auth/` | 로그인·로그아웃·회원가입(`SignupController`·`SignupService`), CSRF 토큰(`CsrfController`), 로그인 시도 제한(`LoginGuard`), 정지 회원 세션 끊기(`ActiveSessionGuard`), 세션 회원 정보(`MemberPrincipal`·`SessionMember`), 비밀번호 찾기 메일·토큰(`PasswordReset*`) |
| `auth/social/` | Google·네이버 로그인과 기존 계정 연결 |
| `member/` | 회원 조회 SQL |
| `backup/` | 로그인 회원의 암호화 자동 백업. 암호화(`BackupCrypto`), 자료 형식 검사(`BackupPayloadValidator`), 요청 크기 제한(`BackupBodyLimit`) |
| `directory/` | 미용실 등록, 디자이너 공개 프로필 목록·상세·내 프로필, 찜, 소속 이력 |
| `consultation/` | 상담 보내기·보낸/받은 목록·상세·첨부 사진·답변, 대화 메시지·읽음 위치 |
| `review/` | 상담 후기 쓰기·고치기·지우기, 디자이너 후기 목록 |
| `notification/` | 알림 저장·목록·읽음. 업무 transaction 안에서만 만듦 |
| `realtime/` | WebSocket·STOMP 연결(`WebSocketConfig`)과 commit 뒤 신호 전송(`RealtimePublisher`) |
| `community/` | 커뮤니티 글·사진·댓글·도움돼요·신고, 관리자 신고 처리·제재(`CommunityAdmin*`) |
| `feedback/` | 이용 의견 보내기와 관리자 목록. 커뮤니티와 따로 두고 관리자만 읽음 |
| `share/` | 카카오톡 공유 링크 만들기·보낸 공유 목록, 로그인 없이 링크로 요청 보기·답하기 |
| `payment/` | 상담 요금 결제. 토스 승인·취소 호출(`TossClient`), 승인·취소·환불·자동 취소(`PaymentService`) |
| `ai/` | AI 도우미. OpenAI 호환 모델 호출(`AiClient`), 요청 글 다듬기·디자이너 찾기·회원당 요청 제한(`AiService`), 디자이너 찾기에 넣을 내 기록 고르기(`AiRecords`, 계정 백업을 읽기만 함). 자체 테이블 없음 |
| `auth/StorageContext.java` | 다른 탭에서 계정이 바뀐 뒤의 저장 요청을 막는 헤더 검사 |
| `common/Inputs.java` | 글자 수·UUID·시각 형식 공통 검사 |
| `common/PhotoCheck.java` | 사진 형식·크기 검사(백업·상담·커뮤니티 공용) |
| `common/error/` | 모든 API의 공통 오류 응답(`{code, message}`) |
| `health/` | 서버·DB 상태 확인 |

| 위치 | 용도 |
|---|---|
| `resources/application.yml` | 서버 설정(DB·세션·업로드 크기·AI 모델 주소·메일 발송) |
| `resources/db/migration/V1~V18` | DB 테이블. V1 회원, V2 백업·소셜, V3 백업 사진, V4 미용실·디자이너, V5 상담, V6 회원 역할, V7 알림, V8 상담 메시지, V9 후기·찜·소속 이력, V10 커뮤니티, V11 답변 알림, V12 상담 사진 여러 장, V13 숨김·제재 알림, V14 미용실 위치, V15 비밀번호 찾기 토큰, V16 상담 요금·결제, V17 이용 의견, V18 카카오톡 공유 링크·답. 적용한 파일은 고치지 않고 새 번호로 추가 |
| `resources/personal-backup-schema.json` | 백업 자료 형식. `frontend/scripts/generate-backup-schema.mjs`로 생성 |
| `pom.xml`, `mvnw`, `Dockerfile` | 빌드·배포 이미지 |

## frontend (`frontend/src`)

| 파일 | 용도 |
|---|---|
| `main.tsx`, `App.tsx`, `vite-env.d.ts` | 시작점과 전체 화면 주소(라우트), Vite 환경 타입 |
| `workspace.tsx` | 실제 공간과 예시 체험(`/examples`) 주소 구분 |
| `main-navigation.tsx`, `page-navigation.ts` | 하단·상단 메뉴, 메뉴별 마지막 화면 기억, 보관된 화면 안에서의 이동 |
| `back-trail.ts` | 화면 위 뒤로 링크가 직전 화면으로 돌아가게 함 |
| `home-page.tsx` | 홈 |
| `record-pages.tsx` | 커트 기록 목록·작성·상세, 경과 작성 |
| `request-pages.tsx`, `consultation-pages.tsx` | 커트 준비(자료 선택 → 요청 작성 → 확인 → 저장), 디자이너 목록·프로필 |
| `consultation-flow.tsx` | 상담 요청 보내기·상담 내역·상세 |
| `share-request.ts` | 카카오톡 보내기 준비: 공유 링크 만들기, 요약 이미지·카드 이미지, 이미지 저장·링크 복사·다른 앱으로 보내기 |
| `share-sheet.tsx` | 준비 내용의 카카오톡 보내기 창 |
| `share-api.ts` | 공유 API 호출과 응답 확인 |
| `share-card.ts` | 보내기 창의 요약 이미지를 canvas로 그림 |
| `kakao-share.ts` | 카카오 JavaScript SDK를 불러와 카카오톡 공유 카드를 보냄 |
| `shared-pages.tsx` | 로그인 없이 여는 `/s/:token` 답하기 화면과 고객의 카카오톡으로 보낸 상담 화면 |
| `received-consultations.tsx` | 디자이너가 받은 상담 목록·상세·답변 |
| `consultation-conversation.tsx` | 보낸·받은 상담 상세의 메시지 목록·보내기·읽음 표시 |
| `consultation-review.tsx` | 상담 후기 쓰기·고치기·지우기, 받은 상담의 후기, 디자이너 프로필의 후기 목록 |
| `designer-api.ts` | 후기·찜·소속 이력 API 호출 |
| `designer-favorites.ts`, `designer-parts.tsx` | 찜한 디자이너 상태, 디자이너 상세의 찜 버튼·소속 이력 |
| `designer-specialties.tsx` | 전문 분야 시술 항목 목록, 고르기 칸, 디자이너 찾기 추천 순서(맞는 항목 수·후기 점수) |
| `more-page.tsx` | 하단 메뉴 더보기 화면 |
| `community-pages.tsx`, `community-api.ts` | 커뮤니티 목록·상세·글쓰기·내 글과 API 호출 |
| `feedback-pages.tsx`, `feedback-api.ts` | 이용 의견 보내기·완료 화면과 API 호출(관리자 목록 화면은 `admin-pages.tsx`) |
| `admin-pages.tsx`, `admin-api.ts` | 관리자 신고 처리·회원 제재·받은 이용 의견 화면과 API 호출 |
| `notifications.tsx` | 머리글 알림 버튼과 알림 목록. 알림 종류별 문구와 이동할 화면 |
| `consultation-store.tsx` | 상담 자료 저장소. 예시는 메모리, 실제 공간은 서버 |
| `consultation-api.ts` | 상담 API 호출 |
| `realtime.tsx` | 실시간 신호 연결(로그인한 동안 하나)과 신호·재연결 때 화면 자료 다시 불러오기(`useLiveRefresh`) |
| `directory-page.tsx` | 내 디자이너 프로필·매장 등록 |
| `ai-assist.tsx` | AI 도우미: 상담 요청 글 다듬기, AI 상담(`/ai`) |
| `payment.tsx` | 상담 요금 결제: 토스 결제창 열기, 결제 성공·실패 화면, 보낸 상담의 결제·취소 영역 |
| `salon-map.tsx` | 매장 위치: 주소 검색(Daum 우편번호)·좌표 찾기, 디자이너 상세의 카카오맵 |
| `directory.ts`, `directory-cache.ts` | 미용실·디자이너 목록 불러오기와 캐시 |
| `storage-page.tsx` | 기록 저장 상태·ZIP 백업·복원 |
| `completion.tsx` | 저장·전달 완료 공통 화면 |
| `tab-draft.ts` | 보내기 전 글·후기·답변·댓글·메시지 입력을 이 탭에 보관(세션이 끊겨 다시 로그인하거나 새로고침해도 이어 씀, 직접 로그아웃하면 지움) |
| `auth/` | 로그인·회원가입·비밀번호 찾기·내 계정 화면(`pages.tsx`), 로그인 상태(`context.tsx`), 인증·백업·디렉터리 API 호출(`api.ts`) |
| `components.tsx`, `fields.tsx`, `date-field.tsx`, `dialog.tsx`, `photo-viewer.tsx`, `animated-details.tsx`, `material-choice.tsx`, `feedback.tsx` | 공통 UI(제목·뒤로 링크·입력칸·달력·확인 창·사진 확대·접기·자료 선택 카드·알림) |
| `theme.tsx` | 밝게·어둡게 설정 |
| `styles.css`, `interface.css`, `consultation.css`, `theme.css` | 화면 스타일과 색 |

### `frontend/src/prototype` — 기록 자료와 저장

| 파일 | 용도 |
|---|---|
| `types.ts` | 기록·경과·사진·준비 자료 타입 |
| `storage-model.ts` | 저장 자료 형식(zod)과 변환 |
| `personal-store.ts` | 브라우저 IndexedDB 보관, 로그인 전 기록을 계정으로 옮기기 |
| `cloud-sync.tsx` | 로그인 후 서버 암호화 백업과 동기화 |
| `zip-backup.ts` | ZIP 백업 만들기·복원, 사진 크기 검사 |
| `photo-fit.ts` | 기록 저장·상담 전송 전 사진 줄이기(긴 변 1,600px) |
| `memory-repository.ts` | 기록 추가·수정 규칙(입력 검사) |
| `context.tsx` | 기록·초안을 화면에 제공 |
| `request-flow.ts` | 커트 준비 초안과 주소 |
| `fixtures.ts` | 예시 체험 자료(지우 디자이너 등) |
| `dates.ts`, `ids.ts` | 날짜 표시, ID 생성 |

### 그 밖

| 파일 | 용도 |
|---|---|
| `public/images/` | 예시 체험 사진 |
| `public/favicon.ico`, `public/icons/` | 브라우저 탭 아이콘과 홈 화면 앱 아이콘(192·512, 아이폰용 180) |
| `public/manifest.json` | 홈 화면에 추가했을 때의 앱 이름·아이콘·색. 오프라인 동작·푸시는 없음 |
| `public/og.png` | 카톡·문자에 주소를 붙였을 때 보이는 미리보기 이미지(1200×630). `index.html`의 `og:` 태그가 가리킴 |
| `scripts/generate-backup-schema.mjs` | 백업 자료 형식을 backend용 JSON schema로 생성 |
| `nginx.conf`, `Dockerfile` | 배포 이미지의 웹 서버. `og:image`를 접속한 주소의 절대 주소로 바꿔 줌 |
| `vite.config.ts`, `tsconfig*.json`, `.prettierrc.json` | 빌드·형식 설정 |
