import React from 'react';
import { cn } from '@/lib/utils';
import { Check, Lock } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export default function LeadPipelineStages({ stages, currentStage, onStageClick, isLost }) {
  const currentIndex = stages.findIndex(s => s.key === currentStage);

  return (
    <div className="relative overflow-x-auto">
      <div className="flex items-center gap-0 min-w-max pb-2">
        {stages.map((stage, index) => {
          const isCompleted = index < currentIndex;
          const isCurrent = index === currentIndex;
          const isNext = index === currentIndex + 1;
          const isLocked = index > currentIndex + 1;
          const canClick = isNext && !isLost;
          const isLast = index === stages.length - 1;

          return (
            <React.Fragment key={stage.key}>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => canClick && onStageClick(stage)}
                      disabled={!canClick || isLost}
                      className={cn(
                        "relative px-3 py-2 transition-all flex items-center gap-2",
                        canClick && "hover:bg-blue-50 cursor-pointer",
                        isLost && "opacity-30 cursor-not-allowed"
                      )}
                    >
                      {/* Stage Circle */}
                      <div
                        className={cn(
                          "w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all flex-shrink-0",
                          isCompleted && "bg-green-500 border-green-500 text-white",
                          isCurrent && "bg-blue-500 border-blue-500 text-white ring-4 ring-blue-100",
                          !isCompleted && !isCurrent && "bg-white border-slate-300 text-slate-500",
                        )}
                      >
                        {isCompleted ? (
                          <Check className="w-5 h-5" />
                        ) : isLocked ? (
                          <Lock className="w-4 h-4" />
                        ) : (
                          <span className="text-sm font-bold">{index + 1}</span>
                        )}
                      </div>

                      {/* Stage Label */}
                      <div
                        className={cn(
                          "text-sm font-medium whitespace-nowrap",
                          isCompleted && "text-green-700",
                          isCurrent && "text-blue-700",
                          !isCompleted && !isCurrent && "text-slate-500"
                        )}
                      >
                        {stage.label}
                      </div>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent>
                    {isLocked ? (
                      <p>Complete previous stages to unlock</p>
                    ) : canClick ? (
                      <p>Click to move to {stage.label}</p>
                    ) : isCompleted ? (
                      <p>Completed ✓</p>
                    ) : isCurrent ? (
                      <p>Current stage</p>
                    ) : null}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>

              {/* Arrow */}
              {!isLast && (
                <div className={cn(
                  "text-slate-300 mx-1 flex-shrink-0",
                  index < currentIndex && "text-green-500"
                )}>
                  →
                </div>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </div>
  );
}