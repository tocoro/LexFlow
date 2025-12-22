import React, { useState, useRef } from 'react';
import { RegisteredRule, RuleCategory } from '../types';
import { getRules, saveRule, deleteRule } from '../services/storageService';
import { BookMarked, Plus, Trash2, Edit2, Upload, Building2, Landmark, FileText, ScrollText, X, Check } from 'lucide-react';

const CATEGORY_INFO: Record<RuleCategory, { label: string; icon: React.ReactNode; color: string }> = {
  [RuleCategory.MUNICIPAL]: { label: '条例', icon: <Landmark className="w-3 h-3" />, color: 'text-blue-600 bg-blue-50' },
  [RuleCategory.CORPORATE]: { label: '社内規程', icon: <Building2 className="w-3 h-3" />, color: 'text-emerald-600 bg-emerald-50' },
  [RuleCategory.INTERNAL]: { label: '内部規則', icon: <ScrollText className="w-3 h-3" />, color: 'text-amber-600 bg-amber-50' },
  [RuleCategory.CONTRACT]: { label: '契約・約款', icon: <FileText className="w-3 h-3" />, color: 'text-purple-600 bg-purple-50' },
  [RuleCategory.OTHER]: { label: 'その他', icon: <BookMarked className="w-3 h-3" />, color: 'text-slate-600 bg-slate-50' },
};

interface RuleManagerProps {
  rules: RegisteredRule[];
  onRulesChange: () => void;
  selectedRuleIds: string[];
  onToggleRule: (id: string) => void;
}

export const RuleManager: React.FC<RuleManagerProps> = ({
  rules,
  onRulesChange,
  selectedRuleIds,
  onToggleRule
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    name: '',
    organization: '',
    category: RuleCategory.CORPORATE,
    content: ''
  });
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const text = await file.text();
      setFormData(prev => ({
        ...prev,
        name: prev.name || file.name.replace(/\.[^/.]+$/, ''),
        content: text
      }));
      setIsAdding(true);
    } catch (err) {
      console.error('Failed to read file:', err);
      alert('ファイルの読み込みに失敗しました');
    }

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSave = () => {
    if (!formData.name.trim() || !formData.content.trim()) {
      alert('ルール名と内容は必須です');
      return;
    }

    saveRule({
      id: editingId || undefined,
      name: formData.name.trim(),
      organization: formData.organization.trim(),
      category: formData.category,
      content: formData.content.trim()
    });

    resetForm();
    onRulesChange();
  };

  const handleEdit = (rule: RegisteredRule) => {
    setFormData({
      name: rule.name,
      organization: rule.organization,
      category: rule.category,
      content: rule.content
    });
    setEditingId(rule.id);
    setIsAdding(true);
  };

  const handleDelete = (id: string) => {
    if (confirm('このルールを削除しますか？')) {
      deleteRule(id);
      onRulesChange();
    }
  };

  const resetForm = () => {
    setFormData({ name: '', organization: '', category: RuleCategory.CORPORATE, content: '' });
    setIsAdding(false);
    setEditingId(null);
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
        <div className="flex items-center gap-2 text-slate-700">
          <BookMarked className="w-4 h-4" />
          <span className="text-xs font-bold uppercase tracking-wider">ルールライブラリ</span>
        </div>
        <span className="text-[10px] text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">{rules.length}</span>
      </div>

      {/* Add/Edit Form */}
      {isAdding ? (
        <div className="p-3 border-b border-slate-200 bg-white space-y-2">
          <input
            type="text"
            placeholder="ルール名（例：就業規則）"
            value={formData.name}
            onChange={e => setFormData(prev => ({ ...prev, name: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <input
            type="text"
            placeholder="組織名（例：株式会社〇〇）"
            value={formData.organization}
            onChange={e => setFormData(prev => ({ ...prev, organization: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <select
            value={formData.category}
            onChange={e => setFormData(prev => ({ ...prev, category: e.target.value as RuleCategory }))}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {Object.entries(CATEGORY_INFO).map(([key, { label }]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
          <textarea
            placeholder="ルールの内容を入力またはペースト..."
            value={formData.content}
            onChange={e => setFormData(prev => ({ ...prev, content: e.target.value }))}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500 h-32 resize-none"
          />
          <div className="flex gap-2">
            <button
              onClick={handleSave}
              className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-indigo-600 text-white text-xs font-medium rounded-lg hover:bg-indigo-700"
            >
              <Check className="w-3 h-3" />
              {editingId ? '更新' : '登録'}
            </button>
            <button
              onClick={resetForm}
              className="px-3 py-2 text-slate-600 text-xs font-medium rounded-lg hover:bg-slate-100"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      ) : (
        <div className="p-3 border-b border-slate-200 flex gap-2">
          <button
            onClick={() => setIsAdding(true)}
            className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-indigo-50 text-indigo-700 text-xs font-medium rounded-lg hover:bg-indigo-100"
          >
            <Plus className="w-3 h-3" />
            手動追加
          </button>
          <label className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-slate-100 text-slate-700 text-xs font-medium rounded-lg hover:bg-slate-200 cursor-pointer">
            <Upload className="w-3 h-3" />
            ファイル
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.pdf"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>
      )}

      {/* Rule List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {rules.map(rule => {
          const catInfo = CATEGORY_INFO[rule.category];
          const isSelected = selectedRuleIds.includes(rule.id);

          return (
            <div
              key={rule.id}
              className={`
                group p-3 rounded-xl border transition-all cursor-pointer
                ${isSelected
                  ? 'bg-indigo-50 border-indigo-200 shadow-sm'
                  : 'bg-white border-transparent hover:border-slate-200 hover:shadow-sm'}
              `}
              onClick={() => onToggleRule(rule.id)}
            >
              <div className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => onToggleRule(rule.id)}
                  onClick={e => e.stopPropagation()}
                  className="mt-1 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${catInfo.color}`}>
                      {catInfo.icon}
                      {catInfo.label}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-700 truncate">{rule.name}</h3>
                  {rule.organization && (
                    <p className="text-[10px] text-slate-400 truncate">{rule.organization}</p>
                  )}
                </div>
                <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={e => { e.stopPropagation(); handleEdit(rule); }}
                    className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded"
                  >
                    <Edit2 className="w-3 h-3" />
                  </button>
                  <button
                    onClick={e => { e.stopPropagation(); handleDelete(rule.id); }}
                    className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {rules.length === 0 && (
          <div className="h-32 flex flex-col items-center justify-center text-slate-400 opacity-50">
            <BookMarked className="w-8 h-8 mb-2" />
            <p className="text-xs text-center">ルールを登録して<br/>RAG検索に活用</p>
          </div>
        )}
      </div>
    </div>
  );
};
