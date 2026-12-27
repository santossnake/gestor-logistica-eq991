import { redirect } from 'next/navigation';
export default function RedirectAuditoria() {
  redirect('/admin/emprestimos?tab=auditoria');
}
