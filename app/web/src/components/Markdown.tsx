import { useEffect, useRef, type MouseEvent, type ChangeEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';

type Props = {
  html: string;
  /** Saved states of the document's checkboxes. When set, the checkboxes become clickable. */
  checklist?: boolean[] | null;
  onCheck?: (index: number, checked: boolean) => void;
  className?: string;
};

/**
 * Show HTML rendered by the server (from the course's own Markdown files).
 * Links to other course pages navigate inside the app.
 */
export function Markdown({ html, checklist = null, onCheck, className = '' }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { hash } = useLocation();

  // Make the capstone/project checklists interactive and show what you've ticked.
  useEffect(() => {
    const root = ref.current;
    if (!root || checklist === null) return;
    root.querySelectorAll<HTMLInputElement>('input[data-check-index]').forEach((box) => {
      const index = Number(box.dataset.checkIndex);
      box.disabled = false;
      box.checked = checklist[index] ?? false;
      const text = box.parentElement?.textContent?.trim();
      if (text) box.setAttribute('aria-label', text.slice(0, 140));
    });
  }, [html, checklist]);

  // Scroll to #anchors once the content is on the page.
  useEffect(() => {
    if (!hash) return;
    const target = document.getElementById(decodeURIComponent(hash.slice(1)));
    target?.scrollIntoView();
  }, [html, hash]);

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const link = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[data-internal]');
    if (!link || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(link.getAttribute('href') ?? '/');
  };

  const onChange = (e: ChangeEvent<HTMLDivElement>) => {
    const box = e.target as unknown as HTMLInputElement;
    if (box.dataset?.checkIndex === undefined) return;
    onCheck?.(Number(box.dataset.checkIndex), box.checked);
  };

  return (
    <div
      ref={ref}
      className={`doc prose prose-stone max-w-none dark:prose-invert prose-headings:scroll-mt-20 prose-a:text-amber-700 prose-a:underline-offset-2 dark:prose-a:text-amber-300 prose-pre:bg-transparent prose-pre:p-0 ${className}`}
      onClick={onClick}
      onChange={onChange}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
