import * as React from "react"

import { cn } from "@/lib/utils"

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        "flex h-11 w-full rounded-xl border border-black/10 bg-[#f8f8f8] px-3 py-2 text-sm text-[#292928] file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-[#999] focus-visible:border-[#292928] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#292928]/10 disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      ref={ref}
      {...props}
    />
  )
)
Input.displayName = "Input"

export { Input }
