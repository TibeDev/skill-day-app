import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from "react";

export function AutoTextarea({ value, onInput, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);

  function grow(el: HTMLTextAreaElement) {
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }

  useLayoutEffect(() => {
    if (ref.current) grow(ref.current);
  }, [value]);

  return (
    <textarea
      {...props}
      ref={ref}
      value={value}
      onInput={(event) => {
        grow(event.currentTarget);
        onInput?.(event);
      }}
    />
  );
}
