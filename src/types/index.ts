export interface ReferenceData {
  id: string;
  name: string;
  type: "story" | "lecture" | "monetization" | "other";
  content: string;
  uploadedAt: string;
  analysis?: ReferenceAnalysis;
}

export interface ReferenceAnalysis {
  flowPattern: string;
  phrases: string[];
  designPatterns: string[];
  ctaPatterns: string[];
  summary: string;
}

export interface AccountProfile {
  id: string;
  username: string;
  description: string;
  colorPalette: string[];
  atmosphere: string;
  textDensity: "light" | "medium" | "heavy";
  worldView: string;
  samplePosts: string[];
  analyzedAt: string;
}

export interface StorySlide {
  id: string;
  dayIndex: number;
  slideIndex: number;
  type: "text" | "image" | "cta" | "countdown" | "poll" | "question";
  content: StoryContent;
  style: StoryStyle;
  createdAt: string;
  updatedAt: string;
}

/** ストーリー枠（1080×1920 想定）に対する正規化座標 0〜1 */
export interface TextBlockRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 編集タブで挿入した画像レイヤー（assetId で IndexedDB と対応） */
export interface SlideEditorImageLayer {
  id: string;
  assetId: string;
  rect: TextBlockRect;
  /** 実行中のみ。localStorage 保存時は除去する */
  displayUrl?: string;
  /** 0〜1、既定 1 */
  opacity?: number;
  /** 時計回りの角度 */
  rotationDeg?: number;
  /** 画像調整（%）既定 100 */
  brightness?: number;
  contrast?: number;
  saturation?: number;
}

/** 編集キャンバス上のテキストボックス（1080×1920 想定の fontSizePx） */
export interface EditorTextLayer {
  id: string;
  rect: TextBlockRect;
  text: string;
  fontFamily: string;
  fontSizePx: number;
  fontWeight: number;
  textAlign: "left" | "center" | "right";
  color: string;
  lineHeight: number;
  letterSpacing: number;
  /** CSS text-shadow */
  textShadow?: string;
  /** テキスト背面のハイライト色 */
  textHighlight?: string;
}

/** 図形レイヤー */
export interface EditorShapeLayer {
  id: string;
  rect: TextBlockRect;
  shapeType: "rect" | "ellipse" | "line";
  fill: string;
  stroke: string;
  strokeWidth: number;
  /** 角丸（px、rect のみ） */
  borderRadius: number;
}

/** レイヤー順: 先頭が最背面、末尾が最前面。各レイヤーの id（移行データでは "text" の場合あり） */
export type SlideEditorLayerId = string;

export interface StoryContent {
  headline?: string;
  bodyText?: string;
  ctaText?: string;
  ctaUrl?: string;
  imageUrl?: string;
  backgroundImageUrl?: string;
  /** IndexedDB に保存した参考ストーリーズ画像のキー（再読込後に URL を復元する） */
  referenceImageAssetId?: string;
  /** 編集タブでアップロードしたスライド背景（IndexedDB。reference より優先して表示） */
  userBackgroundAssetId?: string;
  /** 生成時に対応した参考ファイル名（例: 20260301-1.jpg） */
  sourceStoryFileName?: string;
  pollOptions?: string[];
  questionText?: string;
  /** テキストスライド編集: 挿入画像レイヤー */
  editorImageLayers?: SlideEditorImageLayer[];
  /** 複数テキストボックス */
  editorTextLayers?: EditorTextLayer[];
  /** 図形レイヤー */
  editorShapeLayers?: EditorShapeLayer[];
  /** 背面→前面の並び（画像・図形・テキストの各 id） */
  editorLayerOrder?: SlideEditorLayerId[];
}

/** Instagram ストーリーズ参考画像（ファイル名で日付・順番を表す） */
export interface ReferenceStoryImageMeta {
  id: string;
  fileName: string;
  /** YYYYMMDD */
  storyDateKey: string;
  /** その日の投稿順（1始まり。ファイル名の - の後） */
  orderInDay: number;
  uploadedAt: string;
  /** Gemini 等で画像を読んだ要約（任意） */
  visionSummary?: string;
  /** 画像から抽出した代表色（HEX） */
  dominantColors?: string[];
}

/** ストーリー背面の線形グラデ（単色よりリッチな背景。localStorage には小さな JSON のみ） */
export interface StoryBackgroundGradient {
  kind: "linear";
  angleDeg: number;
  stops: { color: string; position: number }[];
}

export interface StoryStyle {
  backgroundColor: string;
  textColor: string;
  fontFamily: string;
  fontSize: "small" | "medium" | "large";
  textAlign: "left" | "center" | "right";
  overlay?: string;
  borderRadius?: number;
  /** アカウント分析ベースのグラデ背景（backgroundImageUrl が無いとき） */
  backgroundGradient?: StoryBackgroundGradient;
  /** text スライド: 見出し＋本文ブロックの配置（未設定時は従来の中央レイアウト） */
  textBlockRect?: TextBlockRect;
}

/** 編集タブの背景画像ライブラリ（IndexedDB の blob と assetId で対応） */
export interface BackgroundLibraryEntry {
  id: string;
  assetId: string;
  createdAt: string;
}

export interface LaunchProject {
  id: string;
  name: string;
  description: string;
  accountProfile?: AccountProfile;
  referenceDataIds: string[];
  /** ローカルアップロードした背景素材（各スライドに繰り返し割り当て可能） */
  backgroundImageLibrary?: BackgroundLibraryEntry[];
  startDate: string;
  /** 1日あたりのスライド枚数の上限 */
  maxSlidesPerDay: number;
  /** 期間全体の目標となる1日平均（ソフト） */
  targetAvgSlidesPerDay: number;
  /** 期間の合計枚数の上限 */
  totalSlidesMax: number;
  totalDays: number;
  slides: StorySlide[];
  status: "draft" | "generating" | "generated" | "editing" | "finalized";
  createdAt: string;
  updatedAt: string;
}

export interface DayGroup {
  dayIndex: number;
  date: string;
  label: string;
  phase: LaunchPhase;
  slides: StorySlide[];
}

export type LaunchPhase =
  | "pre_launch"
  | "awareness"
  | "engagement"
  | "anticipation"
  | "launch"
  | "urgency"
  | "close";

/** 起動フェーズ一覧（画像プール生成などのイテレーション用） */
export const ALL_LAUNCH_PHASES: LaunchPhase[] = [
  "pre_launch",
  "awareness",
  "engagement",
  "anticipation",
  "launch",
  "urgency",
  "close",
];

export const PHASE_LABELS: Record<LaunchPhase, string> = {
  pre_launch: "プレローンチ",
  awareness: "認知拡大",
  engagement: "エンゲージメント",
  anticipation: "期待醸成",
  launch: "ローンチ",
  urgency: "緊急性訴求",
  close: "クロージング",
};

export const PHASE_COLORS: Record<LaunchPhase, string> = {
  pre_launch: "#6366f1",
  awareness: "#8b5cf6",
  engagement: "#ec4899",
  anticipation: "#f59e0b",
  launch: "#ef4444",
  urgency: "#dc2626",
  close: "#059669",
};

/** 生成時に渡す、参考ストーリーズ画像（ブラウザ内で解決済みの object URL） */
export interface ReferenceImageGenerationInput {
  assetId: string;
  fileName: string;
  storyDateKey: string;
  orderInDay: number;
  objectUrl: string;
  dominantColors?: string[];
  visionSummary?: string;
}

export interface GenerationConfig {
  startDate: string;
  maxSlidesPerDay: number;
  targetAvgSlidesPerDay: number;
  totalSlidesMax: number;
  totalDays: number;
  insertImages?: { dayIndex: number; slideIndex: number; imageUrl: string }[];
  tone: string;
  style: string;
  targetAudience: string;
  productName: string;
  productDescription: string;
  launchDate: string;
  /**
   * プラン確定時に Gemini API（Imagen）でテーマ別の背景を少数枚生成しループ割当する。
   * アカウント分析と API キーが必要。
   */
  useGeminiStoryBackgrounds?: boolean;
}

/** Claude 確定プラン: 指定スロットの見出し・本文をテンプレ上書き */
export interface StoryPlanEntry {
  dayIndex: number;
  slideIndex: number;
  headline?: string;
  bodyText?: string;
}

export interface StoryPlan {
  entries: StoryPlanEntry[];
  /** 確定プラン時: 長さ totalDays、各日 1〜maxSlidesPerDay */
  slidesPerDayByDay?: number[];
}

export type StoryPlanChatRole = "user" | "assistant";

export interface StoryPlanChatMessage {
  role: StoryPlanChatRole;
  content: string;
}

export interface AIEditRequest {
  slideId: string;
  instruction: string;
}

export interface ExportConfig {
  format: "images" | "zip" | "json" | "capcut" | "canva";
  includeMetadata: boolean;
  resolution: { width: number; height: number };
}
