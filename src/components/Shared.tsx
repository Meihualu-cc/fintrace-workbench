import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { type Ticker } from '../finance'

export function Mark({ id, size = 20 }: { id: Ticker; size?: number }) {
  const styles = { width: size, height: size }
  if (id === 'AMZN')
    return (
      <svg viewBox="0 0 24 24" {...styles} aria-hidden="true">
        <text x="4.8" y="16.4" fontSize="22" fontWeight="bold" fontFamily="Arial" fill="#202631">
          a
        </text>
        <path
          d="M2 17q8.5 8.5 18.5 1M18 17.5l3.3-.7-.8 3.2"
          fill="none"
          stroke="#FF9800"
          strokeWidth="1.65"
          strokeLinecap="round"
        />
      </svg>
    )
  if (id === 'GOOGL')
    return (
      <svg viewBox="0 0 24 24" {...styles} aria-hidden="true">
        <path
          fill="#4285F4"
          d="M22.6 12.3q0-1.2-.2-2.2H12v4.1h6a5.4 5.4 0 0 1-2.3 3.5l3.5 2.7a10.8 10.8 0 0 0 3.4-8.1"
        />
        <path
          fill="#34A853"
          d="M12 23c2.9 0 5.4-.9 7.2-2.6l-3.5-2.7A6.7 6.7 0 0 1 5.8 14l-3.6 2.8A11 11 0 0 0 12 23"
        />
        <path fill="#FBBC05" d="M5.8 14a6.6 6.6 0 0 1 0-4L2.2 7.2a11 11 0 0 0 0 9.6Z" />
        <path
          fill="#EA4335"
          d="M5.8 10a6.6 6.6 0 0 1 6.2-4.6q2.6 0 4.5 1.7l3.2-3.2A11 11 0 0 0 2.2 7.2Z"
        />
      </svg>
    )
  if (id === 'META')
    return (
      <svg viewBox="0 0 28 24" fill="none" {...styles} aria-hidden="true">
        <path
          d="M13.4 10.5c4.2-7 7.8-8.6 10.9-1.6 3.6 8.2.1 13.6-4.7 8.9C16.5 14.7 12 4.6 8.3 4.6S2 11.3 2 15.5s4.4 6 7.3 1.8l4.1-6.8z"
          stroke="#087DF6"
          strokeWidth="3.4"
          strokeLinejoin="round"
        />
      </svg>
    )
  return (
    <svg viewBox="0 0 24 24" {...styles} aria-hidden="true">
      {id === 'TSLA' ? (
        <path
          fill="#CF2133"
          d="M1 3a35 35 0 0 1 22 0l-.5 1.8a30 30 0 0 0-21 0zm1 3a26 26 0 0 1 8.4-1.5L12 6l1.6-1.5A26 26 0 0 1 22 6l-2 3.1-1.2-1.6-4-.6L12 23 9.2 6.9l-4 .6L4 9z"
        />
      ) : (
        <path d="M5 2h4l6 12V2h4v20l-4-.5L9 10v11.5L5 22z" fill="#E50914" />
      )}
    </svg>
  )
}

export function Modal({
  title,
  onClose,
  children,
  kind = '',
}: {
  title: string
  onClose: () => void
  children: ReactNode
  kind?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={kind}
      ref={ref}
      aria-labelledby={id}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="modalBody">
        <div className="modalHead">
          <h2 id={id}>{title}</h2>
          <button aria-label="关闭" className="icon" onClick={onClose}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Popover({
  trigger,
  children,
  align = 'right',
  className = 'btn',
  title,
}: {
  trigger: ReactNode
  children: (close: () => void) => ReactNode
  align?: 'left' | 'right'
  className?: string
  title?: string
}) {
  const [open, set] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const click = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) set(false)
    }
    document.addEventListener('pointerdown', click)
    document.addEventListener('focusin', click)
    return () => {
      document.removeEventListener('pointerdown', click)
      document.removeEventListener('focusin', click)
    }
  }, [open])
  return (
    <div
      ref={ref}
      className="pop"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          set(false)
          ref.current?.querySelector('button')?.focus()
          e.stopPropagation()
        }
      }}
    >
      <button
        type="button"
        className={className}
        onClick={() => set(!open)}
        aria-label={title}
        aria-expanded={open}
      >
        {trigger}
      </button>
      {open && <div className={'menu ' + align}>{children(() => set(false))}</div>}
    </div>
  )
}
