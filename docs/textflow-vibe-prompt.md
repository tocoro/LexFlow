# TextFlow - バイブコーディング用プロンプト

## Google AI Studioへの指示

以下のプロンプトをGoogle AI Studioにコピー＆ペーストして、TextFlowアプリを生成してください。

---

# プロンプト開始

あなたはReact + TypeScript + Tailwind CSSのエキスパートです。以下の仕様に基づいて、「TextFlow」という汎用テキスト分析Webアプリケーションを作成してください。

## アプリ概要

**TextFlow**は、様々な種類のテキストを構造的に分解・理解・再組立てするためのツールです。

対象テキスト：
- **法律・規約** - 条文の論理構造を分解
- **短歌・俳句・詩** - 韻律・季語・情景・心情を分析
- **哲学的テキスト** - スピノザの『エチカ』のような公理系の定義・命題・証明を可視化
- **SNS短文** - Twitter/Xなどの投稿の主張・意図・レトリックを分析
- **一般文章** - 論説文や説明文の構造を分解

## 技術スタック

```
- React 18+ (関数コンポーネント、Hooks)
- TypeScript
- Tailwind CSS (モダンなUI)
- Google Gemini API (@google/genai)
- lucide-react (アイコン)
- LocalStorage (データ永続化)
```

## データモデル

```typescript
// テキストタイプ
enum TextType {
  LEGAL = 'LEGAL',           // 法律・規約
  POETRY = 'POETRY',         // 短歌・俳句・詩
  PHILOSOPHY = 'PHILOSOPHY', // 哲学・論理
  SNS = 'SNS',               // 短文SNS
  GENERAL = 'GENERAL'        // 一般文章
}

// 詩のサブタイプ
enum PoetrySubtype {
  TANKA = 'TANKA',     // 短歌 (5-7-5-7-7)
  HAIKU = 'HAIKU',     // 俳句 (5-7-5)
  SENRYU = 'SENRYU',   // 川柳
  FREE = 'FREE'        // 自由詩
}

// ノードタイプ（テキストタイプ別）
enum NodeType {
  // 共通
  ROOT = 'ROOT',

  // 法律用
  RULE = 'RULE',
  CONDITION = 'CONDITION',
  EFFECT = 'EFFECT',
  EXCEPTION = 'EXCEPTION',
  DEFINITION = 'DEFINITION',

  // 詩歌用
  VERSE = 'VERSE',           // 句
  KIGO = 'KIGO',             // 季語
  KIREJI = 'KIREJI',         // 切れ字
  SCENE = 'SCENE',           // 情景
  EMOTION = 'EMOTION',       // 心情
  TECHNIQUE = 'TECHNIQUE',   // 技法

  // 哲学用
  AXIOM = 'AXIOM',           // 公理
  POSTULATE = 'POSTULATE',   // 公準
  PROPOSITION = 'PROPOSITION', // 命題
  PROOF = 'PROOF',           // 証明
  COROLLARY = 'COROLLARY',   // 系
  SCHOLIUM = 'SCHOLIUM',     // 注解

  // SNS用
  CLAIM = 'CLAIM',           // 主張
  EVIDENCE = 'EVIDENCE',     // 根拠
  INTENT = 'INTENT',         // 意図
  RHETORIC = 'RHETORIC',     // レトリック
  CONTEXT = 'CONTEXT'        // 文脈
}

// 構造ノード
interface TextNode {
  id: string;
  type: NodeType;
  content: string;
  children: TextNode[];
  metadata?: {
    // 詩歌用
    rhythm?: string;        // 音数 "5-7-5"
    season?: string;        // 季節

    // 哲学用
    references?: string[];  // 参照する公理・命題のID
    proofMethod?: string;   // 証明方法

    // SNS用
    confidence?: number;    // 確信度 0-1
    sentiment?: 'positive' | 'negative' | 'neutral';
  };
}

// アプリモード
enum AppMode {
  CHAT = 'CHAT',           // AIチャット相談
  ANALYSIS = 'ANALYSIS'    // 構造分析ラボ
}

// チャットメッセージ
interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
}

// 分析セッション
interface AnalysisSession {
  id: string;
  title: string;
  textType: TextType;
  rawText: string;
  rootNode: TextNode | null;
  recompiledText: string;
  analysisResult: string;
  createdAt: number;
  updatedAt: number;
}

// 統合プロジェクト
interface Project {
  id: string;
  title: string;
  messages: Message[];
  analyses: AnalysisSession[];
  createdAt: number;
  updatedAt: number;
}
```

## UI構造

### レイアウト

```
┌─────────────────────────────────────────────────────────────┐
│ Header: ロゴ | モード切替(Chat/Analysis) | 新規 | APIキー  │
├────────┬────────────────────────────────────────────────────┤
│        │                                                    │
│ Side   │                 Main Content                       │
│ bar    │                                                    │
│        │  [Chat Mode]  or  [Analysis Mode]                  │
│ 保存済 │                                                    │
│ プロジ │                                                    │
│ ェクト │                                                    │
│        │                                                    │
│ ────── │                                                    │
│        │                                                    │
│ 参照   │                                                    │
│ ライブ │                                                    │
│ ラリ   │                                                    │
│        │                                                    │
└────────┴────────────────────────────────────────────────────┘
```

### Analysis Mode レイアウト

```
┌─────────────────────────────────────────────────────────────┐
│ タブバー: [+ 新規] [分析1] [分析2] ...                      │
├─────────────────────────┬───────────────────────────────────┤
│                         │                                   │
│ 入力 & 構造             │ 分析 & 出力                       │
│                         │                                   │
│ ┌─────────────────────┐ │ ┌───────────────────────────────┐ │
│ │ テキストタイプ選択  │ │ │ [再構成] [分析] [可視化]     │ │
│ │ ○法律 ○詩歌 ○哲学  │ │ │                               │ │
│ │ ○SNS  ○一般        │ │ │  分析結果表示エリア           │ │
│ └─────────────────────┘ │ │                               │ │
│                         │ │                               │ │
│ ┌─────────────────────┐ │ │                               │ │
│ │ テキスト入力        │ │ │                               │ │
│ │                     │ │ │                               │ │
│ └─────────────────────┘ │ │                               │ │
│                         │ │                               │ │
│ [構造分解ボタン]        │ │                               │ │
│                         │ │                               │ │
│ ┌─────────────────────┐ │ │                               │ │
│ │ 構造ツリー表示      │ │ │                               │ │
│ │ (アウトライン/      │ │ │                               │ │
│ │  グラフ切替)        │ │ └───────────────────────────────┘ │
│ └─────────────────────┘ │                                   │
│                         │                                   │
└─────────────────────────┴───────────────────────────────────┘
```

## ノードタイプの色分け

```typescript
const nodeColors: Record<NodeType, { bg: string; border: string; text: string }> = {
  // 共通
  ROOT: { bg: 'bg-slate-100', border: 'border-slate-300', text: 'text-slate-700' },

  // 法律系 - 青系
  RULE: { bg: 'bg-blue-50', border: 'border-blue-300', text: 'text-blue-700' },
  CONDITION: { bg: 'bg-amber-50', border: 'border-amber-300', text: 'text-amber-700' },
  EFFECT: { bg: 'bg-emerald-50', border: 'border-emerald-300', text: 'text-emerald-700' },
  EXCEPTION: { bg: 'bg-rose-50', border: 'border-rose-300', text: 'text-rose-700' },
  DEFINITION: { bg: 'bg-purple-50', border: 'border-purple-300', text: 'text-purple-700' },

  // 詩歌系 - 桜・自然色
  VERSE: { bg: 'bg-pink-50', border: 'border-pink-300', text: 'text-pink-700' },
  KIGO: { bg: 'bg-green-50', border: 'border-green-300', text: 'text-green-700' },
  KIREJI: { bg: 'bg-orange-50', border: 'border-orange-300', text: 'text-orange-700' },
  SCENE: { bg: 'bg-sky-50', border: 'border-sky-300', text: 'text-sky-700' },
  EMOTION: { bg: 'bg-red-50', border: 'border-red-300', text: 'text-red-700' },
  TECHNIQUE: { bg: 'bg-violet-50', border: 'border-violet-300', text: 'text-violet-700' },

  // 哲学系 - モノトーン・知的
  AXIOM: { bg: 'bg-slate-100', border: 'border-slate-400', text: 'text-slate-800' },
  POSTULATE: { bg: 'bg-gray-100', border: 'border-gray-400', text: 'text-gray-800' },
  PROPOSITION: { bg: 'bg-indigo-50', border: 'border-indigo-300', text: 'text-indigo-700' },
  PROOF: { bg: 'bg-cyan-50', border: 'border-cyan-300', text: 'text-cyan-700' },
  COROLLARY: { bg: 'bg-teal-50', border: 'border-teal-300', text: 'text-teal-700' },
  SCHOLIUM: { bg: 'bg-stone-50', border: 'border-stone-300', text: 'text-stone-700' },

  // SNS系 - ソーシャル色
  CLAIM: { bg: 'bg-blue-50', border: 'border-blue-300', text: 'text-blue-700' },
  EVIDENCE: { bg: 'bg-green-50', border: 'border-green-300', text: 'text-green-700' },
  INTENT: { bg: 'bg-yellow-50', border: 'border-yellow-300', text: 'text-yellow-700' },
  RHETORIC: { bg: 'bg-fuchsia-50', border: 'border-fuchsia-300', text: 'text-fuchsia-700' },
  CONTEXT: { bg: 'bg-neutral-50', border: 'border-neutral-300', text: 'text-neutral-700' },
};
```

## Gemini API連携

### テキストタイプ別 構造分解プロンプト

```typescript
const getDecompositionPrompt = (textType: TextType, text: string): string => {
  const baseInstruction = `
あなたはテキスト構造分析の専門家です。
入力されたテキストを構造的に分解し、JSON形式で返してください。

出力は必ず以下の形式のJSONのみを返してください（説明文は不要）：
{
  "type": "ROOT",
  "content": "全体の要約",
  "children": [...]
}
`;

  const typeSpecificPrompts: Record<TextType, string> = {
    [TextType.LEGAL]: `
${baseInstruction}

【法律・規約テキストの分析】
以下のノードタイプを使用：
- RULE: 規則の主文
- CONDITION: 条件（「〜の場合」「〜のとき」）
- EFFECT: 効果・結果（「〜する」「〜できる」）
- EXCEPTION: 例外規定（「ただし」「この限りでない」）
- DEFINITION: 定義（「〜とは」「〜をいう」）

分析対象テキスト：
${text}
`,

    [TextType.POETRY]: `
${baseInstruction}

【詩歌（短歌・俳句）の分析】
以下のノードタイプを使用：
- VERSE: 各句（初句、二句、三句など）に分解。metadataにrhythm（音数）を含める
- KIGO: 季語。metadataにseason（季節）を含める
- KIREJI: 切れ字とその効果
- SCENE: 詠まれている情景・視覚的イメージ
- EMOTION: 込められた感情・心情
- TECHNIQUE: 使われている技法（掛詞、縁語、本歌取り、擬人法など）

短歌なら5-7-5-7-7、俳句なら5-7-5のリズムに注目してください。

分析対象テキスト：
${text}
`,

    [TextType.PHILOSOPHY]: `
${baseInstruction}

【哲学的テキスト（公理系）の分析】
以下のノードタイプを使用：
- DEFINITION: 用語の定義
- AXIOM: 公理（証明なしに認められる自明の真理）
- POSTULATE: 公準・要請
- PROPOSITION: 命題（証明される主張）。metadataにreferences（参照する定義・公理のID配列）を含める
- PROOF: 証明のステップ。metadataにproofMethodを含める
- COROLLARY: 系（命題から直接導かれる結論）
- SCHOLIUM: 注解・補足説明

各要素間の論理的依存関係を明確にしてください。

分析対象テキスト：
${text}
`,

    [TextType.SNS]: `
${baseInstruction}

【SNS短文の分析】
以下のノードタイプを使用：
- CLAIM: 主張・意見（明示的/暗黙的）
- EVIDENCE: 根拠・データ・事実
- EMOTION: 感情表現。metadataにsentiment（positive/negative/neutral）を含める
- INTENT: 推測される意図・目的。metadataにconfidence（0-1の確信度）を含める
- RHETORIC: 使われているレトリック技法（皮肉、誇張、比喩など）
- CONTEXT: 暗黙の前提・文脈

投稿の表面的な意味だけでなく、隠れた意図や前提も分析してください。

分析対象テキスト：
${text}
`,

    [TextType.GENERAL]: `
${baseInstruction}

【一般文章の分析】
文章の種類に応じて適切なノードタイプを選択：
- 論説文: CLAIM（主張）, EVIDENCE（根拠）, CONTEXT（背景）
- 説明文: DEFINITION（定義）, SCENE（説明対象）, TECHNIQUE（説明技法）
- 物語: SCENE（場面）, EMOTION（感情）, TECHNIQUE（表現技法）

分析対象テキスト：
${text}
`
  };

  return typeSpecificPrompts[textType];
};
```

### テキストタイプ別 分析機能

```typescript
enum AnalysisFeature {
  // 共通
  PARAPHRASE = 'PARAPHRASE',     // 平易な言葉で言い換え
  EXAMPLE = 'EXAMPLE',           // 具体例の生成
  RECOMPILE = 'RECOMPILE',       // 構造から再構成

  // 法律用
  RELATED = 'RELATED',           // 関連条文
  AMENDMENT = 'AMENDMENT',       // 改正シミュレーション

  // 詩歌用
  VARIATION = 'VARIATION',       // 言葉を変えたバリエーション
  MODERN = 'MODERN',             // 現代語訳
  COMPOSE = 'COMPOSE',           // 類似作品の創作

  // 哲学用
  DEPENDENCY = 'DEPENDENCY',     // 依存関係グラフ
  COUNTEREXAMPLE = 'COUNTEREXAMPLE', // 反例の検討
  MODERN_INTERPRET = 'MODERN_INTERPRET', // 現代的解釈

  // SNS用
  STEELMAN = 'STEELMAN',         // 最も好意的な解釈
  REWRITE = 'REWRITE',           // より明確な書き直し
  RESPONSE = 'RESPONSE'          // 想定される反応
}

const featuresByTextType: Record<TextType, AnalysisFeature[]> = {
  [TextType.LEGAL]: [
    AnalysisFeature.PARAPHRASE,
    AnalysisFeature.EXAMPLE,
    AnalysisFeature.RELATED,
    AnalysisFeature.AMENDMENT,
    AnalysisFeature.RECOMPILE
  ],
  [TextType.POETRY]: [
    AnalysisFeature.PARAPHRASE,
    AnalysisFeature.MODERN,
    AnalysisFeature.VARIATION,
    AnalysisFeature.COMPOSE,
    AnalysisFeature.RECOMPILE
  ],
  [TextType.PHILOSOPHY]: [
    AnalysisFeature.PARAPHRASE,
    AnalysisFeature.EXAMPLE,
    AnalysisFeature.DEPENDENCY,
    AnalysisFeature.COUNTEREXAMPLE,
    AnalysisFeature.MODERN_INTERPRET
  ],
  [TextType.SNS]: [
    AnalysisFeature.PARAPHRASE,
    AnalysisFeature.STEELMAN,
    AnalysisFeature.REWRITE,
    AnalysisFeature.RESPONSE,
    AnalysisFeature.RECOMPILE
  ],
  [TextType.GENERAL]: [
    AnalysisFeature.PARAPHRASE,
    AnalysisFeature.EXAMPLE,
    AnalysisFeature.RECOMPILE
  ]
};
```

## コンポーネント構成

```
src/
├── App.tsx                    # メインアプリ
├── types.ts                   # 型定義
├── components/
│   ├── Header.tsx             # ヘッダー（モード切替、APIキー入力）
│   ├── Sidebar.tsx            # サイドバー（プロジェクト一覧、参照ライブラリ）
│   ├── ChatPanel.tsx          # チャットモード画面
│   ├── AnalysisLab.tsx        # 分析モード画面
│   ├── TextTypeSelector.tsx   # テキストタイプ選択UI
│   ├── NodeItem.tsx           # ツリーノード表示（再帰）
│   ├── GraphView.tsx          # グラフビュー（特に哲学用依存関係）
│   ├── AnalysisPanel.tsx      # 分析結果表示パネル
│   └── Button.tsx             # 共通ボタン
├── services/
│   ├── geminiService.ts       # Gemini API連携
│   └── storageService.ts      # LocalStorage管理
└── index.tsx                  # エントリーポイント
```

## UI詳細デザイン

### テキストタイプ選択UI

```tsx
// 横並びのラジオボタン風セレクター
<div className="flex gap-2 p-2 bg-slate-100 rounded-xl">
  {Object.values(TextType).map(type => (
    <button
      key={type}
      onClick={() => setTextType(type)}
      className={`
        px-4 py-2 rounded-lg text-sm font-medium transition-all
        ${selectedType === type
          ? 'bg-white shadow-sm text-indigo-600'
          : 'text-slate-600 hover:bg-white/50'}
      `}
    >
      {typeLabels[type]}
    </button>
  ))}
</div>

const typeLabels: Record<TextType, string> = {
  LEGAL: '法律・規約',
  POETRY: '短歌・俳句',
  PHILOSOPHY: '哲学・論理',
  SNS: 'SNS短文',
  GENERAL: '一般文章'
};

const typeIcons: Record<TextType, LucideIcon> = {
  LEGAL: Scale,
  POETRY: Feather,
  PHILOSOPHY: Brain,
  SNS: MessageCircle,
  GENERAL: FileText
};
```

### 分析結果の表示例（詩歌）

```tsx
// 短歌分析結果の特殊表示
const PoetryAnalysisDisplay = ({ node }: { node: TextNode }) => (
  <div className="space-y-4">
    {/* 縦書き風表示 */}
    <div className="flex justify-center">
      <div className="writing-vertical-rl text-2xl font-serif p-8 bg-gradient-to-b from-pink-50 to-white rounded-xl border border-pink-200">
        {node.content}
      </div>
    </div>

    {/* 句の分解 */}
    <div className="grid grid-cols-5 gap-2">
      {node.children
        .filter(c => c.type === 'VERSE')
        .map((verse, i) => (
          <div key={i} className="text-center p-3 bg-pink-50 rounded-lg">
            <div className="text-xs text-pink-400 mb-1">{verse.metadata?.rhythm}</div>
            <div className="font-medium">{verse.content}</div>
          </div>
        ))}
    </div>

    {/* 季語・切れ字 */}
    <div className="flex gap-4">
      {node.children.find(c => c.type === 'KIGO') && (
        <div className="flex-1 p-4 bg-green-50 rounded-xl">
          <div className="text-xs text-green-600 font-bold mb-2">季語</div>
          <div className="font-medium">{node.children.find(c => c.type === 'KIGO')?.content}</div>
          <div className="text-sm text-green-600 mt-1">
            {node.children.find(c => c.type === 'KIGO')?.metadata?.season}
          </div>
        </div>
      )}
    </div>
  </div>
);
```

### 哲学用 依存関係グラフ

```tsx
// スピノザ風の公理→命題の依存関係を可視化
const PhilosophyDependencyGraph = ({ nodes }: { nodes: TextNode[] }) => {
  // 定義・公理を上段、命題を下段に配置
  const definitions = nodes.filter(n => n.type === 'DEFINITION' || n.type === 'AXIOM');
  const propositions = nodes.filter(n => n.type === 'PROPOSITION');

  return (
    <div className="relative p-8">
      {/* 定義・公理層 */}
      <div className="flex justify-center gap-4 mb-16">
        {definitions.map(def => (
          <div key={def.id} className="p-4 bg-slate-100 rounded-lg border-2 border-slate-300 max-w-xs">
            <div className="text-xs font-bold text-slate-500 mb-1">
              {def.type === 'DEFINITION' ? '定義' : '公理'} {def.id}
            </div>
            <div className="text-sm">{def.content}</div>
          </div>
        ))}
      </div>

      {/* 命題層（依存関係の矢印付き） */}
      <div className="flex justify-center gap-4">
        {propositions.map(prop => (
          <div key={prop.id} className="p-4 bg-indigo-50 rounded-lg border-2 border-indigo-300 max-w-xs">
            <div className="text-xs font-bold text-indigo-500 mb-1">
              命題 {prop.id}
            </div>
            <div className="text-sm mb-2">{prop.content}</div>
            {prop.metadata?.references && (
              <div className="text-xs text-indigo-400">
                依存: {prop.metadata.references.join(', ')}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* SVGで矢印を描画 */}
      <svg className="absolute inset-0 pointer-events-none">
        {/* 依存関係の線を描画 */}
      </svg>
    </div>
  );
};
```

## 特殊機能

### 1. テキストタイプ自動判定

```typescript
const detectTextType = async (text: string): Promise<TextType> => {
  const prompt = `
以下のテキストの種類を判定してください。
選択肢: LEGAL, POETRY, PHILOSOPHY, SNS, GENERAL

判定基準:
- LEGAL: 法律条文、規約、契約書（「第○条」「〜するものとする」などの表現）
- POETRY: 短歌、俳句、詩（5-7-5-7-7や5-7-5のリズム、季語、文語体）
- PHILOSOPHY: 哲学的論考、公理系（「定義」「公理」「命題」「証明」などの構造）
- SNS: Twitter/X風の短文（140字以内、口語、ハッシュタグ）
- GENERAL: 上記以外の一般的な文章

テキスト：
${text}

回答は種類名のみを返してください（例: POETRY）
`;

  const result = await gemini.generateContent(prompt);
  return result.trim() as TextType;
};
```

### 2. クロスタイプ変換

```typescript
// 例：哲学的命題をSNS風に要約
const convertBetweenTypes = async (
  text: string,
  fromType: TextType,
  toType: TextType
): Promise<string> => {
  const prompt = `
以下の${typeLabels[fromType]}のテキストを、${typeLabels[toType]}のスタイルに変換してください。

元のテキスト：
${text}

変換ルール：
${getConversionRules(fromType, toType)}
`;

  return await gemini.generateContent(prompt);
};
```

## デザインテーマ

```css
/* グローバルスタイル */
:root {
  /* プライマリカラー: インディゴ系 */
  --color-primary: #4f46e5;
  --color-primary-light: #818cf8;

  /* 背景 */
  --color-bg: #f8fafc;
  --color-surface: #ffffff;

  /* テキストタイプ別アクセントカラー */
  --color-legal: #3b82f6;     /* 青: 論理・秩序 */
  --color-poetry: #ec4899;    /* ピンク: 情緒・美 */
  --color-philosophy: #6366f1; /* インディゴ: 思索・知性 */
  --color-sns: #22c55e;       /* 緑: ソーシャル */
  --color-general: #64748b;   /* スレート: 汎用 */
}

/* 縦書きサポート */
.writing-vertical-rl {
  writing-mode: vertical-rl;
  text-orientation: upright;
}
```

## 実装の優先順位

1. **Phase 1: 基本構造**
   - App.tsx, types.ts, 基本レイアウト
   - テキストタイプ選択UI
   - Gemini API連携の基盤

2. **Phase 2: 構造分解**
   - テキストタイプ別の分解プロンプト
   - ツリー表示コンポーネント
   - ノード編集機能

3. **Phase 3: 分析機能**
   - タイプ別分析機能の実装
   - 再構成機能
   - 可視化（特に哲学用グラフ）

4. **Phase 4: 保存・履歴**
   - LocalStorage永続化
   - プロジェクト管理
   - 参照ライブラリ

---

上記の仕様に基づいて、TextFlowアプリケーションの完全なコードを生成してください。
まずはApp.tsx, types.ts, geminiService.tsから始めて、段階的にすべてのコンポーネントを実装してください。

# プロンプト終了

---

## 使い方

1. Google AI Studio (https://aistudio.google.com/) を開く
2. 新しいプロンプトを作成
3. 上記の「# プロンプト開始」から「# プロンプト終了」までをコピー＆ペースト
4. 「Generate」を実行
5. 生成されたコードを確認・調整

## 追加のバイブコーディングプロンプト

生成後、以下のような追加指示で機能を拡張できます：

### 短歌分析の強化
```
短歌分析機能を強化してください：
- 掛詞の検出と解説
- 本歌取りの元歌候補の提示
- 類似の名歌の紹介
- 縦書き表示の美しいレイアウト
```

### スピノザ『エチカ』専用モード
```
スピノザの『エチカ』分析に特化したモードを追加してください：
- 第1部〜第5部の構造を認識
- 定義→公理→命題→証明→系→注解の階層表示
- 命題間の依存関係をインタラクティブなグラフで可視化
- 各命題にマウスオーバーで参照元をハイライト
```

### SNS投稿の批判的分析
```
SNS投稿の批判的分析機能を追加してください：
- ファクトチェック用の検索クエリ生成
- 論理的誤謬の検出（わら人形論法、滑り坂論法など）
- 感情操作テクニックの指摘
- より建設的な表現への書き直し提案
```
