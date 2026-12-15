import { ShellPage } from '@/components/app-shell/shell-page';
import { requireNickname } from '@/features/onboarding/status';

export default async function ChatsPage() {
  await requireNickname();
  return <ShellPage heading="destinations.chats" />;
}
