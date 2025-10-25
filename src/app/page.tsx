import React from 'react';
import { redirect } from 'next/navigation';

export default function Home(): JSX.Element {
  redirect('/login');
}
