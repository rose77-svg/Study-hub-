import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, MessageSquare, Highlighter, Pin, Trash2, Send, ChevronLeft, ChevronRight, MousePointer } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { formatRelativeTime } from '@/lib/utils';
import Avatar from '@/components/ui/Avatar';
import Spinner from '@/components/ui/Spinner';

export default function PdfAnnotationPage() {
  const { groupId, resourceId } = useParams();
  const navigate = useNavigate();
  const { user, profile } = useAuth();
  const [resource, setResource] = useState(null);
  const [annotations, setAnnotations] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Tools: 'select' (scroll & drag mode), 'highlight', 'note', 'pin'
  const [tool, setTool] = useState('select'); 
  const [color, setColor] = useState('#fde047');
  const [selectedAnno, setSelectedAnno] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  
  // Drag / Resize State
  const [draggingAnno, setDraggingAnno] = useState(null);
  const [resizingAnno, setResizingAnno] = useState(null);
  const dragStartPos = useRef({ x: 0, y: 0, origX: 0, origY: 0, origW: 0, origH: 0 });

  const containerRef = useRef(null);

  useEffect(() => {
    if (!resourceId) return;

    supabase
      .from('resources')
      .select('*')
      .eq('id', resourceId)
      .maybeSingle()
      .then(({ data }) => setResource(data));

    async function loadAnnotations() {
      const { data: rawAnnos } = await supabase
        .from('annotations')
        .select('*')
        .eq('resource_id', resourceId)
        .order('created_at', { ascending: true });

      const annos = rawAnnos || [];
      const userIds = Array.from(new Set(annos.map((a) => a.user_id).filter(Boolean)));

      let profileMap = {};
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from('profiles')
          .select('*')
          .in('id', userIds);

        (profiles || []).forEach((p) => {
          profileMap[p.id] = p;
        });
      }

      setAnnotations(
        annos.map((a) => ({
          ...a,
          profile: profileMap[a.user_id] || { full_name: 'Member' },
        }))
      );
      setLoading(false);
    }

    loadAnnotations();

    const channel = supabase
      .channel(`annotations:${resourceId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'annotations', filter: `resource_id=eq.${resourceId}` },
        async (payload) => {
          const a = payload.new;
          const { data: prof } = await supabase.from('profiles').select('*').eq('id', a.user_id).maybeSingle();
          setAnnotations((prev) => {
            if (prev.some((x) => x.id === a.id)) return prev;
            return [...prev, { ...a, profile: prof || { full_name: 'Member' } }];
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'annotations', filter: `resource_id=eq.${resourceId}` },
        (payload) => {
          const updated = payload.new;
          setAnnotations((prev) => prev.map((a) => (a.id === updated.id ? { ...a, ...updated } : a)));
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'annotations', filter: `resource_id=eq.${resourceId}` },
        (payload) => setAnnotations((prev) => prev.filter((a) => a.id !== payload.old.id))
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [resourceId]);

  // Click handler to place NEW annotations
  async function handleCanvasClick(e) {
    if (tool === 'select' || draggingAnno || resizingAnno) return;
    if (!resourceId || !user || !containerRef.current) return;
    if (!e.target.classList.contains('pdf-overlay')) return;

    const rect = containerRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;

    const w = tool === 'highlight' ? 0.25 : 0.03;
    const h = tool === 'highlight' ? 0.04 : 0.03;

    const { data } = await supabase
      .from('annotations')
      .insert({
        resource_id: resourceId,
        user_id: user.id,
        page: currentPage,
        x,
        y,
        width: w,
        height: h,
        type: tool,
        color,
        content: tool === 'note' ? 'New note...' : '',
      })
      .select()
      .single();

    if (data) {
      setAnnotations((prev) => [...prev, { ...data, profile: profile || { full_name: 'You' } }]);
      setSelectedAnno(data.id);
      setTool('select'); // Auto switch back to Select/Scroll mode
    }
  }

  // --- DRAG AND RESIZE HANDLERS ---
  const handleMouseDown = (e, anno, isResize = false) => {
    e.stopPropagation();
    setSelectedAnno(anno.id);
    dragStartPos.current = {
      x: e.clientX,
      y: e.clientY,
      origX: anno.x,
      origY: anno.y,
      origW: anno.width,
      origH: anno.height,
    };

    if (isResize) {
      setResizingAnno(anno);
    } else {
      setDraggingAnno(anno);
    }
  };

  const handleMouseMove = (e) => {
    if (!containerRef.current || (!draggingAnno && !resizingAnno)) return;

    const rect = containerRef.current.getBoundingClientRect();
    const deltaX = (e.clientX - dragStartPos.current.x) / rect.width;
    const deltaY = (e.clientY - dragStartPos.current.y) / rect.height;

    if (draggingAnno) {
      const newX = Math.max(0, Math.min(1 - draggingAnno.width, dragStartPos.current.origX + deltaX));
      const newY = Math.max(0, Math.min(1 - draggingAnno.height, dragStartPos.current.origY + deltaY));

      setAnnotations((prev) =>
        prev.map((a) => (a.id === draggingAnno.id ? { ...a, x: newX, y: newY } : a))
      );
    } else if (resizingAnno) {
      const newW = Math.max(0.05, dragStartPos.current.origW + deltaX);
      const newH = Math.max(0.02, dragStartPos.current.origH + deltaY);

      setAnnotations((prev) =>
        prev.map((a) => (a.id === resizingAnno.id ? { ...a, width: newW, height: newH } : a))
      );
    }
  };

  const handleMouseUp = async () => {
    const activeAnno = draggingAnno || resizingAnno;
    if (!activeAnno) return;

    const current = annotations.find((a) => a.id === activeAnno.id);
    if (current) {
      await supabase
        .from('annotations')
        .update({ x: current.x, y: current.y, width: current.width, height: current.height })
        .eq('id', current.id);
    }

    setDraggingAnno(null);
    setResizingAnno(null);
  };

  async function deleteAnnotation(id) {
    await supabase.from('annotations').delete().eq('id', id);
    setAnnotations((prev) => prev.filter((a) => a.id !== id));
    setSelectedAnno(null);
  }

  const visibleTopAnnotations = annotations.filter((a) => !a.parent_id && (a.page === currentPage || !a.page));

  if (loading) return <div className="flex justify-center py-12"><Spinner size={24} /></div>;
  if (!resource) return <div className="text-center py-12"><p className="text-ink-500">Resource not found</p><Link to={`/app/groups/${groupId}`} className="text-brand-600">Go back</Link></div>;

  const isImage = resource.file_type?.startsWith('image/');

  return (
    <div
      className="max-w-6xl mx-auto space-y-4 select-none"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      <button onClick={() => navigate(`/app/groups/${groupId}/resources`)} className="inline-flex items-center gap-1.5 text-sm text-ink-500 hover:text-ink-700">
        <ArrowLeft size={16} /> Back to Resources
      </button>

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink-900">{resource.title}</h1>
          <p className="text-sm text-ink-500">
            Use <b>Select</b> mode to scroll or drag annotations. Use tools to create new items.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          {!isImage && (
            <div className="flex items-center gap-1 bg-white border border-ink-200 rounded-xl p-1 shadow-sm">
              <button disabled={currentPage <= 1} onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} className="p-1.5 rounded-lg text-ink-600 hover:bg-ink-100 disabled:opacity-30">
                <ChevronLeft size={16} />
              </button>
              <span className="text-xs font-semibold text-ink-700 px-1">Page {currentPage}</span>
              <button onClick={() => setCurrentPage((p) => p + 1)} className="p-1.5 rounded-lg text-ink-600 hover:bg-ink-100">
                <ChevronRight size={16} />
              </button>
            </div>
          )}

          {/* Mode Controls */}
          <div className="flex gap-1 bg-white border border-ink-200 rounded-xl p-1 shadow-sm">
            <ToolButton active={tool === 'select'} onClick={() => setTool('select')} icon={MousePointer} label="Select & Scroll" />
            <ToolButton active={tool === 'highlight'} onClick={() => setTool('highlight')} icon={Highlighter} label="Highlight" />
            <ToolButton active={tool === 'note'} onClick={() => setTool('note')} icon={MessageSquare} label="Note" />
            <ToolButton active={tool === 'pin'} onClick={() => setTool('pin')} icon={Pin} label="Pin" />
          </div>

          {tool === 'highlight' && (
            <input type="color" value={color} onChange={(e) => setColor(e.target.value)} className="w-10 h-10 rounded-xl border border-ink-200 cursor-pointer shadow-sm" />
          )}
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          {/* Scrollable Document Container */}
          <div className="w-full bg-slate-100 rounded-2xl shadow-card border border-ink-200 overflow-y-auto max-h-[80vh] p-2">
            <div
              ref={containerRef}
              className="relative w-full aspect-[1/1.4] bg-white shadow-sm border border-ink-100 rounded-lg overflow-hidden"
            >
              {isImage ? (
                <img src={resource.file_url} alt={resource.title} className="w-full h-full object-contain pointer-events-none" />
              ) : resource.file_url ? (
                <embed
                  key={`pdf-page-${currentPage}`}
                  src={`${resource.file_url}#page=${currentPage}&toolbar=0&navpanes=0`}
                  type="application/pdf"
                  className={`w-full h-full border-0 ${tool !== 'select' ? 'pointer-events-none' : ''}`}
                />
              ) : null}

              {/* Annotation Overlay Layer */}
              <div
                onClick={handleCanvasClick}
                className={`pdf-overlay absolute inset-0 ${
                  tool === 'select' ? 'pointer-events-none' : 'cursor-crosshair z-10'
                }`}
              >
                {visibleTopAnnotations.map((a) => {
                  const isSelected = selectedAnno === a.id;
                  const isHighlight = a.type === 'highlight';

                  return (
                    <div
                      key={a.id}
                      onMouseDown={(e) => handleMouseDown(e, a, false)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedAnno(a.id);
                      }}
                      style={{
                        left: `${a.x * 100}%`,
                        top: `${a.y * 100}%`,
                        width: isHighlight ? `${a.width * 100}%` : 'auto',
                        height: isHighlight ? `${a.height * 100}%` : 'auto',
                        backgroundColor: isHighlight ? `${a.color}55` : 'transparent',
                      }}
                      className={`absolute rounded pointer-events-auto cursor-grab active:cursor-grabbing transition-all ${
                        isHighlight
                          ? 'border-2 border-dashed border-amber-400'
                          : a.type === 'pin'
                          ? 'w-7 h-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white shadow-md flex items-center justify-center'
                          : 'w-8 h-8 -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-600 text-white shadow-md flex items-center justify-center'
                      } ${isSelected ? 'ring-2 ring-brand-500 z-30 scale-102' : 'hover:ring-1 hover:ring-brand-400 z-20'}`}
                    >
                      {a.type === 'pin' && <Pin size={14} fill={a.color} className="text-ink-700" />}
                      {a.type === 'note' && <MessageSquare size={14} className="text-white" />}

                      {/* Highlight Resize Handle */}
                      {isHighlight && isSelected && (
                        <div
                          onMouseDown={(e) => handleMouseDown(e, a, true)}
                          className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-brand-600 rounded-tl cursor-nwse-resize border border-white"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="card p-4 h-fit max-h-[80vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-ink-900">Annotations</h3>
            <span className="text-xs bg-ink-100 text-ink-600 px-2 py-0.5 rounded-full font-medium">
              Page {currentPage} ({visibleTopAnnotations.length})
            </span>
          </div>

          {visibleTopAnnotations.length === 0 ? (
            <p className="text-sm text-ink-400 text-center py-6">
              No annotations on Page {currentPage}. Choose a tool to place one.
            </p>
          ) : (
            <div className="space-y-3">
              {visibleTopAnnotations.map((a) => {
                const replies = annotations.filter((r) => r.parent_id === a.id);
                return (
                  <div key={a.id} className={`rounded-xl border p-3 ${selectedAnno === a.id ? 'border-brand-300 bg-brand-50' : 'border-ink-100 bg-ink-50'}`}>
                    <div className="flex items-start gap-2">
                      <Avatar name={a.profile?.full_name || 'U'} url={a.profile?.avatar_url} size="xs" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-medium text-ink-900">{a.profile?.full_name || 'Member'}</p>
                        <p className="text-[10px] text-ink-400">{formatRelativeTime(a.created_at)}</p>
                      </div>
                      {a.user_id === user?.id && (
                        <button onClick={() => deleteAnnotation(a.id)} className="p-1 text-ink-400 hover:text-error-500">
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                    {a.type === 'note' && a.content && <p className="text-sm text-ink-700 mt-2">{a.content}</p>}
                    {a.type === 'highlight' && (
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-xs text-ink-500">Highlight Box</span>
                        <span className="inline-block w-4 h-4 rounded border" style={{ backgroundColor: a.color }} />
                      </div>
                    )}

                    {replies.length > 0 && (
                      <div className="mt-2 space-y-1.5 pl-3 border-l-2 border-ink-200">
                        {replies.map((r) => (
                          <div key={r.id} className="flex items-start gap-1.5">
                            <Avatar name={r.profile?.full_name || 'U'} url={r.profile?.avatar_url} size="xs" />
                            <div>
                              <span className="text-xs font-medium text-ink-900">{r.profile?.full_name || 'Member'}</span>
                              <p className="text-xs text-ink-600">{r.content}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {selectedAnno === a.id && (
                      <form onSubmit={async (e) => {
                        e.preventDefault();
                        if (!replyText.trim() || !user) return;
                        const { data } = await supabase.from('annotations').insert({
                          resource_id: resourceId, user_id: user.id, page: currentPage, x: 0, y: 0, width: 0, height: 0,
                          type: 'note', content: replyText.trim(), parent_id: a.id, color: '#ffffff',
                        }).select().single();
                        if (data) setAnnotations((prev) => [...prev, { ...data, profile: profile || { full_name: 'You' } }]);
                        setReplyText('');
                      }} className="mt-2 flex gap-1">
                        <input value={replyText} onChange={(e) => setReplyText(e.target.value)} className="input py-1.5 text-xs flex-1" placeholder="Reply..." />
                        <button type="submit" className="btn-primary px-2 py-1.5"><Send size={12} /></button>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ToolButton({ active, onClick, icon: Icon, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
        active ? 'bg-brand-50 text-brand-700 font-semibold' : 'text-ink-600 hover:bg-ink-100'
      }`}
    >
      <Icon size={14} /> {label}
    </button>
  );
}