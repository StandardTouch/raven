import { Mic } from "lucide-react"
import { Button } from "@components/ui/button"
import _ from "@lib/translate"
import { cn } from "@lib/utils"
import { DesktopTooltip } from "./DesktopTooltip"

type VoiceNoteButtonProps = {
    onRecord: () => void
    size?: "sm" | "lg"
    variant?: "ghost" | "solid"
}

/** A press starts recording. The recorder then offers Send. */
export const VoiceNoteButton = ({ onRecord, size = "sm", variant = "ghost" }: VoiceNoteButtonProps) => {
    return (
        <DesktopTooltip label={_("Record voice note")}>
            <Button
                variant={variant}
                size={size}
                isIconButton
                type="button"
                className={cn(size === "lg" && "rounded-full")}
                aria-label={_("Record voice note")}
                // Don't take focus: on mobile that would open the keyboard.
                onMouseDown={(event) => event.preventDefault()}
                onClick={onRecord}
            >
                <Mic />
            </Button>
        </DesktopTooltip>
    )
}
