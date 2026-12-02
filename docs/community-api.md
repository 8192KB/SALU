# 커뮤니티 API 계약

커트 사례와 고민 질문 글, 댓글, 도움돼요, 신고. 서버는 개인 기록 원본을 읽지 못하므로 글을 올릴 때 화면이 고른 커트 정보와 사진을 복사해 전송

- 서버: `community` 패키지, `V10__community.sql`, `V13__moderation_notifications.sql`
- 화면: `community-api.ts`(타입 포함), `community-pages.tsx`(더보기에서 진입), 관리자는 `admin-api.ts`, `admin-pages.tsx`(더보기 `신고 처리`)

| 하는 일 | 요청 | 사용자 |
|---|---|---|
| 글 목록, 검색 | `GET /api/community/posts` | 누구나 |
| 글 상세 | `GET /api/community/posts/{id}` | 누구나 |
| 글 사진 | `GET /api/community/posts/{id}/photos/{position}` | 누구나 |
| 댓글 목록 | `GET /api/community/posts/{id}/comments` | 누구나 |
| 내 글 | `GET /api/my/community-posts` | 로그인 회원 |
| 내 이용 제한 | `GET /api/my/community-status` | 로그인 회원 |
| 글 쓰기 | `POST /api/community/posts` | 로그인 회원(제재 중 제외) |
| 글 고치기, 지우기 | `PUT`, `DELETE /api/community/posts/{id}` | 글쓴이 |
| 댓글 쓰기 | `POST /api/community/posts/{id}/comments` | 로그인 회원(제재 중 제외) |
| 댓글 지우기 | `DELETE /api/community/comments/{id}` | 댓글 작성자 |
| 도움돼요 | `PUT`, `DELETE /api/community/posts/{id}/reaction` | 로그인 회원 |
| 신고 | `POST /api/community/posts/{id}/reports`, `POST /api/community/comments/{id}/reports` | 로그인 회원(자기 글 제외) |
| 관리자 | `/api/admin/**` | 관리자 |

## 공통

- 조회는 로그인 불필요, 쓰기는 로그인 필요
- 글, 댓글, 신고 변경은 CSRF와 `X-SALU-Storage-Context`. 도움돼요와 관리자 요청은 CSRF만
- 공개 응답에는 작성자 표시 이름만, 이메일과 회원 ID 제외
- 숨김(`HIDDEN`), 삭제(`DELETED`) 글과 그 사진, 댓글은 공개 조회 `404`. 내 글 목록에는 숨김 글이 `status`, `hiddenBy`와 함께 표시
- 숨긴 댓글은 작성자에게만 `hidden: true`로 표시, 다른 사람에게는 제외되고 댓글 수에도 미포함
- 댓글 수, 도움돼요 수는 저장된 표에서 집계
- 제재 중 글과 댓글 작성은 `403 COMMUNITY_SUSPENDED`. 도움돼요와 신고는 가능. 화면은 입력 전에 `GET /api/my/community-status`로 이유와 기간 표시
- 숨김과 제재 시 작성자 알림 `COMMUNITY_POST_HIDDEN`, `COMMUNITY_COMMENT_HIDDEN`, `COMMUNITY_SUSPENDED`([알림 API](notification-api.md)). 이미 숨긴 것의 확정은 재전송 없음

## 글

| `category` | 뜻 | 커트 정보 `cut` |
|---|---|---|
| `CASE` | 커트 사례 | 필수 |
| `QUESTION` | 고민, 질문 | 선택 |

### 쓰기

`multipart/form-data`, 글과 사진을 한 트랜잭션으로 저장

| 부분 | 형식 | 내용 |
|---|---|---|
| `post`(필수) | `application/json` | 아래 JSON |
| `photos`(선택) | JPEG, PNG, WebP | 0~3장, 장당 5 MiB. 보낸 순서가 `position` 0, 1, 2 |

```json
{ "requestKey": "<UUID>", "category": "CASE", "title": "옆머리 숱 정리 후기", "content": "옆머리가 뜨는 분들 참고하세요",
  "cut": { "cutDate": "2026-09-01", "service": "커트", "summary": "옆머리 숱 정리" } }
```

| 필드 | 규칙 |
|---|---|
| `requestKey` | 화면 글 초안 ID(UUID) |
| `title` | 앞뒤 공백 제외 1~100자 |
| `content` | 앞뒤 공백 제외 1~5,000자 |
| `cut.cutDate` | `YYYY-MM-DD`, 서울 기준 오늘 이하 |
| `cut.service` | 1~60자 |
| `cut.summary` | 1~2,000자 |

| 응답 | 조건 |
|---|---|
| `201` + 글 | 새로 저장 |
| `200` + 글 | 같은 `requestKey`, 같은 내용 재전송 |
| `400 INVALID_REQUEST` | 값 오류, 분류 오류, `CASE`에 `cut` 없음, 사진 4장 이상 |
| `403 COMMUNITY_SUSPENDED` | 제재 중 |
| `409 RESOURCE_CONFLICT` | 같은 `requestKey`, 다른 내용 |
| `413 UPLOAD_TOO_LARGE` | 사진 5 MiB 초과 |
| `415 UNSUPPORTED_MEDIA_TYPE` | 지원하지 않거나 열 수 없는 사진 |

- 공개 사진은 개인 기록 사진 주소를 재사용하지 않고 새로 업로드
- 얼굴 가림 기능이 없어 화면에서 올릴 사진을 직접 선택

### 상세

```json
{ "id": "9a1b…", "category": "CASE", "title": "…", "content": "…", "author": { "displayName": "하늘" },
  "cut": { "cutDate": "2026-09-01", "service": "커트", "summary": "옆머리 숱 정리" },
  "photoUrls": ["/api/community/posts/9a1b…/photos/0"], "commentCount": 2, "reactionCount": 5,
  "reacted": false, "mine": false, "status": "VISIBLE", "createdAt": "…", "updatedAt": "…" }
```

- `reacted`, `mine`은 현재 회원 기준, 비로그인은 `false`

### 목록과 검색

`GET /api/community/posts?category=CASE&service=커트&q=옆머리&before={글 ID}`

- 공개 글 최신순 30건. 다음 쪽은 마지막 글 `id`를 `before`에. 모든 조건 선택

| 조건 | 뜻 |
|---|---|
| `category` | `CASE`, `QUESTION`. 그 밖은 `400` |
| `service` | 커트 정보의 시술 이름이 같은 글 |
| `q` | 제목, 내용, 커트 요약 검색, 1~50자 |

- 목록 항목: 상세에서 `content` 대신 앞 120자 `excerpt`, `photoUrls` 대신 첫 사진 `photoUrl`과 `photoCount`. `reacted`, `mine`, `updatedAt` 없음
- `hiddenBy`: 숨김 글만 값이 있음(내 글 목록용)

| `hiddenBy` | 뜻 |
|---|---|
| `REPORTS` | 처리 전 신고 5건으로 자동 숨김, 관리자 검토 전 |
| `ADMIN` | 관리자가 숨김 |

### 검색 서버

- `SALU_SEARCH_URL`에 Elasticsearch 주소가 있으면 사용, 비우면 DB 검색(`%`, `_`도 글자 그대로)
- 공개 글의 제목, 내용, 커트 요약을 nori 한국어 분석기와 두 글자 묶음으로 색인
- 검색어 낱말이 모두 들어 있는 글 검색. `옆머리 뜨는`으로 `옆머리가 뜨는`, `뜨는 옆머리`, `옆머리가 떠요`, `옆머` 모두 검색
- 순서와 `before`는 DB 검색과 동일
- 검색 서버는 글 ID만 반환, 내용과 공개 여부는 DB에서 다시 읽음. 색인이 늦어도 숨김, 삭제 글 미노출
- 글 변경 시 DB 저장 뒤 색인 갱신, 서버 시작 때 공개 글 전체 재색인
- 검색 서버 무응답이나 색인 중이면 DB 검색으로 응답

### 내 이용 제한

`GET /api/my/community-status` → `{ "suspended": true, "endsAt": "…", "reason": "반복 광고" }`

| 필드 | 뜻 |
|---|---|
| `suspended` | 지금 글과 댓글 작성 불가 여부 |
| `endsAt` | 종료 시각. 기간 없는 제재나 제한 없음은 `null` |
| `reason` | 관리자가 적은 이유(회원에게 공개), 제한 없으면 `null` |

- 제재가 여러 건이면 가장 늦게 끝나는 것(기간 없음이 가장 늦음)

### 고치기, 지우기

- `PUT …/posts/{id}` `{ "title", "content" }` → `200` + 글. 분류, 커트 정보, 사진은 변경 불가. 다른 회원 `403`, 공개 글 아님 `404`, 제재 중 `403 COMMUNITY_SUSPENDED`
- `DELETE …/posts/{id}` → `204`. `DELETED`로 남고 공개 조회에서 제외. 다른 회원 `403`, 이미 삭제 `404`

## 댓글, 도움돼요

- `GET …/comments`: 공개 댓글 오래된 순 최대 300개
- `POST …/comments` `{ "clientKey": "<UUID>", "content": "1~1,000자" }` → `201`. 같은 키와 내용 `200`, 다른 내용 `409`. 글쓴이에게 `COMMUNITY_COMMENT` 알림(자기 글 제외)
- `DELETE /api/community/comments/{id}` → `204`. 다른 회원 `403`, 없거나 삭제됨 `404`
- `PUT`, `DELETE …/reaction` → `204`. 회원당 하나

```json
{ "id": 77, "author": { "displayName": "바다" }, "content": "저도 그래요", "mine": false, "hidden": false, "createdAt": "…" }
```

- `hidden`은 내 댓글이 숨겨졌을 때만 `true`, 숨긴 댓글은 삭제만 가능

## 신고

본문 `{ "reason": "SPAM", "detail": "광고 링크" }`

| `reason` | 뜻 |
|---|---|
| `SPAM` | 광고, 도배 |
| `ABUSE` | 욕설, 비하 |
| `PRIVACY` | 개인정보 노출 |
| `ILLEGAL` | 불법 정보 |
| `OTHER` | 기타, `detail`(1~200자) 필수 |

- 성공 `201`, 자기 글과 댓글 `400`, 같은 대상 재신고 `409`
- 처리 전 신고 5건이면 자동 숨김(`HIDDEN`)

## 관리자

- `ADMIN` 역할만. 역할은 DB에서만 지정, 화면은 `GET /api/auth/me`의 `role`로 확인
- 관리자가 아니면 `403 ACCESS_DENIED`. DB 역할 변경 시 다음 요청에서 재로그인

| 하는 일 | 요청 |
|---|---|
| 처리할 신고 | `GET /api/admin/community/reports` |
| 글 내용과 신고(숨김, 삭제 포함) | `GET /api/admin/community/posts/{id}` |
| 글 사진(숨김, 삭제 포함) | `GET /api/admin/community/posts/{id}/photos/{position}` |
| 댓글 신고 | `GET /api/admin/community/comments/{id}/reports` |
| 처리 끝난 숨김 글과 댓글 | `GET /api/admin/community/hidden` |
| 글 처리 | `POST /api/admin/community/posts/{id}/decision` |
| 댓글 처리 | `POST /api/admin/community/comments/{id}/decision` |
| 회원 제재 기록 | `GET /api/admin/members/{memberId}/sanctions` |
| 제재 | `POST /api/admin/members/{memberId}/sanctions` |
| 제재 해제 | `POST /api/admin/sanctions/{id}/lift` |

- 처리할 신고: 대상별 `{ "posts": [...], "comments": [...] }`. 항목에 `openCount`, `reasons`, `latestAt`, `authorId`
- `hidden`: 같은 형식, 처리 전 신고 없는 숨김 글과 댓글 최신순 100개(`openCount` 0, `reasons` 빈 배열). 다시 보이게 할 대상 찾기용
- 관리자 글 상세의 `photoUrls`는 관리자 사진 경로(공개 경로는 숨김 글에 `404`)
- 처리 `{ "action": "HIDE" }`: 숨기고 열린 신고 `ACCEPTED`
- 처리 `{ "action": "KEEP" }`: 다시 공개, 열린 신고와 받아들인 신고 모두 `DISMISSED`
- 작성자가 지운 글은 상태를 바꾸지 않고 신고만 정리. 성공 `204`
- 다시 공개하거나 제재를 풀면 해당 숨김, 제재 알림 삭제. 같은 글에 그 회원의 다른 숨김 댓글이 있으면 댓글 알림 유지
- 제재 `{ "days": 7, "reason": "반복 광고" }`: `days`는 3, 7, 30 또는 `null`(기간 없음), `reason` 1~200자. 자기 자신 `400`. 성공 `201` + 제재
- 해제 `204`, 이미 해제 `409`. 기록은 유지

## 범위 밖

- 얼굴 가림, 사진 편집
- 대댓글, 글 사진 변경
- 세부 조건 검색, 인기순 정렬
- 신고자 처리 결과 알림, 다시 공개 시 작성자 알림
