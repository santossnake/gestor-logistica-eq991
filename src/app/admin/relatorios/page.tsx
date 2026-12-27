import { redirect } from 'next/navigation';
export default function RedirectRelatorios() {
  redirect('/admin/movimentos?tab=relatorios');
}
