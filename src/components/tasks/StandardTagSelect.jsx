import React, { useState } from 'react';
import { base44 } from '@/api/base44Client';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { X, Tag as TagIcon, Info } from 'lucide-react';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
} from '@/components/ui/command';
import { cn } from '@/lib/utils';

export default function StandardTagSelect({ selectedTags = [], onChange }) {
  const [open, setOpen] = useState(false);

  const { data: tags = [] } = useQuery({
    queryKey: ['tags'],
    queryFn: () => base44.entities.Tag.list('name'),
  });

  const handleSelect = (tagName) => {
    if (!selectedTags.includes(tagName)) {
      onChange([...selectedTags, tagName]);
    }
    setOpen(false);
  };

  const handleRemove = (tagName) => {
    onChange(selectedTags.filter(t => t !== tagName));
  };

  const getTagColor = (tagName) => {
    const tag = tags.find(t => t.name === tagName);
    return tag?.color || '#6366F1';
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger asChild>
            <Button 
              variant="outline" 
              role="combobox" 
              aria-expanded={open}
              className="w-full justify-between"
            >
              <div className="flex items-center gap-2">
                <TagIcon className="w-4 h-4 text-slate-500" />
                <span className="text-slate-500">
                  {selectedTags.length > 0 
                    ? `${selectedTags.length} tag${selectedTags.length > 1 ? 's' : ''} selected`
                    : "Select tags..."
                  }
                </span>
              </div>
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-full p-0" align="start">
            <Command>
              <CommandInput placeholder="Search tags..." />
              <CommandEmpty>
                <div className="p-4 text-center text-sm text-slate-500">
                  <Info className="w-4 h-4 mx-auto mb-2" />
                  <p>No tags found.</p>
                  <p className="text-xs mt-1">Ask an admin to create new tags.</p>
                </div>
              </CommandEmpty>
              <CommandGroup className="max-h-64 overflow-auto">
                {tags.map((tag) => (
                  <CommandItem
                    key={tag.id}
                    value={tag.name}
                    onSelect={() => handleSelect(tag.name)}
                    disabled={selectedTags.includes(tag.name)}
                  >
                    <div className="flex items-center gap-2 w-full">
                      <div 
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: tag.color }}
                      />
                      <span className={cn(
                        "flex-1",
                        selectedTags.includes(tag.name) && "text-slate-400"
                      )}>
                        {tag.name}
                      </span>
                      {selectedTags.includes(tag.name) && (
                        <span className="text-xs text-slate-400">Selected</span>
                      )}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </Command>
          </PopoverContent>
        </Popover>
      </div>

      {/* Selected Tags */}
      {selectedTags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {selectedTags.map((tagName) => (
            <Badge 
              key={tagName}
              style={{ 
                backgroundColor: getTagColor(tagName),
                color: 'white'
              }}
              className="gap-1 pr-1"
            >
              {tagName}
              <button
                type="button"
                onClick={() => handleRemove(tagName)}
                className="ml-1 hover:bg-black/10 rounded-full p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}