# MyPortfolioWeb プロジェクト概要マップ

## 技術スタック
- **フロントエンド**: Astro v4 (`trailingSlash: 'never'`, `build.format: 'file'`), Tailwind CSS v3, TypeScript
- **パッケージ管理**: pnpm (`pnpm-workspace.yaml` あり)
- **検索バックエンド (`search-api/`)**: Express + TypeScript + Ollama (`gemma2:2b` でクエリ拡張、`nomic-embed-text` で Embedding / コサイン類似度検索)

## ディレクトリ構成
- `src/content/`: Content Collections（`config.ts` で Zod スキーマ定義）
  - `works/{game,tool,graphics,photo,others}/*.json`: 作品データ
  - `about/profile.json`: トップページ用プロフィール・スキル・連絡先データ
  - `Samples/`: 作品JSONのサンプル
- `src/pages/`: ルーティング
  - `index.astro`: トップページ（About / Hero / Skills / Contact）
  - `works/index.astro`, `works/[...slug].astro`: 作品一覧・詳細ページ
  - `category/[category].astro`: カテゴリ別一覧ページ
  - `search.astro`: セマンティック検索結果ページ（クライアント側で `/api/search` 呼び出し）
- `src/layouts/BaseLayout.astro`: 共通レイアウト（`ViewTransitions`、ドロワー・検索トリガー、`body.classList` による状態仲介）
- `src/components/`: UIコンポーネント
  - `WorkCard.astro`, `WorksGrid.astro`, `PhotoCarousel.astro`
  - `Navigation/`: ドロワー・検索トリガー（`SearchTrigger.astro`）
  - `about/`: `HeroSection`, `AboutSection`, `SkillsSection`, `ContactSection`
  - `common/`: `OpeningAnimation`, `ScrollReveal`, `Reveal`
- `src/utils/`: 共通ヘルパー
  - `workCard.ts`: `WorkCard.astro` と `search.astro` 共通のカードHTML生成（`renderWorkCardHtml`, `escapeHtml`）
  - `date.ts`: 年月フォーマット変換（`formatDisplayDate`）
  - `video.ts`: 動画ファイル判定（`isVideoFile`）
- `src/constants/categories.ts`: カテゴリ定義（`CATEGORIES`, `CATEGORY_KEYS`）
- `search-api/src/server.ts`: 検索APIサーバー（`GET /api/search`, `POST /api/sync`）

## 主要規約・連携仕様
- **作品カードUI**: `WorkCard.astro` と `search.astro` は共通して `src/utils/workCard.ts` の `renderWorkCardHtml` を使用する。
- **ドロワー状態管理**: `BaseLayout.astro` を中心に `document.body.classList`（`is-left-open`, `is-right-open`, `is-drawer-open`）で疎結合に制御する。
- **検索API接続先**: `localhost:4321` では `http://localhost:8000/api/search`、本番では `/api/search`（Caddy リバースプロキシ経由）へ接続する。類似度 `0.35` 以上を表示対象とする。
- **メール保護**: `ContactSection.astro` では `type === 'email'` のアドレスをHTMLに直接出力せず、`data-email-user` / `data-email-domain` に分割してクライアント側で復元する。

## 主要コマンド
- フロントエンド開発: `pnpm dev` / ビルド: `pnpm build` / プレビュー: `pnpm preview`
- 検索API開発 (`search-api/`): `pnpm dev` / ビルド: `pnpm build` / 起動: `pnpm start`
