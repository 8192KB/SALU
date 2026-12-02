# 디자이너 API 계약

디자이너 후기, 찜, 소속 이력

- 서버: `review`, `directory` 패키지, `V9__designer_reviews_favorites_history.sql`
- 화면: `designer-api.ts`(타입 포함), 후기는 `consultation-review.tsx`, 찜은 `designer-favorites.ts`, 찜 버튼과 소속 이력은 `designer-parts.tsx`
- 미용실과 프로필 등록, 목록: [개발 계약](development-contract.md)

| 하는 일 | 요청 | 사용자 |
|---|---|---|
| 디자이너 후기 목록, 평균 | `GET /api/designers/{id}/reviews` | 누구나 |
| 상담의 후기 보기 | `GET /api/consultations/{id}/review` | 상담 참여자 |
| 후기 쓰기 | `POST /api/consultations/{id}/review` | 답변 받은 상담의 고객 |
| 후기 고치기 | `PUT /api/consultations/{id}/review` | 작성한 고객 |
| 후기 지우기 | `DELETE /api/consultations/{id}/review` | 작성한 고객 |
| 찜 목록 | `GET /api/my/favorite-designers` | 로그인 회원 |
| 찜하기 | `PUT /api/my/favorite-designers/{designerId}` | 로그인 회원 |
| 찜 풀기 | `DELETE /api/my/favorite-designers/{designerId}` | 로그인 회원 |
| 소속 이력 | `GET /api/designers/{id}/affiliations` | 누구나 |

## 공통

- `{id}`: 디자이너는 공개 프로필 ID, 상담은 상담 ID(UUID)
- 비공개 프로필, 정지 계정 디자이너의 후기와 소속 이력은 `404`
- 후기 변경은 CSRF와 `X-SALU-Storage-Context`, 찜은 CSRF만
- 응답 `Cache-Control: no-store`, 오류 `{ "code", "message" }`. 화면 문구는 `code` 기준
- 디자이너 목록과 상세 응답에 `reviewCount`, `averageRating`(소수 첫째 자리, 후기 없으면 `null`) 포함

## 후기

- 답변 받은 상담 1건에 1개. 디자이너 개인 프로필에 붙어 소속이 바뀌어도 유지
- 작성 조건: 상담의 고객, 상태 `ANSWERED`, 후기 없음(상담 응답 `canReview: true`)
- DB UNIQUE로 상담당 1개, 복합 FK로 상담과 다른 디자이너나 고객 값 차단
- 작성 시 디자이너에게 `REVIEW_RECEIVED` 알림

```json
{ "id": "0e7f…", "consultationId": "5b1e…", "designerId": "2c9a…", "author": { "displayName": "하늘" },
  "rating": 5, "content": "설명이 자세했어요", "createdAt": "…", "updatedAt": "…", "mine": true }
```

| 필드 | 뜻 |
|---|---|
| `author.displayName` | 상담 보낼 때의 고객 이름, 이메일 제외 |
| `rating` | 1~5 정수 |
| `content` | 앞뒤 공백 제외 1~1,000자 |
| `mine` | 현재 회원의 후기 여부, 비로그인은 `false` |

쓰기와 고치기 본문: `{ "rating": 5, "content": "…" }`

| 요청 | 성공 | 실패 |
|---|---|---|
| `POST …/review` | `201` + 후기 | `400` 값 오류, 헤더 없음 / `403` 받은 디자이너 / `404` 참여자 아님 / `409` 답변 전, 이미 작성 |
| `PUT …/review` | `200` + 후기 | `400` / `403` 받은 디자이너 / `404` 후기 없음, 참여자 아님 |
| `DELETE …/review` | `204` | `403` 받은 디자이너 / `404` 후기 없음, 참여자 아님 |
| `GET /api/consultations/{id}/review` | `200` + 후기 | `404` 후기 없음, 참여자 아님 |

`GET /api/designers/{id}/reviews`: 최신순 100건, 전체 수, 평균

```json
{ "count": 12, "averageRating": 4.6, "items": [ { "id": "…", "author": { "displayName": "하늘" }, "rating": 5, "content": "…", "mine": false } ] }
```

## 찜

| 요청 | 응답 |
|---|---|
| `PUT …/{designerId}` | `204`(이미 찜해도 `204`). 공개 프로필 아님 `404`, 내 프로필 `400` |
| `DELETE …/{designerId}` | `204`(찜하지 않았어도 `204`) |
| `GET /api/my/favorite-designers` | 디자이너 목록과 같은 형식, 최근 찜 순. 비공개로 바뀐 디자이너 제외 |

## 소속 이력

`GET /api/designers/{id}/affiliations`: 최근 기간부터, 현재 소속은 `endedAt: null`

```json
[
  { "salonId": "…", "salonName": "그린 헤어", "region": "서울", "branch": "강남점", "startedAt": "2026-10-16T09:00:00.000Z", "endedAt": null },
  { "salonId": "…", "salonName": "바람 헤어", "region": "서울", "branch": "", "startedAt": "2026-03-02T01:00:00.000Z", "endedAt": "2026-10-16T09:00:00.000Z" }
]
```

- 내 프로필 저장(`PUT /api/my/designer-profile`)에서 소속이 바뀌면 서버가 자동 기록. 별도 쓰기 API 없음
- 열린 기간은 디자이너당 하나(DB 제약)
- V9 이전 소속은 프로필 마지막 수정 시각을 시작 시각으로 사용
