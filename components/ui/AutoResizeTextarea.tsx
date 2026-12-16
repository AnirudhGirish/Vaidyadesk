'use client'
import { useRef, useEffect, forwardRef } from 'react'

interface AutoResizeTextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
    minRows?: number
}

export const AutoResizeTextarea = forwardRef<HTMLTextAreaElement, AutoResizeTextareaProps>(
    ({ minRows = 2, className, value, onChange, ...props }, forwardedRef) => {
        const internalRef = useRef<HTMLTextAreaElement>(null)
        const ref = (forwardedRef as React.RefObject<HTMLTextAreaElement>) ?? internalRef

        useEffect(() => {
            const el = ref.current
            if (!el) return
            el.style.height = 'auto'
            el.style.height = `${el.scrollHeight}px`
        }, [value, ref])

        return (
            <textarea
                ref={ref}
                value={value}
                onChange={onChange}
                rows={minRows}
                className={`input-base resize-none overflow-hidden transition-none ${className ?? ''}`}
                style={{ height: 'auto', minHeight: `${minRows * 1.25 + 1}rem` }}
                {...props}
            />
        )
    }
)
AutoResizeTextarea.displayName = 'AutoResizeTextarea'
