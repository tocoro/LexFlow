import React, { useState } from 'react';
import { LogicNode, NodeType } from '../types';
import { ChevronRight, ChevronDown, Type, GitCommit, AlertCircle, ArrowRightCircle, BookOpen, Trash2, Plus, X } from 'lucide-react';

interface NodeItemProps {
  node: LogicNode;
  onUpdate: (id: string, newContent: string) => void;
  onAdd: (parentId: string, type: NodeType) => void;
  onDelete: (id: string) => void;
  level?: number;
}

export const NodeItem: React.FC<NodeItemProps> = ({ node, onUpdate, onAdd, onDelete, level = 0 }) => {
  const [isExpanded, setIsExpanded] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(node.content);
  const [showAddMenu, setShowAddMenu] = useState(false);

  const handleSave = () => {
    onUpdate(node.id, editValue);
    setIsEditing(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSave();
  };

  const getNodeIcon = (type: NodeType) => {
    switch (type) {
      case NodeType.ROOT: return <BookOpen className="w-4 h-4 text-slate-500" />;
      case NodeType.RULE: return <Type className="w-4 h-4 text-indigo-500" />;
      case NodeType.CONDITION: return <GitCommit className="w-4 h-4 text-amber-500" />;
      case NodeType.EFFECT: return <ArrowRightCircle className="w-4 h-4 text-emerald-500" />;
      case NodeType.EXCEPTION: return <AlertCircle className="w-4 h-4 text-rose-500" />;
      default: return <Type className="w-4 h-4 text-slate-400" />;
    }
  };

  const getNodeLabel = (type: NodeType) => {
    switch (type) {
      case NodeType.ROOT: return '条文全体 / ルート';
      case NodeType.RULE: return '原則 / ルール';
      case NodeType.CONDITION: return '要件 (Condition)';
      case NodeType.EFFECT: return '法的効果 (Effect)';
      case NodeType.EXCEPTION: return '例外 (Exception)';
      case NodeType.DEFINITION: return '定義 (Definition)';
      default: return type;
    }
  };

  const getNodeColor = (type: NodeType) => {
    switch (type) {
      case NodeType.CONDITION: return 'border-l-amber-200 bg-amber-50/30';
      case NodeType.EFFECT: return 'border-l-emerald-200 bg-emerald-50/30';
      case NodeType.EXCEPTION: return 'border-l-rose-200 bg-rose-50/30';
      case NodeType.RULE: return 'border-l-indigo-200 bg-indigo-50/30';
      default: return 'border-l-slate-200';
    }
  };

  const handleAddItem = (type: NodeType) => {
    onAdd(node.id, type);
    setShowAddMenu(false);
    setIsExpanded(true); // Auto expand to show new child
  };

  return (
    <div className={`ml-${level > 0 ? 4 : 0} mt-2`}>
      <div className={`group relative flex items-start gap-2 p-2 rounded-lg border-l-2 transition-all ${getNodeColor(node.type)} hover:bg-slate-100 pr-24`}>
        <button 
          onClick={() => setIsExpanded(!isExpanded)}
          className={`mt-1 p-0.5 rounded hover:bg-black/5 ${node.children.length === 0 ? 'invisible' : ''}`}
        >
          {isExpanded ? <ChevronDown className="w-3 h-3 text-slate-400" /> : <ChevronRight className="w-3 h-3 text-slate-400" />}
        </button>
        
        <div className="mt-1" title={node.type}>
          {getNodeIcon(node.type)}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-0.5">
             <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">{getNodeLabel(node.type)}</span>
          </div>
          
          {isEditing ? (
            <div className="flex gap-2">
              <input
                autoFocus
                className="flex-1 bg-white border border-slate-300 rounded px-2 py-1 text-sm focus:ring-2 focus:ring-slate-200 outline-none"
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={handleSave}
                onKeyDown={handleKeyDown}
              />
            </div>
          ) : (
            <p 
              onClick={() => setIsEditing(true)}
              className="text-sm text-slate-800 font-medium cursor-text hover:text-blue-700 font-serif leading-relaxed"
            >
              {node.content}
            </p>
          )}
        </div>

        {/* Tool Palette (Visible on Hover) - Added z-index 50 */}
        <div className="absolute right-2 top-2 z-50 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity bg-white/90 backdrop-blur-sm p-1 rounded-md shadow-sm border border-slate-200">
           {node.type !== NodeType.ROOT && (
             <button 
              onClick={() => {
                if(confirm('このノードを削除しますか？')) onDelete(node.id);
              }} 
              className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded transition-colors"
              title="削除"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
           )}
           <div className="relative">
             <button 
                onClick={() => setShowAddMenu(!showAddMenu)} 
                className={`p-1.5 rounded transition-colors ${showAddMenu ? 'bg-indigo-100 text-indigo-600' : 'text-slate-400 hover:text-indigo-600 hover:bg-indigo-50'}`}
                title="子ノードを追加"
             >
               {showAddMenu ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
             </button>

             {/* Add Type Menu */}
             {showAddMenu && (
               <div className="absolute right-0 top-full mt-1 z-50 bg-white rounded-lg shadow-xl border border-slate-200 p-1 flex flex-col gap-1 min-w-[140px] animate-in slide-in-from-top-2 fade-in duration-200">
                 <span className="text-[10px] font-bold text-slate-400 px-2 py-1">追加する要素を選択:</span>
                 <button onClick={() => handleAddItem(NodeType.CONDITION)} className="flex items-center gap-2 px-2 py-1.5 text-xs text-slate-700 hover:bg-amber-50 hover:text-amber-700 rounded text-left">
                   <GitCommit className="w-3 h-3 text-amber-500" /> 要件 (Condition)
                 </button>
                 <button onClick={() => handleAddItem(NodeType.EFFECT)} className="flex items-center gap-2 px-2 py-1.5 text-xs text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 rounded text-left">
                   <ArrowRightCircle className="w-3 h-3 text-emerald-500" /> 法的効果 (Effect)
                 </button>
                 <button onClick={() => handleAddItem(NodeType.EXCEPTION)} className="flex items-center gap-2 px-2 py-1.5 text-xs text-slate-700 hover:bg-rose-50 hover:text-rose-700 rounded text-left">
                   <AlertCircle className="w-3 h-3 text-rose-500" /> 例外 (Exception)
                 </button>
                 <button onClick={() => handleAddItem(NodeType.RULE)} className="flex items-center gap-2 px-2 py-1.5 text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 rounded text-left">
                   <Type className="w-3 h-3 text-indigo-500" /> 原則 (Rule)
                 </button>
                 <button onClick={() => handleAddItem(NodeType.DEFINITION)} className="flex items-center gap-2 px-2 py-1.5 text-xs text-slate-700 hover:bg-slate-50 hover:text-slate-700 rounded text-left">
                   <BookOpen className="w-3 h-3 text-slate-500" /> 定義 (Definition)
                 </button>
               </div>
             )}
           </div>
        </div>
      </div>

      {isExpanded && node.children.length > 0 && (
        <div className="border-l border-slate-200 ml-3.5 pl-1">
          {node.children.map(child => (
            <NodeItem 
              key={child.id} 
              node={child} 
              onUpdate={onUpdate} 
              onAdd={onAdd}
              onDelete={onDelete}
              level={level + 1} 
            />
          ))}
        </div>
      )}
    </div>
  );
};