# 상담 API 계약

고객이 커트 기록을 첨부해 디자이너에게 상담을 요청하고, 같은 상담 안에서 메시지를 주고받는 기능. 디자이너의 첫 메시지가 답변

- 서버: `consultation` 패키지, `V5__consultations.sql`, `V8__consultation_messages.sql`, `V12__consultation_photos.sql`
- 화면: `consultation-api.ts`(타입 `Consultation`, `ConsultationMessage`)
- 후기: [디자이너 API](designer-api.md), 알림과 실시간: [알림 API](notification-api.md), 결제: [결제 API](payment-api.md), 카카오톡 공유: [공유 API](share-api.md)

| 하는 일 | 요청 | 사용자 |
|---|---|---|
| 상담 요청 | `POST /api/consultations` | 로그인 회원 |
| 보낸 상담 목록 | `GET /api/my/sent-consultations` | 로그인 회원 |
| 받은 상담 목록 | `GET /api/my/received-consultations` | 디자이너 프로필 있는 회원 |
| 상세 | `GET /api/consultations/{id}` | 참여자 |
| 첨부 사진 | `GET /api/consultations/{id}/photos/{position}` | 참여자 |
| 첫 답변 | `POST /api/consultations/{id}/reply` | 받은 디자이너 |
| 메시지 목록 | `GET /api/consultations/{id}/messages` | 참여자 |
| 메시지 보내기 | `POST /api/consultations/{id}/messages` | 참여자 |
| 읽음 표시 | `POST /api/consultations/{id}/read` | 참여자 |

참여자: 보낸 회원, 받은 디자이너

## 흐름

1. 고객이 기록을 고르고 요청 작성 후 전송
2. 디자이너가 받은 상담 목록에서 상세 확인. 요청은 부위(방향), 집에서 손질, 추가 질문 항목별 카드로 표시
3. 디자이너 첫 답변, 상태 `ANSWERED`(메시지 보내기로 보낸 첫 메시지도 답변)
4. 이후 같은 상담에서 메시지 교환. 고객은 답변 전에도 메시지 추가 가능
5. 상대 메시지를 화면에 보인 뒤 읽음 위치 갱신

## 공통

- 모두 로그인 필요, 비로그인 `401 AUTHENTICATION_REQUIRED`
- `POST`에 CSRF(`GET /api/csrf`의 `headerName`, `token`)와 `X-SALU-Storage-Context`(`GET /api/auth/me`의 `storageContext`). 없으면 `403 CSRF_INVALID`, `400 INVALID_REQUEST`
- `X-SALU-Storage-Context`는 다른 탭의 계정 변경 뒤 이전 계정 기록이 전송되는 것 방지
- 회원 ID와 역할은 요청에 넣지 않음, 서버가 로그인 정보로 판단
- 참여자가 아니면 상세와 사진 `404`(존재 여부 비공개)
- 시각은 UTC ISO 8601, 커트 날짜 `YYYY-MM-DD`
- 오류 `{ "code", "message" }`, 화면 문구는 `code` 기준
- 응답 `Cache-Control: no-store`
- 새 상담과 메시지는 두 참여자에게 실시간 신호(`CONSULTATION`, 상담 ID). 신호 수신, 재연결, 화면 진입 때 다시 조회

## 상담 형식

보내기, 목록, 상세, 답변 응답 공통. 목록은 배열

```json
{
  "id": "5b1e7c2a-…",
  "status": "ANSWERED",
  "designer": { "id": "2c9a4e6b-…", "name": "지우", "salonName": "그린 헤어" },
  "customer": { "displayName": "하늘" },
  "attachment": {
    "cutDate": "2026-09-01", "service": "커트", "summary": "옆머리가 떠요",
    "photoUrl": "/api/consultations/5b1e…/photos/0",
    "photos": [ { "url": "/api/consultations/5b1e…/photos/0", "label": "커트 당일" }, { "url": "…/photos/1", "label": "경과 D+12" } ]
  },
  "request": "옆머리가 뜨는데 손질 방법이 궁금해요",
  "sentAt": "2026-10-14T03:12:45.123Z",
  "reply": { "content": "드라이할 때 옆머리를 아래로 눌러 말리면 덜 떠요.", "repliedAt": "…" },
  "canReply": false, "lastMessageAt": "…", "unreadCount": 0,
  "reviewId": null, "canReview": true, "viewerRole": "CUSTOMER"
}
```

| 필드 | 뜻 |
|---|---|
| `status` | `REQUESTED` 답변 전, `ANSWERED` 답변 있음, `PAYMENT_PENDING` 결제 전, `CANCELED` 취소 |
| `designer` | 보낼 때의 이름과 매장. 소속 없으면 `salonName: null` |
| `customer.displayName` | 보낸 회원 표시 이름, 이메일 제외 |
| `attachment` | 보낼 때의 기록 복사본. 원본을 고쳐도 유지 |
| `attachment.summary` | 기록에서 보내면 좋았던 점이나 최근 불편한 점 한 줄, 준비 내용에서 보내면 고른 좋았던 점과 경과 줄. 둘 다 없으면 `커트한 날의 기록` |
| `attachment.photoUrl` | 첫 사진 주소(`photos[0].url`), 없으면 `null`. 이전 화면 호환용 |
| `attachment.photos` | 보낸 순서, 최대 6장. `label`은 `커트 당일`, `경과 D+12` 등. 없으면 `[]` |
| `request` | 이번 요청 글 |
| `reply` | 디자이너 첫 메시지와 시각, 답변 전 `null` |
| `canReply` | 현재 회원이 첫 답변을 보낼 디자이너인지 |
| `lastMessageAt` | 마지막 메시지 시각, 없으면 보낸 시각. 목록 정렬용 |
| `unreadCount` | 상대 메시지 중 읽음 표시 전 수 |
| `reviewId` | 후기 ID, 없으면 `null` |
| `canReview` | 보낸 회원, 답변 받음, 후기 없음일 때 `true` |
| `viewerRole` | `CUSTOMER` 또는 `DESIGNER`. 화면이 보낸 상담과 받은 상담 화면 선택 |

| `status` | 고객 화면 | 디자이너 화면 |
|---|---|---|
| `REQUESTED` | 답변 대기 | 답변 대기 |
| `ANSWERED` | 답변 도착 | 답변 완료 |
| `PAYMENT_PENDING` | 결제 대기 | 표시 안 함 |
| `CANCELED` | 취소됨 | 취소됨 |

## 상담 요청

`POST /api/consultations`, `multipart/form-data`. 글과 사진을 한 트랜잭션으로 저장

| 부분 | 형식 | 내용 |
|---|---|---|
| `consultation`(필수) | `application/json` | 아래 JSON |
| `photo`(선택) | JPEG, PNG, WebP | 0~6개, 장당 5 MiB, 요청 전체 16 MiB. 보낸 순서가 `position` 0~5 |

- 화면은 긴 변 1,600px 초과나 1.5 MiB 초과 사진을 줄여 전송. 재전송 때는 처음 줄인 파일 사용

```json
{ "requestKey": "<UUID>", "designerId": "2c9a4e6b-…", "request": "옆머리가 뜨는데 손질 방법이 궁금해요",
  "attachment": { "cutDate": "2026-09-01", "service": "커트", "summary": "옆머리가 떠요",
    "photoLabels": ["커트 당일", "경과 D+12"], "linkedDesigner": false } }
```

| 필드 | 규칙 |
|---|---|
| `requestKey` | 화면 상담 초안 ID(UUID) |
| `designerId` | 공개 프로필 ID(`GET /api/designers`의 `id`) |
| `request` | 앞뒤 공백 제외 1~2,000자 |
| `attachment.cutDate` | `YYYY-MM-DD`, 서울 기준 오늘 이하 |
| `attachment.service` | 1~60자 |
| `attachment.summary` | 1~2,000자 |
| `attachment.photoLabels` | 선택, 사진마다 1~30자, 사진 수와 같아야 함. 없으면 모두 `사진` |
| `attachment.linkedDesigner` | 선택, 기본 `false`. 받는 디자이너를 담당으로 연결한 기록이 있으면 `true`, 요금 없음 |

```ts
const form = new FormData();
// JSON 부분은 application/json Blob이어야 서버가 JSON으로 읽음
form.append('consultation', new Blob([JSON.stringify(body)], { type: 'application/json' }));
photos.forEach((photo) => form.append('photo', photo));
// Content-Type은 브라우저가 boundary와 함께 정하므로 넣지 않음
await fetch('/api/consultations', { method: 'POST', credentials: 'same-origin',
  headers: { [csrf.headerName]: csrf.token, 'X-SALU-Storage-Context': member.storageContext }, body: form });
```

| 응답 | 조건 |
|---|---|
| `201` + 상담 | 새로 저장 |
| `200` + 상담 | 같은 `requestKey`, 같은 내용 재전송 |
| `400 INVALID_REQUEST` | 필수 값 누락, 길이 초과, 날짜 오류, 내 프로필에 전송, 사진 7장 이상, `photoLabels` 수 불일치 |
| `404 RESOURCE_NOT_FOUND` | 프로필 없음, 비공개, 정지 계정 |
| `409 RESOURCE_CONFLICT` | 같은 `requestKey`, 다른 내용 |
| `409 STORAGE_CONTEXT_CHANGED` | 다른 탭에서 계정 변경 |
| `413 UPLOAD_TOO_LARGE` | 사진 5 MiB 초과, 요청 16 MiB 초과 |
| `415 UNSUPPORTED_MEDIA_TYPE` | 지원하지 않거나 열 수 없는 사진 |

- 같은 `requestKey`면 중복 클릭과 재전송에도 1건. 화면은 `200`, `201` 모두 성공 처리. 새 상담은 새 `requestKey`

## 목록

- `GET /api/my/sent-consultations`: 보낸 상담 최신순 최대 100건, 없으면 `[]`
- `GET /api/my/received-consultations`: 내 디자이너 프로필로 온 상담 최신순 최대 100건, 프로필 없으면 `[]`(프로필 확인은 `GET /api/my/designer-profile`, 없으면 `204`)
- 프로필을 비공개로 바꿔도 받은 상담은 유지되고 답변 가능. 새 요청만 차단

## 상세, 사진

- `GET /api/consultations/{id}`: 참여자만, 그 밖이나 없는 ID는 `404 RESOURCE_NOT_FOUND`
- `GET /api/consultations/{id}/photos/{position}`: 0부터 보낸 순서. 원래 형식, `X-Content-Type-Options: nosniff`. 사진이 없는 위치도 `404`
- `<img src>`로 불러오므로 사진 요청은 `X-SALU-Storage-Context` 없이 로그인 cookie로만 확인
- 예전 주소 `GET /api/consultations/{id}/photo`는 `position` 0

## 첫 답변

`POST /api/consultations/{id}/reply` `{ "content": "…" }`(1~2,000자), CSRF와 `X-SALU-Storage-Context`

| 응답 | 조건 |
|---|---|
| `200` + 상담 | 저장, `status: ANSWERED`, `canReply: false` |
| `400 INVALID_REQUEST` | 빈 내용, 2,000자 초과 |
| `403 ACCESS_DENIED` | 보낸 회원이 자기 상담에 답변 |
| `404 RESOURCE_NOT_FOUND` | 참여자 아님, 없는 상담 |
| `409 RESOURCE_CONFLICT` | 이미 답변함. 화면은 상세를 다시 불러옴 |

## 메시지

### 목록

`GET /api/consultations/{id}/messages[?after={메시지 ID}]`

- 오래된 순. `after` 없으면 마지막 200개, 있으면 그 뒤 최대 200개
- 실시간 신호 때 마지막 메시지 ID를 `after`로 전송

```json
[ { "id": 41, "sender": "CUSTOMER", "content": "사진 한 장 더 보낼게요", "sentAt": "…", "mine": true },
  { "id": 42, "sender": "DESIGNER", "content": "옆머리를 눌러 말려 보세요", "sentAt": "…", "mine": false } ]
```

| 필드 | 뜻 |
|---|---|
| `id` | 상담 안에서 증가하는 번호 |
| `sender` | `CUSTOMER`, `DESIGNER` |
| `mine` | 현재 회원이 보낸 메시지인지 |

### 보내기

`POST /api/consultations/{id}/messages` `{ "clientKey": "<UUID>", "content": "다음 주에 방문할게요" }`

| 필드 | 규칙 |
|---|---|
| `clientKey` | 메시지마다 새 UUID, 재전송은 같은 값 |
| `content` | 앞뒤 공백 제외 1~2,000자 |

| 응답 | 조건 |
|---|---|
| `201` + 메시지 | 새로 저장. 디자이너 첫 메시지면 `ANSWERED` |
| `200` + 메시지 | 같은 `clientKey`, 같은 내용 재전송 |
| `400 INVALID_REQUEST` | UUID 아님, 빈 내용, 길이 초과, 헤더 없음 |
| `404 RESOURCE_NOT_FOUND` | 참여자 아님, 없는 상담 |
| `409 RESOURCE_CONFLICT` | 같은 `clientKey`, 다른 내용 |
| `409 STORAGE_CONTEXT_CHANGED` | 다른 탭에서 계정 변경 |

- 보낸 사람은 자기 메시지까지 읽음 처리
- 상대에게 `CONSULTATION_MESSAGE` 알림, 디자이너 첫 메시지만 `CONSULTATION_ANSWERED`

### 읽음 표시

`POST /api/consultations/{id}/read` `{ "messageId": 42 }`, CSRF

- 내 읽음 위치를 그 메시지까지 올리고 `204`. 뒤로 가지 않음
- 이 상담의 메시지가 아니면 `400`, 참여자 아님 `404`
- `unreadCount`의 기준. 알림 읽음과 별개

## 오류와 화면 처리

| 코드 | 상태 | 화면 처리 |
|---|---|---|
| `AUTHENTICATION_REQUIRED` | 401 | 로그인 화면 안내 |
| `CSRF_INVALID` | 403 | CSRF 재조회 후 한 번만 재전송, 다시 실패하면 재시도 안내 |
| `ACCESS_DENIED` | 403 | 답변 불가 안내 |
| `INVALID_REQUEST` | 400 | 입력칸 아래 원인 표시. 길이와 필수 값은 전송 전 검사 |
| `RESOURCE_NOT_FOUND` | 404 | 상담 없음. 보낼 때는 이 디자이너에게 보낼 수 없음 |
| `RESOURCE_CONFLICT` | 409 | 보낼 때: 이미 보낸 상담 안내, 다시 누르면 새 `requestKey`. 답변할 때: 상세 다시 불러오기 |
| `STORAGE_CONTEXT_CHANGED` | 409 | 계정 변경, 새로고침 안내 |
| `UPLOAD_TOO_LARGE` | 413 | 사진을 빼고 다시 보내기 안내 |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | 해당 사진을 빼고 다시 보내기 안내 |
| `INTERNAL_ERROR`, `DATABASE_UNAVAILABLE` | 500, 503 | 재시도 안내, 입력 유지 |
| 연결 실패 | | 자동 재전송 없음, 입력 유지 |

## 서버 확인 범위

- 서버는 개인 기록 원본을 읽지 못함(기기와 암호화 백업에만 있음). 화면이 넣은 복사본만 저장
- 고른 커트의 담당자 여부는 화면에서 확인. 서버는 프로필 공개 여부와 본인 프로필 여부만 확인
- 디자이너 자격은 확인하지 않음(회원이 직접 등록한 프로필)
- `/examples` 예시 체험은 이 API 미사용, 화면 메모리에서만 처리
- 개인 백업 저장은 상담 전달이 아님. 이 API의 `201`, `200`일 때만 전달 완료

## 화면

- 주소별 화면과 이동: [화면 흐름](screen-flow.md)
- 들어올 때, 창 복귀 때, 실시간 신호 때 다시 조회. 목록은 `목록 새로고침`도 제공
- 목록은 `lastMessageAt` 최근 순, `unreadCount`를 이름 옆 숫자로 표시
- 상대 메시지는 상세가 보이는 동안에만 읽음 전송
- 첨부 사진: 기록에서 보내면 커트 당일 첫 장, 준비 내용에서 보내면 고른 사진 전부(최대 6장)를 기기 저장소에서 읽어 전송
- 준비 내용의 좋았던 점과 경과는 `attachment.summary`, 원하는 점, 집에서 손질, 질문은 `request`에 줄마다 기록. 보내기 전 전송 내용 표시
- `viewerRole`이 주소와 다르면 맞는 주소로 이동

## 취소와 알림

- 답변 전 취소(고객 취소, 결제 시간 초과, 72시간 무응답) 시 디자이너의 `CONSULTATION_REQUESTED` 알림 삭제
- 상담은 받은 상담 목록에 취소 상태로 유지

## 범위 밖

- 메시지 사진 첨부, 수정, 삭제
- 7장 이상 사진, 기록에서 바로 보낼 때 경과 사진 첨부
- 100건 넘는 상담 목록, 200개 넘는 메시지의 페이지 나누기
- 보낸 상담 삭제, 상담 종료 상태
