import { useImperativeHandle, useLayoutEffect, useRef, type Ref, type TextareaHTMLAttributes } from 'react';
import './writing-line-field.css';

export type WritingLineFieldProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'rows'> & {
  textareaRef?: Ref<HTMLTextAreaElement>;
  containerClassName?: string;
};

function resize(element: HTMLTextAreaElement) {
  element.style.height = '0px';
  element.style.height = `${element.scrollHeight}px`;
}

/** A single writing line that expands with its content without changing keyboard semantics. */
export function WritingLineField({ textareaRef, className, containerClassName, ...props }: WritingLineFieldProps) {
  const field = useRef<HTMLTextAreaElement>(null);
  useImperativeHandle(textareaRef, () => field.current!, []);
  useLayoutEffect(() => {
    if (CSS.supports('field-sizing', 'content')) return;
    const element = field.current;
    if (!element) return;
    let width = 0;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width !== width) {
        width = entry.contentRect.width;
        resize(element);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (field.current && !CSS.supports('field-sizing', 'content')) resize(field.current);
  }, [props.value]);
  return <div className={`writing-line-field${containerClassName ? ` ${containerClassName}` : ''}`}>
    <textarea {...props} ref={field} rows={1} className={`writing-line-input${className ? ` ${className}` : ''}`} />
  </div>;
}
