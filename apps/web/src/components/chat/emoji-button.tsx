import { useState } from "react";
import { SmileIcon } from "lucide-react";
import { loadEmojis } from "@/lib/emoji";
import { EmojiPicker, EmojiPickerContent, EmojiPickerFooter, EmojiPickerSearch } from "@/components/ui/emoji-picker";
import { InputGroupButton } from "@/components/ui/input-group";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface EmojiButtonProps {
  onPick: (emoji: string) => void;
  /** Called when the picker has closed, to put the focus back in the text. */
  onClose: () => void;
}

export function EmojiButton({ onPick, onClose }: EmojiButtonProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <InputGroupButton size="icon-sm" className="rounded-full" aria-label="Emoji beszúrása">
          <SmileIcon />
        </InputGroupButton>
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={8}
        className="w-fit overflow-hidden p-0"
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          onClose();
        }}
      >
        <AllEmojis
          onPick={(emoji) => {
            onPick(emoji);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

/** The searchable list of every emoji. */
export function AllEmojis({ onPick, autoFocus }: { onPick: (emoji: string) => void; autoFocus?: boolean }) {
  return (
    <EmojiPicker className="h-80" locale="hu" resolveEmojiData={loadEmojis} onEmojiSelect={({ emoji }) => onPick(emoji)}>
      <EmojiPickerSearch placeholder="Keresés…" aria-label="Emoji keresése" autoFocus={autoFocus} />
      <EmojiPickerContent />
      <EmojiPickerFooter />
    </EmojiPicker>
  );
}
