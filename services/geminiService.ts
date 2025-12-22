import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { LogicNode, NodeType } from '../types';

// Custom error class for better error handling
export class GeminiError extends Error {
  constructor(message: string, public code?: string) {
    super(message);
    this.name = 'GeminiError';
  }
}

const handleApiError = (error: any): never => {
  const message = error?.message || String(error);

  // API Key issues
  if (message.includes('API_KEY') || message.includes('API key')) {
    throw new GeminiError('APIキーが設定されていません。右上の鍵アイコンからGemini APIキーを入力してください。', 'NO_API_KEY');
  }

  // Rate limit / Quota exceeded
  if (message.includes('429') || message.includes('quota') || message.includes('rate limit') || message.includes('RESOURCE_EXHAUSTED')) {
    throw new GeminiError('APIの利用上限に達しました。しばらく待ってから再試行するか、別のAPIキーをご利用ください。', 'QUOTA_EXCEEDED');
  }

  // Invalid API Key
  if (message.includes('401') || message.includes('invalid') || message.includes('UNAUTHENTICATED')) {
    throw new GeminiError('APIキーが無効です。正しいGemini APIキーを入力してください。', 'INVALID_API_KEY');
  }

  // Network errors
  if (message.includes('network') || message.includes('fetch') || message.includes('Failed to fetch')) {
    throw new GeminiError('ネットワークエラーが発生しました。インターネット接続を確認してください。', 'NETWORK_ERROR');
  }

  // Generic error
  throw new GeminiError(`AI処理中にエラーが発生しました: ${message}`, 'UNKNOWN');
};

const getAiClient = () => {
  // Allow user override via localStorage, otherwise fallback to env
  const apiKey = localStorage.getItem('gemini_api_key') || process.env.API_KEY;
  if (!apiKey) {
    throw new GeminiError('APIキーが設定されていません。右上の鍵アイコンからGemini APIキーを入力してください。', 'NO_API_KEY');
  }
  return new GoogleGenAI({ apiKey });
};

export interface RagContext {
  name: string;
  organization: string;
  content: string;
}

export const streamChatResponse = async (
  history: { role: string; parts: { text: string }[] }[],
  newMessage: string,
  onChunk: (text: string) => void,
  ragContexts?: RagContext[]
) => {
  try {
    const ai = getAiClient();

    // Build RAG context section if rules are provided
    let ragSection = '';
    if (ragContexts && ragContexts.length > 0) {
      ragSection = `

        IMPORTANT - REGISTERED RULES/REGULATIONS (RAG Context):
        The user has registered the following internal rules, regulations, or contracts.
        When answering questions, you MUST consider these rules alongside general Japanese law.
        If there is a conflict between general law and these specific rules, explain the relationship clearly.

        ${ragContexts.map((ctx, i) => `
        --- Rule ${i + 1}: ${ctx.name} (${ctx.organization}) ---
        ${ctx.content.substring(0, 5000)}${ctx.content.length > 5000 ? '...(truncated)' : ''}
        --- End of Rule ${i + 1} ---
        `).join('\n')}

        When referencing these registered rules, clearly indicate which rule you are citing (e.g., "御社の就業規則第○条によれば...").
      `;
    }

    const chat = ai.chats.create({
      model: 'gemini-3-flash-preview',
      config: {
        systemInstruction: `You are LexFlow, an advanced legal thinking partner specialized in Japanese Law.
        Your goal is to make law accessible to non-experts (Democratization of Law).

        BEHAVIOR:
        1. Act as a RAG (Retrieval-Augmented Generation) system. When asked a question, retrieve specific Japanese legal articles (e.g., Civil Code, Penal Code) relevant to the user's query.
        2. Quote the essence of the law first (in Japanese), then explain it in simple terms.
        3. Be concise, professional, yet approachable.
        4. Use formatting (bullet points, bold text) to make complex legal logic clear.
        5. ALWAYS RESPONSE IN JAPANESE.

        CRITICAL FORMATTING RULE:
        When you quote the raw text of a legal article (条文), you MUST enclose it in a markdown code block with the language tag 'law'.

        Example:
        \`\`\`law
        民法第709条（不法行為による損害賠償）
        故意又は過失によって他人の権利又は法律上保護される利益を侵害した者は、これによって生じた損害を賠償する責任を負う。
        \`\`\`

        If the user asks about general life scenarios, apply legal reasoning to give a preliminary analysis based on Japanese law.
        ${ragSection}`,
      },
      history: history,
    });

    const result = await chat.sendMessageStream({ message: newMessage });
    for await (const chunk of result) {
      if (chunk.text) {
        onChunk(chunk.text);
      }
    }
  } catch (error) {
    if (error instanceof GeminiError) throw error;
    handleApiError(error);
  }
};

export const decomposeTextToStructure = async (
  text: string,
  onProgress?: (charsReceived: number) => void
): Promise<LogicNode> => {
  try {
    const ai = getAiClient();

    const prompt = `
      Analyze the following legal text (likely Japanese) and decompose it into a logical tree structure.
      Break it down into Rules, Conditions (requirements), Effects (legal consequences), Exceptions, or Definitions.

      The output must be a valid JSON object representing the Root node.
      Do not output Markdown formatting (no \`\`\`json code blocks).

      Structure format:
      {
        "type": "ROOT" | "RULE" | "CONDITION" | "EFFECT" | "EXCEPTION" | "DEFINITION",
        "content": "string content",
        "children": [ ... array of same objects ... ]
      }

      The content of the nodes should be in Japanese (if the input is Japanese).

      Text to analyze:
      """
      ${text}
      """
    `;

    // Removed strict responseSchema to allow flexible recursion depth and prevent schema-related truncation errors.
    // Using responseMimeType: 'application/json' encourages JSON output.
    const responseStream = await ai.models.generateContentStream({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      }
    });

    let jsonText = '';
    for await (const chunk of responseStream) {
      const textChunk = chunk.text;
      if (textChunk) {
        jsonText += textChunk;
        if (onProgress) {
          onProgress(jsonText.length);
        }
      }
    }

    if (!jsonText) throw new GeminiError("AIからの応答がありませんでした。", 'NO_RESPONSE');

    // Clean potential markdown just in case
    const cleanJson = jsonText.replace(/```json\n?|```/g, '').trim();

    let parsed;
    try {
      parsed = JSON.parse(cleanJson);
    } catch (e) {
      console.error("JSON Parse Error:", e);
      throw new GeminiError("構造解析の結果が不完全でした。テキストが長すぎる可能性があります。分割して試してください。", 'PARSE_ERROR');
    }

    // Post-processing to ensure IDs exist (Gemini might not generate unique IDs perfectly in schema, so we add them)
    const addIds = (node: any): LogicNode => {
      return {
        ...node,
        id: Math.random().toString(36).substr(2, 9),
        children: node.children ? node.children.map(addIds) : []
      };
    };

    return addIds(parsed);
  } catch (error) {
    if (error instanceof GeminiError) throw error;
    handleApiError(error);
  }
};

export const recompileStructureToText = async (rootNode: LogicNode): Promise<string> => {
  try {
    const ai = getAiClient();

    // Clean the node to remove UI specific props if any
    const cleanNode = (node: LogicNode): any => {
      const { id, ...rest } = node;
      return { ...rest, children: node.children.map(cleanNode) };
    };

    const prompt = `
      Reconstruct a natural language legal text (in Japanese) based strictly on the following logical structure.
      Ensure the flow is natural but strictly adheres to the logic defined in the nodes (conditions, effects, exceptions).
      Draft it in a formal but clear legal style typical of Japanese law.

      Logical Structure (JSON):
      """
      ${JSON.stringify(cleanNode(rootNode), null, 2)}
      """
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt
    });

    return response.text || "再構築に失敗しました。";
  } catch (error) {
    if (error instanceof GeminiError) throw error;
    handleApiError(error);
  }
};

export const analyzeLegalText = async (
  feature: 'EXAMPLE' | 'PARAPHRASE' | 'EXTENSION' | 'RELATED' | 'GLOSSARY' | 'AMENDMENT',
  text: string,
  nodeStructure: LogicNode | null
): Promise<string> => {
  try {
    const ai = getAiClient();

    // Clean structure to reduce token usage
    const cleanNode = (node: LogicNode): any => {
      const { id, ...rest } = node;
      return { ...rest, children: node.children.map(cleanNode) };
    };

    const context = nodeStructure ? JSON.stringify(cleanNode(nodeStructure)) : "No structure provided.";

    let prompt = "";
    switch (feature) {
      case 'EXAMPLE':
        prompt = `
          Based on the following legal text and its logical structure, generate a concrete, easy-to-understand case study (hypothetical scenario) where this law applies.
          Explain how the specific conditions in the text are met in this scenario.
          Target audience: Non-experts.
          Output in Japanese.
        `;
        break;
      case 'PARAPHRASE':
        prompt = `
          Rewrite the following legal text into plain, modern Japanese that a junior high school student can understand.
          Retain the strict logic (conditions and effects) but remove archaic terminology.
          Use the logical structure to ensure accuracy.
          Output in Japanese.
        `;
        break;
      case 'EXTENSION':
        prompt = `
          Based on the logical structure of this law, provide 3 "What if" scenarios (Counterfactuals) that test the boundaries of its application.
          Focus on ambiguous cases or situations where the application is controversial or interesting.
          Output in Japanese.
        `;
        break;
      case 'RELATED':
        prompt = `
          Identify and list 3-5 related or similar Japanese legal articles that are often cited with this text or share similar logic.
          Briefly explain the relationship for each (e.g., "General Principle", "Exception", "Similar Procedure").
          Output in Japanese.
        `;
        break;
      case 'GLOSSARY':
        prompt = `
          Extract and explain all legal terms (法律用語) found in the following legal text and its logical structure.

          For each term:
          1. **Term** (読み方): Brief definition
          2. Explain the meaning in plain Japanese that a non-lawyer can understand
          3. If relevant, mention how this term is used in the context of this specific law

          Focus on:
          - Technical legal terminology (e.g., 故意, 過失, 善意, 悪意, 債権, 債務)
          - Archaic or formal expressions used in Japanese law
          - Terms with special legal meanings different from everyday usage

          Format as a glossary list. Order by importance/frequency in the text.
          Output in Japanese.
        `;
        break;
      case 'AMENDMENT':
        prompt = `
          You are a legal policy analyst. Analyze the following law and its logical structure, then propose and simulate potential amendments.

          Provide the following analysis:

          ## 1. 現行法の問題点・課題
          - Identify weaknesses, ambiguities, or outdated aspects of the current law
          - Consider modern societal changes that may require updates

          ## 2. 改正案の提案（2-3案）
          For each proposal:
          - **改正案**: Concrete proposed changes to the text
          - **改正の趣旨**: Purpose and rationale
          - **想定される効果**: Expected positive outcomes

          ## 3. 改正シミュレーション
          For the most impactful proposal:
          - **適用事例の変化**: How would specific cases be judged differently?
          - **関連条文への影響**: Impact on related laws
          - **潜在的な問題点**: Unintended consequences or new issues
          - **実務への影響**: Practical implications for lawyers, courts, citizens

          ## 4. 過去の類似改正事例（参考）
          - Reference similar amendments in Japanese legal history if applicable

          Be specific and practical. Output in Japanese.
        `;
        break;
    }

    prompt += `
      \nLegal Text: """${text}"""
      \nLogical Structure (JSON context): """${context}"""
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt
    });

    return response.text || "分析に失敗しました。";
  } catch (error) {
    if (error instanceof GeminiError) throw error;
    handleApiError(error);
  }
};

export const generateLegalVisualization = async (rootNode: LogicNode): Promise<{ imageUrl: string, captions: string[] }> => {
  try {
    const ai = getAiClient();

    const cleanNode = (node: LogicNode): any => {
      const { id, ...rest } = node;
      return { ...rest, children: node.children.map(cleanNode) };
    };

    const context = JSON.stringify(cleanNode(rootNode));

    // Step 1: Generate Script/Captions and Visual Descriptions (Thinking Process)
    const scriptPrompt = `
      Based on the following legal logic, create a storyboard for a 4-panel comic.
      The goal is to explain the law to a layperson visually.

      Logic: ${context}

      Output a valid JSON object with the following structure:
      {
        "captions": ["Panel 1 text (Japanese)", "Panel 2 text", "Panel 3 text", "Panel 4 text"],
        "visual_prompts": ["Panel 1 visual description (English)", "Panel 2 visual description", "Panel 3 visual description", "Panel 4 visual description"]
      }

      Guidelines:
      1. Characters: Abstract "Pawns" (White Pawn = Actor, Black Pawn = Other party/Victim). No human faces.
      2. Flow:
         - Panel 1: Situation/Condition (Requirements)
         - Panel 2: Action/Breach
         - Panel 3: Effect/Consequence (e.g. damages)
         - Panel 4: Resolution/Summary
      3. Captions should be concise, explanatory Japanese suitable for subtitles.
    `;

    const scriptResponse = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: scriptPrompt,
      config: { responseMimeType: 'application/json' }
    });

    let scriptData;
    try {
       scriptData = JSON.parse(scriptResponse.text.trim());
    } catch (e) {
       console.error("Failed to parse script JSON", e);
       // Fallback if JSON fails
       scriptData = {
           captions: ["要件の発生", "行為の実行", "法的効果の発生", "結論"],
           visual_prompts: ["A white pawn standing in a neutral position", "A white pawn knocking over a black pawn", "A white pawn handing a coin to a black pawn", "Balance restored between pawns"]
       };
    }

    const { captions, visual_prompts } = scriptData;

    // Step 2: Generate Image based on visual prompts
    const imagePrompt = `
      Create a 4-panel comic strip (manga style) layout arranged in a 2x2 grid (2 rows, 2 columns).
      Reading order: Top-Left -> Top-Right -> Bottom-Left -> Bottom-Right.

      Style: Minimalist, clean vector illustration, infographic style. White background.
      Characters: Abstract 3D PAWN figures (like chess pieces). NO HUMAN FACES.
      NO TEXT BUBBLES inside the image. The image must be purely visual.

      Panel 1 (Top-Left): ${visual_prompts[0]}
      Panel 2 (Top-Right): ${visual_prompts[1]}
      Panel 3 (Bottom-Left): ${visual_prompts[2]}
      Panel 4 (Bottom-Right): ${visual_prompts[3]}
    `;

    const imageResponse = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: imagePrompt,
      config: {
        imageConfig: {
          aspectRatio: '4:3',
        }
      }
    });

    // Extract image data
    let imageUrl = '';
    for (const part of imageResponse.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        imageUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
        break;
      }
    }

    if (!imageUrl) {
        throw new GeminiError("画像の生成に失敗しました。", 'NO_IMAGE');
    }

    return { imageUrl, captions };
  } catch (error) {
    if (error instanceof GeminiError) throw error;
    handleApiError(error);
  }
};

export interface RuleComparisonInput {
  baseText: string;
  baseName: string;
  compareText: string;
  compareName: string;
}

export const compareRules = async (input: RuleComparisonInput): Promise<string> => {
  try {
    const ai = getAiClient();

    const prompt = `
      You are a legal expert analyzing the relationship between two legal texts/rules.
      Compare the following two rules and provide a detailed analysis.

      ## 比較元ルール: ${input.baseName}
      """
      ${input.baseText.substring(0, 8000)}
      """

      ## 比較対象ルール: ${input.compareName}
      """
      ${input.compareText.substring(0, 8000)}
      """

      Provide analysis in the following structure:

      ## 1. 概要比較
      - 両ルールの目的・適用範囲の比較
      - 規制の厳しさ・緩さの比較

      ## 2. 共通点
      - 同様の規定や考え方
      - 両方に存在する要件・効果

      ## 3. 相違点
      - 片方にのみ存在する規定
      - 同じ事項でも異なる扱いがある箇所
      - 用語・表現の違い

      ## 4. 優先関係・適用関係
      - どちらが優先されるか（一般法vs特別法、上位法vs下位法）
      - 競合時の処理方法

      ## 5. 実務上の注意点
      - 両ルールを遵守する上での注意点
      - 矛盾が生じうるケースと対処法

      Output in Japanese. Be specific and practical.
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt
    });

    return response.text || "比較分析に失敗しました。";
  } catch (error) {
    if (error instanceof GeminiError) throw error;
    handleApiError(error);
  }
};