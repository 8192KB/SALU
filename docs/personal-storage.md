# 저장 계약

기기 보관, ZIP 백업, 계정 자동 저장 규칙

## 기기 보관

- IndexedDB 보관 대상: 기록, 경과, 사진, 새 기록과 수정 초안, 커트 준비 초안, 저장한 커트 준비
- 사진은 Blob 저장, 화면의 `blob:` URL은 다시 생성
- 기록 저장과 해당 초안 정리는 같은 트랜잭션
- 기기 저장이 끝난 뒤 완료 표시. 실패 시 기존 기록과 현재 입력 유지
- 계정 서버 장애 중에도 기기 작성 가능
- 기록 사진은 저장 전 긴 변 1,600px JPEG(품질 85%)로 축소. 1,600px 이하이고 1.5 MiB 이하면 그대로
- 브라우저 데이터 삭제, 시크릿 모드, 저장 공간 부족에는 보관을 보장하지 않음. 대신 ZIP과 계정 저장 제공
- 오프라인 실행, 네이티브 저장은 미구현

## 게스트 자료를 계정으로 옮기기

- 로그인해도 자동으로 옮기지 않음
- 로그인 직후 `/auth/complete`에서 기록이 있으면 옮길지 질문. 이 기기에서 계정마다 한 번(`guestMoveAsked`, 서버 전송 없음)
- 옮기지 않으면 게스트 공간에 남고 로그아웃하면 다시 보임. 나중에 `/backup`에서 이동 가능
- 옮길 때 ID와 참조를 새로 만들어 계정 공간에 연결. 기기에 원자적으로 저장된 뒤 게스트 공간 비움
- 기존 계정 초안이 있으면 새 초안은 복구 목록에 보존
- 예시 자료는 이 경로 사용 안 함

## 계정 자동 저장

- 변경은 기기에 먼저 저장하고 서버로 자동 전송
- 상태 표시: `계정에 저장 중`, `계정에 저장됨`, `기기 저장 확인 필요`(기기 실패), `계정 저장 대기`(서버 실패)
- 대기 중 변경, 충돌, 기기 실패가 남아 있으면 `저장됨`으로 표시하지 않음
- 로그아웃 시 계정 공간을 숨기고 게스트 공간 표시. 계정 자료는 삭제하지 않음
- 같은 기기의 다른 탭: 저장 세대 번호와 BroadcastChannel로 변경 확인, 오래된 탭의 덮어쓰기 거부. 실패한 입력은 ZIP으로 내보낸 뒤 재접속
- 다른 기기의 변경은 revision 충돌로 보존. `기록 저장, 백업 → 복구본 만들기`에서 로컬 변경을 새 ID 복구본으로 추가하고 원래 항목에 서버 최신본 적용

## 커트 준비 수정

- 저장한 준비는 같은 ID의 초안으로 수정, 저장하면 같은 준비 갱신(ID, 만든 시각 유지)
- 이미 보낸 상담은 서버의 복사본이라 바뀌지 않음
- 수정한 준비를 참고한 다른 준비는 자기 자료를 참고하도록 변경
- 그 자료로 작성 중인 초안은 남은 자료만 선택한 채 유지. 수정 전 준비와 같던 초안은 삭제

## ZIP

- `/backup`에서 전체 개인 자료 내보내기와 복원
- 구성: `manifest.json`, `records.json`, `photos/{id}`. 버전 1, JSON과 사진 SHA-256 검증
- ZIP은 암호화하지 않는 개인 보관 파일
- 제한: 압축 전후 128 MiB, 최대 512개 항목, 사진당 5 MiB 이하 JPEG, PNG, WebP
- 경로, 중복, 버전, JSON 구조, ID 참조, 누락 사진, 이미지 형식과 실제 디코딩을 모두 확인한 뒤 추가
- 기록, 경과, 사진 파일 내용, 커트 준비가 모두 같은 기록은 건너뜀. 하나라도 다르면 새 복사본 추가
- 건너뛴 기록의 작성 중 초안은 기존 기록에 붙임. 같은 자리에 초안이 있으면 기존 초안 유지
- 기존 자료를 덮어쓰지 않음. 기기 commit 실패 시 부분 복원 없음

## 서버 API

| 경로 | 동작 |
|---|---|
| `GET /api/personal-backups` | 현재 소유자의 itemId, revision 목록 |
| `GET /api/personal-backups/{itemId}` | revision, mutationId, 복호화된 개인 자료 |
| `PUT /api/personal-backups/{itemId}` | expectedRevision, mutationId, payload, photoIds 저장 |
| `GET`, `PUT /api/personal-backup-photos/{photoId}` | 소유자만 사진 조회와 보관 |

- 모든 요청에 인증 응답의 `X-SALU-Storage-Context` 필수. 인증마다 바뀌고 화면 메모리에만 보관
- 이전 계정의 요청은 CSRF 재조회 뒤에도 `409 STORAGE_CONTEXT_CHANGED`
- 소유자는 principal로 결정, memberId 입력 미사용
- PUT, POST는 CSRF 보호

### 항목 구성

- 기록마다 cut, progress, photos, previews(저장한 커트 준비), 관련 수정과 준비 초안을 한 revision 항목으로 묶음
- 새 커트 작성 초안은 별도 항목
- 기기 DB의 dirty 항목과 mutationId가 재시도 큐 역할
- 응답 유실 뒤 같은 mutation 재전송은 처음 revision 반환, 다른 내용의 mutation 재사용은 거부
- 서버 최신 mutation이 로컬 대기 mutation과 같으면 충돌 대신 성공 처리
- 서버 검증: 화면 Zod에서 생성한 `personal-backup-schema.json`과 참조 검사. 형식 변경 시 `cd frontend && npm run schema:backup`
- 제한: 항목 JSON 2 MiB, 계정당 2,000항목, 사진 128 MiB

### 삭제와 사진 정리

- 기록 삭제는 커트 항목을 빈 묶음으로 저장(ID 유지)해 다른 기기에도 반영. 삭제 API 없음
- 사진 삭제는 항목에서 제외. 그 기록으로 만든 준비 내용에서도 제외(보낸 상담, 올린 글의 사본은 유지)
- 어느 항목도 쓰지 않게 된 사진은 즉시 삭제
- 업로드만 되고 연결되지 않은 사진은 7일 뒤 다음 업로드 때 같은 계정 안에서 정리
- 사진 업로드 뒤 항목 저장이 실패하면 같은 ID로 재시도 가능

### 암호화

- 기록과 사진을 암호화해 MySQL BLOB에 보관
- AES-256-GCM, 암호화마다 새 96-bit nonce, AAD에 소유자, 자료 종류, ID
- SQL과 사진 참조 갱신은 Service `@Transactional`
- 서버가 복호화할 수 있는 구조(E2EE 아님)
- 공개 배포 시 HTTPS, `SALU_COOKIE_SECURE=true`, 정확한 `SALU_PUBLIC_ORIGIN` 필수
- 구현: `backup` 패키지, Flyway V2, V3

## 암호화 키

### 개발 환경

- `python3 scripts/init-backup-key.py` 실행 후 서버 재시작
- `.env.backup-keys.json`(권한 600, Git 제외)과 `.env` 키 경로 설정. 기존 키 덮어쓰기와 값 출력 없음
- 키가 없으면 백업 API `503`, 기기 자료는 유지

### 공개 배포

- 접근 제한된 JSON 키 파일, `SALU_BACKUP_KEY_FILE`에 절대 경로
- 파일 형식: key ID를 키로, 32바이트 무작위 키의 Base64를 값으로
- `SALU_BACKUP_KEY_ID`: 새 자료를 암호화할 key ID
- 키 파일은 DB와 분리해 별도 백업. DB만으로는 복구 불가

### 교체와 복구

- 교체: 기존 키를 유지한 채 새 ID와 키 추가 → active ID 변경 → 재시작. 기존 자료는 이전 키로 읽음
- 복구: DB와 사용 중인 모든 key ID의 키 복원 → 같은 설정으로 시작 → 실제 계정에서 기록과 사진 확인
- 적용한 migration 수정, DB 초기화 금지
- 키 손실이나 변조 시 원문 복구 불가, 실패를 성공으로 바꾸지 않음

## 입력 보존

- 일반 HTTP에서는 `crypto.randomUUID` 대신 `crypto.getRandomValues` 기반 UUID v4
- 기존 ID, ZIP, 서버 저장 형식 유지
- 기기 저장 중 추가 입력은 최신 초안에 남아 다음 저장에 포함
- 자동 저장마다 전체 기록을 다시 분류하지 않음
- 저장 완료가 focus, 커서, 사진, 최신 입력을 바꾸지 않는지 실제 입력으로 검증

## 검증 기준

- 테스트 전용 DB와 임시 fixture로 커밋과 롤백, 암호문, 복호화, 소유권, revision, mutation 검사
- CSRF, storageContext, 세션 확인
- 두 브라우저로 백업, 복원, 충돌 확인. 화면 검증과 서버 검증 구분
- 공통 규칙: [개발 계약](development-contract.md)
