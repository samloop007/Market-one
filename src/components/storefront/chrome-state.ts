import { useEffect, useState } from "react";

// Tiny module-level controller so the header cart button and the order dock can
// open the global cart drawer without prop drilling.
const listeners = new Set<() => void>();
let open = false;

function notify() {
  for (const listener of listeners) listener();
}

export function openCartDrawer() {
  open = true;
  notify();
}

export function closeCartDrawer() {
  open = false;
  notify();
}

export function useCartDrawer() {
  const [current, setCurrent] = useState(open);
  useEffect(() => {
    const onChange = () => setCurrent(open);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);
  return { open: current, openDrawer: openCartDrawer, closeDrawer: closeCartDrawer };
}
