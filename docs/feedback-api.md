# 이용 의견 API 계약

불편한 점이나 문의를 관리자에게만 보내는 기능. 커뮤니티와 별도, 다른 회원은 볼 수 없음

- 서버: `feedback` 패키지, `V17__member_feedback.sql`
- 화면: `feedback-api.ts`, `feedback-pages.tsx`. 더보기 `이용 의견`(보내기), 관리자 `받은 이용 의견`(읽기)

| 하는 일 | 요청 | 사용자 |
|---|---|---|
| 의견 보내기 | `POST /api/feedback` | 누구나(로그인 불필요) |
| 받은 의견 목록 | `GET /api/admin/feedback` | 관리자 |

## 공통

- 보내기는 CSRF만 필요(`X-SALU-Storage-Context` 없음)
- 보낸 뒤 다시 보기, 답, 알림, 수정, 삭제 없음
- 로그인했으면 보낸 회원 저장, 아니면 보낸 사람 없이 저장. 이용 제한 회원도 보낼 수 있음
- 응답 `Cache-Control: no-store`, 오류 `{ "code", "message" }`
- 관리자가 아니면 `403 ACCESS_DENIED`. 관리자 지정은 DB에서만([커뮤니티 API](community-api.md))

## 보내기

`{ "requestKey": "<UUID>", "content": "사진을 고른 뒤 저장이 안 돼요" }`

| 필드 | 규칙 |
|---|---|
| `requestKey` | 화면이 만든 UUID. 같은 사람이 같은 키로 다시 보내면 새로 만들지 않음 |
| `content` | 앞뒤 공백 제외 1~2,000자 |

| 결과 | 응답 |
|---|---|
| 새로 저장 | `201`, `{ "id", "createdAt" }` |
| 같은 키, 같은 내용 재전송 | `200`, 처음 저장한 것 |
| 같은 키, 다른 내용이나 다른 사람 | `409 CONFLICT` |
| 키 형식 오류, 빈 내용, 길이 초과 | `400 INVALID_REQUEST` |

## 관리자 목록

최근 순 100개

```json
[{ "id": 12, "memberId": 3, "authorName": "하늘", "content": "…", "createdAt": "2026-11-17T09:12:45.123Z" }]
```

- `memberId`, `authorName`: 보낸 회원의 ID와 현재 이름, 이메일 제외. 비로그인 전송이면 둘 다 `null`
