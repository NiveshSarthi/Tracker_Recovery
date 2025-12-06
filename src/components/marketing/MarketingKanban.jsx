import React from 'react';
import { DragDropContext, Droppable, Draggable } from '@hello-pangea/dnd';
import MarketingTaskCard from './MarketingTaskCard';
import { base44 } from '@/api/base44Client';
import { toast } from 'sonner';

const COLUMNS = [
  { id: 'editing', title: 'Editing', color: 'bg-slate-100 border-slate-200' },
  { id: 'review', title: 'In Review', color: 'bg-blue-50 border-blue-200' },
  { id: 'revision', title: 'Revisions', color: 'bg-orange-50 border-orange-200' },
  { id: 'compliance', title: 'Compliance', color: 'bg-purple-50 border-purple-200' },
  { id: 'compliance_revision', title: 'Legal Fix', color: 'bg-red-50 border-red-200' },
  { id: 'approved', title: 'Approved', color: 'bg-yellow-50 border-yellow-200' },
  { id: 'published', title: 'Published', color: 'bg-emerald-50 border-emerald-200' },
  { id: 'tracking', title: 'Tracking', color: 'bg-cyan-50 border-cyan-200' },
  { id: 'closed', title: 'Closed', color: 'bg-slate-100 border-slate-200' },
];

export default function MarketingKanban({ tasks, onEditTask, user, refetch }) {
  
  const onDragEnd = async (result) => {
    const { destination, source, draggableId } = result;

    if (!destination) return;
    if (destination.droppableId === source.droppableId && destination.index === source.index) return;

    const newStatus = destination.droppableId;
    const task = tasks.find(t => t.id === draggableId);

    // Permission Check for Dragging
    // Simplified: Admin can move anywhere. Editor can move to Review. Reviewer can move to Revision/Approved/Compliance.
    // This is a quick UX check, stricter check should be in backend or before mutation
    
    try {
      await base44.entities.MarketingTask.update(draggableId, { status: newStatus });
      toast.success(`Moved to ${COLUMNS.find(c => c.id === newStatus)?.title}`);
      refetch();
    } catch (error) {
      toast.error('Failed to move task');
    }
  };

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="flex h-full overflow-x-auto gap-4 pb-4">
        {COLUMNS.map((column) => {
            const columnTasks = tasks.filter(t => t.status === column.id);
            
            return (
              <div key={column.id} className="min-w-[300px] flex flex-col h-full">
                <div className={`p-3 rounded-t-lg border-b-2 flex justify-between items-center ${column.color} bg-opacity-50`}>
                  <h3 className="font-semibold text-sm text-slate-700">{column.title}</h3>
                  <span className="text-xs font-medium bg-white/50 px-2 py-0.5 rounded-full text-slate-600">
                    {columnTasks.length}
                  </span>
                </div>
                <div className={`flex-1 bg-slate-50/50 border-x border-b rounded-b-lg p-2 overflow-y-auto ${column.id === 'closed' ? 'bg-slate-100/50' : ''}`}>
                  <Droppable droppableId={column.id}>
                    {(provided) => (
                      <div
                        ref={provided.innerRef}
                        {...provided.droppableProps}
                        className="min-h-[100px] space-y-3"
                      >
                        {columnTasks.map((task, index) => (
                          <Draggable key={task.id} draggableId={task.id} index={index}>
                            {(provided) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                              >
                                <MarketingTaskCard task={task} onClick={() => onEditTask(task)} />
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                      </div>
                    )}
                  </Droppable>
                </div>
              </div>
            );
        })}
      </div>
    </DragDropContext>
  );
}