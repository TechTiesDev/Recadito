import { PageTransition } from '@/modules/core/components/PageTransition';

export default function DeliveryTemplate({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
