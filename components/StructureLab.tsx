import React, { useState, useEffect, useRef, useCallback } from 'react';
import ReactMarkdown from 'react-markdown';
import { StructureState, LogicNode, NodeType, StructureSessionData, UnifiedProjectData, RegisteredRule } from '../types';
import { decomposeTextToStructure, recompileStructureToText, analyzeLegalText, generateLegalVisualization, compareRules, GeminiError } from '../services/geminiService';
import { getSession, saveSession, createSessionId } from '../services/storageService';
import { Button } from './Button';
import { NodeItem } from './NodeItem';
import { VisualStructureEditor } from './VisualStructureEditor';
import { ArrowRight, RefreshCw, FileText, Network, ChevronRight, AlertTriangle, XCircle, Loader2, Lightbulb, MessageCircle, GitPullRequest, Link, Sparkles, Image as ImageIcon, ListTree, Workflow, Maximize2, Minimize2, Plus, X, BookOpen, Scale, GitCompare } from 'lucide-react';

// Default is empty now, 709 is used as placeholder only
const INITIAL_TEXT = ``;

const INITIAL_STRUCTURE_STATE: StructureState = {
    rawText: INITIAL_TEXT,
    rootNode: null,
    recompiledText: '',
    isDecomposing: false,
    isRecompiling: false,
    comicImageUrl: null,
    comicCaptions: [],
    isGeneratingComic: false,
    viewMode: 'OUTLINER'
};

interface StructureLabProps {
  sessionId: string;
  activeStructureId: string | null;
  onActiveIdChange: (id: string) => void;
  availableRules?: RegisteredRule[];
}

export const StructureLab: React.FC<StructureLabProps> = ({ sessionId, activeStructureId, onActiveIdChange, availableRules = [] }) => {
  // Current active structure data
  const [state, setState] = useState<StructureState>(INITIAL_STRUCTURE_STATE);

  // List of all structures in this session
  const [structuresList, setStructuresList] = useState<StructureSessionData[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [progressStatus, setProgressStatus] = useState<string>('');

  // State for toggling caption visibility
  const [hiddenCaptions, setHiddenCaptions] = useState<Set<number>>(new Set());

  // Analysis State
  const [activeTab, setActiveTab] = useState<'engineer' | 'analyze' | 'visualize' | 'compare'>('engineer');
  const [analysisResult, setAnalysisResult] = useState<string>('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisType, setAnalysisType] = useState<string>('');

  // Comparison State
  const [selectedCompareRuleId, setSelectedCompareRuleId] = useState<string>('');
  const [comparisonResult, setComparisonResult] = useState<string>('');
  const [isComparing, setIsComparing] = useState(false);
  
  // Maximize State
  const [maximizedPanel, setMaximizedPanel] = useState<'INPUT' | 'STRUCTURE' | 'OUTPUT' | null>(null);

  // Tab Close Confirmation State
  const [pendingCloseTabId, setPendingCloseTabId] = useState<string | null>(null);

  // Resize State - 50:50 default
  const [leftRatio, setLeftRatio] = useState(0.5);
  const [isResizing, setIsResizing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const isResizingRef = useRef(false);

  const startResizing = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isResizingRef.current = true;
    setIsResizing(true);
  }, []);

  const stopResizing = useCallback(() => {
    isResizingRef.current = false;
    setIsResizing(false);
  }, []);

  const resize = useCallback((e: MouseEvent) => {
    if (!isResizingRef.current || !containerRef.current) return;
    const containerRect = containerRef.current.getBoundingClientRect();
    const newWidth = e.clientX - containerRect.left;
    const ratio = newWidth / containerRect.width;
    const clamped = Math.max(0.2, Math.min(0.8, ratio));
    setLeftRatio(clamped);
  }, []);

  useEffect(() => {
    if (isResizing) {
      window.addEventListener('mousemove', resize);
      window.addEventListener('mouseup', stopResizing);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    } else {
      window.removeEventListener('mousemove', resize);
      window.removeEventListener('mouseup', stopResizing);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    }
    return () => {
      window.removeEventListener('mousemove', resize);
      window.removeEventListener('mouseup', stopResizing);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isResizing, resize, stopResizing]);

  // Load Session and set initial list
  useEffect(() => {
    loadStructures();
  }, [sessionId]);

  // Load specific structure when activeId changes or list updates
  useEffect(() => {
      // Vital check: If the parent passed an ID that we don't have yet, we must reload the list.
      // This happens when App.tsx adds a new tab (e.g. from Chat analysis) and switches context.
      if (activeStructureId && structuresList.length > 0 && !structuresList.find(s => s.id === activeStructureId)) {
          loadStructures();
          return;
      }

      if (structuresList.length === 0) return;

      const targetId = activeStructureId || structuresList[0].id;
      const target = structuresList.find(s => s.id === targetId);

      if (target) {
          setState(prev => {
             return {
                rawText: target.rawText || '',
                rootNode: target.rootNode || null,
                recompiledText: target.recompiledText || '',
                comicImageUrl: target.comicImageUrl || null,
                comicCaptions: Array.isArray(target.comicCaptions) ? target.comicCaptions : [],
                viewMode: target.viewMode || 'OUTLINER',
                isDecomposing: false,
                isRecompiling: false,
                isGeneratingComic: false
             };
          });
          
          setAnalysisResult(target.analysisResult || '');
          setAnalysisType(target.analysisType || '');
          setError(null);
          
          if (activeStructureId !== target.id) {
              onActiveIdChange(target.id);
          }
      }
  }, [activeStructureId, structuresList]);

  const loadStructures = () => {
    const session = getSession(sessionId);
    const structs = session?.data?.structures || [];
    
    if (structs.length === 0) {
         setStructuresList([]);
         onActiveIdChange('');
         
         // Create default if completely new session
         const defaultId = createSessionId();
         const defaultStruct: StructureSessionData = {
            id: defaultId,
            title: '新規解析',
            createdAt: Date.now(),
            ...INITIAL_STRUCTURE_STATE
        };
        const newData: UnifiedProjectData = { 
            ...(session?.data || { messages: [] }), 
            structures: [defaultStruct] 
        };
        saveSession(sessionId, 'PROJECT', newData);
        setStructuresList([defaultStruct]);
        onActiveIdChange(defaultId);
        
    } else {
        setStructuresList(structs);
        if (activeStructureId && structs.some((s: StructureSessionData) => s.id === activeStructureId)) {
            // Valid active ID
        } else if (!activeStructureId && structs.length > 0) {
            onActiveIdChange(structs[structs.length - 1].id);
        } else if (activeStructureId && !structs.find((s: StructureSessionData) => s.id === activeStructureId)) {
             onActiveIdChange(structs.length > 0 ? structs[0].id : '');
        }
    }
  };

  // Auto-save State to current active structure
  const isLoaded = useRef(false);
  useEffect(() => {
      if (!activeStructureId) return;
      
      // Delay initial save
      if (!isLoaded.current) {
          isLoaded.current = true;
          return;
      }

      const currentStruct = structuresList.find(s => s.id === activeStructureId);
      if (!currentStruct) return;

      const saveData: StructureSessionData = {
          ...currentStruct, // preserve ID, title, etc.
          ...state,         // update content
          analysisResult,
          analysisType
      };

      const timer = setTimeout(() => {
          const session = getSession(sessionId);
          if (session) {
             const currentStructures = session.data?.structures || [];
             // Check if active structure still exists in storage (wasn't deleted)
             const existsInStorage = currentStructures.some((s: StructureSessionData) => s.id === activeStructureId);
             
             if (existsInStorage) {
                 // Update only storage, do NOT call setStructuresList here
                 // to avoid overwriting changes from handleCloseTab/handleCreateNewTab
                 const newStructures = currentStructures.map((s: StructureSessionData) => s.id === activeStructureId ? saveData : s);
                 const newData = { ...session.data, structures: newStructures };
                 saveSession(sessionId, 'PROJECT', newData, session.title);
             }
          }
      }, 1000);

      return () => clearTimeout(timer);
  }, [state, analysisResult, analysisType, activeStructureId, sessionId]);

  const handleCreateNewTab = () => {
      const newId = createSessionId();
      const newStruct: StructureSessionData = {
          id: newId,
          title: `構造解析 ${structuresList.length + 1}`,
          createdAt: Date.now(),
          ...INITIAL_STRUCTURE_STATE,
          rawText: '' 
      };
      
      const session = getSession(sessionId);
      if(session) {
          const newStructures = [...(session.data?.structures || []), newStruct];
          const newData = { ...session.data, structures: newStructures };
          saveSession(sessionId, 'PROJECT', newData);
          setStructuresList(newStructures);
          onActiveIdChange(newId);
      }
  };

  const handleCloseTab = (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      setPendingCloseTabId(id);
  };

  const confirmCloseTab = () => {
      if (!pendingCloseTabId) return;
      const id = pendingCloseTabId;
      setPendingCloseTabId(null);

      // 1. Calculate new list from STATE (to ensure visual consistency)
      const newStructures = structuresList.filter(s => s.id !== id);

      // 2. Determine next active ID if we are closing the active one
      let nextId = activeStructureId;
      if (activeStructureId === id) {
          if (newStructures.length === 0) {
              nextId = '';
          } else {
              // Try to go to previous tab, or the first one available
              const currentIndex = structuresList.findIndex(s => s.id === id);
              const nextIndex = Math.max(0, currentIndex - 1);
              if (newStructures[nextIndex]) {
                  nextId = newStructures[nextIndex].id;
              } else if (newStructures.length > 0) {
                  nextId = newStructures[0].id;
              }
          }
      }

      // 3. Switch ID FIRST to prevent "active ID missing from list" issues during render
      if (nextId !== activeStructureId) {
          onActiveIdChange(nextId || '');
      }

      // 4. Update State and Storage
      const session = getSession(sessionId);
      if (session) {
          const currentData = session.data || { messages: [] };
          // Use our filtered list as the source of truth
          const newData = { ...currentData, structures: newStructures };
          saveSession(sessionId, 'PROJECT', newData, session.title);
      }

      setStructuresList(newStructures);
  };

  const cancelCloseTab = () => {
      setPendingCloseTabId(null);
  };

  const handleDecompose = async () => {
    if (!state.rawText.trim()) return;
    
    setError(null);
    setState(prev => ({ ...prev, isDecomposing: true, recompiledText: '', comicImageUrl: null, comicCaptions: [] }));
    setProgressStatus('AI接続中...');

    try {
      const root = await decomposeTextToStructure(state.rawText, (chars) => {
         setProgressStatus(`解析中... 受信データ: ${chars}文字`);
      });
      
      // 1. Update local state
      setState(prev => ({ ...prev, rootNode: root }));
      setProgressStatus('');
      
      const currentStruct = structuresList.find(s => s.id === activeStructureId);
      
      // 2. Update Title (if default) AND update list with new data
      if (currentStruct) {
          let newTitle = currentStruct.title;
          let titleChanged = false;

          if (currentStruct.title.startsWith('構造解析') || currentStruct.title === '新規解析') {
              const generatedTitle = state.rawText.split('\n')[0].substring(0, 15);
              if (generatedTitle) {
                   newTitle = generatedTitle;
                   titleChanged = true;
              }
          }

          if (titleChanged) {
               const updated = { 
                   ...currentStruct, 
                   title: newTitle,
                   rootNode: root, // Explicitly include the new root
                   rawText: state.rawText 
               };
               // Immediate save for title update
               const session = getSession(sessionId);
               if(session) {
                   const newStructures = session.data.structures.map((s: StructureSessionData) => s.id === activeStructureId ? updated : s);
                   const newData = { ...session.data, structures: newStructures };
                   saveSession(sessionId, 'PROJECT', newData);
                   setStructuresList(newStructures);
               }
          }
      }

    } catch (err: any) {
      console.error(err);
      if (err instanceof GeminiError) {
        setError(err.message);
      } else {
        setError("テキストの構造化に失敗しました。しばらく待ってから再度お試しください。");
      }
    } finally {
      setState(prev => ({ ...prev, isDecomposing: false }));
      setProgressStatus('');
    }
  };

  const handleRecompile = async () => {
    if (!state.rootNode) return;

    setError(null);
    setState(prev => ({ ...prev, isRecompiling: true }));
    try {
      const text = await recompileStructureToText(state.rootNode);
      setState(prev => ({ ...prev, recompiledText: text }));
    } catch (err: any) {
      console.error(err);
      if (err instanceof GeminiError) {
        setError(err.message);
      } else {
        setError("再構築に失敗しました。");
      }
    } finally {
      setState(prev => ({ ...prev, isRecompiling: false }));
    }
  };

  const handleAnalyze = async (type: 'EXAMPLE' | 'PARAPHRASE' | 'EXTENSION' | 'RELATED') => {
    if (!state.rawText) return;
    
    setError(null);
    setIsAnalyzing(true);
    setAnalysisType(type);
    setAnalysisResult('');
    
    try {
      const result = await analyzeLegalText(type, state.rawText, state.rootNode);
      setAnalysisResult(result);
    } catch (err: any) {
      console.error(err);
      if (err instanceof GeminiError) {
        setError(err.message);
      } else {
        setError("分析に失敗しました。");
      }
    } finally {
      setIsAnalyzing(false);
    }
  };
  
  const handleGenerateComic = async () => {
    if (!state.rootNode) return;
    
    setError(null);
    setState(prev => ({ ...prev, isGeneratingComic: true }));
    setHiddenCaptions(new Set());
    
    try {
      const { imageUrl, captions } = await generateLegalVisualization(state.rootNode);
      setState(prev => ({ ...prev, comicImageUrl: imageUrl, comicCaptions: captions }));
    } catch (err: any) {
      console.error(err);
      if (err instanceof GeminiError) {
        setError(err.message);
      } else {
        setError("画像の生成に失敗しました。");
      }
    } finally {
      setState(prev => ({ ...prev, isGeneratingComic: false }));
    }
  };
  
  const toggleCaption = (index: number) => {
    setHiddenCaptions(prev => {
      const next = new Set(prev);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
        setTimeout(() => {
          setHiddenCaptions(current => {
            const updated = new Set(current);
            updated.delete(index);
            return updated;
          });
        }, 5000);
      }
      return next;
    });
  };
  
  const toggleMaximize = (panel: 'INPUT' | 'STRUCTURE' | 'OUTPUT') => {
    setMaximizedPanel(prev => prev === panel ? null : panel);
  };

  const handleCompare = async () => {
    if (!state.rawText || !selectedCompareRuleId) return;

    const selectedRule = availableRules.find(r => r.id === selectedCompareRuleId);
    if (!selectedRule) return;

    setError(null);
    setIsComparing(true);
    setComparisonResult('');

    try {
      const result = await compareRules({
        baseText: state.rawText,
        baseName: structuresList.find(s => s.id === activeStructureId)?.title || '現在の条文',
        compareText: selectedRule.content,
        compareName: selectedRule.name
      });
      setComparisonResult(result);
    } catch (err: any) {
      console.error(err);
      if (err instanceof GeminiError) {
        setError(err.message);
      } else {
        setError("比較分析に失敗しました。");
      }
    } finally {
      setIsComparing(false);
    }
  };

  // --- Tree Manipulation Logic ---

  const handleUpdateNode = (id: string, newContent: string) => {
    if (!state.rootNode) return;

    const updateRecursive = (node: LogicNode): LogicNode => {
      if (node.id === id) {
        return { ...node, content: newContent };
      }
      return {
        ...node,
        children: node.children.map(updateRecursive)
      };
    };

    setState(prev => ({ ...prev, rootNode: updateRecursive(prev.rootNode!) }));
  };

  const handleAddNode = (parentId: string, type: NodeType) => {
    if (!state.rootNode) return;

    const newNode: LogicNode = {
      id: Math.random().toString(36).substr(2, 9),
      type: type,
      content: '新しい要素',
      children: []
    };

    const addRecursive = (node: LogicNode): LogicNode => {
      if (node.id === parentId) {
        return { ...node, children: [...node.children, newNode] };
      }
      return {
        ...node,
        children: node.children.map(addRecursive)
      };
    };

    setState(prev => ({ ...prev, rootNode: addRecursive(prev.rootNode!) }));
  };

  const handleDeleteNode = (id: string) => {
    if (!state.rootNode) return;
    if (state.rootNode.id === id) {
      setError("ルートノードは削除できません。");
      return;
    }

    const deleteRecursive = (node: LogicNode): LogicNode | null => {
      if (node.id === id) return null; // Remove this node
      return {
        ...node,
        children: node.children.map(deleteRecursive).filter((child): child is LogicNode => child !== null)
      };
    };

    const newRoot = deleteRecursive(state.rootNode);
    if (newRoot) {
      setState(prev => ({ ...prev, rootNode: newRoot }));
    }
  };

  // Empty State
  if (structuresList.length === 0) {
      return (
        <div className="flex flex-col h-full overflow-hidden bg-slate-50">
             {/* Show Tab Bar for consistency/add button */}
            <div className="flex items-center gap-1 px-4 pt-3 border-b border-slate-200 overflow-x-auto shrink-0 bg-white shadow-sm z-10">
                 <button 
                   onClick={handleCreateNewTab}
                   className="ml-1 p-1.5 rounded hover:bg-slate-100 text-slate-400 hover:text-indigo-600 transition-colors flex items-center gap-2"
                   title="新しい解析タブを追加"
                 >
                     <Plus className="w-4 h-4" />
                     <span className="text-xs font-bold">新しい解析を追加</span>
                 </button>
            </div>
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 p-8">
                <div className="bg-white p-8 rounded-2xl shadow-sm border border-slate-200 flex flex-col items-center max-w-sm text-center">
                    <Network className="w-16 h-16 mb-4 text-indigo-100" />
                    <h3 className="text-lg font-bold text-slate-700 mb-2">解析タブがありません</h3>
                    <p className="text-sm text-slate-500 mb-6 leading-relaxed">
                        現在開いている構造解析タブはありません。<br/>
                        新しくタブを作成して、条文の構造解析を始めましょう。
                    </p>
                    <Button onClick={handleCreateNewTab}>
                        <Plus className="w-4 h-4 mr-2" />
                        新規作成
                    </Button>
                </div>
            </div>
        </div>
      );
  }

  return (
    <div className="flex flex-col h-full overflow-hidden bg-slate-50">
      
      {/* STRUCTURE TABS BAR */}
      <div className="flex items-center gap-1 px-4 pt-3 border-b border-slate-200 overflow-x-auto shrink-0 bg-white shadow-sm z-10">
         {structuresList.map(struct => (
             <div 
               key={struct.id}
               onClick={() => onActiveIdChange(struct.id)}
               className={`
                  group flex items-center gap-2 px-3 py-2 rounded-t-lg text-xs font-medium cursor-pointer transition-all border-t border-x mb-[-1px] relative select-none min-w-[120px] max-w-[200px]
                  ${activeStructureId === struct.id 
                    ? 'bg-slate-50 border-slate-200 text-slate-800 z-10' 
                    : 'bg-white border-transparent text-slate-400 hover:text-slate-600 hover:bg-slate-50'}
               `}
             >
                <Network className={`w-3 h-3 ${activeStructureId === struct.id ? 'text-indigo-500' : 'opacity-50'}`} />
                <span className="truncate flex-1">{struct.title || '無題'}</span>
                
                {/* Delete button: visible on hover OR if active */}
                <button 
                  onClick={(e) => handleCloseTab(e, struct.id)}
                  className={`
                    p-1.5 rounded-full hover:bg-rose-100 hover:text-rose-500 text-slate-300 transition-all z-20
                    ${activeStructureId === struct.id ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'}
                  `}
                  title="タブを閉じる"
                >
                    <X className="w-3 h-3" />
                </button>
                
                {activeStructureId === struct.id && (
                    <div className="absolute bottom-[-1px] left-0 right-0 h-[1px] bg-slate-50" />
                )}
             </div>
         ))}
         <button 
           onClick={handleCreateNewTab}
           className="ml-1 p-1.5 rounded hover:bg-slate-100 text-slate-400 hover:text-indigo-600 transition-colors"
           title="新しい解析タブを追加"
         >
             <Plus className="w-4 h-4" />
         </button>
      </div>

      <div ref={containerRef} className="flex flex-1 gap-4 p-4 md:p-6 overflow-hidden relative">
      
      {/* Error Toast */}
      {error && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 z-50 bg-rose-100 text-rose-800 px-4 py-3 rounded-lg shadow-lg border border-rose-200 flex items-center gap-3 max-w-lg animate-in fade-in slide-in-from-top-4 duration-300">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <p className="text-sm font-medium">{error}</p>
          <button onClick={() => setError(null)} className="ml-auto hover:bg-rose-200 rounded-full p-1">
            <XCircle className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* Close Tab Confirmation Toast */}
      {pendingCloseTabId && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 z-50 bg-amber-50 text-amber-900 px-4 py-3 rounded-lg shadow-lg border border-amber-200 flex items-center gap-3 max-w-md animate-in fade-in slide-in-from-top-4 duration-200">
          <AlertTriangle className="w-5 h-5 shrink-0 text-amber-500" />
          <p className="text-sm font-medium">このタブを閉じますか？</p>
          <div className="flex gap-2 ml-2">
            <button
              onClick={confirmCloseTab}
              className="px-3 py-1 text-xs font-medium bg-amber-500 text-white rounded hover:bg-amber-600 transition-colors"
            >
              閉じる
            </button>
            <button
              onClick={cancelCloseTab}
              className="px-3 py-1 text-xs font-medium bg-white text-amber-700 border border-amber-300 rounded hover:bg-amber-100 transition-colors"
            >
              キャンセル
            </button>
          </div>
        </div>
      )}

      {/* LEFT PANE: Input & Structure */}
      <div
        className={`
          flex-col gap-4 min-w-0
          ${isResizing ? '' : 'transition-all duration-300'}
          ${(maximizedPanel && maximizedPanel !== 'INPUT' && maximizedPanel !== 'STRUCTURE') ? 'hidden' : 'flex'}
        `}
        style={{
            flex: maximizedPanel ? '1 1 0%' : `0 0 ${leftRatio * 100}%`
        }}
      >
        
        {/* Input Card */}
        <div className={`
          bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col gap-3
          transition-all duration-300
          ${maximizedPanel === 'INPUT' ? 'flex-1 h-full' : (maximizedPanel ? 'hidden' : 'shrink-0')}
        `}>
          <div className="flex items-center justify-between">
            <div className="flex flex-col">
              <h2 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                <FileText className="w-4 h-4" />
                条文・契約書（原文）
              </h2>
              {progressStatus && (
                <span className="text-[10px] text-indigo-600 font-mono flex items-center gap-1 mt-1 animate-pulse">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  {progressStatus}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Button 
                size="sm" 
                onClick={handleDecompose} 
                isLoading={state.isDecomposing}
                variant="secondary"
              >
                構造解析 <ArrowRight className="w-3 h-3 ml-1" />
              </Button>
              <button onClick={() => toggleMaximize('INPUT')} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded">
                {maximizedPanel === 'INPUT' ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <textarea
            className={`w-full p-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-blue-100 outline-none font-serif leading-relaxed resize-none ${maximizedPanel === 'INPUT' ? 'flex-1' : 'h-32'}`}
            value={state.rawText}
            onChange={(e) => setState(prev => ({ ...prev, rawText: e.target.value }))}
            placeholder={`例：\n民法第709条（不法行為による損害賠償）\n故意又は過失によって他人の権利又は法律上保護される利益を侵害した者は、これによって生じた損害を賠償する責任を負う。`}
          />
        </div>

        {/* Tree/Graph View Card */}
        <div className={`
          bg-white rounded-xl shadow-sm border border-slate-200 flex flex-col overflow-hidden
          transition-all duration-300
          ${maximizedPanel === 'STRUCTURE' ? 'flex-1 h-full' : (maximizedPanel ? 'hidden' : 'flex-1')}
        `}>
          <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between shrink-0">
             <div className="flex items-center gap-4">
               <h2 className="text-sm font-bold text-slate-700 flex items-center gap-2">
                <Network className="w-4 h-4" />
                論理構造（編集可）
              </h2>
              
              {/* View Toggle */}
              <div className="flex bg-slate-200 rounded-lg p-0.5">
                <button
                  onClick={() => setState(prev => ({ ...prev, viewMode: 'OUTLINER' }))}
                  className={`p-1.5 rounded-md transition-all ${state.viewMode === 'OUTLINER' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                  title="アウトライナー形式"
                >
                  <ListTree className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setState(prev => ({ ...prev, viewMode: 'GRAPH' }))}
                  className={`p-1.5 rounded-md transition-all ${state.viewMode === 'GRAPH' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                  title="ノードグラフ形式"
                >
                  <Workflow className="w-4 h-4" />
                </button>
              </div>
             </div>

             <div className="flex items-center gap-3">
               {state.rootNode && (
                  <span className="text-xs text-slate-400 hidden sm:block">
                    {state.viewMode === 'OUTLINER' ? 'ホバーでツール表示 / クリックで編集' : 'ドラッグで移動 / ダブルクリックで編集'}
                  </span>
               )}
               <button onClick={() => toggleMaximize('STRUCTURE')} className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded">
                  {maximizedPanel === 'STRUCTURE' ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
               </button>
             </div>
          </div>
          
          <div className="flex-1 overflow-hidden bg-slate-50/50 relative">
            {state.rootNode ? (
              state.viewMode === 'OUTLINER' ? (
                <div className="absolute inset-0 overflow-y-auto p-4">
                  <NodeItem 
                    node={state.rootNode} 
                    onUpdate={handleUpdateNode} 
                    onAdd={handleAddNode}
                    onDelete={handleDeleteNode}
                  />
                </div>
              ) : (
                <VisualStructureEditor 
                   rootNode={state.rootNode}
                   onUpdate={handleUpdateNode}
                   onAdd={handleAddNode}
                   onDelete={handleDeleteNode}
                />
              )
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-slate-400">
                <Network className="w-12 h-12 mb-3 opacity-20" />
                <p className="text-sm">「構造解析」ボタンを押して解析を開始</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* CENTER ACTIONS (Resizer) */}
      <div 
        onMouseDown={startResizing}
        className={`
          flex-col justify-center items-center gap-2 transition-all duration-300 cursor-col-resize w-4 hover:bg-slate-200/50 rounded z-10
          ${maximizedPanel ? 'hidden' : 'hidden md:flex'}
        `}
      >
          <ArrowRight className="text-slate-300 w-5 h-5 pointer-events-none" />
      </div>

      {/* RIGHT PANE: Output (Tabs) */}
      <div className={`
        bg-white rounded-xl shadow-sm border border-slate-200 flex-col overflow-hidden min-w-0
        ${isResizing ? '' : 'transition-all duration-300'}
        ${(maximizedPanel && maximizedPanel !== 'OUTPUT') ? 'hidden' : 'flex flex-1'}
      `}>
        <div className="border-b border-slate-200 flex shrink-0 items-center pr-2">
          <div className="flex-1 flex">
            <button
              onClick={() => setActiveTab('engineer')}
              className={`flex-1 py-3 text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-2 transition-colors ${
                activeTab === 'engineer' 
                  ? 'bg-white text-emerald-700 border-b-2 border-emerald-500' 
                  : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
              }`}
            >
              <RefreshCw className="w-4 h-4" />
              条文再構築
            </button>
            <button
              onClick={() => setActiveTab('analyze')}
              className={`flex-1 py-3 text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-2 transition-colors ${
                activeTab === 'analyze' 
                  ? 'bg-white text-violet-700 border-b-2 border-violet-500' 
                  : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              深掘り・理解
            </button>
            <button
              onClick={() => setActiveTab('visualize')}
              className={`flex-1 py-3 text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-2 transition-colors ${
                activeTab === 'visualize'
                  ? 'bg-white text-orange-700 border-b-2 border-orange-500'
                  : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
              }`}
            >
              <ImageIcon className="w-4 h-4" />
              視覚化
            </button>
            <button
              onClick={() => setActiveTab('compare')}
              className={`flex-1 py-3 text-xs font-bold uppercase tracking-wide flex items-center justify-center gap-2 transition-colors ${
                activeTab === 'compare'
                  ? 'bg-white text-cyan-700 border-b-2 border-cyan-500'
                  : 'bg-slate-50 text-slate-500 hover:bg-slate-100'
              }`}
            >
              <GitCompare className="w-4 h-4" />
              比較
            </button>
          </div>
          <button onClick={() => toggleMaximize('OUTPUT')} className="ml-2 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded shrink-0">
             {maximizedPanel === 'OUTPUT' ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
        
        {/* TAB: Engineering (Recompile) */}
        {activeTab === 'engineer' && (
          <>
            <div className="p-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-emerald-50/20">
              <span className="text-xs text-slate-500">
                左側の論理構造を元に、新しい条文テキストを生成します。
              </span>
              <Button 
                size="sm" 
                onClick={handleRecompile} 
                isLoading={state.isRecompiling}
                disabled={!state.rootNode}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                再構築する
              </Button>
            </div>
            <div className="flex-1 p-6 overflow-y-auto">
              {state.recompiledText ? (
                <div className="prose prose-slate prose-sm max-w-none">
                  <div className="p-4 bg-emerald-50 border border-emerald-100 rounded-lg">
                    <h3 className="text-emerald-800 text-xs font-bold uppercase tracking-wide mb-2">生成テキスト</h3>
                    <p className="text-slate-800 font-serif text-base leading-relaxed whitespace-pre-wrap">
                      {state.recompiledText}
                    </p>
                  </div>
                </div>
              ) : (
                 <div className="h-full flex flex-col items-center justify-center text-slate-400">
                    <RefreshCw className="w-12 h-12 mb-3 opacity-20" />
                    <p className="text-sm">構造を編集後、「再構築する」をクリック</p>
                  </div>
              )}
            </div>
          </>
        )}

        {/* TAB: Analysis (Deep Dive) */}
        {activeTab === 'analyze' && (
          <div className="flex flex-col h-full">
            <div className="p-4 flex flex-wrap gap-2 border-b border-slate-100 bg-violet-50/20 shrink-0">
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => handleAnalyze('EXAMPLE')} 
                isLoading={isAnalyzing && analysisType === 'EXAMPLE'}
                disabled={isAnalyzing || !state.rawText}
                className={`justify-start transition-all ${
                  analysisType === 'EXAMPLE' 
                    ? 'bg-amber-50 border-amber-400 text-amber-900 ring-1 ring-amber-400' 
                    : 'hover:bg-amber-50 hover:border-amber-200'
                }`}
              >
                <Lightbulb className={`w-4 h-4 mr-2 ${analysisType === 'EXAMPLE' ? 'text-amber-600' : 'text-amber-500'}`} />
                具体例作成
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => handleAnalyze('PARAPHRASE')} 
                isLoading={isAnalyzing && analysisType === 'PARAPHRASE'}
                disabled={isAnalyzing || !state.rawText}
                className={`justify-start transition-all ${
                  analysisType === 'PARAPHRASE' 
                    ? 'bg-blue-50 border-blue-400 text-blue-900 ring-1 ring-blue-400' 
                    : 'hover:bg-blue-50 hover:border-blue-200'
                }`}
              >
                <MessageCircle className={`w-4 h-4 mr-2 ${analysisType === 'PARAPHRASE' ? 'text-blue-600' : 'text-blue-500'}`} />
                平易な言い換え
              </Button>
              <Button 
                variant="outline" 
                size="sm" 
                onClick={() => handleAnalyze('EXTENSION')} 
                isLoading={isAnalyzing && analysisType === 'EXTENSION'}
                disabled={isAnalyzing || !state.rawText}
                className={`justify-start transition-all ${
                  analysisType === 'EXTENSION' 
                    ? 'bg-rose-50 border-rose-400 text-rose-900 ring-1 ring-rose-400' 
                    : 'hover:bg-rose-50 hover:border-rose-200'
                }`}
              >
                <GitPullRequest className={`w-4 h-4 mr-2 ${analysisType === 'EXTENSION' ? 'text-rose-600' : 'text-rose-500'}`} />
                発展的検討
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleAnalyze('RELATED')}
                isLoading={isAnalyzing && analysisType === 'RELATED'}
                disabled={isAnalyzing || !state.rawText}
                className={`justify-start transition-all ${
                  analysisType === 'RELATED'
                    ? 'bg-slate-100 border-slate-400 text-slate-900 ring-1 ring-slate-400'
                    : 'hover:bg-slate-100 hover:border-slate-300'
                }`}
              >
                <Link className={`w-4 h-4 mr-2 ${analysisType === 'RELATED' ? 'text-slate-700' : 'text-slate-500'}`} />
                関連条文
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleAnalyze('GLOSSARY')}
                isLoading={isAnalyzing && analysisType === 'GLOSSARY'}
                disabled={isAnalyzing || !state.rawText}
                className={`justify-start transition-all ${
                  analysisType === 'GLOSSARY'
                    ? 'bg-teal-50 border-teal-400 text-teal-900 ring-1 ring-teal-400'
                    : 'hover:bg-teal-50 hover:border-teal-200'
                }`}
              >
                <BookOpen className={`w-4 h-4 mr-2 ${analysisType === 'GLOSSARY' ? 'text-teal-600' : 'text-teal-500'}`} />
                用語解説
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleAnalyze('AMENDMENT')}
                isLoading={isAnalyzing && analysisType === 'AMENDMENT'}
                disabled={isAnalyzing || !state.rawText}
                className={`justify-start transition-all ${
                  analysisType === 'AMENDMENT'
                    ? 'bg-purple-50 border-purple-400 text-purple-900 ring-1 ring-purple-400'
                    : 'hover:bg-purple-50 hover:border-purple-200'
                }`}
              >
                <Scale className={`w-4 h-4 mr-2 ${analysisType === 'AMENDMENT' ? 'text-purple-600' : 'text-purple-500'}`} />
                改正シミュレーション
              </Button>
            </div>
            
            <div className="flex-1 p-6 overflow-y-auto">
              {analysisResult ? (
                 <div className="prose prose-slate prose-sm max-w-none">
                    <div className={`p-4 border rounded-lg ${
                      analysisType === 'EXAMPLE' ? 'bg-amber-50/50 border-amber-100' :
                      analysisType === 'PARAPHRASE' ? 'bg-blue-50/50 border-blue-100' :
                      analysisType === 'EXTENSION' ? 'bg-rose-50/50 border-rose-100' :
                      analysisType === 'GLOSSARY' ? 'bg-teal-50/50 border-teal-100' :
                      analysisType === 'AMENDMENT' ? 'bg-purple-50/50 border-purple-100' :
                      'bg-slate-50/50 border-slate-100'
                    }`}>
                      <div className="text-slate-800 text-sm leading-relaxed">
                        <ReactMarkdown>
                          {analysisResult}
                        </ReactMarkdown>
                      </div>
                    </div>
                  </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-400">
                  <Sparkles className="w-12 h-12 mb-3 opacity-20" />
                  <p className="text-sm">上のボタンから分析メニューを選択</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB: Visualization (Comic) */}
        {activeTab === 'visualize' && (
          <>
             <div className="p-4 border-b border-slate-100 flex items-center justify-between shrink-0 bg-orange-50/20">
              <span className="text-xs text-slate-500">
                法的論理を抽象的なキャラクター（ポーン）を用いて4コマ漫画風に図解します。<br/>
                <span className="opacity-75">※ テキストをクリックすると一時的に非表示になります。</span>
              </span>
              <Button 
                size="sm" 
                onClick={handleGenerateComic} 
                isLoading={false} // We handle the loading visually with children and disabled prop to allow text change
                disabled={!state.rootNode || state.isGeneratingComic}
                className="bg-orange-600 hover:bg-orange-700 text-white shrink-0 min-w-[120px]"
              >
                {state.isGeneratingComic ? (
                    <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        図解を生成中...
                    </>
                ) : (
                    <>
                        <Sparkles className="w-4 h-4 mr-2" />
                        図解を生成
                    </>
                )}
              </Button>
            </div>
            <div className="flex-1 p-6 overflow-y-auto flex flex-col items-center relative">
              {state.comicImageUrl ? (
                <div className="w-full max-w-2xl bg-white border border-slate-200 shadow-xl rounded-lg overflow-hidden relative aspect-[4/3]">
                   {/* Image Container */}
                   <img src={state.comicImageUrl} alt="Legal Visualization" className="w-full h-full object-fill block" />
                      
                   {/* Overlay Grid (2x2) */}
                   <div className="absolute inset-0 grid grid-cols-2 grid-rows-2">
                      {state.comicCaptions?.map((caption, idx) => (
                        <div 
                          key={idx} 
                          className="relative p-2 flex flex-col justify-end items-center cursor-pointer group"
                          onClick={() => toggleCaption(idx)}
                        >
                          <div className={`
                            bg-black/75 text-white text-xs p-3 rounded-lg backdrop-blur-sm 
                            transition-all duration-500 ease-in-out transform
                            max-w-[90%] text-center leading-relaxed shadow-lg
                            ${hiddenCaptions.has(idx) ? 'opacity-0 translate-y-4 pointer-events-none' : 'opacity-100 translate-y-0'}
                          `}>
                            <span className="font-bold text-orange-400 mr-2">{idx + 1}.</span>
                            {caption}
                          </div>
                          
                          {/* Invisible touch target to handle clicks when text is hidden */}
                          <div className={`absolute inset-0 z-10 ${hiddenCaptions.has(idx) ? 'block' : 'hidden'}`} />
                        </div>
                      ))}
                   </div>

                   <p className="absolute bottom-1 right-2 text-[10px] text-slate-500 bg-white/50 px-1 rounded pointer-events-none">
                     Generated by Gemini 2.5 Flash Image
                   </p>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-400">
                   {state.isGeneratingComic ? (
                       <div className="flex flex-col items-center animate-pulse">
                           <Loader2 className="w-12 h-12 mb-3 text-orange-400 animate-spin" />
                           <p className="text-sm">シーンを構成し、画像を描画中...</p>
                           <p className="text-xs text-slate-400 mt-1">※ 20秒〜30秒ほどかかります</p>
                       </div>
                   ) : (
                       <>
                           <ImageIcon className="w-12 h-12 mb-3 opacity-20" />
                           <p className="text-sm">「図解を生成」をクリックして視覚化</p>
                       </>
                   )}
                </div>
              )}
            </div>
          </>
        )}

        {/* TAB: Compare */}
        {activeTab === 'compare' && (
          <div className="flex flex-col h-full">
            <div className="p-4 border-b border-slate-100 bg-cyan-50/20 shrink-0">
              <div className="flex items-center gap-3">
                <select
                  value={selectedCompareRuleId}
                  onChange={e => setSelectedCompareRuleId(e.target.value)}
                  className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cyan-500"
                  disabled={availableRules.length === 0}
                >
                  <option value="">比較するルールを選択...</option>
                  {availableRules.map(rule => (
                    <option key={rule.id} value={rule.id}>
                      {rule.name} ({rule.organization})
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  onClick={handleCompare}
                  isLoading={isComparing}
                  disabled={!state.rawText || !selectedCompareRuleId || isComparing}
                  className="bg-cyan-600 hover:bg-cyan-700 text-white shrink-0"
                >
                  <GitCompare className="w-4 h-4 mr-1" />
                  比較分析
                </Button>
              </div>
              {availableRules.length === 0 && (
                <p className="text-xs text-slate-400 mt-2">
                  サイドバーの「ルールライブラリ」からルールを登録してください。
                </p>
              )}
            </div>

            <div className="flex-1 p-6 overflow-y-auto">
              {comparisonResult ? (
                <div className="prose prose-slate prose-sm max-w-none">
                  <div className="p-4 border rounded-lg bg-cyan-50/50 border-cyan-100">
                    <div className="text-slate-800 text-sm leading-relaxed">
                      <ReactMarkdown>
                        {comparisonResult}
                      </ReactMarkdown>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-slate-400">
                  {isComparing ? (
                    <div className="flex flex-col items-center animate-pulse">
                      <Loader2 className="w-12 h-12 mb-3 text-cyan-400 animate-spin" />
                      <p className="text-sm">ルールを比較分析中...</p>
                    </div>
                  ) : (
                    <>
                      <GitCompare className="w-12 h-12 mb-3 opacity-20" />
                      <p className="text-sm text-center">
                        現在の条文と登録ルールを比較して<br/>
                        相違点・優先関係を分析します
                      </p>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      </div>
    </div>
  );
};