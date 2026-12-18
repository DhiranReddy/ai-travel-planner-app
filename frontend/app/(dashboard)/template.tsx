import { PageTransition } from '@/components/PageTransition';

/** Templates remount when the route segment below them changes, so each navigation gets an entrance. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
