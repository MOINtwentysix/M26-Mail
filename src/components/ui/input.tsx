import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, type, ...props }, ref) => {
  return (
    <input
      type={type}
      ref={ref}
      className={cn(
        "flex h-9 w-full rounded-md border border-[#1F1F23] bg-[#0E0E10] px-3 py-1.5 text-sm text-[#EDEDEF] placeholder:text-[#5C5C66] transition-colors focus-visible:outline-none focus-visible:border-[#3A3A44] disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    />
  );
});
Input.displayName = "Input";
