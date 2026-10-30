-- migration-027: 전시회와 외부 행사 이력
-- 실행일: 2026-10-30
-- 매 부팅마다 실행되므로 전부 IF NOT EXISTS 로 멱등하게 작성한다.
--
-- event_lines    : 같은 행사의 연도별 회차를 묶는 내부 그룹 (화면에는 노출하지 않음)
-- event_editions : 행사 1회차 = 1행 (참가, 불참, 검토 결정 모두 여기에 쌓음)
-- event_logs     : 회차별 진행 기록 (날짜순 메모)
-- event_files    : 회차별 파일. is_key = 핵심 자료 (사업팀에도 공개)
-- event_costs    : 비용 항목
-- event_people   : 인력과 연락처

CREATE TABLE IF NOT EXISTS event_lines (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(200) NOT NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS event_editions (
  id                 SERIAL PRIMARY KEY,
  line_id            INTEGER REFERENCES event_lines(id) ON DELETE SET NULL,
  year               INTEGER NOT NULL,
  name               VARCHAR(200) NOT NULL,
  start_date         DATE,
  end_date           DATE,
  date_text          VARCHAR(100),
  venue              VARCHAR(200),
  region             VARCHAR(100),
  organizer          VARCHAR(200),
  homepage           VARCHAR(500),
  event_kind         VARCHAR(30) NOT NULL DEFAULT '전시회',
  participation_form VARCHAR(30),
  partner_name       VARCHAR(200),
  decision           VARCHAR(20) NOT NULL DEFAULT '검토중',
  decision_reason    TEXT,
  owner_id           INTEGER REFERENCES users(id) ON DELETE SET NULL,
  booth_no           VARCHAR(50),
  booth_size         VARCHAR(100),
  backwall_main      TEXT,
  backwall_sub       TEXT,
  products           INTEGER[] NOT NULL DEFAULT '{}',
  demo_text          TEXT,
  session_text       TEXT,
  material_text      TEXT,
  booth_visitors     INTEGER,
  consult_count      INTEGER,
  db_count           INTEGER,
  db_large_corp      INTEGER,
  opportunity_count  INTEGER,
  key_companies      TEXT,
  followup           TEXT,
  cover_file_id      INTEGER,
  calendar_event_id  INTEGER REFERENCES calendar_events(id) ON DELETE SET NULL,
  memo               TEXT,
  created_by         INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at         TIMESTAMPTZ DEFAULT NOW(),
  updated_at         TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_event_editions_year ON event_editions(year, start_date);
CREATE INDEX IF NOT EXISTS idx_event_editions_line ON event_editions(line_id);

CREATE TABLE IF NOT EXISTS event_logs (
  id          SERIAL PRIMARY KEY,
  edition_id  INTEGER NOT NULL REFERENCES event_editions(id) ON DELETE CASCADE,
  log_date    DATE NOT NULL,
  title       VARCHAR(200) NOT NULL,
  body        TEXT,
  author_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_event_logs_edition ON event_logs(edition_id, log_date);

CREATE TABLE IF NOT EXISTS event_files (
  id           SERIAL PRIMARY KEY,
  edition_id   INTEGER NOT NULL REFERENCES event_editions(id) ON DELETE CASCADE,
  log_id       INTEGER REFERENCES event_logs(id) ON DELETE SET NULL,
  is_key       BOOLEAN NOT NULL DEFAULT false,
  filename     VARCHAR(500) NOT NULL,
  filepath     VARCHAR(500) NOT NULL,
  filesize     BIGINT,
  mimetype     VARCHAR(200),
  uploaded_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_event_files_edition ON event_files(edition_id);

CREATE TABLE IF NOT EXISTS event_costs (
  id          SERIAL PRIMARY KEY,
  edition_id  INTEGER NOT NULL REFERENCES event_editions(id) ON DELETE CASCADE,
  item        VARCHAR(200) NOT NULL,
  amount      BIGINT,
  memo        TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_event_costs_edition ON event_costs(edition_id);

CREATE TABLE IF NOT EXISTS event_people (
  id          SERIAL PRIMARY KEY,
  edition_id  INTEGER NOT NULL REFERENCES event_editions(id) ON DELETE CASCADE,
  role        VARCHAR(100),
  name        VARCHAR(100) NOT NULL,
  org         VARCHAR(200),
  contact     VARCHAR(200),
  memo        TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_event_people_edition ON event_people(edition_id);
