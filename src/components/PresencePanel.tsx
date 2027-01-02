import { m, useIsPresent, type HTMLMotionProps } from 'framer-motion';

// A fading panel can still be visible after its controls have been replaced.
export default function PresencePanel(props: HTMLMotionProps<'div'>) {
  const present = useIsPresent();
  return <m.div {...props} inert={!present} />;
}
