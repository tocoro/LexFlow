import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { ConsultationPanel } from './components/ConsultationPanel';
import { StructureLab } from './components/StructureLab';
import { RuleManager } from './components/RuleManager';
import { AppMode, SavedSession, UnifiedProjectData, StructureSessionData, RegisteredRule } from './types';
import { getSessions, createSessionId, saveSession, deleteSession, updateSessionTitle, getSession, getRules } from './services/storageService';
import { MessageSquareText, Trash2, Clock, Edit2, Archive, FileText, ChevronDown, ChevronRight, BookMarked } from 'lucide-react';

const INITIAL_STRUCTURE_STATE = {
    rootNode: null,
    recompiledText: '',
    isDecomposing: false,
    isRecompiling: false,
    comicImageUrl: null,
    comicCaptions: [],
    isGeneratingComic: false,
    viewMode: 'OUTLINER' as const
};

// Extract a meaningful title from legal text
const extractTitleFromText = (text: string): string => {
  // Try to find article pattern like "第709条" or "民法第709条"
  const articleMatch = text.match(/(?:([^\s（(]+?))?第(\d+)条(?:の(\d+))?/);
  if (articleMatch) {
    const lawName = articleMatch[1] || '';
    const articleNum = articleMatch[2];
    const subNum = articleMatch[3] ? `の${articleMatch[3]}` : '';
    return `${lawName}第${articleNum}条${subNum}`.trim();
  }

  // Fallback: use first 20 chars of text, cleaned up
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= 20) return cleaned || '条文解析';
  return cleaned.substring(0, 20) + '…';
};

function App() {
  const [mode, setMode] = useState<AppMode>(AppMode.CONSULTATION);
  const [sessionId, setSessionId] = useState<string>('');
  const [activeStructureId, setActiveStructureId] = useState<string | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyList, setHistoryList] = useState<SavedSession[]>([]);

  // Rule Library State
  const [rulesList, setRulesList] = useState<RegisteredRule[]>([]);
  const [selectedRuleIds, setSelectedRuleIds] = useState<string[]>([]);
  const [isCasesExpanded, setIsCasesExpanded] = useState(true);
  const [isRulesExpanded, setIsRulesExpanded] = useState(true);

  // Init session on mount
  useEffect(() => {
    refreshHistory();
    refreshRules();
    const sessions = getSessions();
    if (sessions.length > 0) {
      loadSession(sessions[0]);
    } else {
      createNewSession();
    }
  }, []);

  const refreshHistory = () => {
    setHistoryList(getSessions());
  };

  const refreshRules = () => {
    setRulesList(getRules());
  };

  const handleToggleRule = (id: string) => {
    setSelectedRuleIds(prev =>
      prev.includes(id) ? prev.filter(r => r !== id) : [...prev, id]
    );
  };

  const createNewSession = () => {
    const newId = createSessionId();
    const initialData: UnifiedProjectData = {
      messages: [],
      structures: []
    };
    
    // Create new PROJECT session
    saveSession(newId, 'PROJECT', initialData, '新しい相談事例');
    
    setSessionId(newId);
    setMode(AppMode.CONSULTATION);
    setActiveStructureId(null);
    refreshHistory();
  };

  const handleSwitchTab = (targetMode: AppMode) => {
    setMode(targetMode);
  };

  const handleCreateNew = () => {
    createNewSession();
  };

  const loadSession = (session: SavedSession) => {
    setSessionId(session.id);
    setMode(AppMode.CONSULTATION); // Default to chat

    // Check if there are structures to set an active one
    const fullSession = getSession(session.id);
    const structures = fullSession?.data?.structures || [];
    if (structures.length > 0) {
        setActiveStructureId(structures[structures.length - 1].id);
    } else {
        setActiveStructureId(null);
    }
  };

  const handleDeleteSession = (e: React.MouseEvent, id: string) => {
    e.preventDefault();
    e.stopPropagation();
    
    if (confirm('この事例を完全に削除しますか？\n削除されたデータは復元できません。')) {
      deleteSession(id);
      
      // Update local history state immediately to reflect change in UI
      const remaining = getSessions();
      setHistoryList(remaining);
      
      if (sessionId === id) {
        if (remaining.length > 0) {
          loadSession(remaining[0]);
        } else {
          createNewSession();
        }
      }
    }
  };

  const handleRenameSession = (e: React.MouseEvent, session: SavedSession) => {
    e.preventDefault();
    e.stopPropagation();
    const newTitle = prompt('事例名を入力してください:', session.title);
    if (newTitle && newTitle.trim()) {
        updateSessionTitle(session.id, newTitle.trim());
        refreshHistory();
    }
  };

  const handleAnalyzeText = (text: string) => {
    // Add a new structure tab to the CURRENT session
    const currentSession = getSession(sessionId);
    if (!currentSession) return;

    const currentData = currentSession.data as UnifiedProjectData;
    const newStructId = createSessionId();
    
    const newStruct: StructureSessionData = {
      id: newStructId,
      title: extractTitleFromText(text),
      createdAt: Date.now(),
      rawText: text,
      ...INITIAL_STRUCTURE_STATE
    };
    
    const newData: UnifiedProjectData = {
      ...currentData,
      structures: [...(currentData.structures || []), newStruct]
    };
    
    saveSession(sessionId, 'PROJECT', newData, currentSession.title);
    
    // Switch to Lab and activate the new tab
    setActiveStructureId(newStructId);
    setMode(AppMode.STRUCTURE_LAB);
    refreshHistory();
  };
  
  const handleStructureIdChange = (id: string) => {
      setActiveStructureId(id);
  };

  // Re-fetch history when sidebar opens
  useEffect(() => {
    if (isHistoryOpen) {
      refreshHistory();
    }
  }, [isHistoryOpen]);

  return (
    <div className="h-screen flex flex-col bg-slate-50 overflow-hidden">
      <Header
        currentMode={mode}
        onSwitchMode={handleSwitchTab}
        onCreateNew={handleCreateNew}
      />
      
      <div className="flex flex-1 overflow-hidden relative">
        {/* Sidebar - Collapsed (Icon) / Expanded (Full) */}
        <aside
          className={`
            relative z-30 bg-white border-r border-slate-200 transition-all duration-300 ease-in-out shrink-0
            ${isHistoryOpen ? 'w-72' : 'w-12'}
          `}
        >
          <div className="h-full flex flex-col overflow-hidden">
            {/* Toggle Button */}
            <button
              onClick={() => setIsHistoryOpen(!isHistoryOpen)}
              className="p-3 border-b border-slate-200 hover:bg-slate-50 transition-colors flex items-center gap-2 shrink-0 overflow-hidden"
              title={isHistoryOpen ? "サイドバーを閉じる" : "サイドバーを開く"}
            >
              <ChevronRight className={`w-5 h-5 text-slate-400 transition-transform duration-300 shrink-0 ${isHistoryOpen ? 'rotate-180' : ''}`} />
              <span className={`text-xs font-bold text-slate-600 whitespace-nowrap transition-opacity duration-200 ${isHistoryOpen ? 'opacity-100 delay-150' : 'opacity-0'}`}>閉じる</span>
            </button>

            {/* Cases Section (Accordion) */}
            <div className="border-b border-slate-200 overflow-hidden">
              <button
                onClick={() => isHistoryOpen ? setIsCasesExpanded(!isCasesExpanded) : setIsHistoryOpen(true)}
                className={`w-full flex items-center bg-slate-50 hover:bg-slate-100 transition-colors overflow-hidden ${isHistoryOpen ? 'p-4 justify-between' : 'p-3 justify-center'}`}
                title="保存された事例"
              >
                <div className="flex items-center gap-2 text-slate-700 min-w-0 overflow-hidden">
                  <Archive className="w-4 h-4 shrink-0" />
                  <span className={`text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-opacity duration-200 ${isHistoryOpen ? 'opacity-100 delay-150' : 'opacity-0'}`}>保存された事例</span>
                  <span className={`text-[10px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full shrink-0 transition-opacity duration-200 ${isHistoryOpen ? 'opacity-100 delay-150' : 'opacity-0'}`}>{historyList.length}</span>
                </div>
                <div className={`transition-opacity duration-200 ${isHistoryOpen ? 'opacity-100 delay-150' : 'opacity-0'}`}>
                  {isCasesExpanded ? <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
                </div>
              </button>
              {isHistoryOpen && isCasesExpanded && (
                <div className="max-h-[40vh] overflow-y-auto p-3 space-y-2 bg-white">
                  {historyList.map(session => (
                    <div
                      key={session.id}
                      onClick={() => loadSession(session)}
                      className={`
                        group flex items-start gap-3 p-3 rounded-xl cursor-pointer transition-all relative border
                        ${sessionId === session.id
                            ? 'bg-indigo-50 border-indigo-200 shadow-sm'
                            : 'bg-white border-transparent hover:border-slate-200 hover:shadow-sm hover:bg-slate-50'}
                      `}
                    >
                      <div className="mt-1 p-2 rounded-lg shrink-0 bg-slate-100 text-slate-600">
                        <MessageSquareText className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0 pr-6">
                        <h3 className={`text-sm font-bold truncate mb-1 ${sessionId === session.id ? 'text-indigo-900' : 'text-slate-700'}`}>
                          {session.title || '無題の事例'}
                        </h3>
                        <p className="text-[10px] text-slate-400 flex items-center gap-1">
                           <Clock className="w-3 h-3" />
                           {new Date(session.updatedAt).toLocaleDateString()} {new Date(session.updatedAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                        </p>
                      </div>

                      <div className="absolute right-2 top-2 flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-white/80 backdrop-blur rounded p-1">
                        <button
                          onClick={(e) => handleRenameSession(e, session)}
                          className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                          title="名前を変更"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={(e) => handleDeleteSession(e, session.id)}
                          className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded"
                          title="削除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {historyList.length === 0 && (
                    <div className="py-8 flex flex-col items-center justify-center text-slate-400 opacity-50">
                       <FileText className="w-8 h-8 mb-2" />
                       <p className="text-xs text-center">保存された事例はありません。</p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Rules Section (Accordion) */}
            <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <button
                onClick={() => isHistoryOpen ? setIsRulesExpanded(!isRulesExpanded) : setIsHistoryOpen(true)}
                className={`w-full flex items-center bg-slate-50 hover:bg-slate-100 transition-colors border-b border-slate-200 shrink-0 overflow-hidden ${isHistoryOpen ? 'p-4 justify-between' : 'p-3 justify-center'}`}
                title="ルールライブラリ"
              >
                <div className="flex items-center gap-2 text-slate-700 min-w-0 overflow-hidden">
                  <BookMarked className="w-4 h-4 shrink-0" />
                  <span className={`text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-opacity duration-200 ${isHistoryOpen ? 'opacity-100 delay-150' : 'opacity-0'}`}>ルールライブラリ</span>
                  <span className={`text-[10px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full shrink-0 transition-opacity duration-200 ${isHistoryOpen ? 'opacity-100 delay-150' : 'opacity-0'}`}>{rulesList.length}</span>
                  {selectedRuleIds.length > 0 && (
                    <span className={`text-[10px] text-indigo-600 bg-indigo-100 px-2 py-0.5 rounded-full shrink-0 whitespace-nowrap transition-opacity duration-200 ${isHistoryOpen ? 'opacity-100 delay-150' : 'opacity-0'}`}>
                      {selectedRuleIds.length}件選択中
                    </span>
                  )}
                </div>
                <div className={`transition-opacity duration-200 ${isHistoryOpen ? 'opacity-100 delay-150' : 'opacity-0'}`}>
                  {isRulesExpanded ? <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />}
                </div>
              </button>
              {isHistoryOpen && isRulesExpanded && (
                <div className="flex-1 overflow-hidden">
                  <RuleManager
                    rules={rulesList}
                    onRulesChange={refreshRules}
                    selectedRuleIds={selectedRuleIds}
                    onToggleRule={handleToggleRule}
                  />
                </div>
              )}
            </div>
          </div>
          
          {/* Overlay for mobile to close sidebar */}
          {isHistoryOpen && (
             <div 
               className="md:hidden absolute inset-0 -z-10 bg-black/0" 
               onClick={() => setIsHistoryOpen(false)}
             />
          )}
        </aside>

        {/* Main Content Area */}
        <main className="flex-1 overflow-hidden relative w-full bg-slate-50">
           {/* Overlay backdrop when history is open on mobile */}
           {isHistoryOpen && (
             <div 
               className="md:hidden absolute inset-0 bg-black/20 z-20 backdrop-blur-sm transition-opacity"
               onClick={() => setIsHistoryOpen(false)}
             />
           )}

          <div className={`absolute inset-0 transition-opacity duration-300 ${mode === AppMode.CONSULTATION ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'}`}>
            <ConsultationPanel
              key={sessionId}
              sessionId={sessionId}
              onAnalyze={handleAnalyzeText}
              selectedRules={rulesList.filter(r => selectedRuleIds.includes(r.id))}
            />
          </div>
          <div className={`absolute inset-0 transition-opacity duration-300 ${mode === AppMode.STRUCTURE_LAB ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'}`}>
            <StructureLab
              key={sessionId}
              sessionId={sessionId}
              activeStructureId={activeStructureId}
              onActiveIdChange={handleStructureIdChange}
              availableRules={rulesList}
            />
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;