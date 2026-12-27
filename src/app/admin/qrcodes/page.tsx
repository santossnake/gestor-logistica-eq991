import { redirect } from 'next/navigation';
export default function RedirectQrCodes() {
  redirect('/admin?tab=qrcodes');
}
