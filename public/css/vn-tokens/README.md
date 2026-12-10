# VIRNECT 디자인 토큰 (dist)

이 폴더는 `build.mjs`가 만든 결과물이다. 원본은 상위 폴더의 JSON(colors, typography, spacing, radius, shadow, motion)이다. dist 안의 파일은 손으로 고치지 않는다. 값을 바꾸려면 원본 JSON을 고치고 다시 만든다.

```
node build.mjs
```

실행하면 이 폴더와 `D:/apps/shared-modules/packages/ui/tokens/`에 같은 파일이 생긴다.

## 파일

- tokens.css: CSS 변수(--vn-...), 글자 단계 클래스(.vn-text-...), 다크 모드, shadcn/ui 연결 변수
- fonts/PretendardVariable.woff2: 자체 호스팅 글꼴. tokens.css와 같은 폴더 단계에 둔다(손으로 복사한 파일이며 build.mjs가 만들지 않는다)
- tailwind.preset.cjs: Tailwind 3 프리셋
- tokens.json: 이름과 값을 평탄하게 푼 목록(light, dark, mobile, shadcn). 다른 도구용

## 사용법 3단계

1. CSS 불러오기. 앱 진입 파일(main.tsx 등)에서 한 번만 가져온다. Pretendard 글꼴은 이 파일 맨 위 @font-face로 들어오며 `./fonts/PretendardVariable.woff2`를 읽는다. tokens.css를 다른 곳에 복사할 때는 `fonts` 폴더도 함께 복사해야 한다. 글꼴 파일은 SIL OFL 1.1이다(`fonts/README.md`).

   ```ts
   import '@virnect/ui/tokens/tokens.css';
   ```

2. Tailwind 프리셋 연결. tailwind.config.js에 넣는다.

   ```js
   module.exports = {
     presets: [require('@virnect/ui/tokens/tailwind.preset.cjs')],
     darkMode: ['class', '[data-theme="dark"]'],
     content: ['./index.html', './src/**/*.{ts,tsx}'],
   };
   ```

   예: `bg-vn-bg-default text-vn-text-muted rounded-card shadow-card text-heading-1 p-vn-16 duration-base ease-standard`
   글자 단계(text-heading-1 등)는 변수를 읽으므로 창 폭 599px 이하에서 자동으로 모바일 값이 된다.

3. shadcn/ui 연결. shadcn이 쓰는 --background, --foreground, --primary, --muted, --border, --ring, --destructive 등은 tokens.css 끝에서 이미 우리 토큰에 이어져 있다. shadcn의 globals.css에서 같은 이름의 변수 블록을 지우고 tokens.css만 쓰면 된다. 프리셋이 bg-background, text-primary-foreground 같은 색 클래스도 같이 준다. 어떤 변수가 어떤 토큰인지는 tokens.css 끝의 주석에 있다.

## 관리 화면 밀도

사내 도구의 목록, 상세, 대시보드, 입력 폼은 `<html data-density="admin">`을 둔다. 웹 PC 구간(600px 이상)에서 글자 단계(본문 13, 카드 제목 15, 화면 제목 18 등)와 모서리(컨트롤 8, 카드 16, 칩 둥근 끝)가 바뀐다. 클래스 이름은 그대로다. 높이와 여백은 `--vn-admin-*` 변수를 쓴다(Tailwind 예: `h-admin-topbar-height`, `h-admin-table-row-height`, `p-admin-page-padding`). 바탕은 `bg-vn-bg-canvas`, 카드는 `bg-vn-bg-default`. 규칙은 `D:/apps/UIUX/10_web-pc/admin-density.md`.

## 다크 모드

`<html data-theme="dark">` 또는 `<html class="dark">`로 켠다. 아무것도 지정하지 않으면 OS 설정(prefers-color-scheme)을 따른다. 항상 밝게 쓰려면 `data-theme="light"`를 둔다. 이름은 그대로이고 값만 바뀐다.

## 규칙과 확인 필요

- 모바일 구간은 문서(spacing-layout.md 2.1, 10_web-pc/responsive.md)의 compact 0~599px을 따른다.
- 원본 JSON에 없는 값은 만들지 않았다. 모션의 reduced-motion(prefers-reduced-motion) 처리는 JSON에 규칙만 있고 값이 없어 CSS로 만들지 않았다. [확인 필요]
- typography의 weightAlt(display의 bold 대안)와 문서용 단계(ppt, word, hwpx, excel, video)는 웹과 무관해 내보내지 않았다.
- 그림자는 다크 모드에서도 같은 값이다. 어두운 면에는 그림자를 쓰지 않는다는 규칙(shadow.json)을 화면에서 지켜야 한다. [확인 필요]
- shadcn의 popover는 bg/elevated(다크 gray/900)에 연결했다(F-09). destructive-foreground는 다크 모드 대비를 따로 확인해야 한다. [확인 필요]
- 창 폭 600~1199px(medium)에서는 홍보 페이지 단계(display-lg, heading-marketing)와 gap/section-marketing만 바뀐다(web-pc-medium).
- 겹침 순서는 --vn-z-*(Tailwind z-modal, z-toast 등), 다크 모드 흰 바탕 이미지 밝기는 --vn-image-dark-dim이다.
