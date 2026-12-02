# みちのり（katamichi-trip-planner）— 格安乗り捨てレンタカー旅行検索アプリ

> **オンラインデモ（ブラウザでそのまま試せます）**  
> **https://haruu315.github.io/katamichi-trip-planner/**  
> GitHub Pages 上で動作する静的デモ版です。公開リポジトリ内の合成フィクスチャ（架空の店舗・サンプル車両）から生成した `public/demo-catalog.json` を同梱し、経路探索（`searchTrips`）・場所サジェスト（`searchPlaces`）・観光スポット計算（`findSpotsAlongRoute`）をすべてブラウザ内で実行しています（掲載データはサンプルであり、実在の在庫ではありません）。

> **非公式プロジェクトの明示**  
> 本リポジトリは**トヨタ自動車株式会社・トヨタモビリティサービス株式会社・各トヨタレンタリース会社とは一切関係のない、非公式の個人開発プロジェクト**です。予約や決済の仲介は行っておらず、実際の予約は公式ページに記載された指定電話番号へ直接お問い合わせいただく必要があります。また、利用規約に配慮して公式サイトの画像および取得済み掲載データ（SQLite）はリポジトリに同梱していません。

## 設計ハイライト

- **逆算型の多区間経路探索（`src/core/router.ts`）**：出発地・日程・予算・乗りたい車種から、最大5台の片道レンタカー乗り継ぎを時間・距離・営業時間・免許年数制約つきで自動探索します。
- **不確実な情報を推測で埋めない誠実設計**：公式掲載に無い乗車定員や装備は `null`（UI 上「要確認」）とし、公式確定料金・概算（ガソリン／高速）・ユーザー入力値を分離表示します。
- **純粋ロジックと I/O の分離＋実ブラウザ検証**：外部 I/O 非依存の `src/core/`、Node.js ビルトイン `node:sqlite` のキャッシュ層（`src/server/`）、モバイルファースト UI（`src/ui/`）を分離し、Vitest＋Playwright（375px〜1440px）で検証しています。
- **開発過程と設計判断の記録**：Playwright 実機検証で見つかった実バグの修正経緯やアルゴリズム設計のトレードオフは [docs/DEVLOG.md](docs/DEVLOG.md) にまとめています。

<!-- スクリーンショット置き場：公開後に docs/screenshots/ へ 390px / 1440px の実画面を追加して埋め込み
![検索画面（モバイル）](./docs/screenshots/mobile-search.png)
![旅行プラン比較画面（デスクトップ）](./docs/screenshots/desktop-compare.png)
-->

---

## 1. サービス概要と解決する課題

一般的な旅行検索サービスでは「目的地と日程」を先に決めてから交通手段を探します。  
**みちのり**はこの順序を逆転させ、**トヨタレンタカー「片道GO!」（24時間 2,200円 / 48時間 4,400円・ワンウェイ料金込）**の現在利用可能な掲載車両から、以下を一貫して発見・比較・計画できる Web アプリケーションです。

- **車種写真から乗りたい車を発見し、その車で行ける旅行先を探す**
- **目的地未指定でも、出発地・人数・予算・日程から成立する旅行を発見する**
- **複数の片道レンタカーを連鎖的に組み合わせた往復・周遊経路（最大5台）を自動探索する**
- **帰りの片道レンタカーがない場合も、高速バス・鉄道など複数の帰宅候補と比較する**
- **車両代だけでなく免責補償・燃料費・高速道路料金・宿泊費を含めた総額・1人あたり料金を比較する**
- **近場で借りて・自由にドライブ＆送迎・近場に返す「カーシェア代わり」モードで、カーシェアの距離料金（20円/km目安）と比較しながら1日〜2日旅行に活用する**
- **電話予約メモ生成・確認チェックリスト・区間別予約ステータス管理で予約実務を支援する**

開発過程・設計判断・Playwright 実機検証で見つかった不具合の修正履歴は [docs/DEVLOG.md](docs/DEVLOG.md) を参照してください。

---

## 2. セットアップ・起動方法

### 動作要件
- Node.js 24 以上（ビルトイン `node:sqlite` を使用）

### インストールと初回データ取得

> **公式データの扱いについて**：公式サイトから同期した掲載データ（`.runtime/catalog.sqlite`）は規約・再配布リスクに配慮し、リポジトリには同梱していません（`.gitignore` 除外済み）。手元で実掲載データを検索するには、初回に `npm run refresh` を実行してローカル SQLite を作成してください。自動テストは構造検証用の合成フィクスチャ（`tests/fixtures/toyota-main-sample.html`）のみで完結します。

```bash
git clone https://github.com/Haruu315/katamichi-trip-planner.git
cd katamichi-trip-planner
npm install
cp .env.example .env

# 1. 公式ページ（cp.toyota.jp/rentacar/）と返却可能店舗一覧を取得してローカル SQLite（.runtime/catalog.sqlite）へキャッシュ
npm run refresh

# 2. Wikimedia Commons の CC ライセンス車両代表写真をローカルへ取得（任意・同梱済み）
npx tsx scripts/fetch-photos.ts
```

### 開発サーバー起動

```bash
npm run dev
# http://127.0.0.1:4173
```

### 本番ビルド・起動

```bash
npm run build       # 通常サーバー版（dist/web + dist/server）
npm start

# GitHub Pages 向け静的デモ版（dist/pages、base: /katamichi-trip-planner/）
npm run build:pages
```

### 検証コマンド

```bash
npm run typecheck   # TypeScript 厳格型チェック
npm run lint        # ESLint
npm test            # Vitest ユニット・結合テスト
npm run test:e2e    # Playwright 実ブラウザE2Eテスト（375/390/430/768/1440px）
```

---

## 3. 技術選定理由とトレードオフ

| 層 | 採用技術 | 選定理由とトレードオフ |
|---|---|---|
| 言語 | TypeScript 6（`strict: true`, `noUncheckedIndexedAccess: true`） | 経路探索・料金計算・パーサーの境界バグをコンパイル時に防止。 |
| フロントエンド | React 19 + Vite 8 + CSSカスタムプロパティ | 検索条件の即時反映・人数変更時の即時再計算・URL同期が高速。Next.js SSRより構成が簡潔で個人開発でも保守しやすい（代わりにSEO向けSSRページは未実装）。 |
| バックエンド | Express 5 + Node.js 25 ビルトイン `node:sqlite` | ネイティブビルド不要でSQLiteキャッシュ・スナップショット履歴を管理可能。大規模公開時は [docs/schema.sql](docs/schema.sql) のPostgreSQLスキーマへ移行可能。 |
| 地図 | Leaflet + OpenStreetMap | 無料かつ軽量で動的インポートによるコード分割が容易。実道路ポリライン取得（OSRM）未設定時は区間線＋概算明示で誠実に表現。 |
| スクレイピング・検証 | Cheerio + Zod | 静的HTMLの高速解析と構造変更検知、API入力・URLクエリの厳格なバリデーション。 |
| テスト | Vitest + Playwright | 純粋ロジックの高速テストと実ブラウザでの複数画面幅検証を分離。 |

---

## 4. アーキテクチャ

ビジネスロジック（`src/core/`）・サーバーデータ基盤（`src/server/`）・UI（`src/ui/`）を明確に分離しています。

```text
src/
├── core/               # 環境非依存の純粋ビジネスロジック（単独テスト可能）
│   ├── models.ts       # エンティティ定義（Listing, Shop, Criteria, Plan, Leg, Cost, Photo）
│   ├── vehicles.ts     # 車種表記揺れ正規化・シリーズ検索・属性抽出・参考燃費
│   ├── time.ts         # Asia/Tokyo 基準の日時計算・年またぎ・季節別営業時間
│   ├── geo.ts          # 全国駅/都市/都道府県ガゼティア・Haversine距離・道路概算
│   ├── toyota-parser.ts# 公式HTML＆返却可能店舗HTMLパーサー（構造変更検知付き）
│   ├── pricing.ts      # 料金ルール・燃料費・高速方針比較・総額/1人あたり集計
│   ├── router.ts       # 時間制約付き有向グラフ複数区間経路探索（最大5台）
│   ├── spots.ts        # 実在観光スポット＆寄り道距離・時間・燃料費影響計算
│   └── query.ts        # Zodによる検索条件検証とURLクエリ同期
├── server/             # サーバーサイド取得・キャッシュ・API
│   ├── db.ts           # SQLiteスナップショット・掲載履歴（first_seen/ended_at）・取得ログ
│   ├── toyota-fetcher.ts# リトライ・タイムアウト・定期更新・古いキャッシュフォールバック
│   ├── photos.ts       # 画像出典メタデータ（data/photos.json）読み込み
│   ├── app.ts          # Express 5 API（レート制限・セキュリティヘッダー・入力検証）
│   └── index.ts        # サーバー起動・バックグラウンド定期更新
└── ui/                 # スマートフォンファーストUI（React 19 + ネイティブ<dialog>）
```

---

## 5. データ取得・経路探索・料金計算

詳細は [docs/specs.md](docs/specs.md) および [docs/schema.sql](docs/schema.sql) を参照してください。

- **データ取得**: サーバーサイドで `https://cp.toyota.jp/rentacar/` と全26社の `shoplist/*.html` を礼儀正しい頻度（デフォルト6時間間隔）で取得。`#service-items-shop-type-start` から重複排除し、`.show-entry-end`（公式CSSの「受付終了」）を `closed: true` として除外します。取得失敗時は直前の正常スナップショットを「前回取得データ」と明示した上で保持します。
- **経路探索**: 時間依存の有向グラフに対するビームサーチ（最大5台乗り継ぎ、探索状態数上限600で枝刈り）。貸出期間・最大48時間・店舗営業時間・乗車定員・免許年数・店舗間移動距離（同一県内でも35km超は乗り継ぎ不可）・重複車両禁止を検証します。
- **料金計算**: 公式基本料金（24h 2,200円 / 48h 4,400円・ワンウェイ込）・免責補償（1,100円/24h）を「公式確定」、ガソリン代・高速道路料金を「概算」、ユーザー修正値を「入力値」として分離表示します。

---

## 6. 利用している外部サービスとデータ・画像の利用条件

| 対象 | 用途 | 利用条件・制約 |
|---|---|---|
| `https://cp.toyota.jp/rentacar/` | 片道GO! 掲載情報・返却可能店舗一覧 | `robots.txt` は404。ただしトヨタレンタカー利用規約により**公式サイト画像の無断転載は禁止**のため、公式サイトの車両・料金画像は一切転載・ホットリンクしていません。一般公開サービスとして再掲載・商用運用する場合は運営者による許諾確認が必要です（`.env` の `PUBLIC_LISTING_PERMISSION` 参照）。 |
| Wikimedia Commons API | 車種代表写真（29車種ローカルキャッシュ） | CC BY-SA / CC BY / CC0 / Public Domain のみ取得し、`data/photos.json` に出典URL・ライセンス・撮影者・取得日を記録。UI上で「代表画像（実車と異なる場合あり）」と明示。未取得車種はボディ別SVGシルエットを表示。 |
| OpenStreetMap タイル | Leaflet 地図表示 | `© OpenStreetMap contributors` を表示。 |
| Google Maps / NEXCO ドラぷら | 外部リンクのみ（無料・API契約不要） | 公共交通のリアルタイム経路や正確なETC料金は外部リンクで確認。 |

---

## 7. 未実装機能と既知の制約

- **既知の制約**:
  - 店舗の厳密な緯度・経度が公式HTMLに含まれないため、駅名・市区町村・都道府県ベースの概算座標を使用しています（実走行距離・時間は外部地図リンクでの確認を案内）。
  - 公共交通機関のリアルタイムダイヤAPI（有料）は未契約のため、復路のバス・鉄道は「参考目安」またはユーザー手入力として扱い、架空の便は生成しません。
  - 公式サイトに掲載中であっても、既に電話で満車になっている場合があります。
- **今後の拡張（Phase 5）**:
  - 他社ワンウェイサービス（ニッポンレンタカー超得ワンウェイ、カタレン等）やタイムズカーとの比較アダプター追加
  - Web Push / メールによる新着通知
  - 許可済みOSRMサーバー連携による実道路ポリライン描画
  - PostgreSQL / Supabase への本番永続化移行

---

## 8. ライセンス

[MIT License](./LICENSE)（車両代表写真は各出典元 Wikimedia Commons の CC / Public Domain ライセンスに従い `data/photos.json` に記載）
