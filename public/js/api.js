// HTML 이스케이프 유틸리티 (XSS 방지)
function escHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\x22/g, '&quot;')
    .replace(/\x27/g, '&#39;');
}

// Lucide 아이콘 (index.html 맨 위 symbol 묶음을 쓴다). 크기 16은 선 2.25, 20은 1.8 (UIUX iconography.md 1.1)
function vnIcon(name, size = 16) {
  const sw = size >= 20 ? 1.8 : 2.25;
  return `<svg width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex-shrink:0;vertical-align:-0.2em"><use href="#i-${name}"/></svg>`;
}

// 토큰 값 읽기: 색 고르기 입력(<input type="color">)처럼 실제 값이 필요한 곳에 쓴다
function vnToken(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

// 날짜 표기: 표와 카드 안 날짜는 YYYY-MM-DD (UIUX service-shell.md 8절)
function vnDate(value) {
  if (!value) return '-';
  const d = value instanceof Date ? value : new Date(value);
  if (isNaN(d)) return String(value).slice(0, 10);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// API 유틸리티
const API = {
  BASE: '/task/api',

  async request(method, path, body) {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (body) opts.body = JSON.stringify(body);

    const res = await fetch(`${this.BASE}${path}`, opts);

    if (res.status === 401) {
      window.location.href = '/task/login.html';
      return null;
    }

    // JSON 파싱 - 게이트웨이(Nginx)나 LLM 서버 오류로 HTML 응답이 올 수 있음
    let data;
    try {
      data = await res.clone().json();
    } catch (parseErr) {
      const raw = await res.text().catch(() => '');
      const looksHtml = /^\s*<(?:!doctype|html|head|body)\b/i.test(raw);
      // 변경 메서드(POST/PUT/PATCH/DELETE)가 504 등으로 끊겼다면 서버에서 작업은 완료됐을 수 있음 -> 데이터 자동 새로고침
      if (method !== 'GET' && typeof AppEvents !== 'undefined') {
        AppEvents.emit('data-changed', { source: 'timeout', method, path });
      }
      const hint = res.status === 504
        ? 'AI 응답이 너무 오래 걸려 게이트웨이가 끊었습니다. 요청한 변경(예: 삭제)은 이미 완료됐을 수 있으니 화면을 한 번 새로고침해 확인하세요.'
        : (looksHtml
          ? '서버 또는 게이트웨이에서 비정상 응답(HTML)이 왔습니다. 잠시 뒤 다시 시도해주세요.'
          : '서버 응답 형식이 올바르지 않습니다.');
      throw new Error(`${hint} (HTTP ${res.status})`);
    }
    if (!res.ok) throw new Error(data.error || data.message || '요청 실패');

    // ─── 자동 이벤트 발행: 변경 메서드일 때 path 기반으로 entity-changed 이벤트 emit ───
    // 같은 브라우저 내 다른 뷰가 즉시 자동 갱신할 수 있게 함
    if (method !== 'GET' && typeof AppEvents !== 'undefined') {
      const entityMap = [
        { match: /^\/tasks(\/|$|\?)/,        entity: 'tasks' },
        { match: /^\/subtasks/,              entity: 'tasks' },
        { match: /^\/comments/,              entity: 'tasks' },
        { match: /^\/checklists/,            entity: 'tasks' },
        { match: /^\/attachments/,           entity: 'tasks' },
        { match: /^\/issues/,                entity: 'tasks' },
        { match: /^\/content(\/|$|\?)/,      entity: 'content' },
        { match: /^\/timeline/,              entity: 'timeline' },
        { match: /^\/calendar/,              entity: 'calendar' },
        { match: /^\/rrr/,                   entity: 'rrr' },
        { match: /^\/users/,                 entity: 'users' },
        { match: /^\/categories/,            entity: 'categories' },
        { match: /^\/products/,              entity: 'products' },
      ];
      const matched = entityMap.find(m => m.match.test(path));
      if (matched) {
        AppEvents.emit('data-changed', { entity: matched.entity, method, path });
        AppEvents.emit(`${matched.entity}-changed`, { method, path });
      }
    }

    return data;
  },

  get(path) { return this.request('GET', path); },
  post(path, body) { return this.request('POST', path, body); },
  put(path, body) { return this.request('PUT', path, body); },
  patch(path, body) { return this.request('PATCH', path, body); },
  del(path) { return this.request('DELETE', path); },

  // 멀티파트 파일 업로드 (FormData)
  async upload(path, formData) {
    const res = await fetch(`${this.BASE}${path}`, {
      method: 'POST',
      body: formData,
      // Content-Type 헤더 생략 -> 브라우저가 multipart/form-data + boundary 자동 설정
    });
    if (res.status === 401) {
      window.location.href = '/task/login.html';
      return null;
    }
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || '업로드 실패');
    return data;
  },
};
