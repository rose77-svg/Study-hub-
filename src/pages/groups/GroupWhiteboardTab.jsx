import { useEffect, useState, useRef, useCallback } from 'react';
import { useOutletContext } from 'react-router-dom';
import { Stage, Layer, Rect, Ellipse, Line, Text, Group, Transformer } from 'react-konva';
import { Plus, Trash2, MousePointer2, Square, Circle, Pencil, Type, StickyNote, Eraser } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';
import EmptyState from '@/components/ui/EmptyState';
import Modal from '@/components/ui/Modal';
import Spinner from '@/components/ui/Spinner';

export default function GroupWhiteboardTab() {
  const { group } = useOutletContext();
  const { user } = useAuth();
  const [boards, setBoards] = useState([]);
  const [activeBoard, setActiveBoard] = useState(null);
  const [shapes, setShapes] = useState([]);
  const [tool, setTool] = useState('select');
  const [color, setColor] = useState('#3aa1ff');
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  const stageRef = useRef(null);
  const transformerRef = useRef(null);
  const isDrawing = useRef(false);
  const currentLineId = useRef(null);

  useEffect(() => {
    loadBoards();
  }, [group?.id]);

  async function loadBoards() {
    setLoading(true);
    const { data } = await supabase
      .from('whiteboards')
      .select('*')
      .eq('group_id', group.id)
      .order('created_at', { ascending: false });

    setBoards(data || []);
    if (data && data.length > 0) {
      selectBoard(data[0]);
    }
    setLoading(false);
  }

  async function selectBoard(board) {
    setActiveBoard(board);
    setSelectedId(null);
    const { data } = await supabase
      .from('whiteboard_shapes')
      .select('*')
      .eq('whiteboard_id', board.id);

    setShapes(data || []);

    // Real-time channel subscription
    supabase.channel(`shapes:${board.id}`).unsubscribe();
    supabase
      .channel(`shapes:${board.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'whiteboard_shapes', filter: `whiteboard_id=eq.${board.id}` },
        (payload) =>
          setShapes((prev) => {
            if (prev.find((s) => s.id === payload.new.id)) return prev;
            return [...prev, payload.new];
          })
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'whiteboard_shapes', filter: `whiteboard_id=eq.${board.id}` },
        (payload) => setShapes((prev) => prev.map((s) => (s.id === payload.new.id ? payload.new : s)))
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'whiteboard_shapes', filter: `whiteboard_id=eq.${board.id}` },
        (payload) => setShapes((prev) => prev.filter((s) => s.id !== payload.old.id))
      )
      .subscribe();
  }

  const addShape = useCallback(
    async (shapeType, props) => {
      if (!activeBoard || !user) return;
      const { data } = await supabase
        .from('whiteboard_shapes')
        .insert({
          whiteboard_id: activeBoard.id,
          user_id: user.id,
          shape_type: shapeType,
          props,
        })
        .select()
        .single();

      if (data) {
        setShapes((prev) => [...prev, data]);
        setSelectedId(data.id);
      }
    },
    [activeBoard, user]
  );

  function handleMouseDown(e) {
    if (tool === 'select') return;
    if (!stageRef.current) return;
    const pos = stageRef.current.getPointerPosition();
    if (!pos) return;

    if (tool === 'rect') {
      addShape('rect', { x: pos.x, y: pos.y, width: 120, height: 80, fill: `${color}40`, stroke: color, strokeWidth: 2 });
      setTool('select');
    } else if (tool === 'ellipse') {
      addShape('ellipse', { x: pos.x, y: pos.y, width: 100, height: 100, fill: `${color}40`, stroke: color, strokeWidth: 2 });
      setTool('select');
    } else if (tool === 'text') {
      addShape('text', { x: pos.x, y: pos.y, text: 'Double-click to edit', fontSize: 18, fill: color, width: 200 });
      setTool('select');
    } else if (tool === 'sticky') {
      addShape('sticky', { x: pos.x, y: pos.y, width: 160, height: 120, text: 'Note...', fill: '#fde047', stroke: '#eab308', strokeWidth: 1, fontSize: 14 });
      setTool('select');
    } else if (tool === 'line' || tool === 'eraser') {
      isDrawing.current = true;
      const tempId = crypto.randomUUID();
      currentLineId.current = tempId;

      const strokeColor = tool === 'eraser' ? '#f8fafc' : color;
      const strokeWidth = tool === 'eraser' ? 20 : 3;

      setShapes((prev) => [
        ...prev,
        {
          id: tempId,
          whiteboard_id: activeBoard.id,
          user_id: user.id,
          shape_type: 'line',
          props: { points: [pos.x, pos.y, pos.x, pos.y], stroke: strokeColor, strokeWidth },
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
      ]);
    }
  }

  function handleMouseMove() {
    if (!isDrawing.current || !currentLineId.current || !stageRef.current) return;
    const pos = stageRef.current.getPointerPosition();
    if (!pos) return;

    setShapes((prev) =>
      prev.map((s) => {
        if (s.id !== currentLineId.current) return s;
        const points = [...(s.props.points || []), pos.x, pos.y];
        return { ...s, props: { ...s.props, points } };
      })
    );
  }

  async function handleMouseUp() {
    if (!isDrawing.current || !currentLineId.current) return;
    isDrawing.current = false;

    const lineId = currentLineId.current;
    currentLineId.current = null;

    const lineShape = shapes.find((s) => s.id === lineId);
    if (lineShape && activeBoard && user) {
      const { data } = await supabase
        .from('whiteboard_shapes')
        .insert({
          whiteboard_id: activeBoard.id,
          user_id: user.id,
          shape_type: 'line',
          props: lineShape.props,
        })
        .select()
        .single();

      if (data) {
        setShapes((prev) => prev.filter((s) => s.id !== lineId).concat(data));
      }
    }
  }

  async function updateShape(s, newProps) {
    setShapes((prev) => prev.map((x) => (x.id === s.id ? { ...x, props: { ...x.props, ...newProps } } : x)));
    await supabase
      .from('whiteboard_shapes')
      .update({ props: { ...s.props, ...newProps }, updated_at: new Date().toISOString() })
      .eq('id', s.id);
  }

  async function deleteSelected() {
    if (!selectedId) return;
    await supabase.from('whiteboard_shapes').delete().eq('id', selectedId);
    setShapes((prev) => prev.filter((s) => s.id !== selectedId));
    setSelectedId(null);
  }

  useEffect(() => {
    if (transformerRef.current && selectedId) {
      const node = stageRef.current?.findOne(`#${selectedId}`);
      if (node) transformerRef.current.nodes([node]);
    } else {
      transformerRef.current?.nodes([]);
    }
    transformerRef.current?.getLayer()?.batchDraw();
  }, [selectedId, shapes]);

  if (loading) return <div className="text-center py-8 text-ink-400">Loading...</div>;

  if (boards.length === 0) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold text-ink-900">Whiteboards</h3>
          <button onClick={() => setShowCreate(true)} className="btn-primary">
            <Plus size={16} /> New Board
          </button>
        </div>
        <div className="card p-8">
          <EmptyState
            icon={Square}
            title="No whiteboards yet"
            description="Create a shared whiteboard where group members can draw, add shapes, and collaborate in real time"
            action={
              <button onClick={() => setShowCreate(true)} className="btn-primary">
                <Plus size={16} /> New Board
              </button>
            }
          />
        </div>
        <CreateBoardModal
          open={showCreate}
          onClose={() => setShowCreate(false)}
          groupId={group.id}
          userId={user?.id || ''}
          onCreated={() => {
            setShowCreate(false);
            loadBoards();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {boards.map((b) => (
            <button
              key={b.id}
              onClick={() => selectBoard(b)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-sm font-medium transition-colors',
                activeBoard?.id === b.id ? 'bg-brand-600 text-white' : 'bg-white text-ink-600 border border-ink-200 hover:bg-ink-50'
              )}
            >
              {b.name}
            </button>
          ))}
          <button onClick={() => setShowCreate(true)} className="p-1.5 rounded-lg bg-white border border-ink-200 text-ink-500 hover:bg-ink-50">
            <Plus size={16} />
          </button>
        </div>

        {activeBoard && (
          <div className="flex items-center gap-2">
            <div className="flex gap-1 bg-white border border-ink-200 rounded-xl p-1">
              <WTool active={tool === 'select'} onClick={() => setTool('select')} icon={MousePointer2} />
              <WTool active={tool === 'rect'} onClick={() => setTool('rect')} icon={Square} />
              <WTool active={tool === 'ellipse'} onClick={() => setTool('ellipse')} icon={Circle} />
              <WTool active={tool === 'line'} onClick={() => setTool('line')} icon={Pencil} />
              <WTool active={tool === 'eraser'} onClick={() => setTool('eraser')} icon={Eraser} />
              <WTool active={tool === 'text'} onClick={() => setTool('text')} icon={Type} />
              <WTool active={tool === 'sticky'} onClick={() => setTool('sticky')} icon={StickyNote} />
            </div>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              className="w-9 h-9 rounded-xl border border-ink-200 cursor-pointer"
            />
            <button onClick={deleteSelected} disabled={!selectedId} className="btn-secondary px-2.5">
              <Trash2 size={16} />
            </button>
          </div>
        )}
      </div>

      {activeBoard && (
        <div className="card overflow-hidden">
          <Stage
            ref={stageRef}
            width={window.innerWidth - 80}
            height={600}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onClick={(e) => {
              if (e.target === e.target.getStage()) setSelectedId(null);
            }}
            className="bg-slate-50"
          >
            <Layer>
              {shapes.map((s) => {
                const p = s.props;
                const common = {
                  id: s.id,
                  key: s.id,
                  onClick: () => {
                    setSelectedId(s.id);
                    setTool('select');
                  },
                  onTap: () => setSelectedId(s.id),
                  draggable: tool === 'select',
                  onDragEnd: (e) => updateShape(s, { x: e.target.x(), y: e.target.y() }),
                };

                switch (s.shape_type) {
                  case 'rect':
                    return <Rect {...common} {...p} />;
                  case 'ellipse':
                    return (
                      <Ellipse
                        {...common}
                        {...p}
                        radiusX={Math.abs((p.width || 100) / 2)}
                        radiusY={Math.abs((p.height || 100) / 2)}
                      />
                    );
                  case 'line':
                    return <Line {...common} {...p} lineCap="round" lineJoin="round" />;
                  case 'text':
                    return (
                      <Text
                        {...common}
                        {...p}
                        onDblClick={() => {
                          const t = prompt('Edit text:', p.text || '');
                          if (t !== null) updateShape(s, { text: t });
                        }}
                      />
                    );
                  case 'sticky':
                    return (
                      <Group
                        {...common}
                        x={p.x}
                        y={p.y}
                        onDblClick={() => {
                          const t = prompt('Edit sticky note:', p.text || '');
                          if (t !== null) updateShape(s, { text: t });
                        }}
                      >
                        <Rect
                          width={p.width || 160}
                          height={p.height || 120}
                          fill={p.fill || '#fde047'}
                          stroke={p.stroke || '#eab308'}
                          strokeWidth={p.strokeWidth || 1}
                          cornerRadius={8}
                          shadowColor="black"
                          shadowBlur={4}
                          shadowOpacity={0.15}
                        />
                        <Text
                          x={10}
                          y={10}
                          width={(p.width || 160) - 20}
                          height={(p.height || 120) - 20}
                          text={p.text || ''}
                          fontSize={p.fontSize || 14}
                          fill="#1e293b"
                          wrap="word"
                        />
                      </Group>
                    );
                  default:
                    return null;
                }
              })}
              <Transformer
                ref={transformerRef}
                rotateEnabled={false}
                onTransformEnd={(e) => {
                  if (!selectedId) return;
                  const s = shapes.find((x) => x.id === selectedId);
                  if (s) {
                    const node = e.target;
                    const scaleX = node.scaleX();
                    const scaleY = node.scaleY();
                    node.scaleX(1);
                    node.scaleY(1);
                    updateShape(s, {
                      x: node.x(),
                      y: node.y(),
                      width: Math.max(10, node.width() * scaleX),
                      height: Math.max(10, node.height() * scaleY),
                    });
                  }
                }}
              />
            </Layer>
          </Stage>
        </div>
      )}

      <CreateBoardModal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        groupId={group.id}
        userId={user?.id || ''}
        onCreated={() => {
          setShowCreate(false);
          loadBoards();
        }}
      />
    </div>
  );
}

function WTool({ active, onClick, icon: Icon }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn('p-1.5 rounded-lg transition-colors', active ? 'bg-brand-50 text-brand-700' : 'text-ink-500 hover:bg-ink-100')}
    >
      <Icon size={16} />
    </button>
  );
}

function CreateBoardModal({ open, onClose, groupId, userId, onCreated }) {
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);
    const { data } = await supabase
      .from('whiteboards')
      .insert({ group_id: groupId, created_by: userId, name: name.trim() })
      .select()
      .single();
    setLoading(false);
    setName('');
    onCreated(data);
  }

  return (
    <Modal open={open} onClose={onClose} title="New Whiteboard">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label">Board Name *</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="input"
            placeholder="e.g. Week 5 Brainstorm"
          />
        </div>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-secondary flex-1">
            Cancel
          </button>
          <button type="submit" disabled={loading} className="btn-primary flex-1">
            {loading ? <Spinner size={16} /> : 'Create Board'}
          </button>
        </div>
      </form>
    </Modal>
  );
}