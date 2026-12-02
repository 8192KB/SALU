# SALU

커트 기록으로 시작하는 헤어 디자이너 1:1 상담 웹 서비스

## 기능

| 기능 | 내용 |
|---|---|
| 커트 기록 | 커트 직후부터 며칠 뒤까지 사진과 불편한 점 |
| 커트 준비 | 지난 기록에서 고른 자료로 상담 요청 정리 |
| 상담 | 기록 첨부 요청, 답변, 실시간 메시지, 알림, 별점과 후기 |
| 카카오톡 공유 | 비회원 디자이너의 링크 답변, 고객 상담 내역에 기록 |
| 디자이너 프로필 | 후기, 소속 이력, 카카오맵 매장 위치, 전문 분야, 상담 요금 |
| 결제 | 토스페이먼츠 테스트 결제, 답변 전 취소와 72시간 무답변 환불 |
| AI 글 다듬기 | 상담 요청 문장 정리, 디자이너 예상 질문 |
| 커뮤니티 | 사례와 질문 글, 댓글, 신고, 한국어 검색 |
| 저장 | 비로그인 기기 저장, 로그인 시 서버 암호화 백업 |

## 구조

```
frontend/   React, TypeScript, Vite
backend/    Spring Boot, MyBatis (Controller → Service → Mapper → MySQL)
docs/       API 계약, 화면 흐름
```

- 서버 코드: `backend/src/main/java/kr/salu/` 기능별 폴더
- DB 테이블: `backend/src/main/resources/db/migration`, 서버 시작 시 자동 적용
- 파일 안내: [docs/files.md](docs/files.md)

## 실행

필요 환경: Java 17, Node.js 22.22 이상, Python 3, Docker

```bash
# 환경 파일, 백업 암호화 키 생성 (최초 1회)
python3 scripts/init-env.py
python3 scripts/init-backup-key.py

# MySQL (127.0.0.1:3307)
docker compose up -d --wait db

# 백엔드 (127.0.0.1:8081)
set -a; source .env; set +a
cd backend && ./mvnw spring-boot:run
```

```bash
# 프론트엔드 (새 터미널)
cd frontend && npm ci && npm run dev
```

접속 주소: `http://127.0.0.1:5174`

| 설정 | 위치 |
|---|---|
| 직접 설치한 MySQL | `.env`의 `SALU_DB_*` |
| 커뮤니티 검색 | `docker compose --profile search up -d --wait`, `.env`의 `SALU_SEARCH_URL` |
| AI, 결제, 소셜 로그인 키 | [.env.example](.env.example) |
| 카카오맵, 카카오톡 공유 키 | 빌드 환경 변수 `VITE_KAKAO_MAP_KEY` |

## 빌드

```bash
(cd frontend && npm run build)
(cd backend && ./mvnw -Dmaven.test.skip=true package)
```

## 문서

- [개발 계약](docs/development-contract.md)
- [로그인](docs/login.md), [기기 저장과 백업](docs/personal-storage.md)
- API: [상담](docs/consultation-api.md), [카카오톡 공유](docs/share-api.md), [알림](docs/notification-api.md), [디자이너](docs/designer-api.md), [커뮤니티](docs/community-api.md), [AI](docs/ai-api.md), [결제](docs/payment-api.md), [이용 의견](docs/feedback-api.md)
- [화면 흐름](docs/screen-flow.md), [디자인 기준](DESIGN.md)
