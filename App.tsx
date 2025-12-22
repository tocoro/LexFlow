import React, { useState, useEffect } from 'react';
import { Header } from './components/Header';
import { ConsultationPanel } from './components/ConsultationPanel';
import { StructureLab } from './components/StructureLab';
import { AppMode, SavedSession, UnifiedProjectData, StructureSessionData } from './types';
import { getSessions, createSessionId, saveSession, deleteSession, updateSessionTitle, getSession } from './services/storageService';
import { MessageSquareText, GitBranch, Trash2, Clock, Edit2, Archive, FileText } from 'lucide-react';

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

function App() {
  const [mode, setMode] = useState<AppMode>(AppMode.CONSULTATION);
  const [sessionId, setSessionId] = useState<string>('');
  const [activeStructureId, setActiveStructureId] = useState<string | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyList, setHistoryList] = useState<SavedSession[]>([]);

  // Init session on mount
  useEffect(() => {
    refreshHistory();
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
    
    setIsHistoryOpen(false);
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
      title: '参照条文解析',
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
        toggleHistory={() => setIsHistoryOpen(!isHistoryOpen)}
        isHistoryOpen={isHistoryOpen}
      />
      
      <div className="flex flex-1 overflow-hidden relative">
        {/* History Sidebar (Drawer) */}
        <aside 
          className={`
            absolute md:static inset-y-0 left-0 z-30
            w-72 bg-white border-r border-slate-200 transform transition-transform duration-300 ease-in-out
            ${isHistoryOpen ? 'translate-x-0 shadow-xl md:shadow-none' : '-translate-x-full md:w-0 md:border-none'}
          `}
        >
          <div className="h-full flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
               <div className="flex items-center gap-2 text-slate-700">
                  <Archive className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-wider">保存された事例</span>
               </div>
               <span className="text-[10px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">{historyList.length}</span>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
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
                  <div className={`
                    mt-1 p-2 rounded-lg shrink-0 bg-slate-100 text-slate-600
                  `}>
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
                  
                  {/* Action Buttons (Visible on Hover) */}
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
                <div className="h-full flex flex-col items-center justify-center text-slate-400 p-4 opacity-50">
                   <FileText className="w-8 h-8 mb-2" />
                   <p className="text-xs text-center">保存された事例はありません。<br/>新しい相談を始めましょう。</p>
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
            />
          </div>
          <div className={`absolute inset-0 transition-opacity duration-300 ${mode === AppMode.STRUCTURE_LAB ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'}`}>
            <StructureLab 
              key={sessionId} 
              sessionId={sessionId}
              activeStructureId={activeStructureId}
              onActiveIdChange={handleStructureIdChange}
            />
          </div>
        </main>
      </div>
    </div>
  );
}

export default App;