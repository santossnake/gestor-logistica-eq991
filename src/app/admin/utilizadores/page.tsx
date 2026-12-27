import { redirect } from 'next/navigation';
export default function RedirectUtilizadores() {
  redirect('/admin/emprestimos?tab=equipa');
}
