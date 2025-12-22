import React, { useRef, useState, useEffect } from 'react';
import { LogicNode, NodeType } from '../types';
import { Type, GitCommit, ArrowRightCircle, AlertCircle, BookOpen, Plus, Trash2, X, Move, Minus, Search } from 'lucide-react';

interface VisualStructureEditorProps {
  rootNode: LogicNode;
  onUpdate: (id: string, newContent: string) => void;
  onAdd: (parentId: string, type: NodeType) => void;
  onDelete: (id: string) => void;
}

// Layout Calculation Constants
const NODE_WIDTH = 220;
const NODE_HEIGHT_BASE = 80;
const HORIZONTAL_GAP = 80;
const VERTICAL_GAP = 20;

interface ComputedNode {
  data: LogicNode;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface ComputedEdge {
  source: ComputedNode;
  target: ComputedNode;
}

export const VisualStructureEditor: React.FC<VisualStructureEditorProps> = ({ rootNode, onUpdate, onAdd, onDelete }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Viewport State
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 50, y: 50 });
  const [isDragging, setIsDragging] = useState(false);
  const [lastMouse, setLastMouse] = useState({ x: 0, y: 0 });

  // Computed layout state
  const [nodes, setNodes] = useState<ComputedNode[]>([]);
  const [edges, setEdges] = useState<ComputedEdge[]>([]);

  // Editing State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [activeMenuId, setActiveMenuId] = useState<string | null>(null);

  // --- Layout Algorithm ---
  useEffect(() => {
    // Flatten logic
    const computedNodes: ComputedNode[] = [];
    const computedEdges: ComputedEdge[] = [];
    
    // Recursive function to determine tree dimensions and vertical leaf slots
    let leafCounter = 0;
    
    const assignCoordinates = (node: LogicNode, depth: number): { yCenter: number, leafCount: number } => {
      const isLeaf = node.children.length === 0;
      let yCenter = 0;
      let myLeafCount = 0;

      if (isLeaf) {
        yCenter = leafCounter * (NODE_HEIGHT_BASE + VERTICAL_GAP);
        leafCounter++;
        myLeafCount = 1;
      } else {
        let firstChildY = 0;
        let lastChildY = 0;
        
        node.children.forEach((child, index) => {
           const childMetrics = assignCoordinates(child, depth + 1);
           myLeafCount += childMetrics.leafCount;
           if (index === 0) firstChildY = childMetrics.yCenter;
           if (index === node.children.length - 1) lastChildY = childMetrics.yCenter;
           
           // Create Edge (will be pushed later after parent node is created)
           // We need reference to parent computed node, but we haven't created it yet.
           // So we store logic here or do a second pass.
        });
        
        yCenter = (firstChildY + lastChildY) / 2;
      }

      const x = depth * (NODE_WIDTH + HORIZONTAL_GAP);
      const computed: ComputedNode = {
        data: node,
        x,
        y: yCenter,
        width: NODE_WIDTH,
        height: NODE_HEIGHT_BASE
      };
      
      computedNodes.push(computed);
      return { yCenter, leafCount: myLeafCount };
    };

    assignCoordinates(rootNode, 0);

    // Second pass to build edges (now that we have positions)
    const nodeMap = new Map(computedNodes.map(n => [n.data.id, n]));
    computedNodes.forEach(source => {
      source.data.children.forEach(child => {
        const target = nodeMap.get(child.id);
        if (target) {
          computedEdges.push({ source, target });
        }
      });
    });

    setNodes(computedNodes);
    setEdges(computedEdges);
  }, [rootNode]);

  // --- Interactions ---

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const s = Math.exp(-e.deltaY * 0.002);
      setScale(prev => Math.min(Math.max(0.1, prev * s), 4));
    } else {
       // Pan on normal scroll if desired, or just standard scroll
       setOffset(prev => ({ x: prev.x - e.deltaX, y: prev.y - e.deltaY }));
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    // Only drag if clicking background or non-interactive parts
    if ((e.target as HTMLElement).closest('.node-interactive')) return;
    setIsDragging(true);
    setLastMouse({ x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      const dx = e.clientX - lastMouse.x;
      const dy = e.clientY - lastMouse.y;
      setOffset(prev => ({ x: prev.x + dx, y: prev.y + dy }));
      setLastMouse({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseUp = () => setIsDragging(false);

  // --- Node Rendering Helpers ---

  const getNodeColor = (type: NodeType) => {
    switch (type) {
      case NodeType.CONDITION: return 'bg-amber-50 border-amber-200 text-amber-900';
      case NodeType.EFFECT: return 'bg-emerald-50 border-emerald-200 text-emerald-900';
      case NodeType.EXCEPTION: return 'bg-rose-50 border-rose-200 text-rose-900';
      case NodeType.RULE: return 'bg-indigo-50 border-indigo-200 text-indigo-900';
      case NodeType.DEFINITION: return 'bg-slate-50 border-slate-200 text-slate-900';
      default: return 'bg-white border-slate-200 text-slate-900';
    }
  };

  const getNodeIcon = (type: NodeType) => {
      switch (type) {
        case NodeType.ROOT: return <BookOpen className="w-3 h-3 opacity-50" />;
        case NodeType.RULE: return <Type className="w-3 h-3 text-indigo-500" />;
        case NodeType.CONDITION: return <GitCommit className="w-3 h-3 text-amber-500" />;
        case NodeType.EFFECT: return <ArrowRightCircle className="w-3 h-3 text-emerald-500" />;
        case NodeType.EXCEPTION: return <AlertCircle className="w-3 h-3 text-rose-500" />;
        default: return <Type className="w-3 h-3 text-slate-400" />;
      }
    };

  const handleStartEdit = (node: LogicNode) => {
    setEditingId(node.id);
    setEditingContent(node.content);
    setActiveMenuId(null);
  };

  const handleFinishEdit = () => {
    if (editingId) {
      onUpdate(editingId, editingContent);
      setEditingId(null);
    }
  };

  const handleAdd = (parentId: string, type: NodeType) => {
    onAdd(parentId, type);
    setActiveMenuId(null);
  };

  return (
    <div 
      className="w-full h-full bg-slate-50 relative overflow-hidden cursor-grab active:cursor-grabbing select-none"
      ref={containerRef}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
    >
      {/* Controls Overlay */}
      <div className="absolute bottom-4 right-4 z-50 flex flex-col gap-2 bg-white/90 backdrop-blur shadow-lg rounded-lg p-1 border border-slate-200">
        <button onClick={() => setScale(s => Math.min(s * 1.2, 4))} className="p-2 hover:bg-slate-100 rounded text-slate-600"><Plus className="w-4 h-4" /></button>
        <div className="text-xs text-center font-mono text-slate-400">{Math.round(scale * 100)}%</div>
        <button onClick={() => setScale(s => Math.max(s * 0.8, 0.1))} className="p-2 hover:bg-slate-100 rounded text-slate-600"><Minus className="w-4 h-4" /></button>
        <button onClick={() => { setScale(1); setOffset({x: 50, y: 50}); }} className="p-2 hover:bg-slate-100 rounded text-slate-600"><Move className="w-4 h-4" /></button>
      </div>

      <div 
        className="transform-origin-0-0 transition-transform duration-75"
        style={{ transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})` }}
      >
        {/* Edges Layer (SVG) */}
        <svg className="absolute top-0 left-0 pointer-events-none" style={{ width: 10000, height: 10000, overflow: 'visible' }}>
          {edges.map((edge, idx) => {
            const startX = edge.source.x + edge.source.width;
            const startY = edge.source.y + edge.source.height / 2;
            const endX = edge.target.x;
            const endY = edge.target.y + edge.target.height / 2;
            const c1x = startX + HORIZONTAL_GAP / 2;
            const c1y = startY;
            const c2x = endX - HORIZONTAL_GAP / 2;
            const c2y = endY;
            const d = `M ${startX} ${startY} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${endX} ${endY}`;
            
            return (
              <path 
                key={idx} 
                d={d} 
                fill="none" 
                stroke="#cbd5e1" 
                strokeWidth="2" 
              />
            );
          })}
        </svg>

        {/* Nodes Layer (HTML) */}
        {nodes.map((node) => (
          <div
            key={node.data.id}
            className={`absolute node-interactive flex flex-col rounded-lg border shadow-sm transition-shadow hover:shadow-md ${getNodeColor(node.data.type)}`}
            style={{
              left: node.x,
              top: node.y,
              width: node.width,
              minHeight: node.height, // Allow expansion
            }}
          >
            {/* Header / Type */}
            <div className="flex items-center justify-between px-2 py-1 border-b border-black/5 bg-black/5 rounded-t-lg">
              <div className="flex items-center gap-1.5">
                {getNodeIcon(node.data.type)}
                <span className="text-[10px] font-bold uppercase tracking-wide opacity-70">{node.data.type}</span>
              </div>
              
              {/* Menu Trigger */}
              <div className="relative">
                <button 
                  onClick={(e) => { e.stopPropagation(); setActiveMenuId(activeMenuId === node.data.id ? null : node.data.id); }}
                  className="p-1 hover:bg-black/10 rounded"
                >
                  <Plus className="w-3 h-3" />
                </button>
                {activeMenuId === node.data.id && (
                    <div className="absolute left-full top-0 ml-2 z-50 bg-white rounded-lg shadow-xl border border-slate-200 p-1 flex flex-col gap-1 w-32 animate-in fade-in zoom-in-95 duration-200 origin-top-left">
                        <button onClick={() => handleAdd(node.data.id, NodeType.CONDITION)} className="text-[10px] px-2 py-1 hover:bg-slate-100 rounded text-left">Add Condition</button>
                        <button onClick={() => handleAdd(node.data.id, NodeType.EFFECT)} className="text-[10px] px-2 py-1 hover:bg-slate-100 rounded text-left">Add Effect</button>
                        <button onClick={() => handleAdd(node.data.id, NodeType.EXCEPTION)} className="text-[10px] px-2 py-1 hover:bg-slate-100 rounded text-left">Add Exception</button>
                        {node.data.type !== NodeType.ROOT && (
                            <button 
                                onClick={() => { if(confirm('Delete?')) onDelete(node.data.id); }} 
                                className="text-[10px] px-2 py-1 hover:bg-rose-50 text-rose-600 rounded text-left flex items-center gap-1 border-t border-slate-100 mt-1"
                            >
                                <Trash2 className="w-3 h-3" /> Delete Node
                            </button>
                        )}
                    </div>
                )}
              </div>
            </div>

            {/* Content Body */}
            <div className="p-2 flex-1 cursor-text" onDoubleClick={() => handleStartEdit(node.data)}>
              {editingId === node.data.id ? (
                <textarea
                  className="w-full h-full min-h-[40px] bg-white/50 text-xs p-1 outline-none resize-none rounded"
                  value={editingContent}
                  onChange={(e) => setEditingContent(e.target.value)}
                  onBlur={handleFinishEdit}
                  autoFocus
                  onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) handleFinishEdit(); }}
                />
              ) : (
                <p className="text-xs font-serif leading-snug break-words">
                  {node.data.content}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};