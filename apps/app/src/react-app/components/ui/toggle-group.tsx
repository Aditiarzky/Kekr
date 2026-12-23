import { Toggle } from "@base-ui/react/toggle"
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group"
import { cn } from "cn"

function ToggleGroup({ className, ...props }: ToggleGroupPrimitive.Props) {
  return <ToggleGroupPrimitive data-slot="toggle-group" className={cn("flex min-w-0 flex-wrap", className)} {...props} />
}

function ToggleGroupItem({ className, ...props }: Toggle.Props) {
  return (
    <Toggle
      data-slot="toggle-group-item"
      className={cn(
        "-ml-px inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-none border border-input bg-card px-3 text-xs font-semibold text-foreground transition-colors first:ml-0 hover:bg-muted focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none data-pressed:border-primary data-pressed:bg-primary data-pressed:text-primary-foreground max-lg:min-h-11",
        className
      )}
      {...props}
    />
  )
}

export { ToggleGroup, ToggleGroupItem }
