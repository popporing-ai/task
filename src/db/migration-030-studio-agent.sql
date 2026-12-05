-- migration-030: 콘텐츠 AI 스튜디오 — 내 PC의 Claude Code 연결
-- 실행일: 2026-12-05
-- 매 부팅마다 실행되므로 IF NOT EXISTS 로 멱등하게 작성한다.

-- 사용자 PC에서 도는 도우미(task-agent.ps1)의 연결 정보. 계정당 1대.
-- 토큰 원문은 그 PC에만 있고 서버에는 sha256 만 둔다. device_hash 는 연결을 만든 브라우저의 기기 쿠키로,
-- 같은 계정이라도 다른 브라우저에서는 이 PC의 Claude 를 쓸 수 없게 한다.
CREATE TABLE IF NOT EXISTS user_agents (
  user_id      INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  token_hash   VARCHAR(64) NOT NULL UNIQUE,
  device_hash  VARCHAR(64) NOT NULL,
  last_seen_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);

-- 도우미가 가져가 처리할 생성 요청. 결과가 오면 기다리던 화면 요청이 이어서 처리한다.
CREATE TABLE IF NOT EXISTS ai_jobs (
  id         SERIAL PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  system     TEXT NOT NULL,
  prompt     TEXT NOT NULL,
  status     VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','running','done','error')),
  result     TEXT,
  error      TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_ai_jobs_user_status ON ai_jobs (user_id, status);
