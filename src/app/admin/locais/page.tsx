import { redirect } from 'next/navigation';
export default function RedirectLocais() {
  redirect('/admin?tab=locais');
}
