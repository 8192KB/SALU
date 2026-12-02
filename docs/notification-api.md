# 알림, 실시간 API 계약

- 서버: `notification`, `realtime` 패키지, `V7__notifications.sql`, `V11__answer_notification.sql`, `V13__moderation_notifications.sql`
- 화면: `realtime.tsx`(실시간 연결), `notifications.tsx`(알림 버튼, `/notifications` 목록). 알림 문구와 이동 화면은 `notifications.tsx`의 `describe`에서 결정
- 타입: `notifications.tsx`의 `NotificationType`, `Notification`

| 하는 일 | 요청 | 사용자 |
|---|---|---|
| 최근 알림과 안 읽은 수 | `GET /api/my/notifications` | 로그인 회원 |
| 안 읽은 수 | `GET /api/my/notifications/unread-count` | 로그인 회원 |
| 알림 하나 읽음 | `POST /api/my/notifications/{id}/read` | 받은 회원 |
| 모두 읽음 | `POST /api/my/notifications/read-all` | 로그인 회원 |
| 실시간 신호 | WebSocket `/api/ws`, STOMP 구독 `/user/queue/events` | 로그인 회원 |

## 공통

- 모두 로그인 필요. `POST`는 CSRF만(`X-SALU-Storage-Context` 없음)
- 응답 `Cache-Control: no-store`, 시각은 UTC ISO 8601
- 알림은 업무(상담, 메시지, 후기, 댓글, 숨김, 제재)와 같은 트랜잭션에서 저장. 업무 실패 시 알림도 없음
- 서버는 종류와 대상 ID만 저장. 문구와 이동 주소는 화면이 `type`으로 결정

## 알림 형식

```json
{ "id": 128, "type": "CONSULTATION_MESSAGE", "targetId": "5b1e7c2a-…", "actorName": "지우", "createdAt": "…", "read": false }
```

| `type` | 받는 사람 | `targetId` | `actorName` | 이동 화면 |
|---|---|---|---|---|
| `CONSULTATION_REQUESTED` | 상담 받은 디자이너 | 상담 ID | 보낸 고객 | `/consultations/received/{id}` |
| `CONSULTATION_ANSWERED` | 상담 보낸 고객 | 상담 ID | 답변 디자이너(상담 당시 이름) | `/consultations/{id}` |
| `CONSULTATION_MESSAGE` | 상대 참여자 | 상담 ID | 보낸 사람(상담 당시 이름) | 고객 `/consultations/{id}`, 디자이너 `/consultations/received/{id}` |
| `REVIEW_RECEIVED` | 후기 받은 디자이너 | 상담 ID | 후기 쓴 고객 | `/consultations/received/{id}` |
| `COMMUNITY_COMMENT` | 글쓴이(자기 댓글 제외) | 글 ID | 댓글 쓴 사람 | `/community/{id}` |
| `COMMUNITY_POST_HIDDEN` | 숨겨진 글의 글쓴이 | 글 ID | `null` | `/community/mine` |
| `COMMUNITY_COMMENT_HIDDEN` | 숨겨진 댓글 작성자 | 댓글이 달린 글 ID | `null` | `/community/{id}` |
| `COMMUNITY_SUSPENDED` | 제재 회원 | 제재 ID | `null` | `/community/mine` |
| `SHARE_REPLIED` | 공유 링크 만든 고객 | 공유 ID | 디자이너가 적은 이름 또는 `null` | `/consultations/shared/{id}` |

- 후기 삭제 시 그 상담의 `REVIEW_RECEIVED`도 삭제하고 실시간 신호 전송
- 숨김 알림은 보이던 글이나 댓글이 숨김으로 바뀔 때만(관리자 숨기기, 신고 5건 자동 숨김). 이미 숨긴 것의 확정은 제외
- 디자이너 첫 메시지는 `CONSULTATION_ANSWERED`, 이후는 `CONSULTATION_MESSAGE`. 2026-10-20 이전 답변 알림은 `CONSULTATION_MESSAGE`로 남아 있음
- `CONSULTATION_MESSAGE` 이동 화면은 받는 사람이 고객인지 디자이너인지로 결정(상담 상세 또는 보낸 상담 목록으로 판단)
- 종류 추가: 이 표 먼저 수정, `NotificationService` 상수와 CHECK 제약을 새 migration으로 변경

## 조회

- `GET /api/my/notifications`: 최신순 50건, 전체 안 읽은 수 `{ "unreadCount": 3, "items": [ … ] }`
- `GET /api/my/notifications/unread-count`: `{ "count": 3 }`

## 읽음

- `POST …/{id}/read` → `204`(이미 읽어도 `204`), 남의 알림이나 없는 ID `404`
- `POST …/read-all` → `204`
- 알림 읽음과 상담 메시지 읽음 위치는 별개([상담 API](consultation-api.md))
- 상세 화면이 보이는 동안 그 대상의 안 읽은 알림을 하나씩 읽음 처리

| 화면 | 대상 알림 |
|---|---|
| 보낸 상담 상세 | `CONSULTATION_ANSWERED`, `CONSULTATION_MESSAGE` |
| 받은 상담 상세 | `CONSULTATION_REQUESTED`, `CONSULTATION_MESSAGE`, `REVIEW_RECEIVED` |
| 글 상세 | `COMMUNITY_COMMENT`, `COMMUNITY_COMMENT_HIDDEN` |

- 실시간으로 바뀌지 않는 내용(글 상세, 받은 상담 후기)은 다시 불러온 뒤 읽음 처리
- 메뉴 이동으로 숨겨진 화면에서는 처리하지 않음

## 실시간 신호

서버에서 화면으로만 가는 변경 신호. 화면은 신호를 받으면 해당 API를 다시 호출

| 항목 | 값 |
|---|---|
| 주소 | `/api/ws`(같은 출처 `ws://`, `wss://`) |
| 인증 | 로그인 cookie, 비로그인 거절 |
| 구독 | `/user/queue/events`만 허용, 다른 구독과 `SEND` 거절 |
| heartbeat | 20초 |
| 허용 출처 | 같은 출처, `SALU_PUBLIC_ORIGIN` |

```json
{ "type": "CONSULTATION", "id": "5b1e7c2a-…" }
```

| `type` | `id` | 화면 동작 |
|---|---|---|
| `NOTIFICATION` | 새 알림 ID | 안 읽은 수나 알림 목록 다시 불러오기 |
| `CONSULTATION` | 상담 ID | 보던 상담은 메시지를 `after`로 이어 받기, 목록은 다시 불러오기 |

- DB commit 뒤에만 전송
- 끊긴 동안의 신호는 재전송 없음. 재연결 시 보던 화면의 API 한 번 호출
- 로그아웃 시 화면이 연결 종료. 신호에는 내용이 없고 내용은 인증된 API로만
- Vite 개발 서버는 WebSocket도 Spring으로 전달. 앞단 웹 서버가 있으면 `/api/ws`에 `Upgrade`, `Connection` 헤더 전달 설정 필요
- STOMP 클라이언트(`@stomp/stompjs`) 연결은 화면 공통 부품 하나에서만 관리
