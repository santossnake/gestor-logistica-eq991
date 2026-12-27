import { redirect } from 'next/navigation';
export default function RedirectViaturas() {
  redirect('/admin?tab=viaturas');
}
