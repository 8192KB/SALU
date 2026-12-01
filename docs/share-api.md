# 카카오톡 공유 상담 API 계약

2026-11-27 기준. 졸업작품 발표 피드백(디자이너가 가입해서 얻는 점이 적음, 상담 내용을 카카오톡으로 전달) 반영. 서버는 `backend`의 `share` 패키지와 Flyway `V18__consultation_shares.sql`, 화면은 `frontend/src/share-api.ts`가 이 문서를 따릅니다.

고객이 준비 내용을 링크 하나로 만들어 카카오톡으로 보내고, SALU에 가입하지 않은 디자이너가 그 링크에서 로그인 없이 요청을 보고 답하는 기능입니다. 답은 고객의 상담 내역에 남습니다. 가입한 디자이너와의 상담·대화·결제·후기는 [상담 API](consultation-api.md)를 그대로 씁니다.

## 한눈에 보기

| 하는 일 | 요청 | 쓸 수 있는 사람 |
|---|---|---|
| 공유 링크 만들기 | `POST /api/consultation-shares` | 로그인한 회원 |
| 보냈다고 표시 | `POST /api/my/consultation-shares/{id}/sent` | 만든 회원 |
| 보낸 공유 목록 | `GET /api/my/consultation-shares` | 로그인한 회원 |
| 보낸 공유 상세 | `GET /api/my/consultation-shares/{id}` | 만든 회원 |
| 답 읽음 표시 | `POST /api/my/consultation-shares/{id}/read` | 만든 회원 |
| 링크로 요청 보기 | `GET /api/shared/{token}` | 링크를 가진 누구나 |
| 첨부 사진 | `GET /api/shared/{token}/photos/{position}` | 링크를 가진 누구나 |
| 링크에서 답하기 | `POST /api/shared/{token}/replies` | 링크를 가진 누구나 |

흐름은 다음 순서입니다.

1. 고객이 준비 내용의 `카카오톡으로 보내기`를 누르면 화면이 공유 링크를 만듭니다. `POST /api/consultation-shares`
2. 고객이 카카오톡·링크 복사·이미지 저장 중 하나로 보내면 화면이 보냈다고 표시합니다. 표시한 공유만 상담 내역에 보입니다. `POST …/{id}/sent`
3. 디자이너가 카카오톡 카드의 `요청 보고 답하기`를 눌러 `/s/{token}` 화면을 엽니다. `GET /api/shared/{token}`
4. 디자이너가 이름(선택)과 답을 적어 보냅니다. 고객에게 `SHARE_REPLIED` 알림이 갑니다. `POST /api/shared/{token}/replies`
5. 고객은 상담 내역에서 답을 보고 읽음 표시합니다.

## 공통 규칙

- `/api/my/…`와 링크 만들기는 로그인이 필요하고 상담 API와 같은 CSRF·`X-SALU-Storage-Context` 헤더를 씁니다.
- `/api/shared/…`는 로그인 없이 씁니다. 답하기 `POST`에는 CSRF 헤더만 넣습니다(`GET /api/csrf`는 로그인 전에도 됨).
- `token`은 서버가 만든 32자 무작위 문자열(base64url)입니다. 링크를 아는 사람만 열 수 있으므로 화면·로그에 따로 남기지 않습니다.
- 링크는 만든 뒤 30일 동안 열립니다. 지난 링크, 없는 링크, 탈퇴·정지한 회원의 링크는 모두 `404 RESOURCE_NOT_FOUND`입니다. 고객 쪽 상세는 기한이 지나도 보이지만, 사진 주소가 링크 주소라 사진은 기한까지만 열립니다.
- 링크 화면에는 고객 표시 이름·커트 날짜·시술·요청·첨부 기록·사진과 이 링크에 달린 답만 나옵니다. 이메일·회원 ID는 넣지 않습니다.
- 시각·오류 형식·`Cache-Control: no-store`는 상담 API와 같습니다.

## 공유 한 건의 모양(고객용)

```json
{
  "id": "0d6f3c1a-8b2e-4f7d-9a15-3c4e5f6a7b8c",
  "link": "/s/x9QeT4hK2mVbN7pR1sLwY8cA3dF6gJ0u",
  "attachment": {
    "cutDate": "2026-11-03",
    "service": "커트",
    "summary": "좋았던 점: 앞머리 길이",
    "photos": [{ "url": "/api/shared/x9QeT4hK2mVbN7pR1sLwY8cA3dF6gJ0u/photos/0", "label": "커트 당일" }]
  },
  "request": "옆머리(뜸): 일주일 지나면 떠요\n질문: 다음에 숱을 더 쳐도 될까요",
  "createdAt": "2026-11-27T06:12:45.123Z",
  "sentAt": "2026-11-27T06:13:02.511Z",
  "expiresAt": "2026-12-27T06:12:45.123Z",
  "replies": [
    { "id": 3, "designerName": "지우", "content": "다음엔 옆 아래쪽만 숱을 쳐 볼게요.", "createdAt": "2026-11-27T08:01:10.000Z" }
  ],
  "unreadCount": 1
}
```

| 필드 | 뜻 |
|---|---|
| `link` | 카카오톡·복사에 쓸 화면 주소. 화면이 `location.origin`을 앞에 붙임 |
| `attachment` | 만들 때의 기록 복사본. 상담 API의 `attachment`와 같은 규칙(사진 최대 6장) |
| `request` | 상담 API와 같은 줄 형식(`부위(방향): `, `집에서 손질: `, `질문: ` 머리말) |
| `sentAt` | 보냈다고 표시한 시각. 아직이면 `null` |
| `replies` | 이 링크에 달린 답. 오래된 순, 최대 20개 |
| `replies[].designerName` | 디자이너가 적은 이름. 적지 않았으면 `null`(화면은 `디자이너`로 보임) |
| `unreadCount` | 고객이 아직 읽음 표시하지 않은 답 수 |

링크 화면용 응답(`GET /api/shared/{token}`)은 위에서 `id`·`link`·`sentAt`·`unreadCount`를 빼고 `customer: { "displayName": "하늘" }`을 더한 모양입니다.

## 1. 공유 링크 만들기

`POST /api/consultation-shares`, `multipart/form-data`. 부분 이름은 `share`(JSON)와 `photo`(0~6개)이고 사진 규칙은 상담 보내기와 같습니다.

```json
{
  "requestKey": "a3f0c9d2-7b6e-4c1a-8e5f-2d4b6a8c0e17",
  "request": "옆머리(뜸): 일주일 지나면 떠요",
  "attachment": { "cutDate": "2026-11-03", "service": "커트", "summary": "좋았던 점: 앞머리 길이", "photoLabels": ["커트 당일"] }
}
```

| 응답 | 언제 |
|---|---|
| `201` + 공유 한 건 | 새로 만듦 |
| `200` + 공유 한 건 | 같은 `requestKey`로 같은 내용을 다시 보냄 |
| `400 INVALID_REQUEST` | 상담 보내기와 같은 입력 오류 |
| `409 RESOURCE_CONFLICT` | 같은 `requestKey`로 다른 내용을 보냄 |
| `409 STORAGE_CONTEXT_CHANGED`, `413`, `415` | 상담 보내기와 같음 |

화면은 보내기 창을 열 때마다 새 `requestKey`를 씁니다. 디자이너마다 링크를 따로 주어 답이 섞이지 않게 하기 위해서입니다.

## 2. 보냈다고 표시

`POST /api/my/consultation-shares/{id}/sent`, 본문 없음. `204`. 이미 표시했으면 처음 시각을 그대로 둡니다. 남의 공유·없는 공유는 `404`입니다.

## 3. 목록·상세

`GET /api/my/consultation-shares`는 보냈다고 표시한 공유를 마지막 답(없으면 보낸 시각)이 최근인 순으로 최대 100건 돌려줍니다. `GET /api/my/consultation-shares/{id}`는 표시 전 공유도 돌려줍니다.

## 4. 답 읽음 표시

`POST /api/my/consultation-shares/{id}/read`, 본문 `{ "replyId": 3 }`. `204`. 이 공유의 답이 아니면 `400`입니다.

## 5. 링크로 요청 보기·사진

`GET /api/shared/{token}`, `GET /api/shared/{token}/photos/{position}`. 사진 응답은 상담 사진과 같이 원래 형식과 `X-Content-Type-Options: nosniff`를 붙입니다. 카카오톡 카드 이미지로도 이 주소를 씁니다.

## 6. 링크에서 답하기

`POST /api/shared/{token}/replies`

```json
{ "clientKey": "5b1e7c2a-3f4d-4e8a-9c61-0d2f7a8b9e10", "designerName": "지우", "content": "다음엔 옆 아래쪽만 숱을 쳐 볼게요." }
```

| 필드 | 규칙 |
|---|---|
| `clientKey` | UUID. 응답을 못 받아 다시 보낼 때 같은 값을 쓰면 한 번만 저장 |
| `designerName` | 선택, 앞뒤 공백을 뺀 1~30자 |
| `content` | 앞뒤 공백을 뺀 1~2,000자 |

| 응답 | 언제 |
|---|---|
| `201` + 링크 화면용 응답 | 새로 저장함 |
| `200` + 링크 화면용 응답 | 같은 `clientKey`로 같은 내용을 다시 보냄 |
| `400 INVALID_REQUEST` | 입력 오류 |
| `404 RESOURCE_NOT_FOUND` | 지난·없는 링크 |
| `409 RESOURCE_CONFLICT` | 같은 `clientKey`로 다른 내용, 답이 이미 20개 |

새 답이 저장되면 고객에게 `SHARE_REPLIED` 알림(대상 공유 ID, 이름은 `designerName`이나 `null`)을 같은 트랜잭션에서 만듭니다.
