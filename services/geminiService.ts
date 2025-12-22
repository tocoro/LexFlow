import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { LogicNode, NodeType } from '../types';

const getAiClient = () => {
  // Allow user override via localStorage, otherwise fallback to env
  const apiKey = localStorage.getItem('gemini_api_key') || process.env.API_KEY;
  if (!apiKey) {
    throw new Error("API_KEY is not defined. Please set it in the header settings or environment variables.");
  }
  return new GoogleGenAI({ apiKey });
};

export const streamChatResponse = async (
  history: { role: string; parts: { text: string }[] }[],
  newMessage: string,
  onChunk: (text: string) => void
) => {
  const ai = getAiClient();
  const chat = ai.chats.create({
    model: 'gemini-3-flash-preview',
    config: {
      systemInstruction: `You are LexFlow, an advanced legal thinking partner specialized in Japanese Law. 
      Your goal is to make law accessible to non-experts (Democratization of Law).
      
      BEHAVIOR:
      1. Act as a RAG (Retrieval-Augmented Generation) system. When asked a question, pretend to retrieve specific Japanese legal articles (e.g., Civil Code, Penal Code) relevant to the user's query.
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
      
      If the user asks about general life scenarios, apply legal reasoning to give a preliminary analysis based on Japanese law.`,
    },
    history: history,
  });

  const result = await chat.sendMessageStream({ message: newMessage });
  for await (const chunk of result) {
    if (chunk.text) {
      onChunk(chunk.text);
    }
  }
};

export const decomposeTextToStructure = async (
  text: string,
  onProgress?: (charsReceived: number) => void
): Promise<LogicNode> => {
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

  if (!jsonText) throw new Error("No response from AI");
  
  // Clean potential markdown just in case
  const cleanJson = jsonText.replace(/```json\n?|```/g, '').trim();
  
  let parsed;
  try {
    parsed = JSON.parse(cleanJson);
  } catch (e) {
    console.error("JSON Parse Error:", e);
    // Attempt to recover if it's a simple trailing comma issue or similar, though often it's truncation.
    // For now, re-throw with a user-friendly message.
    throw new Error("構造解析の結果が不完全でした。テキストが長すぎる可能性があります。分割して試してください。");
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
};

export const recompileStructureToText = async (rootNode: LogicNode): Promise<string> => {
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

  return response.text || "Failed to recompile text.";
};

export const analyzeLegalText = async (
  feature: 'EXAMPLE' | 'PARAPHRASE' | 'EXTENSION' | 'RELATED',
  text: string,
  nodeStructure: LogicNode | null
): Promise<string> => {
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
  }

  prompt += `
    \nLegal Text: """${text}"""
    \nLogical Structure (JSON context): """${context}"""
  `;

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: prompt
  });

  return response.text || "Analysis failed.";
};

export const generateLegalVisualization = async (rootNode: LogicNode): Promise<{ imageUrl: string, captions: string[] }> => {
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
      throw new Error("No image generated.");
  }

  return { imageUrl, captions };
};