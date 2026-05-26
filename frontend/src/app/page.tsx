import { redirect } from 'next/navigation';

export default function HomePage() {
  // Sprint 3 (Auth) will add session check here:
  // const session = await getServerSession();
  // if (session) redirect('/dashboard');
  redirect('/login');
}
