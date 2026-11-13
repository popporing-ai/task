// 직원 공유 요청 꾸러미 -> 슬랙 자동 게시
//
// 흐름
//  1. 콘텐츠 행에 배포 완료 URL(publish_url)이 저장되면 syncByTopicKey()가 불린다.
//  2. 그 주제의 꾸러미가 켜져 있고 공유 대상 채널 링크가 1개 이상이면
//     - 아직 안 올렸으면 슬랙에 새 메시지 1건
//     - 이미 올렸으면 같은 메시지를 수정 (채널 링크가 늘어날 때마다 알림이 쌓이지 않게)
//  3. 정한 시간이 지나면 같은 스레드에 리마인드를 한 번만 단다 (평일 근무시간에만).
//
// 환경변수 (미설정이면 기능 전체가 꺼지고, 콘텐츠 저장에는 영향 없음)
//  SLACK_BOT_TOKEN           xoxb-... (scope: chat:write)
//  SLACK_SHARE_CHANNEL       게시할 채널 ID (예: C0123456789). 봇을 채널에 초대해야 함
//  SLACK_SHARE_REMIND_HOURS  리마인드까지 시간. 기본 6, 0이면 리마인드 안 함
//
// 직원 개인별 반응(누가 눌렀는지)은 조회도 저장도 하지 않는다.

const db = require('../db');

// 공유 요청 대상 채널 (v0.4 기획: 링크드인, 페이스북, 유튜브, 네이버 블로그)
const SHARE_CHANNELS = ['LI', 'FB', 'YT', 'BL'];
const CHANNEL_LABELS = { LI: '링크드인', FB: '페이스북', YT: '유튜브', BL: '블로그' };
const EMPLOYEE_TAG = '#버넥트임직원';

function config() {
  const token = process.env.SLACK_BOT_TOKEN || '';
  const channel = process.env.SLACK_SHARE_CHANNEL || '';
  const remindRaw = process.env.SLACK_SHARE_REMIND_HOURS;
  const remindHours = remindRaw === undefined || remindRaw === '' ? 6 : Number(remindRaw);
  return {
    token,
    channel,
    remindHours: Number.isFinite(remindHours) && remindHours > 0 ? remindHours : 0,
    enabled: Boolean(token && channel),
  };
}

function isConfigured() {
  return config().enabled;
}

// 주제가 있으면 주제 문자열, 없으면 단독 콘텐츠 키
function topicKeyOf(item) {
  const t = item?.topic && String(item.topic).trim();
  return t ? t : `item:${item.id}`;
}

// 슬랙 mrkdwn 제어문자 이스케이프
function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function slackCall(method, payload) {
  const { token } = config();
  const res = await fetch(`https://slack.com/api/${method}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  if (!body.ok) {
    throw new Error(`Slack ${method} 실패: ${body.error || `HTTP ${res.status}`}`);
  }
  return body;
}

// 꾸러미 본문 생성 (순수 함수, 테스트 가능)
function buildMessage(pkg, items) {
  const linked = items
    .filter(it => SHARE_CHANNELS.includes(it.channel) && it.publish_url)
    .sort((a, b) => SHARE_CHANNELS.indexOf(a.channel) - SHARE_CHANNELS.indexOf(b.channel));
  if (linked.length === 0) return null;

  // 같은 채널이 여러 행이면 모두 표기 (예: 링크드인 2건)
  const linkLine = linked
    .map(it => `${CHANNEL_LABELS[it.channel]} <${it.publish_url}|열기>`)
    .join('  /  ');

  const first = items[0];
  const title = (first.topic && first.topic.trim()) || first.title;
  const lines = [`새 글이 올라갔어요: ${esc(title)}`, linkLine];

  if (pkg.summary && pkg.summary.trim()) {
    lines.push('', `한 줄 요약: ${esc(pkg.summary.trim())}`);
  }

  const examples = String(pkg.comment_examples || '')
    .split('\n').map(s => s.trim()).filter(Boolean);
  if (examples.length) {
    lines.push('', '댓글 방향 예시 (본인 말로 바꿔 주세요)');
    for (const ex of examples) lines.push(`- ${esc(ex)}`);
  }

  const channels = new Set(linked.map(it => it.channel));
  if (channels.has('LI') || channels.has('FB')) {
    const repost = String(pkg.repost_text || '').trim();
    const withTag = repost.includes(EMPLOYEE_TAG) ? repost : `${repost} ${EMPLOYEE_TAG}`.trim();
    lines.push('', `리포스트하실 때: ${esc(withTag)}`);
    lines.push('리포스트에 회사 계정을 태그해 주시면 회사 계정이 찾아가 인사드릴게요.');
  }
  if (channels.has('BL')) {
    lines.push('', '네이버 공감과 댓글은 회사 와이파이를 끄고 LTE나 집에서 해 주세요. 같은 IP에서 몰리면 네이버가 걸러냅니다.');
  }

  lines.push('', '했다면 이 글에 :raised_hands: 남겨 주셔도 좋아요 (안 남겨도 됩니다).');
  return lines.join('\n');
}

// 같은 키에 대한 동시 실행을 막아 중복 게시 방지 (단일 프로세스 기준)
const locks = new Map();
function withLock(key, fn) {
  const prev = locks.get(key) || Promise.resolve();
  const next = prev.catch(() => {}).then(fn);
  locks.set(key, next);
  next.finally(() => { if (locks.get(key) === next) locks.delete(key); });
  return next;
}

async function loadItemsForKey(topicKey) {
  if (topicKey.startsWith('item:')) {
    const id = Number(topicKey.slice(5));
    const { rows } = await db.query('SELECT * FROM content_items WHERE id = $1', [id]);
    return rows;
  }
  const { rows } = await db.query(
    'SELECT * FROM content_items WHERE topic = $1 ORDER BY id', [topicKey]
  );
  return rows;
}

// 꾸러미 상태를 슬랙에 맞춘다. 실패해도 throw하지 않고 last_error에 남긴다.
async function syncByTopicKey(topicKey) {
  return withLock(topicKey, async () => {
    const { rows: pkgRows } = await db.query(
      'SELECT * FROM share_packages WHERE topic_key = $1', [topicKey]
    );
    const pkg = pkgRows[0];
    if (!pkg || !pkg.enabled) return pkg || null;

    const cfg = config();
    if (!cfg.enabled) return pkg;

    try {
      const items = await loadItemsForKey(topicKey);
      if (items.length === 0) return pkg;
      const text = buildMessage(pkg, items);
      if (!text) return pkg; // 아직 공유 대상 채널 링크 없음

      if (!pkg.slack_ts) {
        const r = await slackCall('chat.postMessage', {
          channel: cfg.channel, text, unfurl_links: false, unfurl_media: false,
        });
        const due = cfg.remindHours ? new Date(Date.now() + cfg.remindHours * 3600 * 1000) : null;
        const { rows } = await db.query(`
          UPDATE share_packages SET slack_channel=$1, slack_ts=$2, last_text=$3,
            posted_at=NOW(), reminder_due_at=$4, last_error=NULL, updated_at=NOW()
          WHERE id=$5 RETURNING *`, [r.channel, r.ts, text, due, pkg.id]);
        return rows[0];
      }

      if (text === pkg.last_text) {
        if (pkg.last_error) {
          await db.query('UPDATE share_packages SET last_error=NULL WHERE id=$1', [pkg.id]);
        }
        return { ...pkg, last_error: null };
      }

      await slackCall('chat.update', {
        channel: pkg.slack_channel, ts: pkg.slack_ts, text,
      });
      const { rows } = await db.query(`
        UPDATE share_packages SET last_text=$1, last_error=NULL, updated_at=NOW()
        WHERE id=$2 RETURNING *`, [text, pkg.id]);
      return rows[0];
    } catch (err) {
      console.error(`[slack_share] ${topicKey}:`, err.message);
      const { rows } = await db.query(
        'UPDATE share_packages SET last_error=$1, updated_at=NOW() WHERE id=$2 RETURNING *',
        [err.message.slice(0, 500), pkg.id]
      );
      return rows[0];
    }
  });
}

// 콘텐츠 저장 후 호출 — 응답을 막지 않도록 기다리지 않고 실행
function onContentSaved(item, prevItem) {
  if (!item) return;
  const keys = new Set([topicKeyOf(item)]);
  // 주제가 바뀌면 예전 주제 꾸러미에서도 링크가 빠지므로 함께 갱신
  if (prevItem) keys.add(topicKeyOf(prevItem));
  for (const key of keys) {
    syncByTopicKey(key).catch(err => console.error('[slack_share] sync error:', err.message));
  }
}

// 리마인드: 평일 09~19시(KST)에만 보낸다. 밤이나 주말에 기한이 지나면 다음 근무시간에 나간다.
function isKstWorkingHour(now = new Date()) {
  const kst = new Date(now.getTime() + 9 * 3600 * 1000);
  const day = kst.getUTCDay();
  const hour = kst.getUTCHours();
  return day >= 1 && day <= 5 && hour >= 9 && hour < 19;
}

const REMINDER_TEXT = '점심이나 퇴근길에 못 보신 분들 위해 한 번 더 올려요. 위 링크 그대로 쓰시면 됩니다.';

async function sendDueReminders() {
  if (!isConfigured() || !isKstWorkingHour()) return;
  const { rows } = await db.query(`
    SELECT * FROM share_packages
    WHERE enabled = true AND slack_ts IS NOT NULL
      AND reminder_sent_at IS NULL AND reminder_due_at IS NOT NULL
      AND reminder_due_at <= NOW()
    ORDER BY reminder_due_at LIMIT 20`);
  for (const pkg of rows) {
    try {
      await slackCall('chat.postMessage', {
        channel: pkg.slack_channel, thread_ts: pkg.slack_ts, text: REMINDER_TEXT,
      });
      await db.query('UPDATE share_packages SET reminder_sent_at=NOW() WHERE id=$1', [pkg.id]);
    } catch (err) {
      console.error(`[slack_share] reminder ${pkg.topic_key}:`, err.message);
      await db.query('UPDATE share_packages SET last_error=$1 WHERE id=$2',
        [err.message.slice(0, 500), pkg.id]);
    }
  }
}

function startReminderLoop() {
  if (!isConfigured()) {
    console.log('[slack_share] SLACK_BOT_TOKEN 또는 SLACK_SHARE_CHANNEL 미설정 — 슬랙 공유 기능 꺼짐');
    return;
  }
  console.log('[slack_share] 슬랙 공유 기능 켜짐');
  setInterval(() => {
    sendDueReminders().catch(err => console.error('[slack_share] reminder loop:', err.message));
  }, 10 * 60 * 1000);
}

module.exports = {
  SHARE_CHANNELS,
  isConfigured,
  topicKeyOf,
  buildMessage,
  syncByTopicKey,
  onContentSaved,
  isKstWorkingHour,
  startReminderLoop,
};
