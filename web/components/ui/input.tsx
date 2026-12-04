"use client"

import * as React from "react"

import { cn } from "@/lib/utils"

function stripLeadingZerosNumeric(raw: string): string {
  return raw.replace(/^(-?)0+(?=\d)/, "$1")
}

function Input({
  className,
  type,
  onChange,
  onFocus,
  onBlur,
  ...props
}: React.ComponentProps<"input">) {
  const isNumberInput = type === "number"
  const isControlled = Object.prototype.hasOwnProperty.call(props, "value")
  const [emptyWhileFocused, setEmptyWhileFocused] = React.useState(false)

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    if (
      isNumberInput &&
      !props.readOnly &&
      !props.disabled &&
      e.target.value === "0"
    ) {
      e.target.select()
    }
    onFocus?.(e)
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (isNumberInput) {
      const raw = e.target.value
      if (raw === "") {
        setEmptyWhileFocused(true)
      } else {
        setEmptyWhileFocused(false)
        const cleaned = stripLeadingZerosNumeric(raw)
        if (cleaned !== raw) {
          e.target.value = cleaned
        }
      }
    }
    onChange?.(e)
  }

  const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
    if (isNumberInput) {
      setEmptyWhileFocused(false)
      const raw = e.target.value
      const cleaned = stripLeadingZerosNumeric(raw)
      if (cleaned !== raw) {
        e.target.value = cleaned
      }
    }
    onBlur?.(e)
  }

  const resolvedProps = { ...props }
  if (
    isNumberInput &&
    isControlled &&
    emptyWhileFocused &&
    (props.value === 0 || props.value === "0")
  ) {
    resolvedProps.value = ""
  }

  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-2.5 pt-2 pb-1 text-base shadow-xs transition-[color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...resolvedProps}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  )
}

export { Input }
