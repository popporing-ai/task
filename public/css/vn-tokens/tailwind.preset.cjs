// 자동 생성 파일. 손으로 고치지 않는다. 원본 JSON을 고치고 node build.mjs를 다시 실행한다.
// 사용: tailwind.config.js의 presets: [require('@virnect/ui/tokens/tailwind.preset.cjs')]
// 색 클래스: bg-vn-bg-default, text-vn-text-muted, border-vn-border-default 등 (vn 아래 용도별 이름)
// shadcn 색 클래스: bg-background, text-primary-foreground 등 (tokens.css 끝의 shadcn 연결 변수를 읽음)
// 확인 필요: shadow의 sm, md, lg, xl은 Tailwind 기본 그림자를 덮어쓴다.
// 확인 필요: 간격은 Tailwind 기본 숫자(p-2 등)와 겹치지 않게 p-vn-8, gap-block 같은 이름을 쓴다.
module.exports = {
  "theme": {
    "extend": {
      "colors": {
        "vn": {
          "text": {
            "default": "var(--vn-color-text-default)",
            "muted": "var(--vn-color-text-muted)",
            "subtle": "var(--vn-color-text-subtle)",
            "inverse": "var(--vn-color-text-inverse)",
            "brand": "var(--vn-color-text-brand)",
            "accent": "var(--vn-color-text-accent)",
            "disabled": "var(--vn-color-text-disabled)",
            "inverse-muted": "var(--vn-color-text-inverse-muted)",
            "inverse-accent": "var(--vn-color-text-inverse-accent)"
          },
          "bg": {
            "default": "var(--vn-color-bg-default)",
            "subtle": "var(--vn-color-bg-subtle)",
            "muted": "var(--vn-color-bg-muted)",
            "brand": "var(--vn-color-bg-brand)",
            "brand-deep": "var(--vn-color-bg-brand-deep)",
            "accent": "var(--vn-color-bg-accent)",
            "accent-hover": "var(--vn-color-bg-accent-hover)",
            "dark": "var(--vn-color-bg-dark)",
            "dark-deep": "var(--vn-color-bg-dark-deep)",
            "canvas": "var(--vn-color-bg-canvas)",
            "elevated": "var(--vn-color-bg-elevated)"
          },
          "border": {
            "default": "var(--vn-color-border-default)",
            "strong": "var(--vn-color-border-strong)",
            "control": "var(--vn-color-border-control)"
          },
          "focus": {
            "ring": "var(--vn-color-focus-ring)",
            "ring-inner": "var(--vn-color-focus-ring-inner)"
          },
          "status": {
            "error": "var(--vn-color-status-error)",
            "error-bg": "var(--vn-color-status-error-bg)",
            "success": "var(--vn-color-status-success)",
            "success-bg": "var(--vn-color-status-success-bg)",
            "warning": "var(--vn-color-status-warning)",
            "warning-bg": "var(--vn-color-status-warning-bg)",
            "info": "var(--vn-color-status-info)",
            "info-bg": "var(--vn-color-status-info-bg)"
          },
          "data": {
            "accent": "var(--vn-color-data-accent)",
            "neutral": "var(--vn-color-data-neutral)",
            "neutral-weak": "var(--vn-color-data-neutral-weak)",
            "cat-1": "var(--vn-color-data-cat-1)",
            "cat-2": "var(--vn-color-data-cat-2)",
            "cat-3": "var(--vn-color-data-cat-3)",
            "cat-4": "var(--vn-color-data-cat-4)",
            "cat-5": "var(--vn-color-data-cat-5)",
            "delta-up": "var(--vn-color-data-delta-up)",
            "delta-down": "var(--vn-color-data-delta-down)"
          },
          "overlay": {
            "hover": "var(--vn-color-overlay-hover)",
            "pressed": "var(--vn-color-overlay-pressed)"
          },
          "brand": {
            "navy": "var(--vn-color-brand-navy)",
            "navy-deep": "var(--vn-color-brand-navy-deep)",
            "hero-a": "var(--vn-color-brand-hero-a)",
            "blue": "var(--vn-color-brand-blue)",
            "blue-hover": "var(--vn-color-brand-blue-hover)",
            "blue-bright": "var(--vn-color-brand-blue-bright)",
            "blue-tint": "var(--vn-color-brand-blue-tint)",
            "blue-tint-dark": "var(--vn-color-brand-blue-tint-dark)"
          },
          "dark": {
            "1": "var(--vn-color-dark-1)",
            "2": "var(--vn-color-dark-2)"
          },
          "gray": {
            "50": "var(--vn-color-gray-50)",
            "100": "var(--vn-color-gray-100)",
            "200": "var(--vn-color-gray-200)",
            "300": "var(--vn-color-gray-300)",
            "400": "var(--vn-color-gray-400)",
            "500": "var(--vn-color-gray-500)",
            "700": "var(--vn-color-gray-700)",
            "900": "var(--vn-color-gray-900)"
          },
          "white": "var(--vn-color-white)",
          "red": {
            "base": "var(--vn-color-red-base)",
            "bright": "var(--vn-color-red-bright)",
            "tint": "var(--vn-color-red-tint)",
            "tint-dark": "var(--vn-color-red-tint-dark)"
          },
          "green": {
            "base": "var(--vn-color-green-base)",
            "bright": "var(--vn-color-green-bright)",
            "tint": "var(--vn-color-green-tint)",
            "tint-dark": "var(--vn-color-green-tint-dark)"
          },
          "gold": {
            "base": "var(--vn-color-gold-base)",
            "bright": "var(--vn-color-gold-bright)",
            "tint": "var(--vn-color-gold-tint)",
            "tint-dark": "var(--vn-color-gold-tint-dark)"
          },
          "chart": {
            "blue-dark": "var(--vn-color-chart-blue-dark)",
            "orange": "var(--vn-color-chart-orange)",
            "orange-dark": "var(--vn-color-chart-orange-dark)",
            "teal": "var(--vn-color-chart-teal)",
            "teal-dark": "var(--vn-color-chart-teal-dark)",
            "violet": "var(--vn-color-chart-violet)",
            "violet-dark": "var(--vn-color-chart-violet-dark)",
            "magenta": "var(--vn-color-chart-magenta)",
            "magenta-dark": "var(--vn-color-chart-magenta-dark)",
            "vermilion": "var(--vn-color-chart-vermilion)",
            "vermilion-dark": "var(--vn-color-chart-vermilion-dark)",
            "cerulean": "var(--vn-color-chart-cerulean)",
            "cerulean-dark": "var(--vn-color-chart-cerulean-dark)"
          }
        },
        "background": "hsl(var(--background) / <alpha-value>)",
        "foreground": "hsl(var(--foreground) / <alpha-value>)",
        "border": "hsl(var(--border) / <alpha-value>)",
        "input": "hsl(var(--input) / <alpha-value>)",
        "ring": "hsl(var(--ring) / <alpha-value>)",
        "primary": {
          "DEFAULT": "hsl(var(--primary) / <alpha-value>)",
          "foreground": "hsl(var(--primary-foreground) / <alpha-value>)"
        },
        "secondary": {
          "DEFAULT": "hsl(var(--secondary) / <alpha-value>)",
          "foreground": "hsl(var(--secondary-foreground) / <alpha-value>)"
        },
        "destructive": {
          "DEFAULT": "hsl(var(--destructive) / <alpha-value>)",
          "foreground": "hsl(var(--destructive-foreground) / <alpha-value>)"
        },
        "muted": {
          "DEFAULT": "hsl(var(--muted) / <alpha-value>)",
          "foreground": "hsl(var(--muted-foreground) / <alpha-value>)"
        },
        "accent": {
          "DEFAULT": "hsl(var(--accent) / <alpha-value>)",
          "foreground": "hsl(var(--accent-foreground) / <alpha-value>)"
        },
        "popover": {
          "DEFAULT": "hsl(var(--popover) / <alpha-value>)",
          "foreground": "hsl(var(--popover-foreground) / <alpha-value>)"
        },
        "card": {
          "DEFAULT": "hsl(var(--card) / <alpha-value>)",
          "foreground": "hsl(var(--card-foreground) / <alpha-value>)"
        }
      },
      "fontFamily": {
        "sans": [
          "var(--vn-font-family-sans)"
        ],
        "mono": [
          "var(--vn-font-family-mono)"
        ]
      },
      "fontSize": {
        "display-lg": [
          "var(--vn-text-display-lg-size)",
          {
            "lineHeight": "var(--vn-text-display-lg-line-height)",
            "letterSpacing": "var(--vn-text-display-lg-letter-spacing)",
            "fontWeight": "var(--vn-text-display-lg-weight)"
          }
        ],
        "display": [
          "var(--vn-text-display-size)",
          {
            "lineHeight": "var(--vn-text-display-line-height)",
            "letterSpacing": "var(--vn-text-display-letter-spacing)",
            "fontWeight": "var(--vn-text-display-weight)"
          }
        ],
        "heading-1": [
          "var(--vn-text-heading-1-size)",
          {
            "lineHeight": "var(--vn-text-heading-1-line-height)",
            "letterSpacing": "var(--vn-text-heading-1-letter-spacing)",
            "fontWeight": "var(--vn-text-heading-1-weight)"
          }
        ],
        "heading-marketing": [
          "var(--vn-text-heading-marketing-size)",
          {
            "lineHeight": "var(--vn-text-heading-marketing-line-height)",
            "letterSpacing": "var(--vn-text-heading-marketing-letter-spacing)",
            "fontWeight": "var(--vn-text-heading-marketing-weight)"
          }
        ],
        "heading-2": [
          "var(--vn-text-heading-2-size)",
          {
            "lineHeight": "var(--vn-text-heading-2-line-height)",
            "letterSpacing": "var(--vn-text-heading-2-letter-spacing)",
            "fontWeight": "var(--vn-text-heading-2-weight)"
          }
        ],
        "heading-3": [
          "var(--vn-text-heading-3-size)",
          {
            "lineHeight": "var(--vn-text-heading-3-line-height)",
            "letterSpacing": "var(--vn-text-heading-3-letter-spacing)",
            "fontWeight": "var(--vn-text-heading-3-weight)"
          }
        ],
        "body-lg": [
          "var(--vn-text-body-lg-size)",
          {
            "lineHeight": "var(--vn-text-body-lg-line-height)",
            "letterSpacing": "var(--vn-text-body-lg-letter-spacing)",
            "fontWeight": "var(--vn-text-body-lg-weight)"
          }
        ],
        "body": [
          "var(--vn-text-body-size)",
          {
            "lineHeight": "var(--vn-text-body-line-height)",
            "letterSpacing": "var(--vn-text-body-letter-spacing)",
            "fontWeight": "var(--vn-text-body-weight)"
          }
        ],
        "body-sm": [
          "var(--vn-text-body-sm-size)",
          {
            "lineHeight": "var(--vn-text-body-sm-line-height)",
            "letterSpacing": "var(--vn-text-body-sm-letter-spacing)",
            "fontWeight": "var(--vn-text-body-sm-weight)"
          }
        ],
        "caption": [
          "var(--vn-text-caption-size)",
          {
            "lineHeight": "var(--vn-text-caption-line-height)",
            "letterSpacing": "var(--vn-text-caption-letter-spacing)",
            "fontWeight": "var(--vn-text-caption-weight)"
          }
        ],
        "label": [
          "var(--vn-text-label-size)",
          {
            "lineHeight": "var(--vn-text-label-line-height)",
            "letterSpacing": "var(--vn-text-label-letter-spacing)",
            "fontWeight": "var(--vn-text-label-weight)"
          }
        ]
      },
      "spacing": {
        "vn-0": "var(--vn-space-0)",
        "vn-2": "var(--vn-space-2)",
        "vn-4": "var(--vn-space-4)",
        "vn-8": "var(--vn-space-8)",
        "vn-12": "var(--vn-space-12)",
        "vn-16": "var(--vn-space-16)",
        "vn-20": "var(--vn-space-20)",
        "vn-24": "var(--vn-space-24)",
        "vn-32": "var(--vn-space-32)",
        "vn-40": "var(--vn-space-40)",
        "vn-48": "var(--vn-space-48)",
        "vn-64": "var(--vn-space-64)",
        "vn-80": "var(--vn-space-80)",
        "vn-96": "var(--vn-space-96)",
        "gap-inline": "var(--vn-space-gap-inline)",
        "gap-related": "var(--vn-space-gap-related)",
        "gap-group": "var(--vn-space-gap-group)",
        "gap-block": "var(--vn-space-gap-block)",
        "gap-section": "var(--vn-space-gap-section)",
        "inset-sm": "var(--vn-space-inset-sm)",
        "inset-md": "var(--vn-space-inset-md)",
        "inset-lg": "var(--vn-space-inset-lg)",
        "gap-section-marketing": "var(--vn-space-gap-section-marketing)",
        "admin-topbar-height": "var(--vn-admin-topbar-height)",
        "admin-page-padding": "var(--vn-admin-page-padding)",
        "admin-card-gap": "var(--vn-admin-card-gap)",
        "admin-card-padding-x": "var(--vn-admin-card-padding-x)",
        "admin-card-padding-y": "var(--vn-admin-card-padding-y)",
        "admin-nav-item-height": "var(--vn-admin-nav-item-height)",
        "admin-control-height-sm": "var(--vn-admin-control-height-sm)",
        "admin-control-height-md": "var(--vn-admin-control-height-md)",
        "admin-input-height": "var(--vn-admin-input-height)",
        "admin-table-header-height": "var(--vn-admin-table-header-height)",
        "admin-table-row-height": "var(--vn-admin-table-row-height)",
        "admin-list-row-height": "var(--vn-admin-list-row-height)",
        "admin-scroll-padding-top": "var(--vn-admin-scroll-padding-top)",
        "admin-dashboard-card-min": "var(--vn-admin-dashboard-card-min)"
      },
      "maxWidth": {
        "content": "var(--vn-content-max)",
        "content-admin": "var(--vn-content-max-admin)",
        "measure": "var(--vn-text-measure)"
      },
      "borderRadius": {
        "none": "var(--vn-radius-none)",
        "chip": "var(--vn-radius-chip)",
        "control": "var(--vn-radius-control)",
        "card": "var(--vn-radius-card)",
        "dialog": "var(--vn-radius-dialog)",
        "sheet": "var(--vn-radius-sheet)",
        "pill": "var(--vn-radius-pill)",
        "lg": "var(--radius)",
        "md": "calc(var(--radius) - 2px)",
        "sm": "calc(var(--radius) - 4px)"
      },
      "boxShadow": {
        "none": "var(--vn-shadow-none)",
        "sm": "var(--vn-shadow-sm)",
        "md": "var(--vn-shadow-md)",
        "lg": "var(--vn-shadow-lg)",
        "xl": "var(--vn-shadow-xl)",
        "flat": "var(--vn-elevation-flat)",
        "raised": "var(--vn-elevation-raised)",
        "card": "var(--vn-elevation-card)",
        "overlay": "var(--vn-elevation-overlay)",
        "modal": "var(--vn-elevation-modal)"
      },
      "zIndex": {
        "base": "var(--vn-z-base)",
        "sticky-local": "var(--vn-z-sticky-local)",
        "sticky-col-header": "var(--vn-z-sticky-col-header)",
        "sticky": "var(--vn-z-sticky)",
        "dropdown": "var(--vn-z-dropdown)",
        "drawer": "var(--vn-z-drawer)",
        "modal": "var(--vn-z-modal)",
        "modal-dropdown": "var(--vn-z-modal-dropdown)",
        "toast": "var(--vn-z-toast)",
        "tooltip": "var(--vn-z-tooltip)"
      },
      "transitionDuration": {
        "instant": "var(--vn-motion-duration-instant)",
        "fast": "var(--vn-motion-duration-fast)",
        "base": "var(--vn-motion-duration-base)",
        "moderate": "var(--vn-motion-duration-moderate)",
        "slow": "var(--vn-motion-duration-slow)",
        "slower": "var(--vn-motion-duration-slower)"
      },
      "transitionTimingFunction": {
        "standard": "var(--vn-motion-easing-standard)",
        "enter": "var(--vn-motion-easing-enter)",
        "exit": "var(--vn-motion-easing-exit)",
        "emphasized-enter": "var(--vn-motion-easing-emphasized-enter)"
      }
    }
  }
};
