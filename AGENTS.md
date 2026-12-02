# AGENTS.md — 開発規約・設計ルール

## 基本方針
1. **厳格な型安全性**: TypeScript `strict: true` および `noUncheckedIndexedAccess: true` を維持し、`any` を使わない。
2. **責務分離**:
   - `src/core/`: ブラウザ/Nodeの外部I/Oに依存しない純粋ロジック（パーサー・車種正規化・料金・経路探索・観光計算）。
   - `src/server/`: 公式データ取得・SQLiteキャッシュ・レート制限・Express API。
   - `src/ui/`: React UI・LocalStorage管理・アクセシブルなネイティブ `<dialog>`。
3. **情報の誠実性（推測禁止）**:
   - 公式に掲載されていない乗車定員・装備・営業時間を推測で埋めない（`null` としUIで「要確認」と明示する）。
   - 直線距離を公共交通所要時間や正確な道路経路として偽装しない。
   - 実在しないバス・鉄道の便や架空の観光地営業時間を生成しない。
   - 掲載中であることを「予約可能」と断定せず、予約状態はユーザーが管理する。
4. **データ・画像の著作権遵守**:
   - トヨタレンタカー公式サイトの画像は利用規約上転載不可のため、一切ダウンロード・ホットリンクしない。
   - 車種画像はライセンス確認済みの Wikimedia Commons 画像をローカルキャッシュし、`data/photos.json` に出典・ライセンス・作者を記録する。
   - AI生成による架空の車写真を実車写真として表示しない。
5. **個人設定のハードコード禁止**:
   - 開発者の住所・最寄り駅・好みの車種などを初期値にハードコードしない。
6. **UI/UX & ブラウザサポート**:
   - スマートフォンファースト（375px〜430pxで横スクロール禁止、タップ領域44px以上）。
   - ネイティブ `<dialog>`（`showModal()` + `overscroll-behavior: contain`）を使用し、`closedby="any"` には Safari 向けポインターフォールバックを併用する。
   - **Browser Support**: Baseline Widely Available を基準とし、Newly Available 機能は軽量なフォールバック付きで採用する。
7. **検証ゲート**: 変更後は必ず `npm run typecheck && npm run lint && npm test && npm run build` を通し、UI変更時は Playwright (`npm run test:e2e`) で実画面を確認する。
