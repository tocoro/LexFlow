import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Send, User, Bot, Sparkles, GitBranch, BookMarked, Building2, Landmark, FileText, ScrollText } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { Message, ChatState, UnifiedProjectData, RegisteredRule, RuleCategory } from '../types';
import { streamChatResponse, RagContext } from '../services/geminiService';
import { getSession, saveSession } from '../services/storageService';
import { Button } from './Button';

const CATEGORY_ICONS: Record<RuleCategory, React.ReactNode> = {
  [RuleCategory.MUNICIPAL]: <Landmark className="w-3 h-3" />,
  [RuleCategory.CORPORATE]: <Building2 className="w-3 h-3" />,
  [RuleCategory.INTERNAL]: <ScrollText className="w-3 h-3" />,
  [RuleCategory.CONTRACT]: <FileText className="w-3 h-3" />,
  [RuleCategory.OTHER]: <BookMarked className="w-3 h-3" />,
};

interface ConsultationPanelProps {
  sessionId: string;
  onAnalyze: (text: string) => void;
  selectedRules?: RegisteredRule[];
}

export const ConsultationPanel: React.FC<ConsultationPanelProps> = ({ sessionId, onAnalyze, selectedRules = [] }) => {
  const [state, setState] = useState<ChatState>({
    messages: [],
    isLoading: false
  });
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  
  // Load session data when sessionId changes
  useEffect(() => {
    const session = getSession(sessionId);
    // Check for PROJECT type as defined in SessionType
    if (session && session.type === 'PROJECT' && session.data) {
      const projectData = session.data as UnifiedProjectData;
      setState(prev => ({ 
          ...prev, 
          messages: projectData.messages || [], 
          isLoading: false 
      }));
    } else {
      // Initialize new session
      setState({
        messages: [
          {
            id: 'welcome',
            role: 'model',
            content: "ようこそ。LexFlowへ。\n私は法律文書の構造化と検索を支援するAIパートナーです。法律に関する疑問があれば、条文や法的論理に基づいて回答します。",
            timestamp: Date.now()
          }
        ],
        isLoading: false
      });
    }
  }, [sessionId]);

  // Auto-save when messages change
  useEffect(() => {
    if (state.messages.length > 0) {
      // Fetch current session to preserve other data (like structures)
      const session = getSession(sessionId);
      if (session) {
        const currentData = session.data || { messages: [], structures: [] };
        const newData = { ...currentData, messages: state.messages };
        saveSession(sessionId, 'PROJECT', newData, session.title);
      }
    }
  }, [state.messages, sessionId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [state.messages]);

  const handleSend = async () => {
    if (!input.trim() || state.isLoading) return;

    const userMsg: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: Date.now()
    };

    setState(prev => ({
      ...prev,
      messages: [...prev.messages, userMsg],
      isLoading: true
    }));
    setInput('');

    const history = state.messages.map(m => ({
      role: m.role,
      parts: [{ text: m.content }]
    }));

    try {
      let responseText = '';
      const botMsgId = (Date.now() + 1).toString();
      
      // Add placeholder bot message
      setState(prev => ({
        ...prev,
        messages: [...prev.messages, { id: botMsgId, role: 'model', content: '', timestamp: Date.now(), isThinking: true }]
      }));

      // Convert selected rules to RAG context
      const ragContexts: RagContext[] = selectedRules.map(rule => ({
        name: rule.name,
        organization: rule.organization,
        content: rule.content
      }));

      await streamChatResponse(history, userMsg.content, (chunk) => {
        responseText += chunk;
        setState(prev => ({
          ...prev,
          messages: prev.messages.map(m =>
            m.id === botMsgId ? { ...m, content: responseText, isThinking: false } : m
          )
        }));
      }, ragContexts);
    } catch (error) {
      console.error(error);
      setState(prev => ({
        ...prev,
        messages: [...prev.messages, { id: 'error', role: 'model', content: "申し訳ありません。エラーが発生しました。もう一度お試しください。", timestamp: Date.now() }]
      }));
    } finally {
      setState(prev => ({ ...prev, isLoading: false }));
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex flex-col h-full max-w-4xl mx-auto w-full p-4 md:p-6">
      <div className="flex-1 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
        {/* RAG Source Indicator */}
        {selectedRules.length > 0 && (
          <div className="px-4 py-2 bg-indigo-50 border-b border-indigo-100 flex items-center gap-2 flex-wrap">
            <span className="text-xs font-medium text-indigo-700 flex items-center gap-1">
              <BookMarked className="w-3 h-3" />
              参照ルール:
            </span>
            {selectedRules.map(rule => (
              <span
                key={rule.id}
                className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-indigo-200 rounded-full text-[10px] font-medium text-indigo-700"
              >
                {CATEGORY_ICONS[rule.category]}
                {rule.name}
              </span>
            ))}
          </div>
        )}

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-6">
          {state.messages.map((msg) => (
            <div key={msg.id} className={`flex gap-4 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              {msg.role === 'model' && (
                <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5 text-slate-700" />
                </div>
              )}
              <div className={`max-w-[85%] rounded-2xl px-5 py-3 text-sm leading-relaxed shadow-sm ${
                msg.role === 'user' 
                  ? 'bg-slate-900 text-white rounded-br-none' 
                  : 'bg-slate-50 text-slate-800 border border-slate-100 rounded-bl-none'
              }`}>
                {msg.isThinking && !msg.content ? (
                  <div className="flex items-center gap-2 text-slate-400">
                    <Sparkles className="w-3 h-3 animate-pulse" />
                    <span className="text-xs">思考中...</span>
                  </div>
                ) : (
                  msg.role === 'user' ? (
                    <div className="whitespace-pre-wrap">{msg.content}</div>
                  ) : (
                    <div className="prose prose-slate prose-sm max-w-none prose-p:my-1 prose-ul:my-1 prose-li:my-0 prose-headings:text-slate-900 prose-headings:font-bold prose-a:text-blue-600 font-serif">
                      <ReactMarkdown 
                        components={{
                          code({node, inline, className, children, ...props}: any) {
                            const match = /language-(\w+)/.exec(className || '');
                            const isLegalBlock = !inline && match && (match[1] === 'law' || match[1] === 'legal');
                            
                            if (isLegalBlock) {
                              return (
                                <div className="not-prose my-3 border border-slate-200 rounded-lg overflow-hidden bg-white shadow-sm">
                                  <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-100 flex items-center justify-between">
                                    <span className="text-xs font-bold text-slate-500 uppercase flex items-center gap-1">
                                      <GitBranch className="w-3 h-3" />
                                      参照条文
                                    </span>
                                    <button 
                                      onClick={() => onAnalyze(String(children).trim())}
                                      className="text-xs bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-2 py-1 rounded-md font-medium transition-colors flex items-center gap-1"
                                    >
                                      <GitBranch className="w-3 h-3" />
                                      構造化ラボで解析
                                    </button>
                                  </div>
                                  <div className="p-3 bg-slate-50/30 text-slate-800 text-sm font-serif leading-relaxed whitespace-pre-wrap">
                                    {children}
                                  </div>
                                </div>
                              );
                            }
                            return <code className={className} {...props}>{children}</code>;
                          }
                        }}
                      >
                        {msg.content}
                      </ReactMarkdown>
                    </div>
                  )
                )}
              </div>
              {msg.role === 'user' && (
                <div className="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-white" />
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="p-4 border-t border-slate-100 bg-slate-50/50">
          <div className="relative flex items-end gap-2 bg-white border border-slate-300 rounded-xl p-2 focus-within:ring-2 focus-within:ring-slate-200 transition-all shadow-sm">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="例: 契約書において、不可抗力免責が認められる条件は何ですか？"
              className="flex-1 max-h-32 min-h-[44px] bg-transparent border-none focus:ring-0 resize-none py-2.5 px-3 text-sm placeholder:text-slate-400 font-medium"
              rows={1}
            />
            <Button 
              onClick={handleSend} 
              disabled={!input.trim() || state.isLoading}
              size="sm"
              className="mb-1 mr-1"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-center text-xs text-slate-400 mt-2">
             AIは誤った情報を生成する可能性があります。重要な法的判断は専門家にご相談ください。
          </p>
        </div>
      </div>
    </div>
  );
};