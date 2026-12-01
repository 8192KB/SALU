-- 카카오톡으로 보낸 상담 요청. SALU에 가입하지 않은 디자이너가 링크로 열어 보고 답함(docs/share-api.md)
CREATE TABLE consultation_shares (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  token CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  customer_id BIGINT NOT NULL,
  request_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  content_hash BINARY(32) NOT NULL,
  customer_name VARCHAR(50) NOT NULL,
  cut_date DATE NOT NULL,
  service VARCHAR(60) NOT NULL,
  summary VARCHAR(2000) NOT NULL,
  request_text VARCHAR(2000) NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  sent_at TIMESTAMP(6) NULL,
  expires_at TIMESTAMP(6) NOT NULL,
  customer_read_reply_id BIGINT NULL,
  CONSTRAINT uk_share_token UNIQUE (token),
  CONSTRAINT uk_share_request UNIQUE (customer_id, request_key),
  CONSTRAINT fk_share_customer FOREIGN KEY (customer_id) REFERENCES members(id),
  CONSTRAINT ck_share_request CHECK (CHAR_LENGTH(TRIM(request_text)) > 0),
  KEY ix_share_customer (customer_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE consultation_share_photos (
  share_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  position TINYINT NOT NULL,
  label VARCHAR(30) NOT NULL,
  content_type VARCHAR(32) NOT NULL,
  byte_size INT NOT NULL,
  key_id VARCHAR(50) NOT NULL,
  nonce VARBINARY(12) NOT NULL,
  ciphertext MEDIUMBLOB NOT NULL,
  PRIMARY KEY (share_id, position),
  CONSTRAINT fk_share_photo FOREIGN KEY (share_id) REFERENCES consultation_shares(id) ON DELETE CASCADE,
  CONSTRAINT ck_share_photo_position CHECK (position BETWEEN 0 AND 5)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- 링크에서 답한 디자이너는 회원이 아니라 적은 이름만 남김
CREATE TABLE consultation_share_replies (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  share_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  client_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  designer_name VARCHAR(30) NULL,
  content VARCHAR(2000) NOT NULL,
  created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  CONSTRAINT uk_share_reply_key UNIQUE (share_id, client_key),
  CONSTRAINT fk_share_reply FOREIGN KEY (share_id) REFERENCES consultation_shares(id) ON DELETE CASCADE,
  CONSTRAINT ck_share_reply_content CHECK (CHAR_LENGTH(TRIM(content)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

ALTER TABLE notifications DROP CHECK ck_notification_type;
ALTER TABLE notifications ADD CONSTRAINT ck_notification_type
    CHECK (type IN ('CONSULTATION_REQUESTED', 'CONSULTATION_ANSWERED', 'CONSULTATION_MESSAGE', 'REVIEW_RECEIVED', 'COMMUNITY_COMMENT',
        'COMMUNITY_POST_HIDDEN', 'COMMUNITY_COMMENT_HIDDEN', 'COMMUNITY_SUSPENDED', 'SHARE_REPLIED'));
