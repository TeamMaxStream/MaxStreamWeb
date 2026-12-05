import { StatusSkeleton } from "./status-content";

// Client navigations to /status render this immediately instead of waiting for
// the server render to finish.
export default function Loading() {
  return <StatusSkeleton />;
}
