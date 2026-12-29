import type { Metadata } from 'next';
import { GetApp } from './GetApp';

export const metadata: Metadata = {
  title: 'Get the app · WandrAI',
  description: 'Install WandrAI on Android or iPhone. Free, no app store needed.',
};

export default function GetAppPage() {
  return <GetApp />;
}
