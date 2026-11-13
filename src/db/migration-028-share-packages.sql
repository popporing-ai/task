-- migration-028: 직원 공유 요청 꾸러미 (슬랙 자동 게시)
-- 실행일: 2026-11-13
-- 매 부팅마다 실행되므로 IF NOT EXISTS 로 멱등하게 작성한다.
--
-- 콘텐츠 한 주제(topic)당 꾸러미 1개. 주제가 없는 단독 콘텐츠는 'item:<id>'를 키로 쓴다.
-- 같은 주제의 채널별 게시 링크(content_items.publish_url)가 붙을 때마다
-- 슬랙 메시지 1건을 새로 올리거나(첫 링크) 기존 메시지를 수정한다(추가 링크).
-- 직원 개인별 반응은 저장하지 않는다.

CREATE TABLE IF NOT EXISTS share_packages (
  id                SERIAL PRIMARY KEY,
  topic_key         VARCHAR(320) NOT NULL UNIQUE,
  enabled           BOOLEAN NOT NULL DEFAULT false,
  summary           TEXT,
  comment_examples  TEXT,          -- 줄바꿈으로 구분한 댓글 예시
  repost_text       TEXT,
  slack_channel     VARCHAR(40),   -- 게시된 채널 ID (메시지 수정 시 사용)
  slack_ts          VARCHAR(40),   -- 게시된 메시지 ts
  last_text         TEXT,          -- 마지막으로 보낸 본문 (같으면 수정 생략)
  posted_at         TIMESTAMPTZ,
  reminder_due_at   TIMESTAMPTZ,
  reminder_sent_at  TIMESTAMPTZ,
  last_error        TEXT,
  created_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_share_packages_reminder
  ON share_packages(reminder_due_at)
  WHERE reminder_sent_at IS NULL AND slack_ts IS NOT NULL;
