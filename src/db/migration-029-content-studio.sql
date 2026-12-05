-- migration-029: 콘텐츠 AI 스튜디오 (개인 AI 키 + AI 초안 검수)
-- 실행일: 2026-12-05
-- 매 부팅마다 실행되므로 IF NOT EXISTS 로 멱등하게 작성한다.

-- 사용자별 AI API 키. 계정당 1개, 등록한 기기 1대에만 묶인다.
-- key_enc 는 (서버 비밀값 + 기기 쿠키 토큰)으로 만든 키로 AES-256-GCM 암호화한 값이라
-- DB와 서버 비밀값만으로는 복호화할 수 없고, 등록한 브라우저의 기기 쿠키가 있어야 한다.
CREATE TABLE IF NOT EXISTS user_ai_keys (
  user_id     INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  provider    VARCHAR(20) NOT NULL CHECK (provider IN ('anthropic','openai')),
  model       VARCHAR(80) NOT NULL,
  key_enc     TEXT        NOT NULL,
  key_last4   VARCHAR(4),
  device_hash VARCHAR(64) NOT NULL,   -- 기기 쿠키 토큰의 sha256 (안내 문구용)
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

-- AI가 만든 채널별 초안. 사람이 승인해야 콘텐츠 캘린더(content_items)로 넘어간다.
CREATE TABLE IF NOT EXISTS content_drafts (
  id              SERIAL PRIMARY KEY,
  topic           VARCHAR(300) NOT NULL,
  product_id      INTEGER REFERENCES products(id) ON DELETE SET NULL,
  channel         VARCHAR(10) NOT NULL
                  CHECK (channel IN ('IG','FB','LI','YT','BL','EM','HM')),
  brief           TEXT,          -- 생성 시 입력한 핵심 메시지·참고 자료
  hook            TEXT,          -- 오프닝(첫 줄) / 블로그·이메일은 제목
  body            TEXT,
  cta             TEXT,
  hashtags        TEXT,          -- 공백으로 구분
  status          VARCHAR(20) NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft','approved','rejected','scheduled')),
  review_note     TEXT,
  reviewed_by     INTEGER REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at     TIMESTAMPTZ,
  content_item_id INTEGER REFERENCES content_items(id) ON DELETE SET NULL,
  model           VARCHAR(80),
  created_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TIMESTAMPTZ DEFAULT NOW(),
  updated_at      TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_content_drafts_status ON content_drafts(status, created_at DESC);
