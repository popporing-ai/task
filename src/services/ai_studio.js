// 콘텐츠 AI 스튜디오 — 개인 AI 키 보관(기기 묶음) + LLM 호출
//
// 키 보관 규칙
//   - 키는 계정당 1개, 등록한 브라우저(기기 쿠키) 1개에만 묶인다.
//   - 암호화 키 = sha256(AI_KEY_SECRET + 기기 쿠키 토큰). 기기 쿠키가 없으면 서버도 복호화할 수 없다.
//   - 같은 계정으로 다른 기기에서 로그인하면 키를 쓸 수 없고, 거기서 다시 등록하면 기존 기기 등록은 대체된다.
const crypto = require('crypto');
const sdk = require('@anthropic-ai/sdk');
const Anthropic = sdk.default || sdk;

const DEVICE_COOKIE = 'task_device';
const DEVICE_COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax',
  secure: false, // 사내망 HTTP — 세션 쿠키와 같은 조건
  path: '/task',
  maxAge: 365 * 24 * 60 * 60 * 1000,
};

function isConfigured() {
  return !!process.env.AI_KEY_SECRET;
}

function sha256Hex(s) {
  return crypto.createHash('sha256').update(s).digest('hex');
}

function cipherKey(deviceToken) {
  return crypto.createHash('sha256').update(`${process.env.AI_KEY_SECRET}\0${deviceToken}`).digest();
}

function encryptKey(apiKey, deviceToken) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', cipherKey(deviceToken), iv);
  const ct = Buffer.concat([c.update(apiKey, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString('base64');
}

// 기기 토큰이 다르면 GCM 인증 실패로 예외 → null
function decryptKey(enc, deviceToken) {
  try {
    const buf = Buffer.from(enc, 'base64');
    const d = crypto.createDecipheriv('aes-256-gcm', cipherKey(deviceToken), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

// 기기 쿠키를 읽고, 없으면 새로 발급한다 (키 등록 시에만 발급)
function ensureDeviceToken(req, res) {
  let token = req.cookies?.[DEVICE_COOKIE];
  if (!token || !/^[0-9a-f]{64}$/.test(token)) {
    token = crypto.randomBytes(32).toString('hex');
  }
  res.cookie(DEVICE_COOKIE, token, DEVICE_COOKIE_OPTS); // 만료 연장 겸 재발급
  return token;
}

function readDeviceToken(req) {
  const token = req.cookies?.[DEVICE_COOKIE];
  return token && /^[0-9a-f]{64}$/.test(token) ? token : null;
}

// 서버 fallback(거절 시 다른 모델로 자동 재시도)을 지원하는 모델만 옵션을 붙인다
const FALLBACK_MODELS = /^claude-(opus-5|sonnet-5-5|fable-5)/;

// 사용자에게 보여줄 수 있는 오류. status 는 HTTP 응답 코드로 쓴다.
class AiError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

async function callAnthropic({ apiKey, model, system, user, maxTokens }) {
  const client = new Anthropic({ apiKey, maxRetries: 1, timeout: 120 * 1000 });
  const params = {
    model,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: user }],
  };
  let response;
  try {
    if (FALLBACK_MODELS.test(model)) {
      response = await client.beta.messages.create({
        ...params,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      });
    } else {
      response = await client.messages.create(params);
    }
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) throw new AiError('Claude API 키가 올바르지 않습니다. 키를 다시 등록해주세요.', 400);
    if (err instanceof Anthropic.PermissionDeniedError) throw new AiError('이 API 키로는 해당 모델을 사용할 수 없습니다.', 400);
    if (err instanceof Anthropic.NotFoundError) throw new AiError(`모델 "${model}"을 찾을 수 없습니다. 모델 이름을 확인해주세요.`, 400);
    if (err instanceof Anthropic.RateLimitError) throw new AiError('Claude API 사용량 한도에 걸렸습니다. 잠시 뒤 다시 시도해주세요.', 429);
    if (err instanceof Anthropic.APIConnectionError) throw new AiError('서버에서 Claude API에 연결하지 못했습니다. 서버의 외부 인터넷 연결을 확인해주세요.');
    if (err instanceof Anthropic.APIError) throw new AiError(`Claude API 오류 (${err.status}): ${err.message}`);
    throw err;
  }
  if (response.stop_reason === 'refusal') throw new AiError('AI가 이 요청을 거절했습니다. 주제나 참고 자료를 바꿔 다시 시도해주세요.', 422);
  const text = response.content.filter(b => b.type === 'text').map(b => b.text).join('');
  if (response.stop_reason === 'max_tokens' && !text) throw new AiError('AI 응답이 길이 제한에 걸려 비어 있습니다. 다시 시도해주세요.');
  return text;
}

async function callOpenAI({ apiKey, model, system, user, maxTokens }) {
  let res;
  try {
    res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model,
        max_completion_tokens: maxTokens,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
      signal: AbortSignal.timeout(120 * 1000),
    });
  } catch (err) {
    throw new AiError('서버에서 OpenAI API에 연결하지 못했습니다. 서버의 외부 인터넷 연결을 확인해주세요.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `HTTP ${res.status}`;
    if (res.status === 401) throw new AiError('OpenAI API 키가 올바르지 않습니다. 키를 다시 등록해주세요.', 400);
    if (res.status === 404) throw new AiError(`모델 "${model}"을 찾을 수 없습니다. 모델 이름을 확인해주세요.`, 400);
    if (res.status === 429) throw new AiError('OpenAI API 사용량 한도에 걸렸습니다. 잠시 뒤 다시 시도해주세요.', 429);
    throw new AiError(`OpenAI API 오류 (${res.status}): ${msg}`);
  }
  return data?.choices?.[0]?.message?.content || '';
}

async function callLLM({ provider, ...rest }) {
  return provider === 'anthropic' ? callAnthropic(rest) : callOpenAI(rest);
}

// 모델이 JSON 앞뒤에 설명이나 코드펜스를 붙여도 본문만 꺼낸다
function parseJson(text) {
  const start = text.search(/[\[{]/);
  const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  if (start < 0 || end <= start) throw new AiError('AI 응답을 해석하지 못했습니다. 다시 시도해주세요.');
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new AiError('AI 응답을 해석하지 못했습니다. 다시 시도해주세요.');
  }
}

module.exports = {
  DEVICE_COOKIE, isConfigured, sha256Hex, encryptKey, decryptKey,
  ensureDeviceToken, readDeviceToken, callLLM, parseJson, AiError,
};

// 자체 점검: node src/services/ai_studio.js
if (require.main === module) {
  const assert = require('assert');
  process.env.AI_KEY_SECRET = 'test-secret';
  const devA = 'a'.repeat(64), devB = 'b'.repeat(64);
  const enc = encryptKey('sk-ant-example-1234', devA);
  assert.strictEqual(decryptKey(enc, devA), 'sk-ant-example-1234'); // 등록한 기기 → 복호화
  assert.strictEqual(decryptKey(enc, devB), null);                  // 다른 기기 → 실패
  process.env.AI_KEY_SECRET = 'other-secret';
  assert.strictEqual(decryptKey(enc, devA), null);                  // 서버 비밀값이 바뀌면 실패
  assert.deepStrictEqual(parseJson('```json\n{"hook":"a"}\n```'), { hook: 'a' });
  assert.deepStrictEqual(parseJson('결과입니다: [{"t":1}] 끝'), [{ t: 1 }]);
  assert.throws(() => parseJson('JSON 없음'), AiError);
  console.log('ai_studio self-check OK');
}
