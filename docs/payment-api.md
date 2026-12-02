# 상담 요금 결제 API 계약

- 서버: `payment`, `consultation` 패키지, `V16__consultation_fee.sql`
- 화면: `payment.tsx`
- 상담 자체: [상담 API](consultation-api.md)

| 하는 일 | 요청 | 사용자 |
|---|---|---|
| 결제 사용 여부, 토스 클라이언트 키 | `GET /api/payments/config` | 누구나 |
| 결제 승인 | `POST /api/payments/confirm` | 상담을 보낸 회원 |
| 답변 전 상담 취소(결제했으면 환불) | `POST /api/consultations/{id}/cancel` | 상담을 보낸 회원 |
| 상담 요금 설정 | `POST`, `PUT /api/my/designer-profile`의 `consultationFee` | 프로필 주인 |

## 요금

- `consultationFee`: 0~100,000원, 1,000원 단위. 0원이면 결제 없이 바로 전송. 공개 프로필 응답에 포함
- 처음 상담하는 디자이너에게만 요금 부과. 고객 기록 중 하나라도 그 디자이너를 담당으로 연결했으면(`attachment.linkedDesigner: true`) 무료(`fee` 0)
- 담당 디자이너와 0원 디자이너에게는 요금 문구를 표시하지 않음
- 기록은 기기와 암호화 백업에만 있어 서버가 담당 연결을 확인할 수 없음. 화면 값을 그대로 사용(아무 기록에나 연결해 요금을 피할 수 있는 한계 인지)
- 보낼 때의 요금을 상담에 고정(`fee`). 상태 `PAYMENT_PENDING`, 이 상태는 디자이너 목록과 알림에서 제외

## 결제

- 토스페이먼츠 결제창 v2 SDK, 카드와 간편결제, 테스트 키
- API 개별 연동 키(`test_ck_`, `test_sk_`)만 사용, 결제위젯 키(`test_gck_`) 불가
- `SALU_TOSS_CLIENT_KEY`, `SALU_TOSS_SECRET_KEY`가 비면 결제 꺼짐. 요금 있는 디자이너에게 보내기는 `503 PAYMENT_UNAVAILABLE`
- 시크릿 키는 서버에만

### 승인 순서

1. 화면이 토스 성공 주소의 `paymentKey`, `orderId`, `amount`를 서버로 전송
2. 서버가 주문 번호와 금액을 DB와 대조
3. 트랜잭션 밖에서 토스 승인 API(`POST /v1/payments/confirm`) 호출
4. 트랜잭션 안에서 결제 `PAID`, 상담 `REQUESTED`(보낸 시각은 결제 시각), 디자이너 알림 저장
5. 4가 실패하면 토스 취소 API로 승인 취소
- 이미 승인된 같은 결제를 다시 보내면 성공 응답

### 취소와 환불

- 첫 답변 전(`PAYMENT_PENDING`, `REQUESTED`)에만 고객이 취소
- 트랜잭션 안에서 상담 `CANCELED`, 결제 `REFUND_PENDING`. 첫 답변과 같은 상담 행 잠금으로 둘 중 하나만 성공
- commit 뒤 토스 취소 API(`POST /v1/payments/{paymentKey}/cancel`, `Idempotency-Key`) 호출 후 `CANCELED`
- 환불 호출 실패 시 `REFUND_PENDING` 유지, 정기 작업이 1분마다 재시도

### 정기 작업(1분마다)

- 결제한 상담이 72시간 안에 첫 답변을 못 받으면 같은 방식으로 취소와 환불
- 30분 넘게 결제하지 않은 `PAYMENT_PENDING` 상담은 `CANCELED`, 결제는 `EXPIRED`
- 취소된 상담은 양쪽 목록에 `CANCELED`로 남고 메시지 전송 불가(`409`)

## 상담 응답 추가 필드

```json
{ "status": "PAYMENT_PENDING", "fee": 10000, "canCancel": true,
  "payment": { "orderId": "salu-…", "amount": 10000, "orderName": "민준 디자이너 상담", "status": "READY", "paid": false } }
```

| 필드 | 뜻 |
|---|---|
| `status` | `PAYMENT_PENDING`, `REQUESTED`, `ANSWERED`, `CANCELED` |
| `payment` | 보낸 회원에게만, 요금 있는 상담만. 상태 `READY`, `PAID`, `REFUND_PENDING`, `CANCELED`, `EXPIRED` |
| `payment.paid` | 토스 승인 이력 여부. 환불한 주문도 `true`, 결제 전 취소는 `false`(화면에서 환불 문구 없음) |
| `canCancel` | 보낸 회원이고 상태가 `PAYMENT_PENDING`, `REQUESTED`일 때 |

## 결제 승인 요청

`POST /api/payments/confirm` `{ "paymentKey": "tgen_…", "orderId": "salu-…", "amount": 10000 }`

| 결과 | 응답 |
|---|---|
| 성공 | `200` + 상담 응답 |
| 주문 없음, 남의 주문 | `404` |
| 금액 불일치, 이미 취소나 만료 | `409 PAYMENT_MISMATCH` |
| 토스 승인 거절 | `400 PAYMENT_REJECTED`(토스 메시지 미전달) |
| 토스 연결 실패, 키 오류(토스 401, 403) | `503 PAYMENT_UNAVAILABLE` |

## 결제 설정

`GET /api/payments/config` → `{ "enabled": true, "clientKey": "test_ck_…" }`, 꺼져 있으면 `{ "enabled": false, "clientKey": null }`
