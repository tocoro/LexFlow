import React, { useState, useEffect } from 'react';
import { Scale, GitBranch, MessageSquareText, Key, Library, Plus, Network } from 'lucide-react';
import { AppMode } from '../types';

interface HeaderProps {
  currentMode: AppMode;
  onSwitchMode: (mode: AppMode) => void;
  onCreateNew: () => void;
  toggleHistory: () => void;
  isHistoryOpen: boolean;
}

export const Header: React.FC<HeaderProps> = ({ currentMode, onSwitchMode, onCreateNew, toggleHistory, isHistoryOpen }) => {
  const [apiKey, setApiKey] = useState('');
  const [showInput, setShowInput] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem('gemini_api_key');
    if (stored) {
      setApiKey(stored);
    }
  }, []);

  const handleKeyChange = (val: string) => {
    setApiKey(val);
    localStorage.setItem('gemini_api_key', val);
  };

  return (
    <header className="bg-white border-b border-slate-200 px-4 md:px-6 py-3 flex items-center justify-between shrink-0 z-20 relative">
      <div className="flex items-center gap-3">
        <button 
          onClick={toggleHistory}
          className={`p-2 rounded-lg transition-colors flex items-center gap-2 ${isHistoryOpen ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:bg-slate-50'}`}
          title="事例ライブラリを表示"
        >
          <Library className="w-5 h-5" />
          <span className="text-xs font-bold hidden sm:block">事例一覧</span>
        </button>
        <div className="flex items-center gap-2 hidden md:flex ml-2">
          <div className="bg-slate-900 p-1.5 rounded-lg">
            <Scale className="w-4 h-4 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-slate-900 tracking-tight leading-none">LexFlow</h1>
          </div>
        </div>
      </div>

      <div className="absolute left-1/2 -translate-x-1/2 flex items-center gap-2">
        <nav className="flex bg-slate-100 p-1 rounded-lg">
          <button
            onClick={() => onSwitchMode(AppMode.CONSULTATION)}
            className={`flex items-center gap-2 px-3 md:px-4 py-1.5 rounded-md text-xs md:text-sm font-medium transition-all ${
              currentMode === AppMode.CONSULTATION
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
            <MessageSquareText className="w-3 h-3 md:w-4 md:h-4" />
            <span className="hidden md:inline">法務相談</span>
            <span className="md:hidden">相談</span>
          </button>
          <button
            onClick={() => onSwitchMode(AppMode.STRUCTURE_LAB)}
            className={`flex items-center gap-2 px-3 md:px-4 py-1.5 rounded-md text-xs md:text-sm font-medium transition-all ${
              currentMode === AppMode.STRUCTURE_LAB
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-900'
            }`}
          >
             <Network className="w-3 h-3 md:w-4 md:h-4" />
            <span className="hidden md:inline">構造ラボ</span>
            <span className="md:hidden">ラボ</span>
          </button>
        </nav>

        <button 
          onClick={onCreateNew}
          className="bg-slate-900 hover:bg-slate-800 text-white p-2 rounded-lg shadow-sm transition-colors flex items-center gap-1"
          title="新規作成"
        >
           <Plus className="w-4 h-4" />
           <span className="text-xs font-bold hidden sm:inline pr-1">新規</span>
        </button>
      </div>
      
      <div className="flex items-center gap-2">
         <div className={`transition-all duration-300 overflow-hidden ${showInput ? 'w-32 md:w-48 opacity-100' : 'w-0 opacity-0'}`}>
            <input 
              type="password"
              value={apiKey}
              onChange={(e) => handleKeyChange(e.target.value)}
              placeholder="Gemini API Key"
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded px-2 py-1.5 focus:ring-2 focus:ring-slate-900 outline-none placeholder:text-slate-400"
            />
         </div>
         <button 
           onClick={() => setShowInput(!showInput)}
           className={`p-2 rounded-lg transition-colors ${showInput || apiKey ? 'text-slate-900 bg-slate-100' : 'text-slate-400 hover:text-slate-600'}`}
           title="設定 / APIキー"
         >
           <Key className="w-4 h-4" />
         </button>
      </div>
    </header>
  );
};