# Instagram ストーリーローンチ クリエイター

対象アカウントの分析と生成設定をもとに、**AI（Claude）との対話**でストーリー構成・文案を固め、約200枚規模の Instagram ストーリーローンチを一括生成・管理・編集できる Web アプリケーションです。

## 主要機能

### 1. 対象アカウント分析
- 分析したい**他者**アカウントの **Instagram ユーザー名** を入力（公開のプロアカウント）
- サーバーの `.env` に、Business Discovery の「送信元」となる **あなたの** `INSTAGRAM_BUSINESS_ACCOUNT_ID` と `INSTAGRAM_ACCESS_TOKEN` を設定
- **Instagram Graph API の [Business Discovery](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery)**（公式）でプロフィールとメディアを取得し、**Gemini** で分析
- 分析結果は **構成の相談（Claude）** の参考コンテキストとして利用されます

### 2. ストーリー生成設定 → 構成の相談（Claude）
- 開始日、1日あたりの投稿枚数、総日数、商品情報、トーンなどを **ストーリー生成** タブで指定
- 「ストーリーを一括生成」で **構成の相談** タブへ移動し、**サーバー経由の Anthropic API** で多ターン対話
- 任意でリポジトリ同梱の `story-launch-advice.md`（ローンチ知見）をシステムコンテキストに注入
- 対話後「構成を確定して生成」で JSON プランを確定し、スライドの見出し・本文に反映（未指定スロットはテンプレート）

### 3. テンプレート＋フェーズによる一括生成
- 7つのフェーズ（プレローンチ → 認知拡大 → エンゲージメント → 期待醸成 → ローンチ → 緊急性訴求 → クロージング）に基づくスライド種別・下地文案
- 旧バージョンで IndexedDB に保存した参考画像を参照するスライドがプロジェクトに残っている場合、読み込み時のみ復元されます（新規の参考画像 UI はありません）

### 4. 日別整理表示
- 「1日目、2日目...」という単位で整理された管理画面
- フェーズフィルター、検索機能、グリッド/リスト表示切替

### 5. 編集機能（3段階）
- **AI編集**: Gemini API との対話で文言修正
- **手動編集**: 文言修正、スタイル変更、色変更等を UI 上で直接編集
- **外部ツール連携**: CapCut/Canva 向けデータエクスポート

### 6. エクスポート
- **JSON形式**: プロジェクトデータの完全エクスポート
- **ZIP形式**: 日別フォルダに整理されたデータ
- **CapCut連携**: CapCut 用インポートデータ（最優先）
- **Canva連携**: Canva 用 CSV データ（優先）
- **画像一括出力**: 全スライドを 1080×1920 の画像として出力

## 技術スタック

- **フロントエンド**: Next.js 16 + React 19 + TypeScript
- **スタイリング**: Tailwind CSS 4
- **AI連携**: Google Gemini API（アカウント分析・編集）、**Anthropic API（構成の相談・サーバーのみ）**
- **エクスポート**: JSZip, FileSaver.js, Canvas API
- **データ永続化**: localStorage（メタデータ）+ IndexedDB（既存プロジェクトの参考画像バイナリが残る場合のみ）

## セットアップ

```bash
# 依存パッケージのインストール
npm install

# 開発サーバーの起動
npm run dev
```

ブラウザで http://localhost:3000 を開いてください。

## API キーの設定

### Gemini（設定タブまたは環境変数）

AI 編集・アカウント分析の画像解釈に使用します。

1. [Google AI Studio](https://aistudio.google.com/apikey) で API キーを取得
2. `.env.local` に `GEMINI_API_KEY`（Gemini / Imagen）と `ANTHROPIC_API_KEY`（構成の相談）を記載

### Anthropic（構成の相談・サーバー専用）

**構成の相談** タブは Next.js の Route Handler から Claude を呼び出します。キーはクライアントに出しません。

`.env.local` に以下を設定し、`npm run dev` を再起動してください。

| 変数 | 説明 |
|------|------|
| `ANTHROPIC_API_KEY` | [Anthropic Console](https://console.anthropic.com/) の API キー |
| `ANTHROPIC_MODEL` | 任意。省略時は `claude-haiku-4-5`（構成の相談） |

## Instagram Graph API の設定（Business Discovery・.env）

[Business Discovery](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/business_discovery) は `graph.facebook.com` に対し、**あなたの Instagram プロアカウント ID** をパスに含めて呼び出します。トークンには通常 **Facebook ユーザーアクセストークン**（Business Discovery に必要な権限付き）が使われます。アプリ内の OAuth は使わず、**トークンと ID を自分で取得して `.env` に書く**想定です。

`.env.local` の例（`.env.example` 参照）:

| 変数 | 説明 |
|------|------|
| `INSTAGRAM_ACCESS_TOKEN` | Business Discovery が実行できるアクセストークン（長期トークン推奨） |
| `INSTAGRAM_BUSINESS_ACCOUNT_ID` | 送信元となる**あなたの** Instagram プロアカウントの **IG ユーザー ID**（数値文字列） |
| `INSTAGRAM_GRAPH_API_VERSION` | 任意。省略時は `v21.0` |

## 推奨フロー

1. ダッシュボードでプロジェクト作成
2. **アカウント分析**（任意・推奨）でローンチ対象アカウントを分析
3. **ストーリー生成**で日数・商品・トーンを入力し「ストーリーを一括生成」
4. **構成の相談**で AI と対話し、「構成を確定して生成」
5. **日別管理**・**編集**・**エクスポート**

## プロジェクト構成

```
src/
├── app/
│   ├── api/
│   │   ├── instagram/     # Business Discovery プロキシ
│   │   └── story-plan/    # Claude 対話・プラン確定
│   ├── page.tsx
│   └── ...
├── components/tabs/
│   ├── PlanDialogueTab.tsx # 構成の相談
│   ├── GenerateTab.tsx
│   └── ...
├── lib/
│   ├── storyLaunchAdvice.ts  # story-launch-advice.md 読込（サーバー）
│   └── ai.ts
story-launch-advice.md      # ローンチ知見（対話時に任意注入）
└── types/
```
