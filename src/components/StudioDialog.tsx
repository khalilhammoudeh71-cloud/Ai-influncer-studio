import { useLayoutEffect, useRef } from 'react';
import { m, useIsPresent, type HTMLMotionProps } from 'framer-motion';

type Props = Omit<HTMLMotionProps<'div'>, 'onKeyDown'> & {
  onDismiss: () => void;
};

const tabbable = 'button, a[href], input, textarea, select, summary, [tabindex], [contenteditable="true"]';

// AnimatePresence retains a closing layer. Release its input and focus at
// dismissal, even when the same layer reopens before its exit finishes.
export default function StudioDialog({onDismiss, children, ...props}: Props) {
  const present = useIsPresent();
  const layer = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = layer.current;
    if (!present || !root) return;
    const trigger = document.activeElement;
    const target = root.querySelector<HTMLElement>('[data-dialog-focus], [role="dialog"]') ?? root;
    if (!root.contains(trigger)) {
      if (!target.hasAttribute('tabindex') && target.tabIndex < 0) target.tabIndex = -1;
      target.focus({preventScroll: true});
    }
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected &&
          (root.contains(document.activeElement) || document.activeElement === document.body)) {
        trigger.focus({preventScroll: true});
      }
    };
  }, [present]);

  return (
    <m.div
      {...props}
      ref={layer}
      tabIndex={-1}
      inert={!present}
      onKeyDown={event => {
        if (!present || event.defaultPrevented || event.nativeEvent.isComposing ||
            !event.currentTarget.contains(event.target as Node)) return;
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          onDismiss();
        } else if (event.key === 'Tab') {
          const nodes = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(tabbable))
            .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]') && el.getClientRects().length);
          const index = nodes.indexOf(document.activeElement as HTMLElement);
          if (index < 0 || (event.shiftKey ? index === 0 : index === nodes.length - 1)) {
            event.preventDefault();
            (event.shiftKey ? nodes.at(-1) : nodes[0])?.focus();
          }
        }
      }}
    >
      {children}
    </m.div>
  );
}
