export enum AppMode {
  CONSULTATION = 'CONSULTATION',
  STRUCTURE_LAB = 'STRUCTURE_LAB'
}

export interface Message {
  id: string;
  role: 'user' | 'model';
  content: string;
  timestamp: number;
  isThinking?: boolean;
}

export enum NodeType {
  ROOT = 'ROOT',
  RULE = 'RULE',
  CONDITION = 'CONDITION',
  EFFECT = 'EFFECT',
  EXCEPTION = 'EXCEPTION',
  DEFINITION = 'DEFINITION'
}

export interface LogicNode {
  id: string;
  type: NodeType;
  content: string;
  children: LogicNode[];
}

export interface ChatState {
  messages: Message[];
  isLoading: boolean;
}

export interface StructureState {
  rawText: string;
  rootNode: LogicNode | null;
  recompiledText: string;
  isDecomposing: boolean;
  isRecompiling: boolean;
  // Visualizer State
  comicImageUrl: string | null;
  comicCaptions: string[];
  isGeneratingComic: boolean;
  // Editor View State
  viewMode: 'OUTLINER' | 'GRAPH';
}

// History & Session Types
export type SessionType = 'PROJECT'; 

export interface SavedSession {
  id: string;
  type: SessionType;
  title: string;
  updatedAt: number;
  data?: any; // UnifiedProjectData
}

export interface StructureSessionData extends StructureState {
  id: string; // Tab ID
  title: string;
  createdAt: number;
  analysisResult?: string;
  analysisType?: string;
}

export interface UnifiedProjectData {
  messages: Message[];
  structures: StructureSessionData[];
}