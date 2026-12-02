# 카카오톡 공유 상담 API 계약

준비 내용을 링크로 만들어 카카오톡으로 보내고, 가입하지 않은 디자이너가 로그인 없이 답하는 기능. 답은 고객 상담 내역에 기록

- 서버: `share` 패키지, `V18__consultation_shares.sql`
- 화면: `share-api.ts`, `share-sheet.tsx`, `kakao-share.ts`, `shared-pages.tsx`
- 가입한 디자이너와의 상담, 대화, 결제, 후기: [상담 API](consultation-api.md)

| 하는 일 | 요청 | 사용자 |
|---|---|---|
| 공유 링크 만들기 | `POST /api/consultation-shares` | 로그인 회원 |
| 보냄 표시 | `POST /api/my/consultation-shares/{id}/sent` | 만든 회원 |
| 보낸 공유 목록 | `GET /api/my/consultation-shares` | 로그인 회원 |
| 보낸 공유 상세 | `GET /api/my/consultation-shares/{id}` | 만든 회원 |
| 답 읽음 표시 | `POST /api/my/consultation-shares/{id}/read` | 만든 회원 |
| 링크로 요청 보기 | `GET /api/shared/{token}` | 링크를 가진 누구나 |
| 첨부 사진 | `GET /api/shared/{token}/photos/{position}` | 링크를 가진 누구나 |
| 링크에서 답하기 | `POST /api/shared/{token}/replies` | 링크를 가진 누구나 |

## 흐름

1. 고객이 준비 내용의 `카카오톡으로 보내기` 선택, 화면이 링크 생성
2. 카카오톡, 링크 복사, 이미지 저장 중 하나로 전송 후 보냄 표시. 표시한 공유만 상담 내역에 표시
3. 디자이너가 카드의 `요청 보고 답하기`로 `/s/{token}` 열기
4. 디자이너가 이름(선택)과 답 전송, 고객에게 `SHARE_REPLIED` 알림
5. 고객이 상담 내역에서 답 확인, 읽음 표시

## 공통

- `/api/my/…`와 링크 만들기: 로그인, CSRF, `X-SALU-Storage-Context`
- `/api/shared/…`: 로그인 불필요, 답하기 `POST`는 CSRF만
- `token`: 서버가 만든 32자 무작위 문자열(base64url). 화면과 로그에 따로 남기지 않음
- 링크 유효 기간 30일. 지난 링크, 없는 링크, 탈퇴나 정지 회원의 링크는 `404 RESOURCE_NOT_FOUND`
- 고객 상세는 기한 뒤에도 보이지만 사진은 링크 주소라 기한까지만
- 링크 화면 공개 범위: 고객 표시 이름, 커트 날짜, 시술, 요청, 첨부 기록, 사진, 이 링크의 답. 이메일, 회원 ID 제외
- 시각, 오류 형식, `Cache-Control: no-store`는 상담 API와 동일

## 공유 응답(고객용)

```json
{
  "id": "0d6f3c1a-…",
  "link": "/s/x9QeT4hK2mVbN7pR1sLwY8cA3dF6gJ0u",
  "attachment": { "cutDate": "2026-11-03", "service": "커트", "summary": "좋았던 점: 앞머리 길이",
    "photos": [{ "url": "/api/shared/x9Qe…/photos/0", "label": "커트 당일" }] },
  "request": "옆머리(뜸): 일주일 지나면 떠요\n질문: 다음에 숱을 더 쳐도 될까요",
  "createdAt": "…", "sentAt": "…", "expiresAt": "…",
  "replies": [{ "id": 3, "designerName": "지우", "content": "다음엔 옆 아래쪽만 숱을 쳐 볼게요.", "createdAt": "…" }],
  "unreadCount": 1
}
```

| 필드 | 뜻 |
|---|---|
| `link` | 화면 주소. 화면이 `location.origin`을 붙여 사용 |
| `attachment` | 만들 때의 기록 복사본. 상담 API `attachment`와 같은 규칙(사진 최대 6장) |
| `request` | 상담 API와 같은 줄 형식(`부위(방향): `, `집에서 손질: `, `질문: `) |
| `sentAt` | 보냄 표시 시각, 아직이면 `null` |
| `replies` | 이 링크의 답. 오래된 순, 최대 20개 |
| `replies[].designerName` | 디자이너가 적은 이름, 없으면 `null`(화면은 `디자이너`) |
| `unreadCount` | 읽음 표시하지 않은 답 수 |

링크 화면 응답(`GET /api/shared/{token}`): 위에서 `id`, `link`, `sentAt`, `unreadCount` 제외, `customer: { "displayName": "하늘" }` 추가

## 링크 만들기

`POST /api/consultation-shares`, `multipart/form-data`. `share`(JSON), `photo`(0~6개, 상담 사진 규칙과 동일)

```json
{ "requestKey": "<UUID>", "request": "옆머리(뜸): 일주일 지나면 떠요",
  "attachment": { "cutDate": "2026-11-03", "service": "커트", "summary": "좋았던 점: 앞머리 길이", "photoLabels": ["커트 당일"] } }
```

| 응답 | 조건 |
|---|---|
| `201` + 공유 | 새로 만듦 |
| `200` + 공유 | 같은 `requestKey`, 같은 내용 재전송 |
| `400 INVALID_REQUEST` | 상담 보내기와 같은 입력 오류 |
| `409 RESOURCE_CONFLICT` | 같은 `requestKey`, 다른 내용 |
| `409 STORAGE_CONTEXT_CHANGED`, `413`, `415` | 상담 보내기와 동일 |

- 보내기 창을 열 때마다 새 `requestKey` 사용. 디자이너마다 링크를 나눠 답이 섞이지 않게 함

## 보냄 표시, 목록, 읽음

| 요청 | 응답 |
|---|---|
| `POST …/{id}/sent`(본문 없음) | `204`. 이미 표시했으면 처음 시각 유지. 남의 공유, 없는 공유 `404` |
| `GET /api/my/consultation-shares` | 보냄 표시한 공유, 마지막 답(없으면 보낸 시각) 최근 순, 최대 100건 |
| `GET /api/my/consultation-shares/{id}` | 표시 전 공유도 반환 |
| `POST …/{id}/read` `{ "replyId": 3 }` | `204`. 이 공유의 답이 아니면 `400` |

## 링크로 보기, 사진

- `GET /api/shared/{token}`, `GET /api/shared/{token}/photos/{position}`
- 사진은 원래 형식과 `X-Content-Type-Options: nosniff`. 카카오톡 카드 이미지로도 사용

## 링크에서 답하기

`POST /api/shared/{token}/replies` `{ "clientKey": "<UUID>", "designerName": "지우", "content": "…" }`

| 필드 | 규칙 |
|---|---|
| `clientKey` | UUID. 재전송 때 같은 값이면 한 번만 저장 |
| `designerName` | 선택, 앞뒤 공백 제외 1~30자 |
| `content` | 앞뒤 공백 제외 1~2,000자 |

| 응답 | 조건 |
|---|---|
| `201` + 링크 화면 응답 | 새로 저장 |
| `200` + 링크 화면 응답 | 같은 `clientKey`, 같은 내용 재전송 |
| `400 INVALID_REQUEST` | 입력 오류 |
| `404 RESOURCE_NOT_FOUND` | 지난 링크, 없는 링크 |
| `409 RESOURCE_CONFLICT` | 같은 `clientKey`의 다른 내용, 답 20개 초과 |

- 저장과 같은 트랜잭션에서 고객에게 `SHARE_REPLIED` 알림(대상 공유 ID, 이름은 `designerName` 또는 `null`)
