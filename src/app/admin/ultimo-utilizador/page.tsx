import { redirect } from 'next/navigation';
export default function RedirectUltimo() {
  redirect('/admin/movimentos?tab=ultimo');
}
