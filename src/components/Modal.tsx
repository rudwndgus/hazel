import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
export function Modal({
  title,
  close,
  children,
  fullScreen = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  fullScreen?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = ref.current!;
    node.showModal();
    const before = document.activeElement as HTMLElement;
    return () => {
      node.close();
      before?.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={fullScreen ? "sheet photo-sheet" : "sheet"}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheet-inner">
        <header className="sheet-header">
          <h2>{title}</h2>
          <button aria-label="닫기" className="icon-button" onClick={close}>
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
