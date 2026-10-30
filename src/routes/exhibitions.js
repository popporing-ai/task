const express = require('express');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const db = require('../db');
const authMiddleware = require('../middleware/auth');
const auditMiddleware = require('../middleware/audit');

// 전시회와 외부 행사 이력
// 권한: 마케팅본부 멤버와 관리자 = 전체 조회와 편집
//       그 밖의 로그인 사용자 = 참가 확정 행사의 요약, 결과 수치, 핵심 자료만 조회
const router = express.Router();
router.use(authMiddleware);

const KINDS = ['전시회', '세미나/컨퍼런스', '포럼', '기업행사', '기술교류회/상담회', '자체행사', '기타'];
const FORMS = ['단독 부스', '공동관', '파트너 부스 지원', '발표', '패널', '초청 시연', '자체 주최', '참석'];
const DECISIONS = ['검토중', '참가', '불참', '보류', '참관', '취소'];

// 파일은 정적 공개 경로(/task/uploads)에서 차단되는 하위 폴더에 저장한다 (server.js 참조).
// 저장 파일명은 무작위 값이라 경로를 추측할 수 없다.
const UPLOAD_ROOT = path.join(__dirname, '..', '..', 'uploads');
const EXHIBIT_DIR = path.join(UPLOAD_ROOT, '_exhibitions');
const TMP_DIR = path.join(EXHIBIT_DIR, '_tmp');
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, TMP_DIR),
    filename: (req, file, cb) => {
      const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
      cb(null, crypto.randomBytes(16).toString('hex') + path.extname(originalName).toLowerCase());
    },
  }),
  limits: { fileSize: 200 * 1024 * 1024 },
});

const isEditor = (user) => user && (user.role === 'admin' || user.is_marketing_member === true);

function requireEditor(req, res, next) {
  if (!isEditor(req.user)) {
    return res.status(403).json({ data: null, error: '마케팅본부만 편집할 수 있습니다.' });
  }
  next();
}

// 마케팅 외 사용자에게 내려주는 필드 (검토 사유, 내부 메모, 캘린더 연결 정보 제외)
const PUBLIC_FIELDS = [
  'id', 'line_id', 'year', 'name', 'start_date', 'end_date', 'date_text', 'venue', 'region',
  'organizer', 'homepage', 'event_kind', 'participation_form', 'partner_name', 'decision',
  'owner_id', 'owner_name', 'booth_no', 'booth_size', 'backwall_main', 'backwall_sub', 'products',
  'demo_text', 'session_text', 'material_text', 'booth_visitors', 'consult_count', 'db_count',
  'db_large_corp', 'opportunity_count', 'key_companies', 'followup', 'cover_id',
];
const pick = (row) => Object.fromEntries(PUBLIC_FIELDS.map(k => [k, row[k]]));

const EDITION_SELECT = `
  SELECT e.*, u.name AS owner_name,
         COALESCE(e.cover_file_id, (
           SELECT f.id FROM event_files f
           WHERE f.edition_id = e.id AND f.is_key AND f.mimetype LIKE 'image/%'
           ORDER BY f.id LIMIT 1
         )) AS cover_id
  FROM event_editions e
  LEFT JOIN users u ON u.id = e.owner_id
`;

// 빈 문자열은 NULL, 숫자 칸은 0과 빈 값을 구분해서 저장한다
const str = (v) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim());
const int = (v) => {
  if (v === undefined || v === null || String(v).trim() === '') return null;
  const n = parseInt(String(v).replace(/,/g, ''), 10);
  return Number.isFinite(n) ? n : null;
};
const date = (v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);

function normalizeEdition(body) {
  const start_date = date(body.start_date);
  const end_date = date(body.end_date);
  const year = start_date ? parseInt(start_date.slice(0, 4), 10) : int(body.year);
  return {
    name: str(body.name),
    year,
    start_date,
    end_date,
    date_text: str(body.date_text),
    venue: str(body.venue),
    region: str(body.region),
    organizer: str(body.organizer),
    homepage: str(body.homepage),
    event_kind: KINDS.includes(body.event_kind) ? body.event_kind : '전시회',
    participation_form: FORMS.includes(body.participation_form) ? body.participation_form : null,
    partner_name: str(body.partner_name),
    decision: DECISIONS.includes(body.decision) ? body.decision : '검토중',
    decision_reason: str(body.decision_reason),
    owner_id: int(body.owner_id),
    booth_no: str(body.booth_no),
    booth_size: str(body.booth_size),
    backwall_main: str(body.backwall_main),
    backwall_sub: str(body.backwall_sub),
    products: Array.isArray(body.products) ? body.products.map(int).filter(n => n !== null) : [],
    demo_text: str(body.demo_text),
    session_text: str(body.session_text),
    material_text: str(body.material_text),
    booth_visitors: int(body.booth_visitors),
    consult_count: int(body.consult_count),
    db_count: int(body.db_count),
    db_large_corp: int(body.db_large_corp),
    opportunity_count: int(body.opportunity_count),
    key_companies: str(body.key_companies),
    followup: str(body.followup),
    memo: str(body.memo),
  };
}
const EDITABLE = Object.keys(normalizeEdition({}));

// 참가 확정 행사를 팀 캘린더에 맞춘다.
// 참가 + 시작일 있음 -> 일정 생성 또는 갱신 (외부 공개, 유형 '행사')
// 그 밖의 상태 -> 연결된 일정 삭제
async function syncCalendar(editionId, userId) {
  // DATE 칸은 시간대 변환 없이 문자열로 받아 그대로 넘긴다
  const { rows } = await db.query(
    'SELECT *, start_date::text AS sd, end_date::text AS ed FROM event_editions WHERE id = $1', [editionId]
  );
  const e = rows[0];
  if (!e) return;

  const shouldExist = e.decision === '참가' && e.start_date;
  if (!shouldExist) {
    if (e.calendar_event_id) {
      await db.query('DELETE FROM calendar_events WHERE id = $1', [e.calendar_event_id]);
      await db.query('UPDATE event_editions SET calendar_event_id = NULL WHERE id = $1', [e.id]);
    }
    return;
  }

  const typeRes = await db.query(`SELECT color FROM calendar_event_types WHERE type_key = 'event'`);
  const color = typeRes.rows[0]?.color || '#F5A623';
  // 공개 캘린더에 그대로 노출되므로 설명에는 장소만 넣는다
  const params = [e.name, e.venue || null, e.sd, e.ed || null, color];

  if (e.calendar_event_id) {
    const upd = await db.query(`
      UPDATE calendar_events SET title = $1, description = $2, event_type = 'event',
        start_date = $3, end_date = $4, color = $5, all_day = true, is_public = true, updated_at = NOW()
      WHERE id = $6 RETURNING id
    `, [...params, e.calendar_event_id]);
    if (upd.rows.length) return;
  }
  const ins = await db.query(`
    INSERT INTO calendar_events (title, description, event_type, start_date, end_date, color, all_day, is_public, created_by)
    VALUES ($1, $2, 'event', $3, $4, $5, true, true, $6) RETURNING id
  `, [...params, userId]);
  await db.query('UPDATE event_editions SET calendar_event_id = $1 WHERE id = $2', [ins.rows[0].id, e.id]);
}

// 행사명으로 같은 행사 그룹을 찾거나 만든다
async function resolveLine(lineId, name) {
  if (lineId) {
    const { rows } = await db.query('SELECT id FROM event_lines WHERE id = $1', [lineId]);
    if (rows.length) return rows[0].id;
  }
  const ins = await db.query('INSERT INTO event_lines (name) VALUES ($1) RETURNING id', [name]);
  return ins.rows[0].id;
}

async function loadEdition(id) {
  const { rows } = await db.query(`${EDITION_SELECT} WHERE e.id = $1`, [id]);
  return rows[0] || null;
}

// ───────── 행사 목록 ─────────
router.get('/', async (req, res, next) => {
  try {
    const editor = isEditor(req.user);
    const where = editor ? '' : `WHERE e.decision = '참가'`;
    const { rows } = await db.query(`
      ${EDITION_SELECT}
      ${where}
      ORDER BY e.year DESC, e.start_date DESC NULLS LAST, e.id DESC
    `);
    res.json({ data: editor ? rows : rows.map(pick), meta: { editor } });
  } catch (err) { next(err); }
});

// 행사명 자동완성용: 같은 행사의 가장 최근 회차 정보
router.get('/lines', requireEditor, async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT DISTINCT ON (e.name) e.name, e.line_id, e.organizer, e.venue, e.region,
             e.homepage, e.event_kind, e.year
      FROM event_editions e
      ORDER BY e.name, e.year DESC, e.id DESC
    `);
    res.json({ data: rows });
  } catch (err) { next(err); }
});

// ───────── 진행 기록 ─────────
router.post('/logs', requireEditor, async (req, res, next) => {
  try {
    const { edition_id, log_date, title, body } = req.body;
    if (!int(edition_id) || !date(log_date) || !str(title)) {
      return res.status(400).json({ data: null, error: '날짜와 제목은 필수입니다.' });
    }
    const { rows } = await db.query(`
      INSERT INTO event_logs (edition_id, log_date, title, body, author_id)
      VALUES ($1, $2, $3, $4, $5) RETURNING *
    `, [int(edition_id), log_date, str(title), str(body), req.user.id]);
    res.status(201).json({ data: rows[0] });
  } catch (err) { next(err); }
});

router.put('/logs/:id(\\d+)', requireEditor, auditMiddleware('event_logs'), async (req, res, next) => {
  try {
    const { log_date, title, body } = req.body;
    if (!date(log_date) || !str(title)) {
      return res.status(400).json({ data: null, error: '날짜와 제목은 필수입니다.' });
    }
    const { rows } = await db.query(`
      UPDATE event_logs SET log_date = $1, title = $2, body = $3, updated_at = NOW()
      WHERE id = $4 RETURNING *
    `, [log_date, str(title), str(body), req.params.id]);
    if (!rows.length) return res.status(404).json({ data: null, error: '기록을 찾을 수 없습니다.' });
    res.json({ data: rows[0] });
  } catch (err) { next(err); }
});

router.delete('/logs/:id(\\d+)', requireEditor, auditMiddleware('event_logs'), async (req, res, next) => {
  try {
    // 기록에 붙은 파일은 지우지 않고 기록 연결만 끊는다 (ON DELETE SET NULL)
    const { rows } = await db.query('DELETE FROM event_logs WHERE id = $1 RETURNING *', [req.params.id]);
    if (!rows.length) return res.status(404).json({ data: null, error: '기록을 찾을 수 없습니다.' });
    res.json({ data: rows[0] });
  } catch (err) { next(err); }
});

// ───────── 파일 ─────────
router.post('/files', requireEditor, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ data: null, error: '파일이 없습니다.' });
    const editionId = int(req.body.edition_id);
    const edition = editionId ? await loadEdition(editionId) : null;
    if (!edition) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ data: null, error: '행사를 찾을 수 없습니다.' });
    }
    const dir = path.join(EXHIBIT_DIR, `event_${editionId}`);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, path.basename(req.file.path));
    fs.renameSync(req.file.path, target);

    const originalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
    const { rows } = await db.query(`
      INSERT INTO event_files (edition_id, log_id, is_key, filename, filepath, filesize, mimetype, uploaded_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *
    `, [
      editionId,
      int(req.body.log_id),
      req.body.is_key === 'true',
      originalName,
      path.relative(UPLOAD_ROOT, target).replace(/\\/g, '/'),
      req.file.size,
      req.file.mimetype,
      req.user.id,
    ]);
    res.status(201).json({ data: rows[0] });
  } catch (err) {
    if (req.file) fs.unlink(req.file.path, () => {});
    next(err);
  }
});

// 파일 보기와 내려받기. 이미지와 PDF는 ?inline=1 이면 브라우저에서 바로 연다.
router.get('/files/:id(\\d+)', async (req, res, next) => {
  try {
    const { rows } = await db.query(`
      SELECT f.*, e.decision FROM event_files f
      JOIN event_editions e ON e.id = f.edition_id WHERE f.id = $1
    `, [req.params.id]);
    const f = rows[0];
    if (!f) return res.status(404).json({ data: null, error: '파일을 찾을 수 없습니다.' });
    if (!isEditor(req.user) && !(f.is_key && f.decision === '참가')) {
      return res.status(403).json({ data: null, error: '열람 권한이 없습니다.' });
    }
    const filePath = path.join(UPLOAD_ROOT, f.filepath);
    if (!filePath.startsWith(EXHIBIT_DIR) || !fs.existsSync(filePath)) {
      return res.status(404).json({ data: null, error: '파일이 서버에 없습니다.' });
    }
    const viewable = /^image\//.test(f.mimetype || '') || f.mimetype === 'application/pdf';
    if (req.query.inline === '1' && viewable) {
      res.setHeader('Content-Type', f.mimetype);
      res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(f.filename)}`);
      res.setHeader('Cache-Control', 'private, max-age=86400');
      return res.sendFile(filePath);
    }
    res.download(filePath, f.filename);
  } catch (err) { next(err); }
});

// 핵심 자료 지정 또는 해제
router.patch('/files/:id(\\d+)', requireEditor, auditMiddleware('event_files'), async (req, res, next) => {
  try {
    const { rows } = await db.query(
      'UPDATE event_files SET is_key = $1 WHERE id = $2 RETURNING *',
      [req.body.is_key === true, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ data: null, error: '파일을 찾을 수 없습니다.' });
    res.json({ data: rows[0] });
  } catch (err) { next(err); }
});

router.delete('/files/:id(\\d+)', requireEditor, auditMiddleware('event_files'), async (req, res, next) => {
  try {
    const { rows } = await db.query('DELETE FROM event_files WHERE id = $1 RETURNING *', [req.params.id]);
    if (!rows.length) return res.status(404).json({ data: null, error: '파일을 찾을 수 없습니다.' });
    await db.query('UPDATE event_editions SET cover_file_id = NULL WHERE cover_file_id = $1', [rows[0].id]);
    fs.unlink(path.join(UPLOAD_ROOT, rows[0].filepath), () => {});
    res.json({ data: rows[0] });
  } catch (err) { next(err); }
});

// ───────── 비용, 인력 ─────────
router.post('/costs', requireEditor, async (req, res, next) => {
  try {
    const { edition_id, item, amount, memo } = req.body;
    if (!int(edition_id) || !str(item)) return res.status(400).json({ data: null, error: '항목명은 필수입니다.' });
    const { rows } = await db.query(
      'INSERT INTO event_costs (edition_id, item, amount, memo) VALUES ($1, $2, $3, $4) RETURNING *',
      [int(edition_id), str(item), int(amount), str(memo)]
    );
    res.status(201).json({ data: rows[0] });
  } catch (err) { next(err); }
});

router.delete('/costs/:id(\\d+)', requireEditor, async (req, res, next) => {
  try {
    const { rows } = await db.query('DELETE FROM event_costs WHERE id = $1 RETURNING *', [req.params.id]);
    res.json({ data: rows[0] || null });
  } catch (err) { next(err); }
});

router.post('/people', requireEditor, async (req, res, next) => {
  try {
    const { edition_id, role, name, org, contact, memo } = req.body;
    if (!int(edition_id) || !str(name)) return res.status(400).json({ data: null, error: '이름은 필수입니다.' });
    const { rows } = await db.query(
      'INSERT INTO event_people (edition_id, role, name, org, contact, memo) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [int(edition_id), str(role), str(name), str(org), str(contact), str(memo)]
    );
    res.status(201).json({ data: rows[0] });
  } catch (err) { next(err); }
});

router.delete('/people/:id(\\d+)', requireEditor, async (req, res, next) => {
  try {
    const { rows } = await db.query('DELETE FROM event_people WHERE id = $1 RETURNING *', [req.params.id]);
    res.json({ data: rows[0] || null });
  } catch (err) { next(err); }
});

// ───────── 행사 상세 ─────────
router.get('/:id(\\d+)', async (req, res, next) => {
  try {
    const editor = isEditor(req.user);
    const e = await loadEdition(req.params.id);
    if (!e || (!editor && e.decision !== '참가')) {
      return res.status(404).json({ data: null, error: '행사를 찾을 수 없습니다.' });
    }

    const filesSql = `
      SELECT f.id, f.log_id, f.is_key, f.filename, f.filesize, f.mimetype, f.created_at, u.name AS uploaded_by_name
      FROM event_files f LEFT JOIN users u ON u.id = f.uploaded_by
      WHERE f.edition_id = $1 ${editor ? '' : 'AND f.is_key'}
      ORDER BY f.is_key DESC, f.id`;
    const siblingsSql = `
      SELECT id, year, name, start_date, decision, participation_form, db_count, consult_count, booth_visitors
      FROM event_editions
      WHERE line_id = $1 AND id <> $2 ${editor ? '' : `AND decision = '참가'`}
      ORDER BY year DESC, start_date DESC NULLS LAST`;

    const [files, siblings, logs, costs, people] = await Promise.all([
      db.query(filesSql, [e.id]),
      e.line_id ? db.query(siblingsSql, [e.line_id, e.id]) : Promise.resolve({ rows: [] }),
      editor ? db.query(`
        SELECT l.*, u.name AS author_name FROM event_logs l LEFT JOIN users u ON u.id = l.author_id
        WHERE l.edition_id = $1 ORDER BY l.log_date, l.id`, [e.id]) : Promise.resolve({ rows: [] }),
      editor ? db.query('SELECT * FROM event_costs WHERE edition_id = $1 ORDER BY id', [e.id]) : Promise.resolve({ rows: [] }),
      editor ? db.query('SELECT * FROM event_people WHERE edition_id = $1 ORDER BY id', [e.id]) : Promise.resolve({ rows: [] }),
    ]);

    res.json({
      data: {
        ...(editor ? e : pick(e)),
        files: files.rows,
        siblings: siblings.rows,
        logs: logs.rows,
        costs: costs.rows,
        people: people.rows,
      },
      meta: { editor },
    });
  } catch (err) { next(err); }
});

// 행사 생성
router.post('/', requireEditor, auditMiddleware('event_editions'), async (req, res, next) => {
  try {
    const d = normalizeEdition(req.body);
    if (!d.name) return res.status(400).json({ data: null, error: '행사명은 필수입니다.' });
    if (!d.year) return res.status(400).json({ data: null, error: '시작일 또는 연도를 입력해 주세요.' });

    const lineId = await resolveLine(int(req.body.line_id), d.name);
    const cols = ['line_id', 'created_by', ...EDITABLE];
    const vals = [lineId, req.user.id, ...EDITABLE.map(k => d[k])];
    const { rows } = await db.query(`
      INSERT INTO event_editions (${cols.join(', ')})
      VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id
    `, vals);

    await syncCalendar(rows[0].id, req.user.id);
    res.status(201).json({ data: await loadEdition(rows[0].id), message: '행사가 등록되었습니다.' });
  } catch (err) { next(err); }
});

// 행사 전체 수정
router.put('/:id(\\d+)', requireEditor, auditMiddleware('event_editions'), async (req, res, next) => {
  try {
    const d = normalizeEdition(req.body);
    if (!d.name) return res.status(400).json({ data: null, error: '행사명은 필수입니다.' });
    if (!d.year) return res.status(400).json({ data: null, error: '시작일 또는 연도를 입력해 주세요.' });

    const sets = EDITABLE.map((k, i) => `${k} = $${i + 1}`);
    const vals = EDITABLE.map(k => d[k]);
    const params = [...vals];
    // 자동완성으로 다른 행사를 고른 경우에만 그룹을 옮긴다
    if (int(req.body.line_id)) {
      sets.push(`line_id = $${params.length + 1}`);
      params.push(await resolveLine(int(req.body.line_id), d.name));
    }
    params.push(req.params.id);
    const { rows } = await db.query(`
      UPDATE event_editions SET ${sets.join(', ')}, updated_at = NOW()
      WHERE id = $${params.length} RETURNING id
    `, params);
    if (!rows.length) return res.status(404).json({ data: null, error: '행사를 찾을 수 없습니다.' });

    await syncCalendar(rows[0].id, req.user.id);
    res.json({ data: await loadEdition(rows[0].id), message: '행사가 수정되었습니다.' });
  } catch (err) { next(err); }
});

// 일부 수정 (검토 목록의 결정 바로 바꾸기, 대표 사진 지정)
router.patch('/:id(\\d+)', requireEditor, auditMiddleware('event_editions'), async (req, res, next) => {
  try {
    const sets = [];
    const params = [];
    if (req.body.decision !== undefined) {
      if (!DECISIONS.includes(req.body.decision)) {
        return res.status(400).json({ data: null, error: '알 수 없는 결정 값입니다.' });
      }
      params.push(req.body.decision);
      sets.push(`decision = $${params.length}`);
    }
    if (req.body.cover_file_id !== undefined) {
      params.push(int(req.body.cover_file_id));
      sets.push(`cover_file_id = $${params.length}`);
    }
    if (!sets.length) return res.status(400).json({ data: null, error: '바꿀 값이 없습니다.' });
    params.push(req.params.id);
    const { rows } = await db.query(`
      UPDATE event_editions SET ${sets.join(', ')}, updated_at = NOW()
      WHERE id = $${params.length} RETURNING id
    `, params);
    if (!rows.length) return res.status(404).json({ data: null, error: '행사를 찾을 수 없습니다.' });

    await syncCalendar(rows[0].id, req.user.id);
    res.json({ data: await loadEdition(rows[0].id) });
  } catch (err) { next(err); }
});

// 행사 삭제 (연결된 캘린더 일정과 파일도 함께 지움)
router.delete('/:id(\\d+)', requireEditor, auditMiddleware('event_editions'), async (req, res, next) => {
  try {
    const { rows } = await db.query('DELETE FROM event_editions WHERE id = $1 RETURNING *', [req.params.id]);
    if (!rows.length) return res.status(404).json({ data: null, error: '행사를 찾을 수 없습니다.' });
    if (rows[0].calendar_event_id) {
      await db.query('DELETE FROM calendar_events WHERE id = $1', [rows[0].calendar_event_id]);
    }
    fs.rm(path.join(EXHIBIT_DIR, `event_${rows[0].id}`), { recursive: true, force: true }, () => {});
    res.json({ data: rows[0], message: '행사가 삭제되었습니다.' });
  } catch (err) { next(err); }
});

module.exports = router;
