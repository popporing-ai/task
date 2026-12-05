-- migration-031: 콘텐츠 AI 스튜디오 — 내 PC의 참고 자료 폴더
-- 실행일: 2026-12-05
-- 매 부팅마다 실행되므로 IF NOT EXISTS 로 멱등하게 작성한다.

-- ref_dir: 사용자가 지정한 자기 PC의 폴더 경로. 그 PC의 Claude Code 가 초안을 쓸 때 이 폴더 안에서만 자료를 찾아 읽는다.
-- version: 도우미(task-agent.ps1) 버전. 2 이상이어야 참고 폴더를 쓸 수 있다.
ALTER TABLE user_agents ADD COLUMN IF NOT EXISTS ref_dir TEXT;
ALTER TABLE user_agents ADD COLUMN IF NOT EXISTS version INTEGER;
ALTER TABLE ai_jobs ADD COLUMN IF NOT EXISTS ref_dir TEXT;
