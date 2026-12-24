# Alchemy

룬 타일을 색이나 모양이 맞게 이어 보드를 전부 채우는 게임입니다. Palm OS 시절 Alchemy 계보의 웹 버전으로, [plumber-web](https://github.com/wall72/plumber-web), [memory-web](https://github.com/wall72/memory-web), [minehunt-web](https://github.com/wall72/minehunt-web), [vexed-web](https://github.com/wall72/vexed-web), [bejeweled-web](https://github.com/wall72/bejeweled-web), [sokoban-web](https://github.com/wall72/sokoban-web), [rushhour-web](https://github.com/wall72/rushhour-web), [lightsout-web](https://github.com/wall72/lightsout-web), [samegame-web](https://github.com/wall72/samegame-web), [fruitsnine-web](https://github.com/wall72/fruitsnine-web), [summing-web](https://github.com/wall72/summing-web)과 같은 인프라 위에 만들었습니다. 설치나 빌드 없이 정적 HTML/CSS/바닐라 JS로 동작합니다.

**플레이:** https://wall72.github.io/alchemy-web/

## 게임 방법

- 가운데 이중 테두리 타일이 시작 타일입니다. 보드 위 트레이에 대기열 앞 세 타일이 보이고, 다음 두 개는 흐리게 미리보기됩니다. **1수는 트레이 타일 하나를 골라 놓는 것**입니다. 트레이 타일을 눌러 고르면 놓을 수 있는 칸이 강조됩니다.
- 타일은 이미 놓인 타일 옆에만 놓을 수 있고, **이웃한 모든 타일과 색이나 룬 모양 중 하나가 같아야** 합니다.
- **버리기**는 고른 트레이 타일을 대기열 맨 뒤로 보내고 다음 타일을 트레이로 가져옵니다(-10점). 횟수 제한이 있습니다(보통 8회, 어려움 5회). 타일이 사라지지 않으므로 보드는 끝까지 채울 수 있는 상태로 남습니다.
- 보드를 다 채우면 완성, 트레이 타일이 어디에도 안 들어가고 쓸 버리기도 없으면 막혀서 게임이 끝납니다.
- **점수:** 타일마다 +10, 이웃이 둘 이상이면 추가 이웃마다 +15(빈틈을 마지막에 메울수록 이득), 버리기마다 -10(0점 아래로는 안 내려감), 완성 보너스 보통 +200 / 어려움 +300. 버리기 없이 완성하면 점수는 항상 보통 1,380점, 어려움 1,850점으로 같아서(배치 점수 합이 보드 간선 수로 고정됨), 기록은 더 멀리 가고 덜 버리는 쪽이 유리합니다. 기록은 모드별로 따로 저장되고, 점수 높은 순, 그다음 배치한 타일 많은 순으로 정렬됩니다.
- **모드:** 보통은 7×8, 색 4 × 모양 4, 버리기 8회. 어려움은 8×9, 색 5 × 모양 5, 버리기 5회. 진행 중에 모드를 바꾸면 현재 게임이 사라집니다(확인 대화상자).
- **모든 판은 풀 수 있게 나눠줍니다.** 완성된 유효 보드를 먼저 생성하고, 시작 타일에서 자라나는 순서로 타일을 나눠주므로 의도한 칸에 놓으면 항상 완성됩니다. 막히는 건 나쁜 판이 아니라 배치 선택 때문입니다.
- 게임이 끝나면 결과 화면에서 이름을 입력해 기록을 저장합니다. "익명으로 저장"도 가능합니다.

## 주요 기능

- 세로/가로 화면에 대응하는 반응형 레이아웃, 모바일 탭, 키보드(1-3 트레이 선택, D 버리기, N 새 게임)
- 룬 타일은 이미지 없이 인라인 SVG로 그림: 연한 색 배경, 진한 테두리와 모양(원/삼각형/마름모/십자/별)
- 순수 로직(`logic.js`) 분리: 완성 보드 생성(색·모양 균형, 지배 색상 거부), 성장 순서 딜링, 배치 규칙, 버리기, 점수, 봇 시뮬레이션, 리더보드 정규화 — 단위 테스트가 의도 해법 재현으로 모드별 1,000판 전부 완성(보통 1,380점, 어려움 1,850점 고정)과 탐욕 봇 1,000판 분포(보통 배치 중앙값 52/56·점수 925, 어려움 65/72·1,200, 완성률은 0.2% 이하로 희귀)를 검증
- 진행 중인 게임 자동 저장·복원 (새로고침하면 이어서 플레이)
- 게임 종료 시 사용자명 입력 (최대 12자, 다음 게임에 기억)
- 모드별로 최대 20개까지 저장되는 리더보드: 기본은 기기별 로컬 저장, `config.js`에 Google Apps Script URL을 설정하면 서버(Google 스프레드시트) 공유 리더보드 (GitHub Pages/로컬/자체 서버 어디서나 동일, 서버 장애 시 로컬로 대체. 설정 방법: `server/apps-script/README.md`. GitHub Pages 배포 시에는 레포 변수 `LEADERBOARD_API_URL`로 주입되며, 실제 URL은 커밋하지 않습니다)
- `localStorage` 키는 전부 `alchemy-` 접두사 (같은 오리진의 다른 게임과 충돌 방지)
- English/한국어 UI (기본 English, 헤더의 EN|KO 토글로 전환)와 How to Play 팝업
- PWA: 홈 화면에 설치하고 오프라인에서도 실행. 실제 PNG `apple-touch-icon.png`(180×180)를 포함하고, 아이콘 링크에는 게임별 쿼리(`?v=alchemy1`)를 붙입니다
- 단위 테스트 + Playwright E2E 테스트, GitHub Pages 자동 배포

## 로컬 실행

`index.html`을 브라우저에서 바로 열어도 되지만, 로컬 서버로 여는 것을 권장합니다.

```bash
python3 -m http.server 8000
# 또는
npx http-server -p 8000
```

브라우저에서 `http://localhost:8000`을 엽니다.

## 테스트

```bash
npm test                 # 단위 테스트 (Node 내장 러너, Node 18 이상)
npm ci                   # E2E 준비: 의존성 설치
npx playwright install chromium
npm run test:e2e         # Playwright E2E (모바일/데스크톱)
```

- 단위 테스트: 완성 보드 유효성·균형, 성장 순서 인접성, 배치 규칙(모든 이웃과 색/모양 일치), 이웃 보너스 점수, 버리기 재활용·벌점·횟수 제한, 막힘 판정, 저장 형식 검증, 리더보드 정렬(점수·타일 내림차순·모드별 상위 20개), Apps Script 검증/정렬, 의도 해법 재현 모드별 1,000판, 탐욕 봇 시뮬레이션 모드별 1,000판
- E2E 테스트(`e2e/game.spec.js`): 보드·트레이 배치와 셸 캐시 버전(`alchemy-v1`), 배치·불법 탭·버리기 흐름, 트레이 선택과 강조 칸, 어려움 모드, 저장 복원 후 마지막 타일 완성와 기록 저장, 룬 색 대비, 기록 화면, 언어 전환, 게임 방법 팝업

## 배포

`main` 브랜치에 푸시하면 `.github/workflows/pages.yml`이 단위·E2E 테스트를 실행하고, 모두 통과하면 GitHub Pages에 배포합니다. 처음 한 번은 레포 **Settings > Pages > Source를 GitHub Actions로** 설정해야 합니다. 리더보드 URL은 푸시 전에 레포 변수 `LEADERBOARD_API_URL`에 등록하는 것을 권장합니다(첫 배포부터 연결 상태가 되도록).

## 제한 사항

- 효과음은 없습니다.
- 완성(클리어)은 의도적으로 희귀합니다. 탐욕 봇 기준 완성률 0.2% 이하이며, 기록 경쟁은 점수와 배치 타일 수로 합니다.
- 서버 리더보드는 선택 사항이며 URL을 설정해야 동작합니다. 기록은 서버에서 재현 검증하지 않습니다(모드와 점수·타일 범위만 검사).

## 크레딧과 라이선스

- 원작 계보: Alchemy (Palm OS). 룬 타일은 이미지 없이 SVG로 그립니다.
- 코드: [MIT License](LICENSE)
