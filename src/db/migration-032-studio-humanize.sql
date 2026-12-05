-- migration-032: 콘텐츠 AI 스튜디오 — 초안 문장 다듬기(휴먼화) 여부
-- 실행일: 2026-12-05
-- 매 부팅마다 실행되므로 IF NOT EXISTS 로 멱등하게 작성한다.

-- 초안을 만든 뒤 자동으로 도는 문장 다듬기가 끝났는지. false 면 검수 화면에 표시하고 다시 돌릴 수 있다.
ALTER TABLE content_drafts ADD COLUMN IF NOT EXISTS humanized BOOLEAN NOT NULL DEFAULT false;
