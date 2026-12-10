// 콘텐츠 AI 스튜디오(기획, 생성) + 검수, 발행 뷰
// 서버: src/routes/studio.js

// 두 뷰가 같이 쓰는 것: 서버 상태(채널 기준, 금지 표현, 내 키), 글자 수, 경고
const StudioShared = {
  status: null,
  ORDER: ['BL', 'LI', 'FB', 'IG', 'EM', 'HM'], // 앞에 있는 채널이 마스터(원문)가 된다

  async loadStatus() {
    const res = await API.get('/studio/status');
    this.status = res.data;
    return this.status;
  },

  async ai(path, body) {
    for (;;) {
      const res = await API.post(path, body);
      if (!res || !res.job_id) return res;
      body = { ...body, job_id: res.job_id };
    }
  },

  // 초안 생성 진행 상태. 화면을 옮겨도 유지되고 AI 스튜디오, 검수, 발행, 그 밖의 화면(아래쪽 알림)에 같이 보인다.
  // ponytail: 채널 순서는 브라우저가 돌린다 - 탭을 닫거나 새로고침하면 남은 채널은 만들어지지 않는다(닫기 전 경고). 자주 문제되면 서버 대기열로 옮긴다.
  gen: null, // { topic, items: [{channel, state: 'wait'|'run'|'done'|'error', error, startedAt}] }
  EXPECT_SEC: { BL: 60 }, // 채널 1개 예상 시간(초). 없으면 35초. 퍼센트는 이 값으로 어림한다.

  running() { return !!this.gen && this.gen.items.some(p => p.state === 'wait' || p.state === 'run'); },

  progressHtml() {
    const g = this.gen;
    if (!g) return '';
    const icon = { wait: vnIcon('clock'), run: vnIcon('clock'), done: vnIcon('check'), error: vnIcon('triangle-alert') };
    const steps = g.items.map(p =>
      `<span title="${escHtml(p.error || p.note || '')}">${escHtml(this.label(p.channel))} ${icon[p.state]}</span>`).join(' -> ');
    if (!this.running()) {
      return steps + (g.items.some(p => p.state === 'done')
        ? ' <a href="javascript:void(0)" onclick="App.navigate(\'content-review\')" style="margin-left:10px;color:var(--color-primary);">검수, 발행으로 이동</a>' : '');
    }
    const cur = g.items.find(p => p.state === 'run');
    const sec = cur ? Math.floor((Date.now() - cur.startedAt) / 1000) : 0;
    const expect = cur ? (cur.expect || this.EXPECT_SEC[cur.channel] || 35) + 40 : 75; // +40초: 문장 다듬기
    const ended = g.items.filter(p => p.state === 'done' || p.state === 'error').length;
    const pct = Math.round((ended + Math.min(sec / expect, 0.95)) / g.items.length * 100);
    return `${steps} <span style="margin-left:10px;">${cur ? `${escHtml(this.label(cur.channel))} ${cur.polish ? '문장 다듬는 중' : '작성 중'} ${sec}초, ` : ''}전체 약 ${pct}%</span>`;
  },

  renderProgress() {
    const html = this.progressHtml();
    const st = document.getElementById('st-progress');
    if (st) st.innerHTML = html;
    const rv = document.getElementById('rv-progress');
    if (rv) {
      rv.style.display = this.running() ? '' : 'none';
      rv.innerHTML = this.running() ? `<b>"${escHtml(this.gen.topic)}" 초안 생성 중</b>, ${html}<div style="margin-top:4px;font-size:var(--vn-text-body-sm-size);">끝나면 아래 목록에 자동으로 나타납니다. 이 탭을 닫거나 새로고침하면 남은 채널은 만들어지지 않습니다.</div>` : '';
    }
    // 다른 화면에서는 아래쪽에 작은 알림으로 띄운다
    let fl = document.getElementById('studio-float');
    if (this.running() && !st && !rv) {
      if (!fl) {
        fl = document.createElement('div');
        fl.id = 'studio-float';
        fl.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:900;background:var(--vn-color-bg-default);border:1px solid var(--color-border);border-radius:999px;padding:8px 16px;font-size:var(--vn-text-body-size);box-shadow:var(--vn-elevation-overlay);cursor:pointer;white-space:nowrap;';
        fl.title = '검수, 발행으로 이동';
        fl.addEventListener('click', () => App.navigate('content-review'));
        document.body.appendChild(fl);
      }
      fl.innerHTML = '초안 생성 중, ' + html;
    } else if (fl) fl.remove();
  },

  label(ch) { return this.status?.channels?.[ch]?.label || ch; },

  textOf(d) { return [d.hook, d.body, d.cta].filter(Boolean).join('\n\n'); },
  fullText(d) { return [d.hook, d.body, d.cta, d.hashtags].filter(Boolean).join('\n\n'); },

  // 채널 기준에 어긋나는 점을 사람이 읽을 문장으로 돌려준다
  lint(d) {
    const spec = this.status?.channels?.[d.channel];
    const text = this.textOf(d);
    const len = text.length;
    const out = [];
    if (spec) {
      if (len < spec.min) out.push(`분량이 짧습니다 (${len}자, 기준 ${spec.min}~${spec.max}자)`);
      if (len > spec.max) out.push(`분량이 깁니다 (${len}자, 기준 ${spec.min}~${spec.max}자)`);
      const tags = (d.hashtags || '').split(/\s+/).filter(Boolean).length;
      if (spec.hashtags === 0 && tags > 0) out.push('이 채널은 해시태그를 쓰지 않습니다');
      if (d.channel === 'LI' && (tags < 3 || tags > 5)) out.push(`링크드인 해시태그는 3~5개가 기준입니다 (현재 ${tags}개)`);
      if (d.channel === 'IG' && tags > 5) out.push(`인스타그램 해시태그는 5개까지입니다 (현재 ${tags}개)`);
      if (d.channel === 'LI' && /[가-힣]/.test(text)) out.push('링크드인은 영문으로만 발행합니다. 한글이 남아 있습니다');
      if (d.channel === 'EM' && !(d.hook || '').startsWith('(광고)')) out.push('광고성 이메일 제목은 "(광고)"로 시작해야 합니다');
    }
    const hit = (this.status?.forbidden || []).filter(w => text.includes(w));
    if (hit.length) out.push(`금지 표현: ${hit.join(', ')}`);
    if (text.includes('확인 필요]')) out.push('확인이 필요한 수치가 남아 있습니다');
    if (d.channel === 'LI' && /^\s*안녕하세요/.test(d.hook || d.body || '')) out.push('"안녕하세요"로 시작하지 않습니다');
    return out;
  },

  channelBadge(ch) {
    const color = (typeof ContentView !== 'undefined' && ContentView.CHANNEL_COLOR[ch]) || 'var(--vn-color-data-cat-1)';
    return `<span class="badge" style="background:${color}1A;color:${color};">${escHtml(this.label(ch))}</span>`;
  },

  async copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      App.toast('복사됐습니다.', 'success');
    } catch {
      App._fallbackCopy(text, () => App.toast('복사됐습니다.', 'success'));
    }
  },
};

// ─────────────────────────────────────────
// AI 스튜디오 - 내 AI 키, 주제 추천, 채널별 초안 생성
// ─────────────────────────────────────────
const StudioView = {
  ideas: [],

  async render() {
    const content = document.getElementById('content');
    content.innerHTML = `<div class="loading-state"><div class="loading-spinner"></div><span>불러오고 있습니다</span></div>`;
    try {
      await StudioShared.loadStatus();
    } catch (e) {
      content.innerHTML = `<div class="empty-state"><div class="empty-state-title">${escHtml(e.message)}</div></div>`;
      return;
    }
    this.renderBody();
  },

  renderBody() {
    const s = StudioShared.status;
    const content = document.getElementById('content');
    const ready = (s.configured && s.key && s.key.thisDevice) || (s.agent && s.agent.thisDevice);

    content.innerHTML = `
      <div style="max-width:880px;display:flex;flex-direction:column;gap:16px;">
        ${this._agentCardHtml(s)}
        ${this._keyCardHtml(s)}
        <div class="card" style="padding:24px;${ready ? '' : 'opacity:.55;pointer-events:none;'}">
          <div class="settings-section-title">주제 추천</div>
          <div class="settings-section-desc">분야나 키워드를 넣으면 주제 8개를 추천 근거, 어울리는 채널과 함께 제안합니다.</div>
          <div style="display:flex;gap:12px;margin-top:14px;align-items:flex-end;">
            <div class="form-group" style="flex:2;margin-bottom:0;">
              <label>분야, 키워드</label>
              <input type="text" id="st-keyword" placeholder="예: 원격 정비 지원으로 출장 줄이기">
            </div>
            <div class="form-group" style="flex:1;margin-bottom:0;">
              <label>제품 (선택)</label>
              <select id="st-idea-product">${App.productOptions()}</select>
            </div>
            <button class="vn-btn" id="st-btn-ideas">주제 추천</button>
          </div>
          <div id="st-ideas" style="margin-top:14px;"></div>
        </div>

        <div class="card" style="padding:24px;${ready ? '' : 'opacity:.55;pointer-events:none;'}">
          <div class="settings-section-title">초안 생성</div>
          <div class="settings-section-desc">선택한 채널 중 맨 앞 채널을 먼저 쓰고, 그 글을 원문으로 나머지 채널을 재구성합니다. 현재 브랜드 가이드를 따릅니다.</div>
          <div class="form-row" style="margin-top:14px;">
            <div class="form-group" style="flex:2;">
              <label>주제</label>
              <input type="text" id="st-topic" placeholder="예: 조선소 원격 검사 도입 사례">
            </div>
            <div class="form-group" style="flex:1;">
              <label>제품 (선택)</label>
              <select id="st-product">${App.productOptions()}</select>
            </div>
          </div>
          <div class="form-group">
            <label>핵심 메시지, 참고 자료 (선택)</label>
            <textarea id="st-brief" rows="6" placeholder="넣고 싶은 수치, 고객 상황, 참고할 글 본문을 붙여넣으세요. 여기에 없는 수치는 AI가 지어내지 않고 [수치 확인 필요]로 표시합니다."></textarea>
          </div>
          <div class="form-group">
            <label>채널</label>
            <div style="display:flex;flex-wrap:wrap;gap:14px;">
              ${StudioShared.ORDER.map(ch => `
                <label style="display:flex;align-items:center;gap:6px;font-weight:400;cursor:pointer;">
                  <input type="checkbox" class="st-channel" value="${ch}" ${['LI', 'FB'].includes(ch) ? 'checked' : ''} style="width:auto;">
                  ${escHtml(StudioShared.label(ch))}
                </label>`).join('')}
            </div>
          </div>
          ${s.agent && s.agent.thisDevice && s.agent.refDir && s.agent.refCapable && !(s.key && s.key.thisDevice) ? `<div class="form-group">
            <label style="display:flex;align-items:center;gap:6px;font-weight:400;cursor:pointer;">
              <input type="checkbox" id="st-use-refs" checked style="width:auto;">
              내 PC 참고 폴더에서 자료를 찾아 씁니다 (${escHtml(s.agent.refDir)}), 첫 채널이 1~3분 더 걸립니다
            </label>
          </div>` : ''}
          <div style="display:flex;align-items:center;gap:12px;">
            <button class="vn-btn vn-btn--primary" id="st-btn-generate">초안 생성</button>
            <span id="st-progress" style="font-size:var(--vn-text-body-size);color:var(--color-text-secondary);"></span>
          </div>
        </div>
      </div>
    `;

    document.getElementById('st-btn-agent')?.addEventListener('click', () => this.connectAgent());
    document.getElementById('st-btn-agent-del')?.addEventListener('click', () => this.disconnectAgent());
    document.getElementById('st-btn-ref')?.addEventListener('click', () => this.openRefDir());
    document.getElementById('st-btn-key')?.addEventListener('click', () => this.openKeyForm());
    document.getElementById('st-btn-key-del')?.addEventListener('click', () => this.deleteKey());
    document.getElementById('st-btn-ideas').addEventListener('click', () => this.loadIdeas());
    document.getElementById('st-btn-generate').addEventListener('click', () => this.generate());
    this._renderIdeas();
    document.getElementById('st-btn-generate').disabled = StudioShared.running();
    StudioShared.renderProgress();
  },

  _agentCardHtml(s) {
    const a = s.agent;
    let state;
    if (!a) state = '연결되지 않았습니다. 한 번 연결해 두면 이 PC에 로그인된 Claude Code로 글을 만듭니다. API 키와 추가 결제가 필요 없습니다.';
    else if (!a.thisDevice) state = '<span style="color:var(--color-warn-text);">다른 기기에서 연결되어 있어 이 기기에서는 쓸 수 없습니다. 여기서 쓰려면 다시 연결하세요. 다시 연결하면 기존 연결은 끊깁니다.</span>';
    else if (!a.online) state = '<span style="color:var(--color-warn-text);">연결은 되어 있지만 이 PC의 도우미가 응답하지 않습니다. 설치 명령을 아직 실행하지 않았거나 도우미가 꺼져 있습니다. "다시 연결"로 명령을 새로 받아 실행하세요.</span>';
    else state = '<span style="color:var(--color-done-text);">연결됨, 이 PC의 Claude Code로 생성합니다</span>';
    return `<div class="card" style="padding:24px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;">
        <div>
          <div class="settings-section-title">내 PC의 Claude 연결</div>
          <div class="settings-section-desc" style="margin-top:4px;">${state}</div>
          <div class="settings-section-desc" style="margin-top:6px;">연결한 계정과 연결한 브라우저에서만 쓸 수 있고, PC가 켜져 있어야 합니다. 사용량은 본인 Claude 구독 한도에서 차감됩니다. 아래 API 키를 등록해 두면 키가 먼저 쓰입니다.</div>
          ${a && a.thisDevice ? `<div class="settings-section-desc" style="margin-top:10px;">
            <b>참고 폴더</b>, ${a.refDir ? escHtml(a.refDir) : '지정하지 않았습니다'}
            <a href="javascript:void(0)" id="st-btn-ref" style="margin-left:8px;color:var(--color-primary);">${a.refDir ? '변경' : '지정'}</a>
            ${a.refDir && !a.refCapable ? '<div style="color:var(--color-warn-text);margin-top:4px;">이 PC의 도우미가 이전 버전이라 참고 폴더를 쓰지 못합니다. "다시 연결"로 설치 명령을 한 번 더 실행하세요.</div>' : ''}
          </div>` : ''}
        </div>
        <div style="display:flex;gap:8px;flex-shrink:0;">
          <button class="vn-btn" id="st-btn-agent">${a ? '다시 연결' : '내 PC 연결'}</button>
          ${a ? '<button class="vn-btn vn-btn--danger" id="st-btn-agent-del">해제</button>' : ''}
        </div>
      </div>
    </div>`;
  },

  async connectAgent() {
    if (StudioShared.status.agent && !await App.confirm('다시 연결하면 기존 PC 연결은 끊깁니다. 계속할까요?', { confirmLabel: '다시 연결', confirmClass: 'btn-primary' })) return;
    let token;
    try {
      token = (await API.post('/studio/agent')).data.token;
    } catch (e) { App.toast(e.message, 'error'); return; }
    const origin = location.origin;
    const cmd = `powershell -NoProfile -ExecutionPolicy Bypass -Command "& ([scriptblock]::Create((New-Object Net.WebClient).DownloadString('${origin}/task/task-agent.ps1'))) -Install -Server '${origin}' -Token '${token}'"`;
    App.openPanel('내 PC 연결', `
      <div class="settings-section-desc">1. 이 PC에 Claude Code가 설치되어 있고 로그인되어 있어야 합니다.<br>2. 시작 메뉴에서 "PowerShell"을 열고 아래 명령을 붙여넣어 실행합니다. 한 번만 하면 됩니다.<br>3. "Connected"가 나오면 창을 닫고 여기서 저장을 누릅니다.</div>
      <div class="form-group" style="margin-top:12px;">
        <textarea id="sa-cmd" readonly style="height:140px;font-family:monospace;font-size:var(--vn-text-body-sm-size);">${escHtml(cmd)}</textarea>
      </div>
      <button class="vn-btn" id="sa-copy">명령 복사</button>
      <div class="settings-section-desc" style="margin-top:12px;">이 명령에는 내 연결 토큰이 들어 있습니다. 다른 사람에게 보내지 마세요. 이 창을 닫으면 다시 볼 수 없고, 필요하면 "다시 연결"로 새로 받습니다. 도우미는 PC를 켤 때 자동으로 실행됩니다.</div>`,
      async () => { await this.render(); });
    document.getElementById('sa-copy').addEventListener('click', () => StudioShared.copy(cmd));
  },

  openRefDir() {
    const cur = StudioShared.status.agent.refDir;
    App.openPanel('참고 폴더', `
      <div class="settings-section-desc">이 PC에서 회사, 제품 소개서, 사례, 보도자료를 모아 둔 폴더의 전체 경로를 넣으세요. 초안을 쓸 때 이 PC의 Claude Code가 그 폴더 안에서 주제와 관련된 파일을 찾아 읽고 내용의 근거로 씁니다.</div>
      <div class="form-group" style="margin-top:12px;">
        <label>폴더 경로</label>
        <input type="text" id="sr-path" value="${escHtml(cur)}" placeholder="예: D:\\마케팅자료\\소개서" autocomplete="off">
        <div class="settings-section-desc" style="margin-top:6px;">탐색기에서 폴더를 연 뒤 주소 표시줄을 눌러 복사하면 됩니다. 비워 두고 저장하면 해제됩니다.</div>
      </div>
      <div class="settings-section-desc">,  파일은 서버로 올라가지 않고 이 PC 안에서만 읽습니다. 지정한 폴더 밖은 읽지 못합니다.<br>,  폴더를 처음 쓸 때 이 PC 화면에 허용 여부를 묻는 창이 한 번 뜹니다(영문). "예"를 눌러야 읽습니다.<br>,  PDF, 텍스트(md, txt, csv, html), 이미지를 읽습니다. PPT와 Word는 PDF로 저장해 넣어 주세요.<br>,  파일이 많으면 주제별 하위 폴더와 알아보기 쉬운 파일 이름이 찾는 데 도움이 됩니다.</div>`,
      async () => {
        try {
          const res = await API.put('/studio/agent/ref-dir', { path: document.getElementById('sr-path').value });
          App.toast(res.message, 'success');
          await this.render();
        } catch (e) { App.toast(e.message, 'error'); return false; }
      });
  },

  async disconnectAgent() {
    if (!await App.confirm('내 PC 연결을 해제할까요? 이 PC의 도우미도 멈춥니다.', { confirmLabel: '해제' })) return;
    try {
      await API.del('/studio/agent');
      App.toast('내 PC 연결이 해제됐습니다.', 'success');
      await this.render();
    } catch (e) { App.toast(e.message, 'error'); }
  },

  _keyCardHtml(s) {
    if (!s.configured) {
      return `<div class="card" style="padding:24px;">
        <div class="settings-section-title">내 AI 키</div>
        <div class="settings-section-desc" style="color:var(--color-warn-text);">AI 스튜디오가 서버에 설정되지 않았습니다. 관리자가 서버 .env 에 AI_KEY_SECRET 을 넣고 다시 배포해야 합니다.</div>
      </div>`;
    }
    const k = s.key;
    const providerName = k ? (k.provider === 'anthropic' ? 'Claude' : 'OpenAI') : '';
    let state;
    if (!k) state = '등록된 키가 없습니다. 내 PC의 Claude를 쓰지 않는 경우에만 등록하면 됩니다.';
    else if (!k.thisDevice) state = `<span style="color:var(--color-warn-text);">${providerName} 키(••••${escHtml(k.last4 || '')})가 다른 기기에 등록되어 있어 이 기기에서는 쓸 수 없습니다. 여기서 쓰려면 다시 등록하세요. 다시 등록하면 기존 기기 등록은 해제됩니다.</span>`;
    else state = `${providerName}, ${escHtml(k.model)}, ••••${escHtml(k.last4 || '')}, <span style="color:var(--color-done-text);">이 기기에 등록됨</span>`;
    return `<div class="card" style="padding:24px;">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:16px;">
        <div>
          <div class="settings-section-title">내 AI 키</div>
          <div class="settings-section-desc" style="margin-top:4px;">${state}</div>
          <div class="settings-section-desc" style="margin-top:6px;">키는 등록한 계정과 등록한 브라우저에서만 쓸 수 있습니다. 다른 사람과 관리자는 키를 보거나 쓸 수 없습니다. 사용 요금은 키 주인의 계정으로 청구됩니다.</div>
        </div>
        <div style="display:flex;gap:8px;flex-shrink:0;">
          <button class="vn-btn" id="st-btn-key">${k ? '키 변경' : '키 등록'}</button>
          ${k ? '<button class="vn-btn vn-btn--danger" id="st-btn-key-del">삭제</button>' : ''}
        </div>
      </div>
    </div>`;
  },

  openKeyForm() {
    const cur = StudioShared.status.key;
    const html = `
      <div class="form-group">
        <label>AI 종류</label>
        <select id="sk-provider">
          <option value="anthropic" ${cur?.provider !== 'openai' ? 'selected' : ''}>Claude (Anthropic)</option>
          <option value="openai" ${cur?.provider === 'openai' ? 'selected' : ''}>GPT (OpenAI)</option>
        </select>
      </div>
      <div class="form-group">
        <label>모델</label>
        <input type="text" id="sk-model" list="sk-models" value="${escHtml(cur?.model || 'claude-opus-5-5')}" autocomplete="off">
        <datalist id="sk-models"></datalist>
        <div class="settings-section-desc" id="sk-model-hint" style="margin-top:6px;"></div>
      </div>
      <div class="form-group">
        <label>API 키</label>
        <input type="password" id="sk-key" placeholder="sk-..." autocomplete="off">
        <div class="settings-section-desc" style="margin-top:6px;">저장할 때 키로 짧은 테스트 호출을 한 번 합니다. 저장된 키는 다시 볼 수 없고, 이 브라우저에서만 쓸 수 있습니다.</div>
      </div>`;
    App.openPanel(cur ? 'AI 키 변경' : 'AI 키 등록', html, async () => {
      const body = {
        provider: document.getElementById('sk-provider').value,
        model: document.getElementById('sk-model').value.trim(),
        apiKey: document.getElementById('sk-key').value.trim(),
      };
      if (!body.model || !body.apiKey) { App.toast('모델과 API 키를 입력해주세요.', 'error'); return false; }
      const btn = document.getElementById('panel-save');
      btn.disabled = true;
      try {
        const res = await API.request('PUT', '/studio/key', body);
        App.toast(res.message, 'success');
        await this.render();
      } catch (e) {
        App.toast(e.message, 'error');
        return false;
      } finally {
        btn.disabled = false;
      }
    });
    const providerEl = document.getElementById('sk-provider');
    const syncModels = (resetModel) => {
      const isClaude = providerEl.value === 'anthropic';
      document.getElementById('sk-models').innerHTML = isClaude
        ? ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'].map(m => `<option value="${m}">`).join('')
        : '';
      document.getElementById('sk-model-hint').textContent = isClaude
        ? 'claude-opus-5-5 가 기본입니다. 더 싸고 빠른 모델을 원하면 claude-sonnet-5-5, claude-haiku-5-5 로 바꾸세요.'
        : 'OpenAI 콘솔에서 쓰는 모델 이름을 그대로 입력하세요.';
      if (resetModel) document.getElementById('sk-model').value = isClaude ? 'claude-opus-5-5' : '';
    };
    providerEl.addEventListener('change', () => syncModels(true));
    syncModels(false);
  },

  async deleteKey() {
    if (!await App.confirm('등록된 AI 키를 삭제할까요?')) return;
    try {
      await API.del('/studio/key');
      App.toast('AI 키가 삭제됐습니다.', 'success');
      await this.render();
    } catch (e) { App.toast(e.message, 'error'); }
  },

  async loadIdeas() {
    const keyword = document.getElementById('st-keyword').value.trim();
    if (!keyword) { App.toast('분야나 키워드를 입력해주세요.', 'error'); return; }
    const btn = document.getElementById('st-btn-ideas');
    btn.disabled = true; btn.textContent = '추천하고 있습니다';
    try {
      const res = await StudioShared.ai('/studio/ideas', { keyword, product_id: document.getElementById('st-idea-product').value || null });
      this.ideas = res.data || [];
      this._ideaProduct = document.getElementById('st-idea-product').value;
      this._renderIdeas();
      if (!this.ideas.length) App.toast('추천 결과가 없습니다. 키워드를 바꿔 다시 시도해주세요.', 'info');
    } catch (e) {
      App.toast(e.message, 'error');
    } finally {
      btn.disabled = false; btn.textContent = '주제 추천';
    }
  },

  _renderIdeas() {
    const wrap = document.getElementById('st-ideas');
    if (!wrap) return;
    wrap.innerHTML = this.ideas.map((i, idx) => `
      <div style="border:1px solid var(--color-border);border-radius:8px;padding:12px 14px;margin-bottom:8px;display:flex;gap:12px;align-items:flex-start;">
        <div style="flex:1;min-width:0;">
          <div style="font-weight:700;color:var(--color-text-primary);">
            ${i.type ? `<span class="badge badge-plan" style="margin-right:6px;">${escHtml(i.type)}</span>` : ''}${escHtml(i.title)}
          </div>
          <div style="font-size:var(--vn-text-body-size);color:var(--color-text-secondary);margin-top:4px;">${escHtml(i.message)}</div>
          <div style="font-size:var(--vn-text-body-sm-size);color:var(--color-text-muted);margin-top:4px;">추천 근거: ${escHtml(i.reason)}</div>
          <div style="margin-top:6px;display:flex;gap:4px;flex-wrap:wrap;">${i.channels.map(c => StudioShared.channelBadge(c)).join('')}</div>
        </div>
        <button class="vn-btn st-use-idea" data-idx="${idx}" style="flex-shrink:0;">이 주제로 쓰기</button>
      </div>`).join('');
    wrap.querySelectorAll('.st-use-idea').forEach(btn => btn.addEventListener('click', () => {
      const i = this.ideas[btn.dataset.idx];
      document.getElementById('st-topic').value = i.title;
      document.getElementById('st-brief').value = i.message;
      if (this._ideaProduct) document.getElementById('st-product').value = this._ideaProduct;
      if (i.channels.length) {
        document.querySelectorAll('.st-channel').forEach(cb => { cb.checked = i.channels.includes(cb.value); });
      }
      document.getElementById('st-topic').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }));
  },

  // 채널을 하나씩 순서대로 생성한다. 한 번에 한 채널만 호출해 게이트웨이 시간 초과를 피한다.
  async generate() {
    if (StudioShared.running()) return;
    const topic = document.getElementById('st-topic').value.trim();
    const channels = [...document.querySelectorAll('.st-channel:checked')].map(cb => cb.value);
    if (!topic) { App.toast('주제를 입력해주세요.', 'error'); return; }
    if (!channels.length) { App.toast('채널을 하나 이상 선택해주세요.', 'error'); return; }
    const base = {
      topic,
      product_id: document.getElementById('st-product').value || null,
      brief: document.getElementById('st-brief').value.trim(),
      use_refs: !!document.getElementById('st-use-refs')?.checked,
    };
    document.getElementById('st-btn-generate').disabled = true;
    const gen = StudioShared.gen = { topic, items: channels.map(channel => ({ channel, state: 'wait' })) };
    if (base.use_refs) gen.items[0].expect = 150; // 폴더를 읽는 것은 첫 채널(원문)뿐이다
    const tick = setInterval(() => StudioShared.renderProgress(), 1000);
    window.onbeforeunload = (e) => { e.preventDefault(); return ''; }; // 생성 중 탭 닫기, 새로고침 경고

    let masterId = null;
    for (const p of gen.items) {
      p.state = 'run';
      p.startedAt = Date.now();
      StudioShared.renderProgress();
      try {
        const res = await StudioShared.ai('/studio/generate', { ...base, channel: p.channel, source_draft_id: masterId });
        if (!masterId) masterId = res.data.id;
        // 초안마다 문장 다듬기를 한 번 자동으로 돌린다. 실패해도 초안은 남고, 검수 화면에서 다시 돌릴 수 있다.
        p.polish = true;
        StudioShared.renderProgress();
        try { await StudioShared.ai(`/studio/drafts/${res.data.id}/humanize`, {}); }
        catch (e) { p.note = '문장 다듬기 실패: ' + e.message; }
        p.state = 'done';
        // 검수, 발행을 보고 있으면 방금 만든 초안을 목록에 바로 올린다
        if (document.getElementById('rv-progress')) ContentReviewView.reload();
      } catch (e) {
        p.state = 'error';
        p.error = e.message;
      }
    }
    clearInterval(tick);
    window.onbeforeunload = null;
    StudioShared.renderProgress();
    if (document.getElementById('st-btn-generate')) document.getElementById('st-btn-generate').disabled = false;
    const done = gen.items.filter(p => p.state === 'done').length;
    const failed = gen.items.filter(p => p.state === 'error');
    if (failed.length) App.toast(`${failed.length}개 채널 생성 실패: ${failed[0].error}`, 'error');
    else if (gen.items.some(p => p.note)) App.toast(`초안 ${done}개를 만들었지만 일부는 문장 다듬기가 되지 않았습니다. 검수, 발행에서 "문장 다듬기"를 눌러주세요.`, 'error');
    else App.toast(`초안 ${done}개를 만들었습니다. 검수, 발행에서 확인하세요.`, 'success');
  },
};

// ─────────────────────────────────────────
// 검수, 발행 - 초안 편집, 승인/반려, 캘린더 등록
// ─────────────────────────────────────────
const ContentReviewView = {
  drafts: [],
  filter: 'draft',
  STATUS: { draft: '검수 대기', approved: '승인', rejected: '반려', scheduled: '캘린더 등록됨' },

  async render() {
    const content = document.getElementById('content');
    content.innerHTML = `<div class="loading-state"><div class="loading-spinner"></div><span>불러오고 있습니다</span></div>`;
    try {
      const [, res] = await Promise.all([StudioShared.loadStatus(), API.get('/studio/drafts')]);
      this.drafts = res.data || [];
    } catch (e) {
      content.innerHTML = `<div class="empty-state"><div class="empty-state-title">${escHtml(e.message)}</div></div>`;
      return;
    }
    this.renderBody();
  },

  // 화면을 비우지 않고 목록만 다시 받아온다(생성이 끝난 초안 반영용)
  async reload() {
    try {
      this.drafts = (await API.get('/studio/drafts')).data || [];
      if (document.getElementById('rv-progress')) this.renderBody();
    } catch { /* 다음 새로고침 때 보인다 */ }
  },

  renderBody() {
    const content = document.getElementById('content');
    const count = st => this.drafts.filter(d => d.status === st).length;
    const list = this.drafts.filter(d => d.status === this.filter);

    content.innerHTML = `
      <div id="rv-progress" style="display:none;max-width:960px;margin-bottom:12px;padding:12px 16px;border:1px solid var(--color-border);border-radius:8px;background:var(--vn-color-bg-default);font-size:var(--vn-text-body-size);color:var(--color-text-secondary);"></div>
      <div class="filter-bar">
        ${Object.entries(this.STATUS).map(([st, label]) =>
          `<button class="filter-btn ${this.filter === st ? 'active' : ''}" data-st="${st}">${label} ${count(st)}</button>`).join('')}
      </div>
      ${list.length ? `<div style="display:flex;flex-direction:column;gap:12px;max-width:960px;">${list.map(d => this._cardHtml(d)).join('')}</div>` : `
        <div class="empty-state">
          <div class="empty-state-title">${this.STATUS[this.filter]} 상태인 초안이 없습니다</div>
          <div class="empty-state-desc">AI 스튜디오에서 초안을 만들면 여기에 모입니다.</div>
          <div class="empty-state-action"><button class="vn-btn vn-btn--primary" id="rv-go-studio">AI 스튜디오로 이동</button></div>
        </div>`}
    `;

    content.querySelectorAll('.filter-btn[data-st]').forEach(b => b.addEventListener('click', () => {
      this.filter = b.dataset.st;
      this.renderBody();
    }));
    StudioShared.renderProgress();
    document.getElementById('rv-go-studio')?.addEventListener('click', () => App.navigate('studio'));
    content.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
      const d = this.drafts.find(x => x.id == b.closest('[data-draft]').dataset.draft);
      if (d) this[`_${b.dataset.act}`](d);
    }));
  },

  _cardHtml(d) {
    const warnings = StudioShared.lint(d);
    const len = StudioShared.textOf(d).length;
    const btn = (act, label, cls = 'btn-default') => `<button class="vn-btn ${cls}" data-act="${act}" style="font-size:var(--vn-text-body-sm-size);padding:5px 12px;">${label}</button>`;
    const actions = {
      draft: btn('edit', '편집') + btn('approve', '승인', 'btn-primary') + btn('reject', '반려') + btn('copy', '복사') + btn('remove', '삭제', 'btn-danger'),
      approved: btn('schedule', '캘린더 등록', 'btn-primary') + btn('edit', '편집') + btn('copy', '복사') + btn('remove', '삭제', 'btn-danger'),
      rejected: btn('edit', '편집') + btn('copy', '복사') + btn('remove', '삭제', 'btn-danger'),
      scheduled: btn('copy', '복사') + btn('openCalendar', '캘린더에서 보기'),
    }[d.status];
    const polish = !d.humanized && d.status !== 'scheduled' ? btn('polish', '문장 다듬기') : '';
    return `
      <div class="card" data-draft="${d.id}" style="padding:18px 20px;">
        <div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start;">
          <div style="min-width:0;">
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
              ${StudioShared.channelBadge(d.channel)}
              <span style="font-weight:700;color:var(--color-text-primary);">${escHtml(d.topic)}</span>
              ${d.product_name ? `<span class="tag-pill">${escHtml(d.product_name)}</span>` : ''}
            </div>
            <div style="font-size:var(--vn-text-body-sm-size);color:var(--color-text-muted);margin-top:4px;">
              ${escHtml(d.created_by_name || '')}, ${vnDate(d.created_at)}, ${len}자${d.model ? `, ${escHtml(d.model)}` : ''}${d.humanized ? '' : ', <span style="color:var(--color-warn-text);">문장 다듬기 전</span>'}
              ${d.reviewed_by_name ? `, 검수 ${escHtml(d.reviewed_by_name)}` : ''}
            </div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;flex-shrink:0;">${polish}${actions}</div>
        </div>
        <div style="margin-top:12px;font-size:var(--vn-text-body-lg-size);color:var(--color-text-primary);font-weight:700;white-space:pre-wrap;">${escHtml(d.hook || '')}</div>
        <div style="margin-top:6px;font-size:var(--vn-text-body-size);color:var(--color-text-secondary);white-space:pre-wrap;max-height:120px;overflow:hidden;">${escHtml(d.body || '')}</div>
        ${d.review_note ? `<div style="margin-top:10px;font-size:var(--vn-text-body-sm-size);color:var(--color-attention-text);">검수 메모: ${escHtml(d.review_note)}</div>` : ''}
        ${warnings.length ? `<div style="margin-top:10px;font-size:var(--vn-text-body-sm-size);color:var(--color-warn-text);background:var(--color-warn-bg);border-radius:6px;padding:8px 10px;">${warnings.map(w => `⚠ ${escHtml(w)}`).join('<br>')}</div>` : ''}
      </div>`;
  },

  _replace(d) {
    const i = this.drafts.findIndex(x => x.id === d.id);
    if (i >= 0) this.drafts[i] = d;
    this.renderBody();
  },

  _copy(d) { StudioShared.copy(StudioShared.fullText(d)); },

  async _polish(d) {
    App.toast('문장을 다듬는 중입니다. 1분쯤 걸립니다.', 'success');
    try {
      this._replace((await StudioShared.ai(`/studio/drafts/${d.id}/humanize`, {})).data);
      App.toast('문장 다듬기가 끝났습니다.', 'success');
    } catch (e) { App.toast(e.message, 'error'); }
  },

  _openCalendar() { App.navigate('content'); },

  // 편집 패널: 블록별 편집 + 실시간 경고 + AI 다듬기(제안만 채움)
  _edit(d) {
    const html = `
      <div style="margin-bottom:12px;">${StudioShared.channelBadge(d.channel)} <span style="font-size:var(--vn-text-body-size);color:var(--color-text-secondary);">${escHtml(d.topic)}</span></div>
      <div class="form-group"><label>${['BL', 'EM'].includes(d.channel) ? '제목' : '첫 줄 (오프닝)'}</label><textarea id="rv-hook" style="min-height:0;height:60px;">${escHtml(d.hook || '')}</textarea></div>
      <div class="form-group"><label>본문</label><textarea id="rv-body" style="height:300px;">${escHtml(d.body || '')}</textarea></div>
      <div class="form-group"><label>CTA</label><textarea id="rv-cta" style="min-height:0;height:60px;">${escHtml(d.cta || '')}</textarea></div>
      <div class="form-group"><label>해시태그 (공백으로 구분)</label><input type="text" id="rv-tags" value="${escHtml(d.hashtags || '')}"></div>
      <div id="rv-lint" style="font-size:var(--vn-text-body-sm-size);margin-bottom:14px;"></div>
      <div class="form-group">
        <label>AI로 다듬기</label>
        <div style="display:flex;gap:8px;">
          <input type="text" id="rv-instruction" placeholder="예: 첫 줄을 숫자로 시작하게 / 더 짧게 / CTA를 질문형으로">
          <button class="vn-btn" id="rv-btn-rewrite" type="button" style="flex-shrink:0;">다듬기</button>
        </div>
        <div class="settings-section-desc" style="margin-top:6px;">제안이 위 칸에 채워집니다. 확인한 뒤 저장을 눌러야 반영됩니다.</div>
      </div>`;
    const blocks = () => ({
      hook: document.getElementById('rv-hook').value,
      body: document.getElementById('rv-body').value,
      cta: document.getElementById('rv-cta').value,
      hashtags: document.getElementById('rv-tags').value,
    });
    App.openPanel('초안 편집', html, async () => {
      try {
        const res = await API.put(`/studio/drafts/${d.id}`, blocks());
        App.toast(d.status === 'approved' ? '저장됐습니다. 다시 검수 대기로 돌아갔습니다.' : '저장됐습니다.', 'success');
        this._replace(res.data);
      } catch (e) { App.toast(e.message, 'error'); return false; }
    });

    const showLint = () => {
      const cur = { ...d, ...blocks() };
      const w = StudioShared.lint(cur);
      const spec = StudioShared.status.channels[d.channel];
      document.getElementById('rv-lint').innerHTML =
        `<span style="color:var(--color-text-muted);">${StudioShared.textOf(cur).length}자${spec ? ` (기준 ${spec.min}~${spec.max}자)` : ''}</span>`
        + (w.length ? `<div style="color:var(--color-warn-text);margin-top:4px;">${w.map(x => `⚠ ${escHtml(x)}`).join('<br>')}</div>` : '');
    };
    ['rv-hook', 'rv-body', 'rv-cta', 'rv-tags'].forEach(id => document.getElementById(id).addEventListener('input', showLint));
    showLint();

    document.getElementById('rv-btn-rewrite').addEventListener('click', async (e) => {
      const instruction = document.getElementById('rv-instruction').value.trim();
      if (!instruction) { App.toast('어떻게 다듬을지 입력해주세요.', 'error'); return; }
      const btn = e.currentTarget;
      btn.disabled = true; btn.textContent = '다듬고 있습니다';
      try {
        const res = await StudioShared.ai(`/studio/drafts/${d.id}/rewrite`, { instruction, blocks: blocks() });
        document.getElementById('rv-hook').value = res.data.hook;
        document.getElementById('rv-body').value = res.data.body;
        document.getElementById('rv-cta').value = res.data.cta;
        document.getElementById('rv-tags').value = res.data.hashtags;
        showLint();
        App.toast('제안을 채웠습니다. 확인한 뒤 저장하세요.', 'info');
      } catch (err) {
        App.toast(err.message, 'error');
      } finally {
        btn.disabled = false; btn.textContent = '다듬기';
      }
    });
  },

  async _approve(d) {
    const warnings = StudioShared.lint(d);
    const msg = warnings.length
      ? `경고가 ${warnings.length}건 남아 있습니다: ${warnings.join(' / ')}. 그래도 승인할까요?`
      : '이 초안을 승인할까요?';
    if (!await App.confirm(msg, { confirmLabel: '승인', confirmClass: 'btn btn-primary' })) return;
    try {
      const res = await API.post(`/studio/drafts/${d.id}/review`, { action: 'approve' });
      App.toast(res.message, 'success');
      this._replace(res.data);
    } catch (e) { App.toast(e.message, 'error'); }
  },

  _reject(d) {
    const html = `<div class="form-group"><label>반려 사유 (작성자에게 보입니다)</label><textarea id="rv-note" rows="4"></textarea></div>`;
    App.openPanel('초안 반려', html, async () => {
      try {
        const res = await API.post(`/studio/drafts/${d.id}/review`, { action: 'reject', note: document.getElementById('rv-note').value });
        App.toast(res.message, 'success');
        this._replace(res.data);
      } catch (e) { App.toast(e.message, 'error'); return false; }
    });
  },

  _schedule(d) {
    const today = new Date().toISOString().slice(0, 10);
    const html = `
      <div style="margin-bottom:12px;">${StudioShared.channelBadge(d.channel)} <span style="font-size:var(--vn-text-body-size);color:var(--color-text-secondary);">${escHtml(d.topic)}</span></div>
      <div class="form-group"><label>배포일</label><input type="date" id="rv-date" value="${today}" min="${today}"></div>
      <div class="form-group"><label>담당자</label><select id="rv-assignee">${App.assignableUserOptions(App.user.id)}</select></div>
      <div class="settings-section-desc">콘텐츠 캘린더에 "배포 예정"으로 등록되고 본문은 메모에 담깁니다. 게시한 뒤 캘린더에서 배포 URL을 붙이면 완료 처리됩니다.</div>`;
    App.openPanel('콘텐츠 캘린더에 등록', html, async () => {
      const publish_date = document.getElementById('rv-date').value;
      if (!publish_date) { App.toast('배포일을 선택해주세요.', 'error'); return false; }
      try {
        const res = await API.post(`/studio/drafts/${d.id}/schedule`, {
          publish_date, assignee_id: document.getElementById('rv-assignee').value || null,
        });
        App.toast(res.message, 'success');
        this._replace(res.data);
      } catch (e) { App.toast(e.message, 'error'); return false; }
    });
  },

  async _remove(d) {
    if (!await App.confirm('이 초안을 삭제할까요?')) return;
    try {
      await API.del(`/studio/drafts/${d.id}`);
      this.drafts = this.drafts.filter(x => x.id !== d.id);
      this.renderBody();
      App.toast('삭제됐습니다.', 'success');
    } catch (e) { App.toast(e.message, 'error'); }
  },
};
