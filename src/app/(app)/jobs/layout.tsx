import { SelectionProvider } from "./selection";

/** Holds the selection, so it survives a change of page or filter and the step from Discover to My jobs. */
export default function JobsLayout({ children }: { children: React.ReactNode }) {
  return <SelectionProvider>{children}</SelectionProvider>;
}
